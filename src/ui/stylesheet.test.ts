import { describe, expect, it } from "vitest";

import { COLOURS } from "./layout/core/colours.ts";
import { FOCUS_RING } from "./layout/core/controls.ts";
import { units } from "./layout/core/css.ts";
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

// The rules inside each forced-colors media block, by brace matching.
const FORCED_RULES = [
  ...UI_STYLESHEET.replace(/\/\*[\s\S]*?\*\//gu, "").matchAll(
    /@media \(forced-colors: ?active\)\{/gu,
  ),
].flatMap((match) => {
  const start = match.index + match[0].length;
  let depth = 1;
  let end = start;
  const css = match.input;
  while (depth > 0) {
    depth += css[end] === "{" ? 1 : css[end] === "}" ? -1 : 0;
    end += 1;
  }
  return css
    .slice(start, end - 1)
    .split("}")
    .map((chunk) => chunk.split("{"))
    .filter((parts) => parts.length === 2)
    .map(([selector, declarations]) => ({
      declarations: declarations!,
      selector: selector!.replace(/\s+/gu, " ").trim(),
    }));
});
// CSS system colour keywords.
const SYSTEM_COLOUR = new RegExp(
  `\\b(?:${[
    "AccentColor",
    "AccentColorText",
    "ActiveText",
    "ButtonBorder",
    "ButtonFace",
    "ButtonText",
    "Canvas",
    "CanvasText",
    "Field",
    "FieldText",
    "GrayText",
    "Highlight",
    "HighlightText",
    "LinkText",
    "Mark",
    "MarkText",
    "SelectedItem",
    "SelectedItemText",
    "VisitedText",
  ].join("|")})\\b`,
  "gu",
);

// The authored ring's cream outline band and its outer ink shadow.
const RING = [
  `outline:${units(FOCUS_RING.band)} solid ${COLOURS.cream}`,
  `0 0 0 ${units(FOCUS_RING.outset)} ${COLOURS.ink}`,
];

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

  it("draws every disabled control in GrayText in forced colors, never another system colour", () => {
    // Rules for a disabled state, not those that exclude it with :not().
    const disabled = FORCED_RULES.filter(({ selector }) =>
      selector.replace(/:not\([^)]*\)/gu, "").includes(":disabled"),
    );
    // Each disabled rule that names a system colour names GrayText alone.
    for (const { declarations, selector } of disabled) {
      const system = declarations.match(SYSTEM_COLOUR) ?? [];
      expect(
        system.every((name) => name === "GrayText"),
        selector,
      ).toBe(true);
    }
    const grey = (selector: string) =>
      disabled.some(
        (rule) => rule.selector.endsWith(selector) && rule.declarations.includes("GrayText"),
      );
    for (const selector of [
      " .ada-button:disabled",
      " .ada-ship-row:disabled",
      " .ada-weapon:disabled",
      " .ada-weapon:disabled .ada-disc::after",
      " .ada-quest-endpoint:is(:disabled,[aria-disabled=true])",
      " .ada-close:disabled::before",
      ".ada-map-screen > .ada-close:disabled::before",
      ".ada-route > .ada-close:disabled::before",
    ]) {
      expect(grey(selector), selector).toBe(true);
    }
  });

  it("draws every unavailable shop row at rest, swatch included, in GrayText in forced colors", () => {
    const declarations = (selector: string) =>
      FORCED_RULES.filter((rule) =>
        rule.selector.split(",").some((part) => part.trim() === selector),
      )
        .map((rule) => rule.declarations)
        .join(";");
    const row = ".ada-controls .ada-shop-row[data-state=unaffordable]:not(:focus-visible)";
    for (const selector of [row, `${row} *`]) {
      expect(declarations(selector), selector).toMatch(/^\s*color:GrayText\s*$/u);
    }
    expect(declarations(".ada-controls [data-state=unaffordable] .ada-glyph-swatch")).toMatch(
      /^\s*background:GrayText\s*$/u,
    );
  });
});
