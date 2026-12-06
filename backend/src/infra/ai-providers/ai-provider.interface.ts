// Phase 5: AI provider contract.
//
// Every external AI provider is adapted to this one interface. The registry
// and the feature services depend only on this file, never on a vendor SDK, so
// adding a provider is a new adapter rather than a change to any call site.
//
// The design is documented in docs/13-runtime-configuration.md §4.1–4.2.

/** What a provider is able to do. The registry rejects a binding that asks for
 *  a capability the provider does not advertise. */
export type AiCapability = 'chat' | 'embedding' | 'vision' | 'ocr';

/** Per-call provider configuration, resolved at runtime from platform settings. */
export interface AiProviderConfig {
  /** Provider key, e.g. `openai`, `anthropic`, `custom`. */
  readonly key: string;
  readonly model: string;
  readonly apiKey: string;
  /** OpenAI-compatible endpoint; adapters fall back to their vendor default. */
  readonly baseUrl?: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly options?: Readonly<Record<string, unknown>>;
}

export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  readonly role: ChatRole;
  readonly content: string;
}

export interface ChatRequest {
  readonly messages: readonly ChatMessage[];
  readonly temperature?: number;
  readonly maxTokens?: number;
  /** Ask the provider for a JSON object response. */
  readonly jsonMode?: boolean;
}

export interface ChatResponse {
  readonly content: string;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly model: string;
  readonly provider: string;
}

/**
 * Embedding result.
 *
 * Token usage travels with the vectors because the registry meters every call
 * and an embedding call that reports zero tokens would be invisible in the
 * usage view. `model` is what the provider actually used — a gateway may map
 * the requested name — and is stored alongside the vector so a model change
 * invalidates the row.
 */
export interface EmbeddingResponse {
  readonly vectors: readonly (readonly number[])[];
  readonly promptTokens: number;
  readonly model: string;
  readonly provider: string;
}

/** Either inline bytes or a URL the provider can fetch itself. */
export type VisionImage =
  | { readonly base64: string; readonly mimeType: string }
  | { readonly url: string };

export interface VisionRequest {
  readonly image: VisionImage;
  readonly prompt: string;
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly jsonMode?: boolean;
}

export interface AiProvider {
  readonly key: string;
  readonly capabilities: ReadonlySet<AiCapability>;

  chat(req: ChatRequest, cfg: AiProviderConfig): Promise<ChatResponse>;

  /** Optional: providers that cannot embed simply omit this method. */
  embed?(input: readonly string[], cfg: AiProviderConfig): Promise<EmbeddingResponse>;

  /** Optional: providers that cannot see images simply omit this method. */
  vision?(req: VisionRequest, cfg: AiProviderConfig): Promise<ChatResponse>;

  /** Lightweight reachability probe. Must never throw. */
  healthCheck(cfg: AiProviderConfig): Promise<boolean>;
}
