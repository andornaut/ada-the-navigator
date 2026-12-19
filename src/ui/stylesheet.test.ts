import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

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

describe("focus (art/controls.md Focus ring)", () => {
  it("draws Ada's own focus rings only around the two kinds of map marker", () => {
    for (const part of RING) {
      expect(FOCUS_STYLE).toContain(part);
    }
    const ringed = RULES.filter(({ declarations }) =>
      RING.some((part) => declarations.includes(part)),
    ).map(({ selector }) => selector);
    expect(ringed.sort()).toEqual([
      ".ada-controls .ada-map-screen .ada-map-places .ada-map-place:focus-visible::after",
      ".ada-controls .ada-route-marker:focus-visible > .ada-route-backing::after",
    ]);
  });

  it("leaves Kit controls' focus to the Kit: no outline reset, fill or focus text", () => {
    const reset = RULES.filter(({ declarations }) => /outline:none/u.test(declarations)).map(
      ({ selector }) => selector,
    );
    expect(
      reset.filter(
        (selector) =>
          !/ada-route-marker|ada-story/u.test(selector) &&
          selector !== ".ada-controls .ada-map-screen .ada-map-places .ada-map-place:focus-visible",
      ),
    ).toEqual([]);
    expect(UI_STYLESHEET).not.toContain("--ada-text-focus-face");
    expect(UI_STYLESHEET).not.toContain("--ada-close-disc");
    expect(UI_STYLESHEET).not.toContain("--ada-hud-disc-opacity");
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
    ]) {
      expect(grey(selector), selector).toBe(true);
    }
  });

  it("draws every unavailable shop row, swatch included, in GrayText in forced colors", () => {
    const declarations = (selector: string) =>
      FORCED_RULES.filter((rule) =>
        rule.selector.split(",").some((part) => part.trim() === selector),
      )
        .map((rule) => rule.declarations)
        .join(";");
    const row = ".ada-controls .ada-shop-row[data-state=unaffordable]";
    for (const selector of [row, `${row} *`]) {
      expect(declarations(selector), selector).toMatch(/^\s*color:GrayText\s*$/u);
    }
    expect(declarations(".ada-controls [data-state=unaffordable] .ada-glyph-swatch")).toMatch(
      /^\s*background:GrayText\s*$/u,
    );
  });
});

describe("press feedback (game policy: shared press state)", () => {
  it("draws every press cue from the action root's press state, never native :active", () => {
    const active = RULES.flatMap(({ selector }) => selector.split(/,(?![^()]*\))/u))
      .map((selector) => selector.trim())
      .filter((selector) => selector.includes(":active"));
    // The only native :active selectors reset an unpressed look in every state; none shows a press.
    expect(active).toEqual([
      ".ada-controls [data-dialog=settings] .ada-build-info .ui-standard-button" +
        '[data-action="copy-graphics-diagnostics"]:is(:active,[data-ui-pressed])',
      ":is(.ada-controls,.ada-start) .ada-button.ada-unavailable:active",
      ':is(.ada-controls,.ada-start) .ada-button[aria-disabled="true"]:active',
      ".ada-controls .ada-quest-content .ada-quest-route>.ada-quest-endpoint:is(*,:active,[aria-disabled=true])",
    ]);
  });

  it("keeps manual press feedback to controls painted from the root's press or with no press cue", () => {
    const ui = fileURLToPath(new URL(".", import.meta.url));
    const sources = (directory: string): string[] =>
      readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const path = join(directory, entry.name);
        return entry.isDirectory()
          ? sources(path)
          : entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")
            ? [path]
            : [];
      });
    const manual = sources(ui)
      .filter((path) => readFileSync(path, "utf8").includes('pressFeedback: "manual"'))
      .map((path) => relative(ui, path))
      .sort();
    // Settings, weapons and the Use disc paint the controls root's pointer-release press
    // (onPressChange); the conversation notice and Penny markers draw no press cue. Every other
    // control lets its root own the press, which marks it data-ui-pressed.
    expect(manual).toEqual([
      "conversation/conversation.ts",
      "pennyMarkers.ts",
      "settings/settings.ts",
      "useDisc.ts",
      "weapons.ts",
    ]);
  });
});

// A selector list's complex selectors, or a complex selector's compounds, split at the top level.
const splitTop = (selector: string, separator: RegExp): string[] => {
  const parts = [""];
  let depth = 0;
  for (const character of selector) {
    depth += "([".includes(character) ? 1 : ")]".includes(character) ? -1 : 0;
    if (depth === 0 && separator.test(character)) {
      parts.push("");
    } else {
      parts[parts.length - 1] += character;
    }
  }
  return parts.map((part) => part.trim()).filter(Boolean);
};

describe("Kit-placed actions (Game Kit actionGroup.css)", () => {
  // Kit's placement rule (.ui-action-group > .ui-action) sizes each placed action at its arranged
  // whole units with the same specificity as Ada's button rules, which come later in the sheet.
  it("leaves each Ada button a Kit action group places at its arranged size", () => {
    // Every rule that sizes an Ada button, by the compound the rule styles.
    const sizing = RULES.filter(({ declarations }) =>
      /(?:^|[;\s])(?:width|height)\s*:/u.test(declarations),
    ).flatMap(({ declarations, selector }) =>
      splitTop(selector, /,/u)
        .filter((complex) => /\.ada-button(?![-\w])/u.test(splitTop(complex, /[\s>~+]/u).at(-1)!))
        .map((complex) => ({ declarations, selector: complex })),
    );
    const placed = /:not\(:where\([^]*\.ui-action\)\)/u;
    const guarded = sizing.filter(({ selector }) => placed.test(selector));
    expect(guarded.map(({ declarations }) => declarations.trim()).sort()).toEqual([
      "height:auto",
      "width:max-content",
    ]);
    // The rest size buttons no action group places: a Kit layout node's children and quest rows.
    expect(
      sizing
        .filter(({ selector }) => !placed.test(selector))
        .map(({ selector }) => selector)
        .sort(),
    ).toEqual([
      ".ada-controls .ada-quest-list[data-pause-list] .ada-button[data-quest-id]",
      expect.stringMatching(
        /:is\(\.ui-layout-stack,\.ui-layout-columns\[data-ui-layout-sizing="fill"\]\) > \.ada-button$/u,
      ),
    ]);
  });
});
