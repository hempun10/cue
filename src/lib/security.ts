import type { NextRequest } from "next/server";

const OPENAI_KEY_PATTERN = /^sk-[A-Za-z0-9_-]{16,256}$/;
const MAX_RATE_BUCKETS = 2_000;

interface RateBucket {
  timestamps: number[];
}

const rateBuckets = new Map<string, RateBucket>();

export function isValidOpenAIKey(key: string): boolean {
  return OPENAI_KEY_PATTERN.test(key);
}

/**
 * Verifies same-origin for state-changing / compute-bearing POST requests
 * when a browser Origin header is present (blocks cross-site CSRF abuse).
 */
export function enforceSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Non-browser clients / same-origin curl without Origin header

  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!host) return false;

  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}

export function getClientIdentifier(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export function checkRateLimit(
  clientKey: string,
  maxRequests = 30,
  windowMs = 60_000
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;

  if (rateBuckets.size > MAX_RATE_BUCKETS) {
    for (const [key, bucket] of rateBuckets) {
      if (bucket.timestamps.every((ts) => ts <= cutoff)) {
        rateBuckets.delete(key);
      }
    }
  }

  const bucket = rateBuckets.get(clientKey) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(clientKey, bucket);
    return { allowed: false, retryAfterSec };
  }

  bucket.timestamps.push(now);
  rateBuckets.set(clientKey, bucket);
  return { allowed: true, retryAfterSec: 0 };
}

export type BoundedJsonResult =
  | { ok: true; data: unknown }
  | { ok: false; status: 400 | 413; error: string };

/**
 * Reads and parses a JSON request body with a strict byte ceiling to prevent
 * oversized payload memory exhaustion before JSON.parse executes.
 */
export async function readBoundedJson(
  req: NextRequest,
  maxBytes = 4 * 1024 * 1024
): Promise<BoundedJsonResult> {
  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { ok: false, status: 413, error: "Request payload exceeds size limit" };
  }

  if (!req.body) {
    return { ok: false, status: 400, error: "Missing request body" };
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        void reader.cancel().catch(() => {});
        return { ok: false, status: 413, error: "Request payload exceeds size limit" };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder().decode(combined);
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON body" };
  }
}
