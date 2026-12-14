export interface QuickSuggestion {
  id: string;
  label: string;
  prompt: string;
  mode: "create" | "refine";
  program: string;
}

export interface MeetingBeat {
  caption: string;
  visibleSuggestions: number; // 1, 2, or 3 pills revealed progressively
  delayMs: number;
}

export interface LiveConversation {
  id: string;
  title: string;
  callApp: string;
  participants: Array<{ name: string; role: string; initials: string }>;
  liveCaption: string;
  beats: MeetingBeat[];
  suggestions: QuickSuggestion[];
}

export function sanitizeOpenUIStream(raw: string): string {
  let s = raw.replace(/^```[a-zA-Z0-9_-]*\s*/gm, "").replace(/```$/gm, "");
  const lines = s.split("\n");
  const firstValid = lines.findIndex((l) => /^(\$?[a-zA-Z_][a-zA-Z0-9_]*)\s*=/.test(l.trim()));
  if (firstValid > 0) s = lines.slice(firstValid).join("\n");
  return s.trim();
}

/**
 * Generates contextual decision-focused quick questions when speaking live via Mic.
 */
export function deriveSuggestionsFromSpeech(text: string): QuickSuggestion[] {
  const q = text.toLowerCase();
  if (/sales|deal|quota|demo|close|revenue|300k|ae|rep|pipeline/.test(q)) {
    return LIVE_CONVERSATIONS[1].suggestions;
  }
  if (/ad spend|linkedin|google|cac|marketing|payback|signup|paid|campaign/.test(q)) {
    return LIVE_CONVERSATIONS[2].suggestions;
  }
  return LIVE_CONVERSATIONS[0].suggestions;
}

