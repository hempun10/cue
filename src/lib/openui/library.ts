"use client";

import { createLibrary } from "@openuidev/react-lang";
import { LAYOUT_COMPONENTS } from "./layout";
import { CHART_COMPONENTS } from "./charts";
import { CONTROL_COMPONENTS } from "./controls";
import { CUE_ACTIONS, CUE_FUNCTIONS } from "./functions";

export const cueLibrary = createLibrary({
  root: "CueCard",
  components: [...LAYOUT_COMPONENTS, ...CHART_COMPONENTS, ...CONTROL_COMPONENTS],
  functions: CUE_FUNCTIONS,
  actions: CUE_ACTIONS,
});
