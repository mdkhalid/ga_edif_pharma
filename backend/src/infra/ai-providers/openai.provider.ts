// Phase 5: OpenAI-compatible provider adapter.
//
// This single adapter covers OpenAI itself and every gateway that speaks the
// same wire format (Azure OpenAI, Groq, Together, vLLM, LM Studio, OpenRouter,
// and the platform's own `custom` provider). A genuinely different API shape
// (Anthropic Messages, Bedrock Converse) needs its own adapter; it must never
// be emulated here, because a silently different response shape is worse than
// a clear "provider not installed".

import {
  AiConfigurationError,
  AiInvalidResponseError,
  AiRateLimitedError,
  AiUnavailableError,
} from './ai-errors';
import type {
  AiCapability,
  AiProvider,
  AiProviderConfig,
  ChatRequest,
  ChatResponse,
  EmbeddingResponse,
  VisionRequest,
} from './ai-provider.interface';

/** Minimal response surface, so the adapter can be tested without a DOM lib. */
export interface HttpResponseLike {
  readonly ok: boolean;
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  text(): Promise<string>;
}

export interface HttpRequestInitLike {
  readonly method?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
  readonly signal?: AbortSignal;
}

export type FetchLike = (url: string, init?: HttpRequestInitLike) => Promise<HttpResponseLike>;

const DEFAULT_BASE_URL = 'https://api.openai.com/v1';

