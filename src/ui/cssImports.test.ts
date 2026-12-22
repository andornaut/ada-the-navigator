import { expect, it } from "vitest";

it("serves the pager count and footer face rules in the UI stylesheet", async () => {
  const { UI_STYLESHEET } = await import("./stylesheet.ts");
  for (const selector of [
    ".ada-pager > .ui-pager-count:not(.ui-action){",
    ".ada-footer-face:not([hidden]){",
  ]) {
    expect(UI_STYLESHEET).toContain(selector);
  }
});
