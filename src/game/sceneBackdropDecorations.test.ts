import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { BACKDROP_DEPTH } from "../art/drawOrder.ts";
const source = ts.createSourceFile(
  "sceneBackdrop.ts",
  readFileSync(new URL("./sceneBackdrop.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const names = ["drawDecorations", "backdropItem", "drawBackdropLayers"];
const code = source.statements
  .filter((node) => ts.isFunctionDeclaration(node) && names.includes(node.name?.text ?? ""))
  .map((node) => node.getText(source).replace(/^export /u, ""))
  .join("\n");
function fixture() {
  const image = {
    destroy: vi.fn(),
    setAngle: vi.fn().mockReturnThis(),
    setDepth: vi.fn().mockReturnThis(),
    setDisplaySize: vi.fn().mockReturnThis(),
    setOrigin: vi.fn().mockReturnThis(),
    setPosition: vi.fn().mockReturnThis(),
    setRenderNodeRole: vi.fn().mockReturnThis(),
    setVertexRoundMode: vi.fn().mockReturnThis(),
    setVisible: vi.fn().mockReturnThis(),
  };
  const scene = {
    add: { image: vi.fn(() => image) },
    arrival: { draws: () => true, full: () => true, makes: vi.fn(() => true) },
    backdropItems: new Map(),
    backdropRules: {},
    cameras: { main: { backgroundColor: { alpha: 255 } } },
    galaxyBackdrops: new Map(),
    model: { galaxyMapShownInFlight: false },
    shell: { setBackdropPlates: vi.fn() },
    starImages: [],
    textures: { exists: vi.fn((key: string) => key === "d"), remove: vi.fn() },
  };
  const item: Record<string, unknown> = {
    asset: "d",
    height: 1650,
    id: "0,0",
    rotation: -18,
    width: 2200,
    x: 1,
    y: 2,
  };
  const view = vi.fn(() => [item]);
  // The zoomed field's view: the play view divided by the zoom.
  const fieldView = vi.fn((_scene: unknown, zoom: number | null) =>
    zoom === null ? [720, 360] : [720 / zoom, 360 / zoom],
  );
  const mesh = {
    setAngle: vi.fn().mockReturnThis(),
    setPosition: vi.fn().mockReturnThis(),
    setScale: vi.fn().mockReturnThis(),
    setVisible: vi.fn().mockReturnThis(),
  };
  const decorationItem = vi.fn(() => mesh);
  const context = createContext({
    BACKDROP_DEPTH,
    decorationItem,
    decorationMeshes: new WeakMap(),
    drawFarItems: vi.fn(),
    drawPlates: vi.fn(),
    drawSky: vi.fn(),
    drawStars: vi.fn(),
    drawStreaks: vi.fn(),
    fieldView,
    viewDecorations: view,
  });
  runInContext(ts.transpile(code), context);
  return {
    decorationItem,
    draw: context.drawDecorations as (
      s: unknown,
      g: unknown,
      b: unknown,
      c: unknown,
      u: unknown,
    ) => void,
    fieldView,
    image,
    item,
    layers: context.drawBackdropLayers as (s: unknown, f: unknown) => void,
    mesh,
    scene,
    view,
  };
}
describe("production rare decoration drawing", () => {
  it("reuses images and shared textures with recipe size, angle and background-only depth", () => {
    const f = fixture();
    const used = new Set();
    f.draw(f.scene, 1, {}, [0, 0], used);
    f.draw(f.scene, 1, {}, [0, 0], used);
    expect(f.scene.add.image).toHaveBeenCalledOnce();
    expect(f.image.setDisplaySize).toHaveBeenCalledWith(2200, 1650);
    expect(f.image.setAngle).toHaveBeenCalledWith(-18);
    expect(f.image.setRenderNodeRole).toHaveBeenCalledWith(
      "BatchHandler",
      "BatchHandlerQuadSingle",
    );
    expect(f.image.setDepth).toHaveBeenCalledWith(BACKDROP_DEPTH.decorations);
    expect(BACKDROP_DEPTH.decorations).toBeGreaterThan(BACKDROP_DEPTH.far);
    expect(BACKDROP_DEPTH.decorations).toBeLessThan(BACKDROP_DEPTH.planets);
    expect(f.scene.textures.remove).not.toHaveBeenCalled();
  });
  it("draws a decoration with known outlines as a mesh of its size, without its quad", () => {
    const f = fixture();
    const bodies = [{}];
    f.view.mockReturnValue([{ ...f.item, bodies }]);
    const used = new Set<string>();
    f.scene.arrival.makes.mockReturnValueOnce(false);
    f.draw(f.scene, 1, {}, [0, 0], used);
    expect(f.decorationItem).not.toHaveBeenCalled();
    f.draw(f.scene, 1, {}, [0, 0], used);
    expect(f.decorationItem).toHaveBeenCalledWith(
      f.scene,
      "backdrop-decoration-1-0,0",
      "d",
      bodies,
    );
    expect(f.mesh.setPosition).toHaveBeenCalledWith(1, 2);
    expect(f.mesh.setScale).toHaveBeenCalledWith(2200, 1650);
    expect(f.mesh.setAngle).toHaveBeenCalledWith(-18);
    expect(f.scene.add.image).not.toHaveBeenCalled();
    expect([...used]).toEqual(["backdrop-decoration-1-0,0"]);
  });
  it("skips missing textures and the original in-flight galaxy-map exception", () => {
    const f = fixture();
    f.scene.model.galaxyMapShownInFlight = true;
    f.draw(f.scene, 1, {}, [0, 0], new Set());
    expect(f.view).not.toHaveBeenCalled();
    f.scene.model.galaxyMapShownInFlight = false;
    f.scene.textures.exists.mockReturnValue(false);
    f.draw(f.scene, 1, {}, [0, 0], new Set());
    expect(f.scene.add.image).not.toHaveBeenCalled();
  });
  it("fills the camera only while no sky shows", () => {
    const f = fixture();
    const fill = f.scene.cameras.main.backgroundColor;
    const scene = { ...f.scene, skyImage: { setVisible: vi.fn(), visible: true } };
    f.layers(scene, null);
    expect(fill.alpha).toBe(0);
    scene.skyImage.visible = false;
    f.layers(scene, null);
    expect(fill.alpha).toBe(255);
  });
  it("releases stale instances on leaving space without deleting shared asset textures", () => {
    const f = fixture();
    f.draw(f.scene, 1, {}, [0, 0], new Set());
    f.layers(f.scene, null);
    expect(f.image.destroy).toHaveBeenCalledOnce();
    expect(f.scene.backdropItems.size).toBe(0);
    expect(f.scene.textures.remove).not.toHaveBeenCalled();
  });
  it("releases prior instances when the map opens", () => {
    const f = fixture();
    f.draw(f.scene, 1, {}, [0, 0], new Set());
    f.scene.model.galaxyMapShownInFlight = true;
    f.scene.galaxyBackdrops.set(1, {});
    f.layers(f.scene, { camera: [0, 0], galaxy: 1, zoom: null });
    expect(f.image.destroy).toHaveBeenCalledOnce();
    expect(f.scene.backdropItems.size).toBe(0);
  });
  it("draws an aboard galaxy's layers for its camera over the zoomed field's view", () => {
    const f = fixture();
    const backdrop = {};
    f.scene.galaxyBackdrops.set(4, backdrop);
    f.layers(f.scene, { camera: [120, -40], galaxy: 4, zoom: 0.35 });
    expect(f.fieldView).toHaveBeenCalledWith(f.scene, 0.35);
    expect(f.view).toHaveBeenCalledWith(backdrop, [120, -40], [720 / 0.35, 360 / 0.35]);
    expect(f.image.setVisible).toHaveBeenCalledWith(true);
    f.layers(f.scene, null);
    expect(f.image.destroy).toHaveBeenCalledOnce();
  });
});
