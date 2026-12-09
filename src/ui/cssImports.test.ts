import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, it } from "vitest";

const UI = fileURLToPath(new URL(".", import.meta.url));

function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return sources(path);
    }
    return entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts") ? [path] : [];
  });
}

// The build evaluates the UI stylesheet module and its imports in Node (vite.config.ts), where a
// side-effect stylesheet import cannot load. Component styles reach the page through
// UI_STYLESHEET, as raw Kit stylesheets or style strings; only the crash screen, which never
// loads the UI stylesheet, imports its own.
it("keeps side-effect stylesheet imports out of UI modules", () => {
  const importing = sources(UI)
    .filter((path) => /^import "[^"]+\.css";$/mu.test(readFileSync(path, "utf8")))
    .map((path) => relative(UI, path));
  expect(importing).toEqual(["crash/crashScreen.ts"]);
});

it("serves the pager count and footer face rules in the UI stylesheet", async () => {
  const { UI_STYLESHEET } = await import("./stylesheet.ts");
  for (const selector of [
    ".ada-pager > .ui-pager-count:not(.ui-action){",
    ".ada-footer-face:not([hidden]){",
  ]) {
    expect(UI_STYLESHEET).toContain(selector);
  }
});
