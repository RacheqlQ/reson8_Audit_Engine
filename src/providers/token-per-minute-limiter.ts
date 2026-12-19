export type TokenLimiterSleep = (ms: number, signal?: AbortSignal) => Promise<void>;

export interface TokenReservation {
  at: number;
  tokens: number;
}

/** Process-shared rolling-window limiter used by all Groq section requests in one worker process. */
export class SharedTokenPerMinuteLimiter {
  private reservations: TokenReservation[] = [];

  constructor(
    private readonly tokenBudget: number,
    private readonly windowMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {
    if (!Number.isFinite(tokenBudget) || tokenBudget < 1) throw new Error("Token-per-minute budget must be positive");
    if (!Number.isFinite(windowMs) || windowMs < 1) throw new Error("Token-per-minute window must be positive");
  }

  async acquire(tokens: number, sleep: TokenLimiterSleep, signal?: AbortSignal): Promise<TokenReservation> {
    const cost = Math.ceil(tokens);
    if (!Number.isFinite(cost) || cost < 1 || cost > this.tokenBudget) {
      throw new Error("TOKEN_BUDGET_EXCEEDED: request exceeds the shared token-per-minute budget");
    }
    while (true) {
      signal?.throwIfAborted();
      const now = this.now();
      this.reservations = this.reservations.filter((entry) => now - entry.at < this.windowMs);
      const used = this.reservations.reduce((sum, entry) => sum + entry.tokens, 0);
      if (used + cost <= this.tokenBudget) {
        const reservation = { at: now, tokens: cost };
        this.reservations.push(reservation);
        return reservation;
      }
      const oldest = this.reservations[0];
      const waitMs = Math.max(1, this.windowMs - (now - oldest.at));
      await sleep(waitMs, signal);
    }
  }

  /**
   * Release a reservation only when the provider explicitly rejects a request
   * before processing it (for example, an HTTP 429 rate-limit response).
   * Do not use for network errors or 5xx responses: the provider may have
   * processed those requests, so retaining the reservation is conservative.
   */
  release(reservation: TokenReservation): void {
    const index = this.reservations.indexOf(reservation);
    if (index >= 0) this.reservations.splice(index, 1);
  }

  /**
   * Reconcile an admitted reservation with provider-reported token usage.
   * Never under-reserve: if actual usage exceeds the estimate, retain the
   * larger actual amount so later requests remain protected by the TPM cap.
   */
  settle(reservation: TokenReservation, actualTokens: number): void {
    if (!this.reservations.includes(reservation)) return;
    if (!Number.isFinite(actualTokens) || actualTokens < 0) return;
    reservation.tokens = Math.ceil(actualTokens);
  }

  reset(): void {
    this.reservations = [];
  }
}


/**
 * The byte-based request preflight intentionally over-reserves provider tokens.
 * Once a provider reports actual usage, use a guarded per-process projection for
 * subsequent rolling-window reservations. Request-size enforcement remains on
 * the conservative estimator; this calibration affects pacing only.
 */
export class ProviderTokenUsageCalibrator {
  private promptRatio = 1;
  private completionRatio = 1;

  constructor(
    private readonly promptFloor = 0.6,
    private readonly completionFloor = 0.65,
    private readonly safetyMargin = 1.05,
  ) {}

  estimateReservation(estimatedPromptTokens: number, completionBudget: number): number {
    if (!Number.isFinite(estimatedPromptTokens) || estimatedPromptTokens < 1
        || !Number.isFinite(completionBudget) || completionBudget < 1) {
      throw new Error("Provider token reservation inputs must be positive");
    }
    const prompt = Math.max(this.promptFloor, Math.min(1, this.promptRatio * this.safetyMargin));
    const completion = Math.max(this.completionFloor, Math.min(1, this.completionRatio * this.safetyMargin));
    return Math.ceil(estimatedPromptTokens * prompt + completionBudget * completion);
  }

  observe(
    estimatedPromptTokens: number,
    completionBudget: number,
    actualPromptTokens: number,
    actualCompletionTokens: number,
  ): void {
    if (![estimatedPromptTokens, completionBudget, actualPromptTokens, actualCompletionTokens].every(Number.isFinite)
        || estimatedPromptTokens < 1 || completionBudget < 1
        || actualPromptTokens < 0 || actualCompletionTokens < 0) return;
    this.promptRatio = Math.max(0, Math.min(1, actualPromptTokens / estimatedPromptTokens));
    this.completionRatio = Math.max(0, Math.min(1, actualCompletionTokens / completionBudget));
  }

  reset(): void {
    this.promptRatio = 1;
    this.completionRatio = 1;
  }
}

/** Client-side 4xx responses (except request timeout) reject generation before token processing. */
export function providerResponseRejectedBeforeGeneration(status: number): boolean {
  return Number.isInteger(status) && status >= 400 && status < 500 && status !== 408;
}

export const GROQ_TPM_HARD_CAP = 8_000;

/** Lower operator overrides are allowed; environment settings can never raise Groq above its confirmed 8,000-token rolling TPM cap. */
export function resolveGroqTokenBudget(rawValue: string | undefined): number {
  const configuredBudget = Number(rawValue ?? GROQ_TPM_HARD_CAP);
  if (!Number.isFinite(configuredBudget) || configuredBudget < 256) return GROQ_TPM_HARD_CAP;
  return Math.min(Math.floor(configuredBudget), GROQ_TPM_HARD_CAP);
}

// Resolve once so request preflight and rolling-window reservations enforce
// exactly the same effective budget, including any deliberately lower override.
export const GROQ_TPM_EFFECTIVE_BUDGET = resolveGroqTokenBudget(process.env.GROQ_TPM_BUDGET);

export const sharedGroqTokenLimiter = new SharedTokenPerMinuteLimiter(
  GROQ_TPM_EFFECTIVE_BUDGET,
);


export const GEMINI_TPM_HARD_CAP = 8_000;

/** Gemini has an independent rolling TPM allowance; lower operator overrides remain supported. */
export function resolveGeminiTokenBudget(rawValue: string | undefined): number {
  const configuredBudget = Number(rawValue ?? GEMINI_TPM_HARD_CAP);
  if (!Number.isFinite(configuredBudget) || configuredBudget < 256) return GEMINI_TPM_HARD_CAP;
  return Math.min(Math.floor(configuredBudget), GEMINI_TPM_HARD_CAP);
}

export const GEMINI_TPM_EFFECTIVE_BUDGET = resolveGeminiTokenBudget(process.env.GEMINI_TPM_BUDGET);

export const sharedGeminiTokenLimiter = new SharedTokenPerMinuteLimiter(
  GEMINI_TPM_EFFECTIVE_BUDGET,
);
