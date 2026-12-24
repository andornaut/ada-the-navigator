import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

/**
 * A module's relative imports by repository path, each marked type-only when it loads nothing at
 * runtime: static imports and re-exports, dynamic import() and inline import("...") types.
 */
function relativeImports(path: string): { target: string; typeOnly: boolean }[] {
  const file = ts.createSourceFile(
    path,
    readFileSync(join(ROOT, path), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const found: { target: string; typeOnly: boolean }[] = [];
  const add = (node: ts.Node | undefined, typeOnly: boolean) => {
    if (node && ts.isStringLiteralLike(node) && node.text.startsWith(".")) {
      const specifier = node.text.replace(/\?.*$/u, "");
      found.push({ target: posix.normalize(posix.join(posix.dirname(path), specifier)), typeOnly });
    }
  };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      // verbatimModuleSyntax keeps `import { type A }` as a module load; only `import type` is erased.
      add(node.moduleSpecifier, node.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword);
    } else if (ts.isExportDeclaration(node)) {
      add(node.moduleSpecifier, node.isTypeOnly);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      add(node.arguments[0], false);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(node.argument.literal, true);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** Every source module `start` loads at runtime, itself included. */
function runtimeClosure(start: string): Set<string> {
  const reached = new Set<string>();
  const visit = (path: string): void => {
    if (reached.has(path)) {
      return;
    }
    reached.add(path);
    if (!/\.(?:mjs|mts|ts)$/u.test(path) || !existsSync(join(ROOT, path))) {
      return;
    }
    for (const { target, typeOnly } of relativeImports(path)) {
      if (!typeOnly) {
        visit(target);
      }
    }
  };
  visit(start);
  return reached;
}

describe("source boundaries", () => {
  it("loads project Vite plugins through the build entry", () => {
    // The authored geometry chunk group is a gameViteConfig option, read before the build entry
    // loads, and the test projects are Vitest's, so the config imports both directly; they import
    // no other project module.
    expect(relativeImports("vite.config.ts")).toEqual([
      { target: "src/build/authoredGeometry.ts", typeOnly: false },
      { target: "src/build/index.ts", typeOnly: true },
      { target: "src/build/testProjects.ts", typeOnly: false },
    ]);
    expect(relativeImports("src/build/authoredGeometry.ts")).toEqual([]);
    expect(relativeImports("src/build/testProjects.ts")).toEqual([]);
  });

  it("loads save codecs and integrity checks without loading chapter or flight runtimes", () => {
    const reached = runtimeClosure("src/saving/index.ts");

    expect(reached).toContain("src/saving/codec.ts");
    expect(reached).toContain("src/saving/integrity.ts");
    expect(reached).toContain("src/model/enemyBeamState.ts");
    expect(reached).toContain("src/model/needle/state/index.ts");
    expect([...reached].filter((path) => path.startsWith("src/model/andromeda/")).sort()).toEqual([
      "src/model/andromeda/places/index.ts",
      "src/model/andromeda/state/index.ts",
    ]);
    const gameplayEntries = [
      "src/model/andromeda/index.ts",
      "src/model/andromeda/runtime.ts",
      "src/model/flight/encounterPlacement.ts",
      "src/model/flight/enemyBeams.ts",
      "src/model/flight/enemyStep.ts",
      "src/model/flight/index.ts",
      "src/model/flight/requiredRoutes.ts",
      "src/model/flight/worldGeneration.ts",
      "src/model/game/chapters.ts",
      "src/model/game/gameModel.ts",
      "src/model/game/index.ts",
      "src/model/hostileStations/materialization/index.ts",
      "src/model/needle/runtime/index.ts",
      "src/model/phantom/chapter.ts",
      "src/model/phantom/index.ts",
    ];
    expect(gameplayEntries.filter((path) => reached.has(path))).toEqual([]);
  });
});
