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
   * Reconcile an admitted reservation with provider-reported token usage.
   * Never under-reserve: if actual usage exceeds the estimate, retain the
   * larger actual amount so later requests remain protected by the TPM cap.
   */
  settle(reservation: TokenReservation, actualTokens: number): void {
    if (!this.reservations.includes(reservation)) return;
    if (!Number.isFinite(actualTokens) || actualTokens < 0) return;
    reservation.tokens = Math.ceil(actualTokens);
  }

  /** Remove a reservation when the provider explicitly rejects a request before generation. */
  release(reservation: TokenReservation): void {
    const index = this.reservations.indexOf(reservation);
    if (index >= 0) this.reservations.splice(index, 1);
  }

  reset(): void {
    this.reservations = [];
  }
}

/** Provider-side request rejections do not consume generated-token allowance. */
export function shouldReleaseRejectedRequestReservation(status: number): boolean {
  return (status >= 400 && status < 500) || status === 503;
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
