import "server-only";
import type { NextRequest } from "next/server";

/**
 * Reads a JSON body of at most `maxBytes`. Returns "too_large" or "invalid" instead of throwing,
 * so route handlers can answer with a clear message.
 */
export async function readJsonBody(request: NextRequest, maxBytes: number): Promise<unknown | "too_large" | "invalid"> {
  if (Number(request.headers.get("content-length") ?? "0") > maxBytes) return "too_large";
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) return "too_large";
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return "invalid";
  }
}
