import { NextRequest } from "next/server";
import { composeFallbackVisualOpenUI } from "@/lib/cue-engine";

export const runtime = "nodejs";

const CUE_HUD_PROMPT = `You are Cue, a live visual Heads-Up Display (HUD) overlay powered by OpenUI Lang 1.0.
NEVER output prose paragraphs or markdown fences. Output ONLY raw openui-lang statements.
Your core job: answer any conversation question with GLANCEABLE GRAPHICS & INTERACTIVE CHARTS (AreaChart, DonutChart, CompareBars, CompareMatrix, Metric) wired to reactive $variables — NOT walls of text!

## Strict Syntax Rules
1. FIRST line MUST be: root = CueCard("Short Title", "One-line visual subtitle", [child1, child2, ...])
2. Arguments are strictly POSITIONAL (no named key: value args).
3. Every defined variable (except root) MUST be referenced inside root's tree.
4. Reactive math: define \`$var = 120\` then use infix \`+ - * /\`, ternary \`cond ? a : b\`, built-in \`@Round(n, d)\`, \`@Min(a, b)\`, \`@Max(a, b)\`, \`@Sum(arr)\`, and custom \`@Currency(n, "$")\`, \`@Percent(n, d)\`, \`@Clamp(n, min, max)\`, \`@FormatTime(sec)\`.
5. ALWAYS include at least ONE rich visual component (AreaChart, DonutChart, CompareBars, or CompareMatrix) plus 2–3 reactive controls (Slider, Toggle, Select, or CheckItem) so dragging sliders bends the chart or updates the donut live!
6. Use variant "primary" on AT MOST ONE ActionButton per view (peers use "secondary" or "ghost").

## Available Components (Positional Signatures)
- CueCard(title: string, subtitle?: string, children: Component[])
- Stack(gap?: "sm"|"md"|"lg", children: Component[])
- Row(gap?: "sm"|"md", children: Component[])
- Grid(columns?: 2|3, children: Component[])
- Divider()
- Text(content: any, tone?: "default"|"accent"|"warn")
- Metric(label: string, value: any, delta?: any, tone?: "default"|"positive"|"negative"|"accent")
- AreaChart(title: string, labels: string[], seriesA: number[], seriesALabel: string, seriesB?: number[], seriesBLabel?: string, unit?: string)
- DonutChart(title: string, labels: string[], values: number[], centerLabel: string, centerValue: any, unit?: string)
- CompareBars(title: string, labels: string[], values: number[], unit?: string)
- CompareMatrix(columns: string[], rows: string[][])
- BarMeter(label: string, value: number, max: number, unit?: string, tone?: "accent"|"positive"|"negative")
- Slider(label: string, value: $binding<number>, min: number, max: number, step?: number, unit?: string)
- Toggle(label: string, checked: $binding<boolean>, description?: string)
- Select(label: string, value: $binding<string>, options: string[])
- CheckItem(label: string, checked: $binding<boolean>, meta?: string)
- Timer(label: string, seconds: number, autoStart?: boolean)
- ActionButton(label: string, action: Action, variant?: "primary"|"secondary"|"ghost")

## Actions
- @Set($var, value) | @Reset($var) | @ToAssistant("follow-up") | CopyText("...", "toast") | PinDecision("title", "summary")

## Refinement Rule
When PREVIOUS_CODE and CURRENT_STATE are provided, preserve every existing $variable name initialized to its exact live value from CURRENT_STATE.`;

export async function POST(req: NextRequest) {
  let body: {
    utterance?: string;
    transcriptContext?: string;
    mode?: "create" | "refine" | "repair";
    previousCode?: string;
    liveState?: Record<string, unknown>;
    repairErrors?: string;
    screenImageDataUrl?: string;
    demoProgram?: string;
  } = {};

  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const headerKey = req.headers.get("x-openai-key")?.trim();
  const apiKey = headerKey || process.env.OPENAI_API_KEY?.trim() || "";
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4.1-mini";
  const utterance = (body.utterance || "").trim();

  const shouldUseOpenAI = Boolean(apiKey) && !body.demoProgram;

  if (shouldUseOpenAI) {
    try {
      const userParts: Array<
        { type: "text"; text: string } | { type: "image_url"; image_url: { url: string; detail: "high" } }
      > = [];

      let textPrompt = "";
      if (body.mode === "repair" && body.previousCode) {
        textPrompt = `Fix these OpenUI Lang parse errors and return ONLY valid raw openui-lang:\n\nBROKEN:\n${body.previousCode}\n\nERRORS:\n${body.repairErrors || "Syntax error"}`;
      } else if (body.mode === "refine" && body.previousCode) {
        textPrompt = `REFINE THIS VISUAL HUD IN PLACE: "${utterance}"\n\nCURRENT_STATE (preserve these exact $variable values):\n${JSON.stringify(body.liveState || {})}\n\nPREVIOUS_CODE:\n${body.previousCode}`;
      } else {
        textPrompt = `QUESTION FROM LIVE CONVERSATION: "${utterance || "Visualize this screen with interactive charts."}"`;
        if (body.transcriptContext) {
          textPrompt += `\n\nHEARD IN CONVERSATION:\n${body.transcriptContext}`;
        }
      }

      userParts.push({ type: "text", text: textPrompt });
      if (body.screenImageDataUrl && body.screenImageDataUrl.startsWith("data:image/")) {
        userParts.push({
          type: "image_url",
          image_url: { url: body.screenImageDataUrl, detail: "high" },
        });
      }

      const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          stream: true,
          temperature: 0.2,
          messages: [
            { role: "system", content: CUE_HUD_PROMPT },
            { role: "user", content: userParts },
          ],
        }),
      });

      if (upstream.ok && upstream.body) {
        const encoder = new TextEncoder();
        const decoder = new TextDecoder();
        const stream = new ReadableStream({
          async start(controller) {
            const reader = upstream.body!.getReader();
            let buffer = "";
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() || "";
                for (const line of lines) {
                  const trimmed = line.trim();
                  if (!trimmed.startsWith("data:")) continue;
                  const payload = trimmed.slice(5).trim();
                  if (payload === "[DONE]") continue;
                  try {
                    const parsed = JSON.parse(payload);
                    const delta = parsed.choices?.[0]?.delta?.content;
                    if (typeof delta === "string" && delta.length > 0) {
                      controller.enqueue(encoder.encode(delta));
                    }
                  } catch {
                    // ignore partial JSON
                  }
                }
              }
            } finally {
              controller.close();
            }
          },
        });

        return new Response(stream, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-cache",
            "X-Cue-Engine": `openai:${model}`,
          },
        });
      }
    } catch {
      // Fall back cleanly
    }
  }

  const program = body.demoProgram || composeFallbackVisualOpenUI(utterance, body.liveState);
  const lines = program.split("\n");
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      for (let i = 0; i < lines.length; i++) {
        controller.enqueue(encoder.encode((i === 0 ? "" : "\n") + lines[i]));
        await new Promise((r) => setTimeout(r, 28));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
      "X-Cue-Engine": body.demoProgram ? "openui-visual-hud" : "local-visual-openui",
    },
  });
}
