import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import ts from "typescript";
import { expect, it } from "vitest";

import { joinsJets, LIGHT_FIELD } from "../art/index.ts";

it("keylines Ada's plumes on a light field that joins her jets to her silhouette", () => {
  const source = ts.createSourceFile(
    "scene.ts",
    readFileSync(new URL("./scene.ts", import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  let expression: ts.Expression | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === "keyline") {
      expression = node.initializer;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  expect(expression).toBeDefined();
  const select = (rule: typeof LIGHT_FIELD, light: boolean) =>
    runInContext(
      ts.transpileModule(`(function() { return ${expression!.getText(source)}; })`, {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
      }).outputText,
      createContext({ LIGHT_FIELD: rule, joinsJets }),
    ).call({ light }) as boolean;
  // Art exempts no kind: her plumes join her hull's keyline wherever the field draws keylines.
  expect(LIGHT_FIELD.jetKeyline.exempt).toEqual([]);
  expect(select(LIGHT_FIELD, true)).toBe(true);
  expect(select(LIGHT_FIELD, false)).toBe(false);
  const exempt = { ...LIGHT_FIELD, jetKeyline: { ...LIGHT_FIELD.jetKeyline, exempt: ["ship"] } };
  expect(select(exempt, true)).toBe(false);
});
