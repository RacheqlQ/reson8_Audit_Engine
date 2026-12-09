/**
 * The embedded worker polls quickly enough that an accepted audit does not
 * sit idle for the previous 15-second interval before processing begins.
 * Keep this modest to avoid turning an idle Render instance into a tight loop.
 */
export const AUDIT_QUEUE_POLL_INTERVAL_MS = 2_000;
