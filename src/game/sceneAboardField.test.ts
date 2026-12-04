import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { hexNumber } from "../art/asteroidArt.ts";
import { VIEW_MARGIN } from "../art/background/backdropLayers.ts";
import { BACKDROP_DEPTH } from "../art/drawOrder.ts";
import { SCREEN } from "../data/screen.ts";
import { storyBackdropRect } from "../ui/layout/storyPage.ts";
import { canvasSize, sceneFit } from "./camera/index.ts";

// The aboard field's helpers run from the production source without Phaser.
const source = ts.createSourceFile(
  "sceneBackdrop.ts",
  readFileSync(new URL("./sceneBackdrop.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const names = ["aboardField", "fieldCover", "fieldView", "drawFieldTint"];
const code = source.statements
  .filter((node) => ts.isFunctionDeclaration(node) && names.includes(node.name?.text ?? ""))
  .map((node) => node.getText(source).replace(/^export /u, ""))
  .join("\n");
const MULTIPLY = "multiply";
const context = createContext({
  BACKDROP_DEPTH,
  BlendModes: { MULTIPLY },
  SCREEN,
  VIEW_MARGIN,
  canvasSize,
  hexNumber,
  sceneFit,
  storyBackdropRect,
});
runInContext(ts.transpile(code), context);
type Field = { camera: readonly [number, number]; galaxy: number; zoom: number | null };
const aboardField = context.aboardField as (
  aboard: { fieldZoom: number } | null,
  flight: { galaxy: number; player: { x: number; y: number } } | null,
  galaxy: number,
) => Field;
const fieldView = context.fieldView as (scene: unknown, zoom: number | null) => [number, number];
const drawFieldTint = context.drawFieldTint as (
  scene: unknown,
  field: Field | null,
  colour: string | null,
) => void;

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

  it("multiplies the whole zoomed field by the jump home's colour, above every layer", () => {
    const rectangle = {
      setBlendMode: vi.fn().mockReturnThis(),
      setDepth: vi.fn().mockReturnThis(),
      setFillStyle: vi.fn().mockReturnThis(),
      setOrigin: vi.fn().mockReturnThis(),
      setPosition: vi.fn().mockReturnThis(),
      setSize: vi.fn().mockReturnThis(),
      setVisible: vi.fn().mockReturnThis(),
    };
    const scene = {
      ...sceneAt({ height: 390, width: 844 }),
      add: { rectangle: vi.fn(() => rectangle) },
      fieldTint: null as typeof rectangle | null,
    };
    const field = { camera: [0, 0] as const, galaxy: 6, zoom: 0.35 };
    drawFieldTint(scene, field, "#ff9e94");
    expect(rectangle.setBlendMode).toHaveBeenCalledWith(MULTIPLY);
    expect(rectangle.setDepth).toHaveBeenCalledWith(BACKDROP_DEPTH.tint);
    // Above every layer an aboard page draws, L0 to L4; the rocks draw only in flight.
    const layers = Object.entries(BACKDROP_DEPTH).filter(
      ([name]) => !["farRocks", "rocks", "tint"].includes(name),
    );
    expect(Math.max(...layers.map(([, depth]) => depth))).toBeLessThan(BACKDROP_DEPTH.tint);
    expect(rectangle.setFillStyle).toHaveBeenCalledWith(0xff9e94, 1);
    expect(rectangle.setVisible).toHaveBeenLastCalledWith(true);
    // It covers the field's view about the play view's centre.
    const [width, height] = fieldView(scene, 0.35);
    const [x, y] = rectangle.setPosition.mock.calls.at(-1)!;
    const [w, h] = rectangle.setSize.mock.calls.at(-1)!;
    expect(x).toBeLessThanOrEqual(SCREEN.width / 2 - width / 2);
    expect(y).toBeLessThanOrEqual(SCREEN.height / 2 - height / 2);
    expect(x + w).toBeGreaterThanOrEqual(SCREEN.width / 2 + width / 2);
    expect(y + h).toBeGreaterThanOrEqual(SCREEN.height / 2 + height / 2);
    // Any other aboard page, and flight, show no tint.
    drawFieldTint(scene, field, null);
    expect(rectangle.setVisible).toHaveBeenLastCalledWith(false);
    drawFieldTint(scene, { ...field, zoom: null }, "#ff9e94");
    expect(rectangle.setVisible).toHaveBeenLastCalledWith(false);
    expect(scene.add.rectangle).toHaveBeenCalledOnce();
  });
});
