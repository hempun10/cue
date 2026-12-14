# Cue

A floating overlay that listens to your meeting and surfaces clickable question pills as the topic shifts. Tap one to get live OpenUI charts and sliders you can drag mid-call instead of reading paragraphs of chat.


![Cue Dev Progress 10-Day Delivery Simulator](docs/cue-dev-simulator.png)

## Why Cue

When someone on a live call asks *"Can we ship this in 10 days if we add an engineer?"* or *"How do we close the $90k gap this month?"*, pasting context into a chatbot gives you four paragraphs of text nobody has time to read while everyone waits.

Cue stays collapsed as a small bar at the top of your screen, listens to the call, and updates three quick-question pills as the conversation moves. Clicking a pill expands a frosted panel running real **OpenUI Lang 1.0** (`@openuidev/react-lang`) with reactive `$variables` bound to interactive SVG charts, sliders, toggles, and checklists.

![Cue Sales Weekly Report Live Lever Model](docs/cue-sales-report.png)

## How It Uses OpenUI Lang

Every view in Cue is parsed and rendered at runtime from OpenUI Lang programs rather than hardcoded dashboard screens:

- **Reactive `$variables` & infix math:** Dragging a slider (`$devs`, `$demosWk`, `$adSpend`) or flipping a scope toggle (`$cutBatch`) recomputes KPI metrics and bends SVG curves at 60fps in the browser.
- **Graphical component library ([src/lib/openui/](src/lib/openui/)):** `AreaChart` (dual cubic spline + hover crosshair), `DonutChart`, `CompareBars`, `CompareMatrix`, `BarMeter`, `Metric`, `Slider`, `Toggle`, `Select`, `CheckItem`, `Timer`, and `ActionButton`.
- **Custom `@Functions` & Actions:** `@Currency`, `@Percent`, `@Clamp`, and `@FormatTime` alongside built-in OpenUI math (`@Round`, `@Sum`, `@Min`, `@Max`), plus `CopyText` and `PinDecision`.
- **Live Inspector (`</>`):** Click the `</>` button in the floating bar to inspect the streamed OpenUI Lang source, live `$variable` bindings, and parse status (`0 parse errors`).
- **State preservation on follow-ups:** Asking a follow-up question keeps your live dragged `$variables` intact instead of resetting the panel.

## Included Live Meeting Scenarios (Zero API Key Needed)

Works out of the box with no API key using three realistic meeting tracks and a **Play Beats** button that demonstrates progressive pill updates:

1. **Dev Progress Update** — 10-day Export PDF delivery simulator (Brooks' Law team-size slider + scope toggles), team size vs. speed curve, and a v1 scope/rework trimmer.
2. **Sales Weekly Report** — Path to $300k monthly quota lever curve, channel mix donut + sales-cycle bars, and late-stage deal tracker.
3. **Growth & Ad Spend Sync** — CAC payback crossover curve when scaling ad spend, Google vs. LinkedIn ROI matrix, and weekly funnel levers.

## Two Ways to Float Over Your Call

1. **Chrome Document Picture-in-Picture:** Click the PiP icon in the Cue header bar to pop Cue out into an always-on-top browser window over Zoom, Meet, or Slack Huddles.
2. **Native macOS Floating App (`Cue.app`, ~170 KB):** A lightweight Swift `NSPanel` wrapper ([macos/CueApp.swift](macos/CueApp.swift)) that floats above full-screen apps and Spaces without stealing focus, includes a menu bar switcher, on-device `SFSpeechRecognizer` mic bridge, and `ScreenCaptureKit` screen glance (excluding Cue itself).

## Run Locally

Requires Node.js 20+ and `pnpm`.

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3015](http://localhost:3015).

### Optional: Live OpenAI Streaming (BYOK or `.env.local`)

To generate custom OpenUI charts for arbitrary spoken/typed questions or screen captures using `gpt-4.1-mini`:

```bash
cp .env.example .env.local
# Set OPENAI_API_KEY=sk-...
```

You can also click the key icon in the Cue header bar to supply your OpenAI key directly in the browser (stored only in your browser session).

### Build Native macOS Floating HUD (`Cue.app`)

Requires macOS with Xcode Command Line Tools (`swiftc`).

```bash
./macos/build-cue-app.sh
open ./macos/build/Cue.app
```

Make sure `pnpm dev` is running on `http://localhost:3015` (or point the menu bar URL switcher at your deployed URL).

## Project Structure

```text
src/
  app/
    api/openui/route.ts       # Zod-validated Next.js 15 streaming route + abort propagation
    globals.css               # OKLCH semantic tokens & dark HUD styling
    page.tsx                  # App entry
  components/cue/
    CueApp.tsx                # Top-level floating HUD orchestrator
    HudHeaderBar.tsx          # Listening pill bar + inline BYOK key bar
    SuggestionStrip.tsx       # Adaptive quick-question pills
    InspectorDrawer.tsx       # Live OpenUI Lang source & $variable inspector
    PinnedDecisionsStrip.tsx  # Pinned call decisions & clipboard brief
    MeetingStageBackdrop.tsx  # Ambient call backdrop & Play Beats switcher
  hooks/
    use-cue-stream.ts         # Abort-safe OpenUI stream consumer + 1-shot syntax repair
    use-speech-capture.ts     # Web Speech API + macOS native speech/screen capture bridge
    use-meeting-beats.ts      # Progressive meeting beat scheduler
    use-toast.ts              # Auto-clearing toast helper
  lib/
    openui/
      format.ts               # Number/currency/duration formatters + shared AudioContext chime
      functions.ts            # Custom @Functions (@Currency, @Percent, @Clamp, @FormatTime) & Actions
      layout.tsx              # CueCard, Stack, Row, Grid, Divider, Text, Metric
      charts.tsx              # AreaChart, DonutChart, CompareBars, CompareMatrix, BarMeter
      controls.tsx            # Slider, Toggle, Select, CheckItem, Timer, ActionButton
      library.ts              # createLibrary() composition
      prompt.ts               # System prompt + Zod OpenUI request schema
    cue-engine.ts             # Meeting tracks, beats, speech routing, and stream sanitizer
    pip-context.tsx           # Chrome Document Picture-in-Picture stylesheet/portal mirror
  types/
    browser.d.ts              # Typed Web Speech, Document PiP, and macOS bridge globals
macos/
  CueApp.swift                # Native macOS floating NSPanel + Speech + ScreenCaptureKit
  build-cue-app.sh            # Ad-hoc compile & codesign script
```

## License

[MIT](LICENSE)