export const LIVE_CONVERSATIONS: LiveConversation[] = [
  {
    id: "dev-update",
    title: "Dev Progress Update",
    callApp: "Zoom · Engineering Sync · 09:15",
    participants: [
      { name: "Rohan Mehta", role: "Lead Engineer", initials: "RM" },
      { name: "You", role: "Engineering Manager", initials: "YO" },
    ],
    liveCaption:
      "“Auth & billing PRs are wrapped. Export PDF takes ~3 weeks with 2 devs — if we need it in 10 days, how many devs or scope cuts does it take?”",
    beats: [
      {
        caption: "“Auth & billing PRs are wrapped. Export PDF starts Monday — realistically about 3 weeks with 2 devs.”",
        visibleSuggestions: 1,
        delayMs: 300,
      },
      {
        caption: "“Wait — customer wants it before the conference in 10 days. What if we add 1–2 more engineers?”",
        visibleSuggestions: 2,
        delayMs: 2400,
      },
      {
        caption: "“Or what if we cut batch ZIP export from v1 so we can hit the 10-day launch cleanly?”",
        visibleSuggestions: 3,
        delayMs: 4600,
      },
    ],
    suggestions: [
      {
        id: "dev-ship-10d",
        label: "Can we ship in 10 days?",
        prompt: "Model whether we can ship Export PDF in 10 days by adding engineers or cutting v1 scope.",
        mode: "create",
        program: `root = CueCard("Export PDF · 10-Day Delivery Simulator", "Drag team size or trim v1 scope to hit the 10-day launch window", [kpis, chart, div, controls, actions])
$devs = 2
$cutBatch = false
$cutFonts = false
$earlyQa = false
baseDays = 24
savedDays = ($cutBatch ? 6 : 0) + ($cutFonts ? 3.5 : 0) + ($earlyQa ? 2.5 : 0)
effortDays = @Clamp(baseDays - savedDays, 6, 30)
effCapacity = $devs == 1 ? 1.0 : ($devs == 2 ? 1.85 : ($devs == 3 ? 2.55 : ($devs == 4 ? 3.05 : ($devs == 5 ? 3.35 : 3.5))))
daysToShip = @Round(effortDays / effCapacity, 1)
gap = @Round(daysToShip - 10, 1)
wkCostK = @Round($devs * 3.8, 1)
kpis = Grid(3, [Metric("Est. Ship Time", daysToShip, "work days", daysToShip <= 10 ? "positive" : "negative"), Metric("vs 10-Day Target", gap <= 0 ? gap : gap, gap <= 0 ? "days early" : "days late", gap <= 0 ? "positive" : "negative"), Metric("Weekly Burn", @Currency(wkCostK, "$"), "k / wk team", "default")])
chart = AreaChart("Remaining Work Days (Start → Day 10 Deadline)", ["Day 1", "Day 4", "Day 7", "Day 10", "Finish"], [effortDays, @Clamp(@Round(effortDays - effCapacity * 3, 1), 0, 30), @Clamp(@Round(effortDays - effCapacity * 6, 1), 0, 30), @Clamp(@Round(effortDays - effCapacity * 9, 1), 0, 30), 0], "Remaining Effort", [10, 7, 4, 0, 0], "10-Day Target", "d")
div = Divider()
controls = Stack("sm", [Slider("Engineers on Feature (Brooks' Law adjusted)", $devs, 1, 6, 1, "devs"), Grid(2, [Toggle("Cut Batch ZIP Export", $cutBatch, "Saves 6 dev-days"), Toggle("Defer Custom Fonts", $cutFonts, "Saves 3.5 dev-days")]), Toggle("Start QA in Parallel on Day 4", $earlyQa, "Removes 2.5-day end bottleneck")])
actions = Row("sm", [ActionButton("Lock Delivery Plan", PinDecision("Export PDF Plan", "Balanced team size + v1 scope cuts to hit 10-day deadline"), "primary"), ActionButton("3 Devs + Cut Batch", @Set($devs, 3), "secondary"), ActionButton("Copy Decision", CopyText("Export PDF plan: 3 engineers + defer Batch ZIP to v1.1 to ship cleanly inside 10 days.", "Plan copied"), "ghost")])`,
      },
      {
        id: "dev-team-curve",
        label: "Team size vs speed curve",
        prompt: "Compare adding 1 to 6 engineers on Export PDF showing diminishing returns and coordination overhead.",
        mode: "create",
        program: `root = CueCard("Team Size vs Ship Speed (Brooks' Law)", "Sweet spot is 3–4 engineers before coordination drag flattens gains", [kpis, chart, matrix, div, controls, actions])
$scopeDays = 24
d1 = @Round($scopeDays / 1.0, 1)
d2 = @Round($scopeDays / 1.85, 1)
d3 = @Round($scopeDays / 2.55, 1)
d4 = @Round($scopeDays / 3.05, 1)
d5 = @Round($scopeDays / 3.35, 1)
d6 = @Round($scopeDays / 3.5, 1)
kpis = Grid(3, [Metric("2 Devs (Now)", d2, "work days", "default"), Metric("3 Devs (Sweet Spot)", d3, "work days", d3 <= 10 ? "positive" : "accent"), Metric("6 Devs (Max)", d6, "only 2.5d faster", "negative")])
chart = AreaChart("Calendar Days to Ship by Team Size", ["1 dev", "2 devs", "3 devs", "4 devs", "5 devs", "6 devs"], [d1, d2, d3, d4, d5, d6], "Days to Ship", [10, 10, 10, 10, 10, 10], "10-Day Cap", "d")
matrix = CompareMatrix(["Setup", "Ship Time", "Coordination Drag", "Recommendation"], [["2 Devs (Current)", "13.0 days", "Low (8%)", "Misses 10d target"], ["3 Devs", "9.4 days", "Moderate (15%)", "Best speed / cost"], ["4 Devs", "7.9 days", "High (24%)", "Only if scope grows"], ["6 Devs", "6.9 days", "Severe (42%)", "Wastes 2.5 eng"]])
div = Divider()
controls = Slider("Total Feature Effort (Dev-Days)", $scopeDays, 12, 36, 2, "days")
actions = Row("sm", [ActionButton("Pin Staffing Call", PinDecision("Staffing Sweet Spot", "3 engineers gives best velocity before Brooks' Law coordination drag"), "primary")])`,
      },
      {
        id: "dev-scope-cut",
        label: "What to cut for v1?",
        prompt: "Break down Export PDF sub-features so we can uncheck items live and watch the delivery date shrink.",
        mode: "create",
        program: `root = CueCard("Interactive v1 Scope Trimmer", "Uncheck any sub-feature live during the call to fit 10 days with 2 devs", [kpis, meter, checks, div, controls, actions])
$f1 = true
$f2 = true
$f3 = true
$f4 = true
$f5 = false
$team = 2
effCap = $team == 1 ? 1.0 : ($team == 2 ? 1.85 : ($team == 3 ? 2.55 : 3.05))
totalEffort = ($f1 ? 6 : 0) + ($f2 ? 5 : 0) + ($f3 ? 6 : 0) + ($f4 ? 4 : 0) + ($f5 ? 3 : 0)
calDays = @Round(totalEffort / effCap, 1)
kpis = Grid(3, [Metric("Selected Effort", totalEffort, "dev-days", "default"), Metric("Calendar Days", calDays, "to ship", calDays <= 10 ? "positive" : "negative"), Metric("Target Budget", 10, calDays <= 10 ? "Fits v1" : "Trim scope", calDays <= 10 ? "positive" : "negative")])
meter = BarMeter("Schedule Fit vs 10-Day Deadline", calDays, 10, "d", calDays <= 10 ? "positive" : "negative")
checks = Stack("sm", [CheckItem("Single-Page PDF Renderer (Core)", $f1, "6 dev-days"), CheckItem("Tables & Chart SVG Vector Export", $f2, "5 dev-days"), CheckItem("Batch Multi-File ZIP Export", $f3, "6 dev-days"), CheckItem("Custom Client Brand Fonts", $f4, "4 dev-days"), CheckItem("Scheduled Email PDF Delivery", $f5, "3 dev-days")])
div = Divider()
controls = Slider("Engineers Assigned", $team, 1, 4, 1, "devs")
actions = Row("sm", [ActionButton("Lock v1 Scope", PinDecision("Export PDF v1 Scope", "Trimmed non-critical items live to hit 10-day delivery target"), "primary"), ActionButton("Cut Batch + Fonts", @Set($f3, false), "secondary")])`,
      },
    ],
  },
  {
    id: "sales-weekly",
    title: "Sales Weekly Report",
    callApp: "Google Meet · Weekly Sales Sync · 10:30",
    participants: [
      { name: "Claire Bennett", role: "Sales Manager", initials: "CB" },
      { name: "You", role: "VP Revenue", initials: "YO" },
    ],
    liveCaption:
      "“We booked 11 demos and closed 3 deals for $64k this week — pacing ~$210k this month. If we push for $300k, what levers do we actually need?”",
    beats: [
      {
        caption: "“Quick weekly update — team booked 11 demos and closed 3 accounts for $64k total, pacing ~$210k.”",
        visibleSuggestions: 1,
        delayMs: 300,
      },
      {
        caption: "“If we push for $300k before month-end, where is revenue closing fastest right now?”",
        visibleSuggestions: 2,
        delayMs: 2400,
      },
      {
        caption: "“Which late-stage deals can realistically sign before Friday to bridge the last $90k?”",
        visibleSuggestions: 3,
        delayMs: 4600,
      },
    ],
    suggestions: [
      {
        id: "sales-hit-300k",
        label: "How do we reach $300k?",
        prompt: "Model what combination of weekly demos, close rate, and average deal size gets us from $210k pace to $300k.",
        mode: "create",
        program: `root = CueCard("Path to $300k Month · Live Lever Model", "We are pacing $210k — tune demos, close rate, or ACV to bridge $90k", [kpis, chart, div, controls, actions])
$demosWk = 11
$closePct = 27
$acvK = 21
$promo = false
effClose = $promo ? $closePct + 5 : $closePct
effAcv = $promo ? @Round($acvK * 0.92, 1) : $acvK
dealsMo = @Round($demosWk * 4 * (effClose / 100), 1)
projMo = @Round(dealsMo * effAcv, 0)
gap = projMo - 300
kpis = Grid(3, [Metric("Projected Month", @Currency(projMo, "$"), "k booked", projMo >= 300 ? "positive" : "accent"), Metric("vs $300k Target", @Currency(gap, "$"), gap >= 0 ? "k ahead" : "k gap", gap >= 0 ? "positive" : "negative"), Metric("Deals Closed", dealsMo, "this month", "default")])
chart = AreaChart("Weekly Cumulative Pace ($k) vs $300k Goal", ["W1", "W2", "W3", "W4"], [@Round(projMo * 0.22, 0), @Round(projMo * 0.48, 0), @Round(projMo * 0.74, 0), projMo], "Modeled Pace", [75, 150, 225, 300], "$300k Goal", "$")
div = Divider()
controls = Stack("sm", [Grid(2, [Slider("Demos Booked / Wk", $demosWk, 6, 28, 1, ""), Slider("Demo → Close Rate", $closePct, 15, 45, 1, "%")]), Grid(2, [Slider("Avg Deal Size ($k)", $acvK, 12, 38, 1, "$"), Toggle("10% Month-End Promo", $promo, "+5% close rate, -8% ACV")])])
actions = Row("sm", [ActionButton("Lock Monthly Plan", PinDecision("$300k Sales Levers", "Modeled demos/wk, close rate, and ACV needed to hit $300k"), "primary"), ActionButton("Try 16 Demos/Wk", @Set($demosWk, 16), "secondary"), ActionButton("Copy Plan", CopyText("Sales weekly lever check: lifting demos from 11 -> 16/wk closes the gap to $300k without discounting.", "Plan copied"), "ghost")])`,
      },
      {
        id: "sales-channels",
        label: "Channel mix & deal cost",
        prompt: "Break down where our $210k revenue is coming from across Outbound, Inbound, Partners, and Expansion.",
        mode: "create",
        program: `root = CueCard("Revenue Mix & Acquisition Efficiency", "Inbound and Expansion close fastest — Outbound needs more AE bandwidth", [donut, bars, div, controls, actions])
$inbound = 88
$outbound = 54
$partner = 38
$expand = 30
totalRev = $inbound + $outbound + $partner + $expand
donut = DonutChart("Monthly Closed Revenue by Source ($k)", ["Inbound Demos", "Outbound SDR", "Partner Referrals", "Account Expansion"], [$inbound, $outbound, $partner, $expand], "Total", @Currency(totalRev, "$"), "$")
bars = CompareBars("Avg Sales Cycle Length (Days to Close)", ["Account Expansion", "Partner Referrals", "Inbound Demos", "Outbound Cold"], [11, 18, 24, 41], "d")
div = Divider()
controls = Grid(2, [Slider("Outbound Target ($k)", $outbound, 20, 140, 5, "$"), Slider("Expansion Push ($k)", $expand, 10, 90, 5, "$")])
actions = Row("sm", [ActionButton("Pin Channel Mix", PinDecision("Revenue Channels", "Focused short-cycle Expansion + Inbound to bridge month-end"), "primary")])`,
      },
      {
        id: "sales-commit",
        label: "Deals closing this week",
        prompt: "Show our active late-stage deals so we can check off which ones realistically sign this week.",
        mode: "create",
        program: `root = CueCard("Late-Stage Deals · $90k Needed", "Toggle accounts likely to sign before Friday to bridge $210k → $300k", [kpis, meter, checks, actions])
$a1 = true
$a2 = true
$a3 = false
$a4 = false
added = ($a1 ? 34 : 0) + ($a2 ? 28 : 0) + ($a3 ? 22 : 0) + ($a4 ? 19 : 0)
newMo = 210 + added
kpis = Grid(3, [Metric("Updated Month", @Currency(newMo, "$"), "k projected", newMo >= 300 ? "positive" : "accent"), Metric("Selected Upside", @Currency(added, "$"), "k signing", "accent"), Metric("Remaining Gap", @Currency(@Clamp(300 - newMo, 0, 300), "$"), newMo >= 300 ? "Cleared" : "k left", newMo >= 300 ? "positive" : "negative")])
meter = BarMeter("Progress to $300k Month ($k)", newMo, 300, "$", newMo >= 300 ? "positive" : "accent")
checks = Stack("sm", [CheckItem("Northstar Logistics · 80 seats (Redlines done)", $a1, "$34k"), CheckItem("Acme Studio · Annual upgrade (Verbal yes)", $a2, "$28k"), CheckItem("Kestrel Bio · Waiting CFO sign-off", $a3, "$22k"), CheckItem("Loomis Health · Security review open", $a4, "$19k")])
actions = Row("sm", [ActionButton("Lock Commit", PinDecision("Week-4 Commit", "Selected closing accounts to bridge $210k -> $300k"), "primary")])`,
      },
    ],
  },
  {
    id: "growth-weekly",
    title: "Growth & Ad Spend Sync",
    callApp: "Slack Huddle · Weekly Marketing Sync · 14:05",
    participants: [
      { name: "Maya Lin", role: "Growth Lead", initials: "ML" },
      { name: "You", role: "Founder", initials: "YO" },
    ],
    liveCaption:
      "“We spent $2.5k this week across LinkedIn and Google for 620 signups and 14 paid Pro teams — if we scale to $20k/mo, does CAC still pay back in 3 months?”",
    beats: [
      {
        caption: "“We spent $2.5k this week across LinkedIn and Google — got 620 signups and 14 paid Pro teams.”",
        visibleSuggestions: 1,
        delayMs: 300,
      },
      {
        caption: "“If we scale to $20k/mo next month, how does Google Search compare to LinkedIn on payback?”",
        visibleSuggestions: 2,
        delayMs: 2400,
      },
      {
        caption: "“Where is the biggest drop-off between clicks, signups, and paid conversion?”",
        visibleSuggestions: 3,
        delayMs: 4600,
      },
    ],
    suggestions: [
      {
        id: "mkt-scale-20k",
        label: "Scale spend to $20k/mo",
        prompt: "Model scaling ad spend to $20k/month and check whether CAC pays back inside 3 months.",
        mode: "create",
        program: `root = CueCard("Ad Spend Scale · CAC Payback Simulator", "Test scaling from $10k → $20k/mo and shifting budget toward Search", [kpis, chart, div, controls, actions])
$spendK = 20
$googlePct = 65
$convPct = 8
blendedCpc = @Round(2.4 + (100 - $googlePct) * 0.032, 2)
signups = @Round(($spendK * 1000) / (blendedCpc * 2.1), 0)
paidTeams = @Round(signups * ($convPct / 100), 0)
cac = @Round(($spendK * 1000) / @Clamp(paidTeams, 1, 5000), 0)
arpu = 79
paybackMo = @Round(cac / arpu, 1)
m1 = @Round(paidTeams * arpu / 1000, 1)
m2 = @Round(m1 * 2, 1)
m3 = @Round(m1 * 3, 1)
m4 = @Round(m1 * 4, 1)
m6 = @Round(m1 * 6, 1)
kpis = Grid(3, [Metric("Paid Teams / Mo", paidTeams, "new Pro", "accent"), Metric("Blended CAC", @Currency(cac, "$"), "per team", cac <= 240 ? "positive" : "negative"), Metric("CAC Payback", paybackMo, "months", paybackMo <= 3 ? "positive" : "negative")])
chart = AreaChart("Cumulative Revenue Collected ($k) vs Ad Spend ($k)", ["M1", "M2", "M3", "M4", "M6"], [m1, m2, m3, m4, m6], "Cumul. Rev ($k)", [$spendK, $spendK, $spendK, $spendK, $spendK], "Ad Spend ($k)", "$")
div = Divider()
controls = Grid(2, [Slider("Monthly Ad Spend ($k)", $spendK, 5, 40, 1, "$"), Slider("Google Search Share", $googlePct, 20, 90, 5, "%"), Slider("Signup → Paid Rate", $convPct, 3, 16, 1, "%")])
actions = Row("sm", [ActionButton("Approve $20k Test", PinDecision("$20k Ad Scale", "Verified <=3mo CAC payback when >=65% budget runs on Google Search"), "primary"), ActionButton("80% Search Split", @Set($googlePct, 80), "secondary")])`,
      },
      {
        id: "mkt-channel-compare",
        label: "Google vs LinkedIn ROI",
        prompt: "Compare Google Search vs LinkedIn Ads on CPC, cost per signup, conversion, and payback months.",
        mode: "create",
        program: `root = CueCard("Channel ROI · Google Search vs LinkedIn", "Google Search delivers 2.1× faster payback; LinkedIn reaches larger ACVs", [matrix, donut, actions])
matrix = CompareMatrix(["Metric", "Google Search", "LinkedIn Ads"], [["Avg CPC", "$2.40", "$5.60"], ["Cost / Signup", "$5.10", "$11.80"], ["Signup → Paid", "9.2%", "5.4%"], ["CAC Payback", "2.1 months", "4.3 months"]])
donut = DonutChart("Recommended $20k Monthly Allocation", ["Google High-Intent Search", "LinkedIn Retargeting", "Creative Testing"], [13, 5, 2], "Budget", "$20k", "$")
actions = Row("sm", [ActionButton("Pin Channel Split", PinDecision("Channel Allocation", "65% Google Search / 25% LinkedIn Retargeting / 10% Creative"), "primary")])`,
      },
      {
        id: "mkt-funnel",
        label: "Funnel conversion levers",
        prompt: "Show weekly funnel drop-off from clicks to signups to paid teams with interactive conversion sliders.",
        mode: "create",
        program: `root = CueCard("Weekly Acquisition Funnel", "Improving signup-to-activated lifts paid teams without extra ad spend", [kpis, bars, div, controls, actions])
$clicks = 1850
$lpConv = 34
$actConv = 32
signups = @Round($clicks * ($lpConv / 100), 0)
activated = @Round(signups * ($actConv / 100), 0)
paid = @Round(activated * 0.08, 0)
kpis = Grid(3, [Metric("Signups / Wk", signups, @Percent($lpConv, 0), "default"), Metric("Activated Teams", activated, @Percent($actConv, 0), "accent"), Metric("Paid Pro / Wk", paid, "new teams", paid >= 16 ? "positive" : "default")])
bars = CompareBars("Weekly Funnel Volume", ["Ad Clicks", "Signups", "Activated Teams", "Paid Pro"], [$clicks, signups, activated, paid], "")
div = Divider()
controls = Grid(2, [Slider("Landing Page Conv.", $lpConv, 18, 55, 1, "%"), Slider("Activation Rate", $actConv, 18, 60, 2, "%")])
actions = Row("sm", [ActionButton("Pin Funnel Target", PinDecision("Funnel Goal", "Lifting activation from 32% -> 42% adds paid teams at $0 extra spend"), "primary")])`,
      },
    ],
  },
];

