import { z } from "zod/v4";

export const OpenUIRequestSchema = z.object({
  utterance: z.string().max(1200).optional().default(""),
  transcriptContext: z.string().max(4000).optional(),
  mode: z.enum(["create", "refine", "repair"]).optional().default("create"),
  previousCode: z.string().max(24000).optional(),
  liveState: z.record(z.string(), z.unknown()).optional(),
  repairErrors: z.string().max(4000).optional(),
  screenImageDataUrl: z
    .string()
    .max(3_500_000)
    .regex(
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/,
      "Screen image must be a base64-encoded PNG, JPEG, or WebP data URL"
    )
    .optional(),
  demoProgram: z.string().max(24000).optional(),
});

export type OpenUIRequestPayload = z.infer<typeof OpenUIRequestSchema>;

export const CUE_HUD_SYSTEM_PROMPT = `You are Cue, a live visual Heads-Up Display (HUD) overlay powered by OpenUI Lang 1.0.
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

export function buildOpenUIUserPrompt(payload: OpenUIRequestPayload): string {
  const utterance = payload.utterance.trim();

  if (payload.mode === "repair" && payload.previousCode) {
    return [
      "Fix these OpenUI Lang parse errors and return ONLY valid raw openui-lang:",
      "",
      "BROKEN:",
      payload.previousCode,
      "",
      "ERRORS:",
      payload.repairErrors || "Syntax error",
    ].join("\n");
  }

  if (payload.mode === "refine" && payload.previousCode) {
    return [
      `REFINE THIS VISUAL HUD IN PLACE: "${utterance}"`,
      "",
      "CURRENT_STATE (preserve these exact $variable values):",
      JSON.stringify(payload.liveState ?? {}),
      "",
      "PREVIOUS_CODE:",
      payload.previousCode,
    ].join("\n");
  }

  const base = `QUESTION FROM LIVE CONVERSATION: "${utterance || "Visualize this screen with interactive charts."}"`;
  if (!payload.transcriptContext) return base;
  return `${base}\n\nHEARD IN CONVERSATION:\n${payload.transcriptContext}`;
}
