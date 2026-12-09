import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");

// A rule's declarations by its exact selector.
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, "u").exec(css)?.[1] ?? "";
}

it("keeps selection and the long-press callout off noneditable UI and on in fields", () => {
  const noneditable = rule("*");
  expect(noneditable).toContain("user-select: none");
  expect(noneditable).toContain("-webkit-touch-callout: none");
  const field = '[contenteditable]:not([contenteditable="false"])';
  const editable = rule(`input,\ntextarea,\n${field},\n${field} *`);
  expect(editable).toContain("user-select: text");
  expect(editable).toContain("-webkit-touch-callout: default");
});
