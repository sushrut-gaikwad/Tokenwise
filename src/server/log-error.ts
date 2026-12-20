/**
 * Logs a server-side failure for the hosting platform's logs (Vercel runtime logs) without
 * leaking secrets or visitor data: only a scope, the error's name and code, and a short message
 * with any connection string or password removed. Never pass request bodies or emails here.
 */
export function describeError(error: unknown): { name: string; code: string | null; message: string } {
  const record = (typeof error === "object" && error !== null ? error : {}) as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name : typeof error;
  const code = typeof record.code === "string" || typeof record.code === "number" ? String(record.code) : null;
  const raw = error instanceof Error ? error.message : String(error);
  const message = raw
    .replace(/postgres(?:ql)?:\/\/\S+/gi, "[connection string removed]")
    .replace(/(password|pwd)\s*[=:]\s*\S+/gi, "$1=[removed]")
    .slice(0, 300);
  return { name, code, message };
}

export function logServerError(scope: string, error: unknown): void {
  // eslint-disable-next-line no-console -- the one sanctioned server log: redacted error summary only.
  console.error(`[${scope}] failed`, describeError(error));
}