export function composeFallbackVisualOpenUI(
  prompt: string,
  liveState?: Record<string, unknown>
): string {
  const q = prompt.toLowerCase();

  if (/brooks|headcount|team size|how many devs|speed curve/.test(q)) {
    return LIVE_CONVERSATIONS[0].suggestions[1].program;
  }
  if (/cut|trim|scope|sub-feature|v1/.test(q)) {
    return LIVE_CONVERSATIONS[0].suggestions[2].program;
  }
  if (/10 day|ship|pdf|feature|dev|engineer|faster/.test(q)) {
    const devs = Number(liveState?.$devs) || 3;
    if (/3 dev|4 dev|more dev/.test(q)) {
      return LIVE_CONVERSATIONS[0].suggestions[0].program.replace("$devs = 2", `$devs = ${devs}`);
    }
    return LIVE_CONVERSATIONS[0].suggestions[0].program;
  }
  if (/channel|inbound|outbound|partner/.test(q)) {
    return LIVE_CONVERSATIONS[1].suggestions[1].program;
  }
  if (/commit|northstar|acme|closing this week/.test(q)) {
    return LIVE_CONVERSATIONS[1].suggestions[2].program;
  }
  if (/300k|sales|demo|quota|revenue|promo|acv/.test(q)) {
    return LIVE_CONVERSATIONS[1].suggestions[0].program;
  }
  if (/linkedin|google|roi|cpc/.test(q)) {
    return LIVE_CONVERSATIONS[2].suggestions[1].program;
  }
  if (/funnel|landing|click|activation/.test(q)) {
    return LIVE_CONVERSATIONS[2].suggestions[2].program;
  }
  if (/ad spend|20k|cac|payback|marketing/.test(q)) {
    return LIVE_CONVERSATIONS[2].suggestions[0].program;
  }
  return LIVE_CONVERSATIONS[0].suggestions[0].program;
}
