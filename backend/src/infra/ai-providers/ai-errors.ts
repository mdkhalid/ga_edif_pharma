// Phase 5: AI failure taxonomy.
//
// These errors are deliberately independent of Nest/HTTP: the provider layer
// has no opinion about status codes. Feature services translate them into
// `DependencyUnavailableError` (or take a deterministic fallback), which is how
// "AI exhaustion degrades gracefully" is enforced.

export type AiErrorCode =
  | 'AI_DISABLED'
  | 'AI_CONFIGURATION_ERROR'
  | 'AI_FEATURE_DISABLED'
  | 'AI_BUDGET_EXCEEDED'
  | 'AI_UNAVAILABLE'
  | 'AI_RATE_LIMITED'
  | 'AI_INVALID_RESPONSE';

export class AiError extends Error {
  constructor(
    message: string,
    readonly code: AiErrorCode,
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
    Error.captureStackTrace?.(this, new.target);
  }
}

/** AI is switched off for the platform, or the selected provider is disabled. */
export class AiDisabledError extends AiError {
  constructor(provider?: string) {
    super(
      provider === undefined
        ? 'AI is disabled.'
        : `AI provider "${provider}" is disabled.`,
      'AI_DISABLED',
    );
  }
}

/** The platform is misconfigured (unknown provider, missing key, no capability). */
export class AiConfigurationError extends AiError {
  constructor(message: string, cause?: unknown) {
    super(message, 'AI_CONFIGURATION_ERROR', cause);
  }
}

/** A specific AI feature has not been turned on. */
export class AiFeatureDisabledError extends AiError {
  constructor(feature: string) {
    super(`AI feature "${feature}" is disabled.`, 'AI_FEATURE_DISABLED');
  }
}

/** The monthly budget would be exceeded before this call could run. */
export class AiBudgetExceededError extends AiError {
  constructor(
    readonly spent: number,
    readonly cap: number,
  ) {
    super(
      `AI budget exhausted: ${spent} of ${cap} paisa spent this month. ` +
        'Core flows continue without AI.',
      'AI_BUDGET_EXCEEDED',
    );
  }
}

/** The provider could not be reached, timed out, or returned a server error. */
export class AiUnavailableError extends AiError {
  constructor(provider: string, cause?: unknown) {
    super(`AI provider "${provider}" is unavailable.`, 'AI_UNAVAILABLE', cause);
  }
}

/** The provider asked us to slow down (HTTP 429). */
export class AiRateLimitedError extends AiError {
  constructor(
    provider: string,
    readonly retryAfterMs?: number,
  ) {
    super(`AI provider "${provider}" rate-limited the request.`, 'AI_RATE_LIMITED');
  }
}

/** The provider returned content that does not match the expected contract. */
export class AiInvalidResponseError extends AiError {
  constructor(provider: string, detail: string) {
    super(`AI provider "${provider}" returned an invalid response: ${detail}`, 'AI_INVALID_RESPONSE');
  }
}

/**
 * True for failures a caller may safely degrade from.
 *
 * A programming/configuration error is included on purpose: an operator who
 * mistypes a provider key must not stop a pharmacist from dispensing.
 */
export function isDegradableAiError(err: unknown): err is AiError {
  return err instanceof AiError;
}
