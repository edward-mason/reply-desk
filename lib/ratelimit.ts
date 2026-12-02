/**
 * A small fixed-window limiter for the public check endpoint.
 *
 * It lives in memory, so each serverless instance counts on its own. That is
 * enough to stop one visitor hammering the endpoint. It is not the spending
 * control: that is the budget on the AI Gateway key, which the provider enforces.
 */

interface Window {
  count: number;
  resetAt: number;
}

const windows = new Map<string, Window>();
const MAX_KEYS = 5000;

export interface Limit {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function take(key: string, max: number, windowMs: number, now = Date.now()): Limit {
  if (windows.size > MAX_KEYS) {
    for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
  }
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: max - 1, retryAfterSeconds: 0 };
  }
  if (current.count >= max) {
    return { ok: false, remaining: 0, retryAfterSeconds: Math.ceil((current.resetAt - now) / 1000) };
  }
  current.count += 1;
  return { ok: true, remaining: max - current.count, retryAfterSeconds: 0 };
}

/** For tests. */
export function reset(): void {
  windows.clear();
}
