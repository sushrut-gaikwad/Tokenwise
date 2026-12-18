import { describe, expect, it } from "vitest";
import { inputTokenUpperBound, PROMPT_OVERHEAD_TOKENS } from "./intake/cost-bound";
import { resolveClientIp } from "./client-ip";

const headers = (values: Record<string, string>) => new Headers(values);

describe("resolveClientIp", () => {
  it("uses x-real-ip on Vercel and ignores client-chosen headers", () => {
    const h = headers({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "6.6.6.6", "x-client-ip": "7.7.7.7" });
    expect(resolveClientIp(h, { VERCEL: "1" })).toBe("203.0.113.7");
  });

  it("uses a configured trusted header elsewhere, first entry only", () => {
    const h = headers({ "x-forwarded-for": "198.51.100.4, 10.0.0.1" });
    expect(resolveClientIp(h, { TRUSTED_CLIENT_IP_HEADER: "X-Forwarded-For" })).toBe("198.51.100.4");
  });

  it("treats the IP as unknown without a trusted header (one shared, stricter bucket)", () => {
    expect(resolveClientIp(headers({ "x-forwarded-for": "198.51.100.4" }), {})).toBeNull();
  });

  it("rejects values that aren't IP addresses", () => {
    expect(resolveClientIp(headers({ "x-real-ip": "not-an-ip" }), { VERCEL: "1" })).toBeNull();
    expect(resolveClientIp(headers({ "x-real-ip": "2001:db8::1" }), { VERCEL: "1" })).toBe("2001:db8::1");
  });
});

describe("inputTokenUpperBound", () => {
  it("counts UTF-8 bytes, so non-ASCII text can't slip under the bound", () => {
    // "é" is 2 bytes, "🙂" is 4 bytes in UTF-8.
    expect(inputTokenUpperBound(["abc"])).toBe(3 + PROMPT_OVERHEAD_TOKENS);
    expect(inputTokenUpperBound(["é", "🙂"])).toBe(6 + PROMPT_OVERHEAD_TOKENS);
  });
});
