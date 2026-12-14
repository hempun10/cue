import { NextRequest } from "next/server";
import { composeFallbackVisualOpenUI } from "@/lib/cue-engine";
import {
  buildOpenUIUserPrompt,
  CUE_HUD_SYSTEM_PROMPT,
  OpenUIRequestSchema,
} from "@/lib/openui/prompt";
import {
  checkRateLimit,
  enforceSameOrigin,
  getClientIdentifier,
  isValidOpenAIKey,
  readBoundedJson,
} from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UPSTREAM_TIMEOUT_MS = 45_000;
const MAX_REQUEST_BYTES = 4 * 1024 * 1024;

const STREAM_SECURITY_HEADERS = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "no-store, no-transform",
  "X-Content-Type-Options": "nosniff",
} as const;

function createFallbackStream(program: string, signal: AbortSignal): ReadableStream<Uint8Array> {
  const lines = program.split("\n");
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (let i = 0; i < lines.length; i++) {
          if (signal.aborted) break;
          controller.enqueue(encoder.encode((i === 0 ? "" : "\n") + lines[i]));
          await new Promise((resolve) => setTimeout(resolve, 26));
        }
      } finally {
        try {
          controller.close();
        } catch {
          // Stream already closed or aborted by client.
        }
      }
    },
  });
}

function createOpenAISSEStream(
  upstreamBody: ReadableStream<Uint8Array>,
  signal: AbortSignal
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstreamBody.getReader();
      let buffer = "";

      const onAbort = () => {
        void reader.cancel().catch(() => {});
      };
      signal.addEventListener("abort", onAbort, { once: true });

      try {
        while (!signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === "[DONE]") continue;

            try {
              const parsed = JSON.parse(payload) as {
                choices?: Array<{ delta?: { content?: string } }>;
              };
              const delta = parsed.choices?.[0]?.delta?.content;
              if (typeof delta === "string" && delta.length > 0) {
                controller.enqueue(encoder.encode(delta));
              }
            } catch {
              // Ignore partial SSE JSON fragments.
            }
          }
        }
      } finally {
        signal.removeEventListener("abort", onAbort);
        reader.releaseLock();
        try {
          controller.close();
        } catch {
          // Stream already closed.
        }
      }
    },
  });
}

export async function POST(req: NextRequest) {
  if (!enforceSameOrigin(req)) {
    return Response.json({ error: "Cross-origin requests are not allowed" }, { status: 403 });
  }

  const rate = checkRateLimit(getClientIdentifier(req), 30, 60_000);
  if (!rate.allowed) {
    return Response.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const bodyResult = await readBoundedJson(req, MAX_REQUEST_BYTES);
  if (!bodyResult.ok) {
    return Response.json({ error: bodyResult.error }, { status: bodyResult.status });
  }

  const parsed = OpenUIRequestSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return Response.json({ error: "Invalid OpenUI request payload" }, { status: 422 });
  }

  const payload = parsed.data;
  const headerKey = req.headers.get("x-openai-key")?.trim() || "";
  if (headerKey && !isValidOpenAIKey(headerKey)) {
    return Response.json({ error: "Invalid OpenAI API key format" }, { status: 400 });
  }

  const envKey = process.env.OPENAI_API_KEY?.trim() || "";
  const apiKey = headerKey || envKey;
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4.1-mini";
  const shouldUseOpenAI = Boolean(apiKey) && !payload.demoProgram;

  let fallbackReason: string | null = null;

  if (shouldUseOpenAI) {
    try {
      const userParts: Array<
        { type: "text"; text: string } | { type: "image_url"; image_url: { url: string; detail: "high" } }
      > = [{ type: "text", text: buildOpenUIUserPrompt(payload) }];

      if (payload.screenImageDataUrl) {
        userParts.push({
          type: "image_url",
          image_url: { url: payload.screenImageDataUrl, detail: "high" },
        });
      }

      const upstreamSignal = AbortSignal.any([
        req.signal,
        AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      ]);

      const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        signal: upstreamSignal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          stream: true,
          temperature: 0.2,
          messages: [
            { role: "system", content: CUE_HUD_SYSTEM_PROMPT },
            { role: "user", content: userParts },
          ],
        }),
      });

      if (upstream.ok && upstream.body) {
        return new Response(createOpenAISSEStream(upstream.body, upstreamSignal), {
          headers: {
            ...STREAM_SECURITY_HEADERS,
            "X-Cue-Engine": `openai:${model}`,
          },
        });
      }

      fallbackReason = `upstream-${upstream.status}`;
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        return new Response(null, { status: 499 });
      }
      fallbackReason = "upstream-unavailable";
    }
  }

  const program =
    payload.demoProgram || composeFallbackVisualOpenUI(payload.utterance.trim(), payload.liveState);

  const headers: Record<string, string> = {
    ...STREAM_SECURITY_HEADERS,
    "X-Cue-Engine": payload.demoProgram ? "openui-visual-hud" : "local-visual-openui",
  };
  if (fallbackReason) {
    headers["X-Cue-Fallback-Reason"] = fallbackReason;
  }

  return new Response(createFallbackStream(program, req.signal), { headers });
}
