import { expect, it } from "vitest";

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
    "padding-block:2px;background:#2f2d3d;box-shadow:none;color:#9a96ad;cursor:default;",
    "color:GrayText;",
  ]);
  expect(CRASH_RECOVERY_STYLE.replace(/\/\*[\s\S]*?\*\//gu, "")).not.toMatch(/opacity/u);
});
