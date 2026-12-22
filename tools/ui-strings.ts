// Writes the text the game page can set in AdaUI, { strings: [{ source, text }] }, for the UI
// font producer (art/tools/ui-fonts.ts --strings).
// Usage: node tools/ui-strings.ts <output.json>
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { collectUiStrings, uiStringsExport } from "./ui-strings-collect.ts";

const target = process.argv[2];
if (process.argv.length !== 3 || !target) {
  console.error("Usage: node tools/ui-strings.ts <output.json>");
  process.exit(2);
}
const root = fileURLToPath(new URL("..", import.meta.url));
const output = resolve(target);
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify(uiStringsExport(collectUiStrings(root)))}\n`);
