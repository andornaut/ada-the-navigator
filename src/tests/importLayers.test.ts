import { join } from "node:path";

import { Linter } from "eslint";
import { describe, expect, it } from "vitest";

import { importLayerConfigs } from "../../tools/eslint-import-layers.ts";

const ROOT = "/repository";

/** The direction rule's messages for one module's source at a repository path. */
function findings(path: string, source: string): string[] {
  const [direction] = importLayerConfigs(ROOT);
  return new Linter({ configType: "flat", cwd: ROOT })
    .verify(
      source,
      [{ files: ["**/*.{mjs,ts}"], plugins: direction!.plugins!, rules: direction!.rules! }],
      { filename: join(ROOT, path) },
    )
    .map(({ message }) => message);
}

describe("import layer direction rule", () => {
  it("follows a module loaded by URL from import.meta.url", () => {
    expect(
      findings("src/model/loader.ts", 'await import(new URL("../ui/index.ts", import.meta.url));'),
    ).toEqual(["src/model/loader.ts (model) imports src/ui/index.ts (ui)"]);
    expect(
      findings("tools/loader.mjs", 'await import(new URL("../art/build.ts", import.meta.url));'),
    ).toEqual(["tools/loader.mjs imports art/build.ts, which is in no layer"]);
  });

  it("ignores a URL resolved against any other base", () => {
    expect(
      findings("src/model/loader.ts", 'await import(new URL("../ui/index.ts", location.href));'),
    ).toEqual([]);
  });

  it("holds source modules to an area's entry and lets tools load past it", () => {
    const load = 'await import(new URL("../src/model/map.ts", import.meta.url));';
    expect(findings("tools/loader.mjs", `import "../src/model/map.ts";\n${load}`)).toEqual([]);
    expect(findings("src/ui/loader.ts", 'import "../model/map.ts";')).toEqual([
      "src/ui/loader.ts imports src/model/map.ts directly. Use src/model/index.ts",
    ]);
  });
});