/** One aggregated attempt is retried after this delay when the provider is busy. */
const DEFAULT_RETRY_BASE_MS = 250;

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export class OpenAiCompatibleProvider implements AiProvider {
  readonly capabilities: ReadonlySet<AiCapability>;

  constructor(
    readonly key: string,
    private readonly fetchImpl: FetchLike = defaultFetch,
    capabilities: ReadonlySet<AiCapability> = new Set<AiCapability>([
      'chat',
      'embedding',
      'vision',
    ]),
  ) {
    this.capabilities = capabilities;
  }

  async chat(req: ChatRequest, cfg: AiProviderConfig): Promise<ChatResponse> {
    const body: JsonRecord = {
      model: cfg.model,
      messages: req.messages.map((message) => ({ role: message.role, content: message.content })),
      temperature: req.temperature ?? 0.2,
    };
    if (req.maxTokens !== undefined) body.max_tokens = req.maxTokens;
    if (req.jsonMode === true) body.response_format = { type: 'json_object' };

    return this.complete(body, cfg);
  }

  async vision(req: VisionRequest, cfg: AiProviderConfig): Promise<ChatResponse> {
    const imageUrl =
      'url' in req.image
        ? req.image.url
        : `data:${req.image.mimeType};base64,${req.image.base64}`;

    const body: JsonRecord = {
      model: cfg.model,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: req.prompt },
            { type: 'image_url', image_url: { url: imageUrl } },
          ],
        },
      ],
      temperature: req.temperature ?? 0.1,
    };
    if (req.maxTokens !== undefined) body.max_tokens = req.maxTokens;
    if (req.jsonMode === true) body.response_format = { type: 'json_object' };

    return this.complete(body, cfg);
  }

  async embed(
    input: readonly string[],
    cfg: AiProviderConfig,
  ): Promise<EmbeddingResponse> {
    const payload = await this.requestJson('/embeddings', { model: cfg.model, input }, cfg);
    const rawData: unknown = payload.data;
    if (!Array.isArray(rawData)) {
      throw new AiInvalidResponseError(this.key, 'embedding response has no data array');
    }
    const data: unknown[] = rawData;

    const vectors = data.map((item, index) => {
      if (!isRecord(item) || !Array.isArray(item.embedding)) {
        throw new AiInvalidResponseError(this.key, `embedding ${index} is malformed`);
      }
      return item.embedding.map((component) => {
        if (typeof component !== 'number' || !Number.isFinite(component)) {
          throw new AiInvalidResponseError(this.key, `embedding ${index} has a non-numeric component`);
        }
        return component;
      });
    });

    const usage = isRecord(payload.usage) ? payload.usage : {};

    return {
      vectors,
      // OpenAI reports `prompt_tokens` on embeddings responses; `total_tokens`
      // is the fallback for gateways that only emit the latter.
      promptTokens: readNumber(usage.prompt_tokens) || readNumber(usage.total_tokens),
      model: readString(payload.model) || cfg.model,
      provider: this.key,
    };
  }

  async healthCheck(cfg: AiProviderConfig): Promise<boolean> {
    try {
      const response = await this.send('/models', {
        method: 'GET',
        headers: this.headers(cfg),
      }, cfg);
      return response.ok;
    } catch {
      return false;
    }
  }

  private async complete(body: JsonRecord, cfg: AiProviderConfig): Promise<ChatResponse> {
    const payload = await this.requestJson('/chat/completions', body, cfg);
    const choices: unknown[] = Array.isArray(payload.choices) ? payload.choices : [];
    if (choices.length === 0) {
      throw new AiInvalidResponseError(this.key, 'chat response has no choices');
    }
    const first = choices[0];
    if (!isRecord(first) || !isRecord(first.message)) {
      throw new AiInvalidResponseError(this.key, 'chat response choice is malformed');
    }
    const usage = isRecord(payload.usage) ? payload.usage : {};

    return {
      content: readString(first.message.content),
      promptTokens: readNumber(usage.prompt_tokens),
      completionTokens: readNumber(usage.completion_tokens),
      model: readString(payload.model) || cfg.model,
      provider: this.key,
    };
  }

  private async requestJson(
    path: string,
    body: JsonRecord,
    cfg: AiProviderConfig,
  ): Promise<JsonRecord> {
    const response = await this.send(
      path,
      {
        method: 'POST',
        headers: { ...this.headers(cfg), 'content-type': 'application/json' },
        body: JSON.stringify(body),
      },
      cfg,
    );

    const parsed: unknown = await response.json().catch(() => {
      throw new AiInvalidResponseError(this.key, 'response body is not valid JSON');
    });
    if (!isRecord(parsed)) {
      throw new AiInvalidResponseError(this.key, 'response body is not a JSON object');
    }
    return parsed;
  }

  private headers(cfg: AiProviderConfig): Record<string, string> {
    return { authorization: `Bearer ${cfg.apiKey}` };
  }

  /**
   * Sends a request with bounded retries.
   *
   * Only 429 and 5xx are retried: a 4xx other than 429 is a request the provider
   * will reject identically forever, so retrying it just burns budget.
   */
  private async send(
    path: string,
    init: HttpRequestInitLike,
    cfg: AiProviderConfig,
  ): Promise<HttpResponseLike> {
    const attempts = Math.max(0, cfg.maxRetries) + 1;
    const url = `${trimTrailingSlash(cfg.baseUrl ?? DEFAULT_BASE_URL)}${path}`;

    let lastError: unknown;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
      try {
        const response = await this.fetchImpl(url, { ...init, signal: controller.signal });

        if (response.ok) return response;

        if (response.status === 429) {
          lastError = new AiRateLimitedError(this.key, retryAfterMs(response.headers.get('retry-after')));
        } else if (response.status >= 500) {
          lastError = new AiUnavailableError(this.key);
        } else {
          // A client error is configuration, not transient — fail immediately.
          throw new AiConfigurationError(
            `AI provider "${this.key}" rejected the request with HTTP ${response.status}.`,
          );
        }
      } catch (err) {
        if (err instanceof AiConfigurationError) throw err;
        lastError = err;
      } finally {
        clearTimeout(timer);
      }

      if (attempt < attempts - 1) {
        await delay(DEFAULT_RETRY_BASE_MS * 2 ** attempt);
      }
    }

    if (lastError instanceof AiRateLimitedError) throw lastError;
    if (lastError instanceof AiUnavailableError) throw lastError;
    throw new AiUnavailableError(this.key, lastError);
  }
}

function trimTrailingSlash(value: string): string {
  return value.endsWith('/') ? value.slice(0, -1) : value;
}

function retryAfterMs(header: string | null): number | undefined {
  if (header === null) return undefined;
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Wraps the platform fetch (Node 18+) in the adapter's minimal contract. */
const defaultFetch: FetchLike = (url, init) =>
  (globalThis.fetch as unknown as FetchLike)(url, init);
