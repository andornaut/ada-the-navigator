import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import ts from "typescript";
import { expect, it, vi } from "vitest";

import { playDepth } from "../art/asteroidArt.ts";
import { ADA_DEPTH, ADA_LAYERS } from "../art/drawOrder.ts";
import { jetsInFront } from "../art/index.ts";

it("places forward occluded plumes above the hull and their ink with the hull keyline", () => {
  const source = ts.createSourceFile(
    "scene.ts",
    readFileSync(new URL("./scene.ts", import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  let method: ts.MethodDeclaration | undefined;
  let eligibility: ts.Expression | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isMethodDeclaration(node) && node.name.getText(source) === "placeAda") {
      method = node;
    }
    if (ts.isCallExpression(node) && node.expression.getText(source) === "this.placeAda") {
      eligibility = node.arguments[0];
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!method || !eligibility) {
    throw new Error("Missing actual player jet depth adapter");
  }
  const evaluate = (text: string, context: object) =>
    runInContext(
      ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2023 } }).outputText,
      createContext(context),
    );
  const place = evaluate(
    `class Fixture { ${method.getText(source)} }; Fixture.prototype.placeAda`,
    { ADA_DEPTH, ADA_LAYERS },
  ) as (this: object, front?: boolean) => void;
  const region = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
  ];
  for (const occluded of [false, true]) {
    for (const travel of ["forward", "reverse", undefined]) {
      const activeJets = {
        headings: [[{ ...(occluded ? { occluders: [region] } : {}) }]],
      };
      const front = evaluate(eligibility.getText(source), {
        activeJets,
        jetsInFront,
        ship: { directionIndex: 0 },
        travel,
      }) as boolean;
      expect(front).toBe(occluded && travel === "forward");
      const fixture = {
        jetKeyline: { setDepth: vi.fn() },
        jets: { setDepth: vi.fn() },
        ship: { setDepth: vi.fn(), y: 200 },
      };
      place.call(fixture, front);
      const depth = fixture.ship.setDepth.mock.calls[0]![0] as number;
      const fill = fixture.jets.setDepth.mock.calls[0]![0] as number;
      const ink = fixture.jetKeyline.setDepth.mock.calls[0]![0] as number;
      expect(ink).toBeLessThan(fill);
      // The plumes' ink shares the hull keyline's depth (drawKeylines' depth - 2e-6), front or
      // behind, so no ink falls between hull and plume.
      expect(ink).toBe(depth + ADA_LAYERS.jetKeyline);
      expect(ink).toBe(depth - 2e-6);
      expect(fill).toBe(depth + (front ? -ADA_LAYERS.jetKeyline : ADA_LAYERS.jets));
      if (front) {
        expect(fill).toBeGreaterThan(depth);
      }
      // Ada keeps her band above every play object, whatever her screen y.
      expect(depth).toBe(ADA_DEPTH);
      expect(ink).toBeGreaterThan(playDepth(1e9));
    }
  }
});
