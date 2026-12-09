import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import { canvasSize } from "@andornaut/game-kit/runtime/view/renderScale";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { SCREEN } from "../data/screen.ts";
import { storyBackdropRect } from "../ui/layout/storyPage.ts";
import { sceneFit } from "./camera/index.ts";

// The aboard field's helpers run from the production source without Phaser.
const source = ts.createSourceFile(
  "sceneBackdrop.ts",
  readFileSync(new URL("./sceneBackdrop.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const names = ["aboardField", "fieldCover", "fieldView"];
const code = source.statements
  .filter((node) => ts.isFunctionDeclaration(node) && names.includes(node.name?.text ?? ""))
  .map((node) => node.getText(source).replace(/^export /u, ""))
  .join("\n");
const context = createContext({ SCREEN, canvasSize, sceneFit, storyBackdropRect });
runInContext(ts.transpile(code), context);
type Field = { camera: readonly [number, number]; galaxy: number; zoom: number | null };
const aboardField = context.aboardField as (
  aboard: { fieldZoom: number } | null,
  flight: { galaxy: number; player: { x: number; y: number } } | null,
  galaxy: number,
) => Field;
const fieldView = context.fieldView as (scene: unknown, zoom: number | null) => [number, number];
// A scene whose canvas is css big at r device pixels per CSS pixel.
const sceneAt = (css: { height: number; width: number }, r = 2) => ({
  scale: {
    gameSize: { height: Math.round(css.height * r), width: Math.round(css.width * r) },
    zoom: 1 / r,
  },
});

describe("aboard field", () => {
  it("sits the camera at Ada's flight position in that galaxy, else the world origin", () => {
    const aboard = { fieldZoom: 0.35 };
    const flight = { galaxy: 6, player: { x: 1200, y: -340 } };
    expect(aboardField(aboard, flight, 6)).toEqual({ camera: [1200, -340], galaxy: 6, zoom: 0.35 });
    expect(aboardField(aboard, flight, 1)).toEqual({ camera: [0, 0], galaxy: 1, zoom: 0.35 });
    expect(aboardField(aboard, null, 1)).toEqual({ camera: [0, 0], galaxy: 1, zoom: 0.35 });
    // Without Art's aboard data the field draws unzoomed.
    expect(aboardField(null, null, 1).zoom).toBe(1);
  });

  it("draws the layers for the play view divided by the zoom, grown to cover the canvas", () => {
    // A canvas the play view fills: 720 / 0.35 by 360 / 0.35, 2057 by 1029 logical px.
    const [width, height] = fieldView(sceneAt({ height: 360, width: 720 }, 1), 0.35);
    expect(width).toBeCloseTo(720 / 0.35, 9);
    expect(height).toBeCloseTo(360 / 0.35, 9);
    expect(Math.round(width)).toBe(2057);
    expect(Math.round(height)).toBe(1029);
    // The phone's wider canvas: the field still reaches both edges about the play view's centre.
    const phone = sceneAt({ height: 390, width: 844 });
    const canvas = canvasSize(sceneFit(phone as unknown as Parameters<typeof sceneFit>[0]));
    const [phoneWidth, phoneHeight] = fieldView(phone, 0.35);
    expect(phoneWidth * 0.35).toBeGreaterThanOrEqual(canvas.width - 1e-9);
    expect(phoneHeight * 0.35).toBeGreaterThanOrEqual(canvas.height - 1e-9);
    expect(phoneWidth / phoneHeight).toBeCloseTo(2, 9);
    // In flight the layers fill the play view.
    expect(fieldView(phone, null)).toEqual([SCREEN.width, SCREEN.height]);
  });
});
