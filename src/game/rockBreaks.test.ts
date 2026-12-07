import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { drawnRockId, rockArt } from "../art/asteroidArt.ts";
import { ASTEROID_ART } from "../data/asteroidCatalog.ts";
import { rockFrame } from "../model/asteroids.ts";
import type { FlightEvent } from "../model/types.ts";
import type { RockBreak } from "./sceneEffects.ts";

// Execute the production break start without starting Phaser's DOM renderer.
const source = ts.createSourceFile(
  "sceneEffects.ts",
  readFileSync(new URL("./sceneEffects.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const startCode = source.statements
  .filter(
    (node) =>
      ts.isFunctionDeclaration(node) &&
      ["startRockBreaks", "drawRockBreaks"].includes(node.name?.text ?? ""),
  )
  .map((node) => node.getText(source).replace(/^export /u, ""))
  .join("\n");

function effectsFixture(events: readonly FlightEvent[]) {
  const sprite = {
    destroy: vi.fn(),
    setAlpha: vi.fn().mockReturnThis(),
    setDepth: vi.fn().mockReturnThis(),
    setDisplaySize: vi.fn().mockReturnThis(),
    setOrigin: vi.fn().mockReturnThis(),
    setPosition: vi.fn().mockReturnThis(),
    setTint: vi.fn().mockReturnThis(),
    setVisible: vi.fn().mockReturnThis(),
  };
  const image = vi.fn(() => sprite);
  const state = vi.fn(() => ({ alpha: 0.6, scale: 0.75, tint: 0x444444 }));
  const rockFrameTexture = vi.fn(() => "fallback-texture");
  const context = createContext({
    drawnRockId,
    keylineSprite: vi.fn(),
    playDepth: () => 5,
    reducedAt: state,
    rockArt,
    rockFrame,
    rockFrameTexture,
  });
  runInContext(
    ts.transpileModule(startCode, { compilerOptions: { target: ts.ScriptTarget.ES2023 } })
      .outputText,
    context,
  );
  const scene = {
    add: { image },
    asteroidArt: ASTEROID_ART,
    destruction: { archetypes: { fighter: {} } },
    enemySprites: new Map(),

    model: { flightEvents: events, state: { flight: { seed: 314, time: 12.5 } } },
    project: ({ x, y }: { x: number; y: number }) => ({ x: x + 1, y: y + 2 }),
    reducedMotion: false,
    rockBreaks: [] as RockBreak[],
    time: { now: 1050 },
  };
  return { context, image, rockFrameTexture, scene, sprite, state };
}

describe("rock breaks", () => {
  it("break a crystal rock as its variant and a plain rock as itself, in the frame they showed", () => {
    const destroyed = (asteroid: string, crystals?: "full" | "small"): FlightEvent => ({
      asteroid,
      ...(crystals ? { crystals } : {}),
      id: `rock:${asteroid}:${crystals ?? "plain"}`,
      type: "asteroidDestroyed",
      x: 10,
      y: 20,
    });
    const { context, scene } = effectsFixture([
      destroyed("asteroid-m3", "full"),
      destroyed("asteroid-l2", "small"),
      destroyed("asteroid-m3"),
    ]);
    context.startRockBreaks(scene, 1000);
    const fallback = scene.rockBreaks.map(({ id, source }) => {
      if (!("art" in source)) {
        throw new Error("Expected undrawn fallback");
      }
      return { ...source, id };
    });
    expect(fallback.map((entry) => entry.art.id)).toEqual([
      "asteroid-m3-crystals-full",
      "asteroid-l2-crystals-small",
      "asteroid-m3",
    ]);
    for (const entry of fallback) {
      const plain = rockArt(entry.art.id.replace(/-crystals-(?:small|full)$/u, ""))!;
      expect(entry.frame).toBe(rockFrame(plain, 314, false, entry.id, 12.5));
    }
  });

  it("applies the existing animation to a recorded texture frame, pivot and scale", () => {
    const { context, image, rockFrameTexture, scene, sprite, state } = effectsFixture([]);
    const source = {
      frame: "exact",
      height: 44,
      originX: 0.3,
      originY: 0.65,
      texture: "rim",
      width: 60,
    };
    scene.rockBreaks.push({ at: { x: 12, y: 15 }, id: "rock", source, startedMs: 1000 });
    context.drawRockBreaks(scene);
    expect(state).toHaveBeenCalledExactlyOnceWith(scene.destruction, {}, 50);
    expect(image).toHaveBeenCalledExactlyOnceWith(0, 0, "rim", "exact");
    expect(sprite.setOrigin).toHaveBeenCalledExactlyOnceWith(0.3, 0.65);
    expect(sprite.setDisplaySize).toHaveBeenCalledExactlyOnceWith(45, 33);
    expect(sprite.setPosition).toHaveBeenCalledExactlyOnceWith(13, 17);
    expect(sprite.setAlpha).toHaveBeenCalledExactlyOnceWith(0.6);
    expect(sprite.setTint).toHaveBeenCalledExactlyOnceWith(0x444444);
    expect(rockFrameTexture).not.toHaveBeenCalled();
  });
});
