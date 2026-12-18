import { isIP } from "node:net";

/**
 * Client IP from a header the hosting platform sets, never from one a client can choose.
 *
 * - On Vercel (`VERCEL=1`), `x-real-ip` is used. Vercel documents it as identical to
 *   `x-forwarded-for`, which it overwrites to prevent IP spoofing.
 * - Elsewhere, set `TRUSTED_CLIENT_IP_HEADER` to the header your proxy controls.
 * - With no trusted header, the IP is treated as unknown: every such request shares one
 *   rate-limit bucket. That's stricter, never looser.
 *
 * Only the first comma-separated entry is read, and it must parse as an IPv4/IPv6 address.
 */
export function resolveClientIp(
  headers: Pick<Headers, "get">,
  env: Record<string, string | undefined>,
): string | null {
  const header = env.TRUSTED_CLIENT_IP_HEADER?.trim().toLowerCase() || (env.VERCEL === "1" ? "x-real-ip" : "");
  if (!header) return null;
  const value = headers.get(header)?.split(",")[0]?.trim() ?? "";
  return isIP(value) === 0 ? null : value;
}
