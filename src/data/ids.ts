/** Deterministic-ish id helper. Default-project ids are literal strings; runtime
 * additions use a monotonic counter so behaviour stays deterministic per session. */

let counter = 0;

export function genId(prefix = "id"): string {
  counter += 1;
  return `${prefix}_${counter.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
