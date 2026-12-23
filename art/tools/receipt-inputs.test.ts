import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import ts from "typescript";

const root = fileURLToPath(new URL("../../", import.meta.url));
const receipts = readdirSync(join(root, "art")).filter((file) =>
  file.endsWith("fingerprints.json"),
);

// The ui phase tracks the layout module by the values it reads (`derivedInput` in
// art/ui-build-phase.ts), so its imports are not inputs.
const TRACKED_BY_VALUE = "src/ui/layout/";

const importCache = new Map<string, readonly string[]>();

/** The relative files a module loads at runtime, from the repository root. */
function valueImports(file: string): readonly string[] {
  const cached = importCache.get(file);
  if (cached) return cached;
  const imports: string[] = [];
  const add = (specifier: ts.Node | undefined) => {
    if (specifier && ts.isStringLiteralLike(specifier) && specifier.text.startsWith("."))
      imports.push(join(dirname(file), specifier.text));
  };
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const named = clause?.namedBindings;
      const typesOnly =
        clause?.isTypeOnly ||
        (clause && !clause.name && named && ts.isNamedImports(named)
          ? named.elements.length > 0 && named.elements.every(({ isTypeOnly }) => isTypeOnly)
          : false);
      if (!typesOnly) add(node.moduleSpecifier);
    } else if (ts.isExportDeclaration(node)) {
      if (!node.isTypeOnly) add(node.moduleSpecifier);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      add(node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  };
  const source = readFileSync(join(root, file), "utf8");
  visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest));
  importCache.set(file, imports);
  return imports;
}

for (const receipt of receipts) {
  test(`${receipt} lists every file its producers import`, () => {
    const { inputs, outputs } = JSON.parse(readFileSync(join(root, "art", receipt), "utf8")) as {
      inputs: Record<string, string>;
      outputs: Record<string, string>;
    };
    const listed = new Set([...Object.keys(inputs), ...Object.keys(outputs)]);
    // A deleted input is a stale receipt, which --validate reports.
    const pending = [...listed].filter(
      (file) =>
        file.startsWith("art/tools/") &&
        file.endsWith(".ts") &&
        !file.endsWith(".test.ts") &&
        existsSync(join(root, file)),
    );
    assert.ok(pending.length > 0);
    const seen = new Set<string>();
    const missing: string[] = [];
    for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
      if (seen.has(file) || file.startsWith(TRACKED_BY_VALUE)) continue;
      seen.add(file);
      if (!file.endsWith(".ts")) continue;
      for (const imported of valueImports(file)) {
        if (!listed.has(imported)) missing.push(`${file} imports ${imported}`);
        pending.push(imported);
      }
    }
    assert.deepEqual(missing, []);
  });
}
