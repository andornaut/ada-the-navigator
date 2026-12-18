import { expect, it } from "vitest";

import { TEXT_BUTTON } from "../../data/layout.ts";
import { loadingFailureLayout } from "./core/loadingFailureLayout.ts";
import { CRASH_RECOVERY_STYLE } from "./crashRecovery.ts";

// Each crash rule's declarations by selector, comments and at-rule wrappers dropped.
const declarations = (selector: string) =>
  CRASH_RECOVERY_STYLE.replace(/\/\*[\s\S]*?\*\//gu, "")
    .split("}")
    .map((chunk) => chunk.split("{"))
    .filter((parts) => parts.length >= 2 && parts.at(-2)!.trim() === selector)
    .map((parts) => parts.at(-1)!.replace(/\s+/gu, ""));

it("draws a disabled crash button with the standard disabled look at full opacity", () => {
  // art/controls.md "Disabled states", standard text button: the flat Disabled face, no lip,
  // Disabled label; GrayText in forced colors.
  expect(declarations("button:disabled:where(.crash-button)")).toEqual([
    "padding-block:1px;background:#2f2d3d;box-shadow:none;color:#9a96ad;cursor:default;",
    "color:GrayText;",
  ]);
  expect(CRASH_RECOVERY_STYLE.replace(/\/\*[\s\S]*?\*\//gu, "")).not.toMatch(/opacity/u);
});

it("leaves the crash press face to the Kit's shared press state, never native :active", () => {
  // The Kit's crash.css draws each press from data-ui-pressed, set by its dispatchers.
  const css = CRASH_RECOVERY_STYLE.replace(/\/\*[\s\S]*?\*\//gu, "");
  expect(css).not.toMatch(/:active\b/u);
  expect(css).not.toMatch(/data-ui-pressed/u);
});

it("balances the startup title without moving the body or scaling its panel", () => {
  const normal = loadingFailureLayout(1);
  const compact = loadingFailureLayout(0.75);
  expect(normal.panel).toMatchObject({ paddingTopPx: 20, titleBodyGapPx: 20 });
  expect(compact.panel).toEqual(normal.panel);
  expect(compact.action.heightPx).toBe(normal.action.heightPx * 0.75);
});

it("balances the crash title and retains the short viewport bottom inset", () => {
  const panel = declarations(".crash > .crash-panel");
  expect(panel[0]).toContain("padding-block-start:18px;");
  expect(panel[1]).toBe("padding-block:14px16px;");
  expect(declarations(".crash-panel > .crash-title")).toEqual([
    "margin-block-end:18px;",
    "margin-block-end:14px;",
  ]);
});

it("draws crash button labels in the standard text button label weight", () => {
  // art/controls.md: the crash screen's buttons follow the standard text button rows.
  const [action] = declarations(
    ".crash-panel > button.crash-button,\n.crash-panel > .crash-actions > button.crash-button",
  );
  expect(action).toContain(`font-weight:${TEXT_BUTTON.label.weight};`);
});
