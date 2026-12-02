import { describe, expect, it } from "vitest";

import { FOCUS_RING } from "./layout/controls.ts";
import { units } from "./layout/css.ts";
import { FOCUS_STYLE } from "./modal.ts";
import { UI_STYLESHEET } from "./stylesheet.ts";

// Every rule in the stylesheet as its selector and declarations, at-rule wrappers dropped.
const RULES = UI_STYLESHEET.replace(/\/\*[\s\S]*?\*\//gu, "")
  .split("}")
  .map((chunk) => chunk.split("{"))
  .filter((parts) => parts.length >= 2)
  .map((parts) => ({
    declarations: parts.at(-1)!,
    selector: parts.at(-2)!.replace(/\s+/gu, " ").trim(),
  }));

// The authored ring's cream outline band and its outer ink shadow.
const RING = [`outline:${units(FOCUS_RING.band)}`, `0 0 0 ${units(FOCUS_RING.outset)}`];

describe("focus (art/controls.md Buttons)", () => {
  it("keeps the authored ring for the story copy, a focusable reading region, alone", () => {
    for (const part of RING) {
      expect(FOCUS_STYLE).toContain(part);
    }
    const ringed = RULES.filter(({ declarations }) =>
      RING.some((part) => declarations.includes(part)),
    ).map(({ selector }) => selector);
    expect(ringed).toEqual([".ada-controls .ada-story-copy:focus-visible"]);
  });

  it("draws no outline on any focused control but the story copy", () => {
    const outlined = RULES.filter(
      ({ declarations, selector }) =>
        selector.includes(":focus-visible") &&
        /(?:^|[;\s])outline(?:-[a-z]+)?:(?!none)/u.test(declarations),
    ).map(({ selector }) => selector);
    expect(outlined).toEqual([".ada-controls .ada-story-copy:focus-visible"]);
  });

  it("gives every other native button no outline and no ring on focus", () => {
    const fallback = RULES.filter(({ selector }) =>
      selector.startsWith(".ada-controls button:focus-visible:not(:where("),
    );
    expect(fallback).toHaveLength(1);
    expect(fallback[0]!.declarations).toMatch(/^\s*outline:none;\s*box-shadow:none\s*$/u);
  });

  it("fills the station keeper panel cream with ink text, or Highlight in forced colors", () => {
    const focus = RULES.filter(
      ({ selector }) => selector === ".ada-controls .ada-keeper:focus-visible",
    );
    expect(focus.map(({ declarations }) => declarations.replace(/\s+/gu, ""))).toEqual([
      "outline:none;box-shadow:none;background:#ead4aa;color:#181425",
      "forced-color-adjust:none;background:Highlight;color:HighlightText",
    ]);
  });
});

describe("disabled states (art/controls.md Disabled states)", () => {
  it("never fades a disabled control: each keeps its full opacity", () => {
    const faded = RULES.filter(
      ({ declarations, selector }) =>
        /:disabled|aria-disabled|ada-unavailable/u.test(selector) &&
        /(?:^|[;\s])opacity:(?!1\b)/u.test(declarations),
    ).map(({ selector }) => selector);
    expect(faded).toEqual([]);
  });
});
