/**
 * Keep the embedded Render worker on the established 15-second poll cadence.
 * The interval balances queue responsiveness with idle-instance efficiency.
 */
export const AUDIT_QUEUE_POLL_INTERVAL_MS = 15_000;
