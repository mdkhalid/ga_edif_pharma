// Phase 5: internal AI cost estimation.
//
// The platform budget is configured in USD (`AI_MONTHLY_BUDGET_USD`) while the
// registry meters in paisa (the unit stored on invoices), so the conversion
// lives in exactly one place. Rates are blended input/output approximations for
// the default model; they are an in-process guard-rail, not billing. Real spend
// remains the provider's invoice.

/**
 * Approximate conversion used for the internal budget guard-rail.
 *
 * Deliberately a constant rather than a live FX lookup: the value only decides
 * when to pause AI to protect the business, and a fluctuating rate must not be
 * able to make that decision flap mid-request.
 */
export const USD_TO_PAISA = 8_300;

/**
 * Blended USD per token, keyed by model-name prefix.
 *
 * Prefix matching keeps dated snapshots (`gpt-4o-mini-2024-07-18`) working
 * without a table entry per release.
 */
const BLENDED_USD_PER_TOKEN: ReadonlyArray<readonly [prefix: string, usdPerToken: number]> = [
  ['gpt-4o-mini', 0.45 / 1_000_000],
  ['gpt-4o', 3.0 / 1_000_000],
  ['gpt-4.1-mini', 0.8 / 1_000_000],
  ['gpt-4.1', 4.0 / 1_000_000],
  ['o4-mini', 1.6 / 1_000_000],
  ['text-embedding-3-small', 0.02 / 1_000_000],
  ['text-embedding-3-large', 0.13 / 1_000_000],
  ['claude-3-5-haiku', 1.0 / 1_000_000],
  ['claude-3-5-sonnet', 6.0 / 1_000_000],
  ['gemini-1.5-flash', 0.3 / 1_000_000],
  ['gemini-1.5-pro', 3.5 / 1_000_000],
];

/** Fallback blended rate when the model is not in the table. */
const DEFAULT_USD_PER_TOKEN = 1.0 / 1_000_000;

/**
 * Estimated cost of a single token, in paisa.
 *
 * Returns a fractional value on purpose: at realistic rates a token costs a
 * small fraction of a paisa, and rounding each call to an integer would meter
 * every AI call as free.
 */
export function estimateCostPerTokenPaisa(model: string): number {
  const normalised = model.trim().toLowerCase();
  const match = BLENDED_USD_PER_TOKEN.find(([prefix]) =>
    normalised === prefix || normalised.startsWith(`${prefix}-`) || normalised.startsWith(prefix),
  );
  const usdPerToken = match?.[1] ?? DEFAULT_USD_PER_TOKEN;
  return usdPerToken * USD_TO_PAISA;
}

/** Convert the configured monthly USD budget into the registry's paisa unit. */
export function monthlyBudgetToPaisa(usd: number): number {
  return usd * USD_TO_PAISA;
}
