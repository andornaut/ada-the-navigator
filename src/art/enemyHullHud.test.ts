import { describe, expect, it, vi } from "vitest";

import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../data/capitalBosses.ts";
import { enemyGeometryKey } from "../data/enemyIdentity.ts";
import { PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import { enemyHull } from "../model/enemyBody.ts";
import { drawCompactHullHud, drawnHullBounds, hasCompactHullHud } from "./enemyHullHud.ts";

const engaged = {
  archetype: "capital",
  disabled: false,
  engaged: true,
  fleeing: false,
  hp: 16,
  returning: false,
  salvaged: false,
} as const;

describe("compact hull HUD", () => {
  it("admits only the four engaged ordinary hull classes", () => {
    for (const archetype of ["platform", "frigate", "capital", "hostileStation"] as const) {
      expect(hasCompactHullHud("ordinary", { ...engaged, archetype })).toBe(true);
    }
    for (const change of [
      { archetype: "fighter" } as const,
      { disabled: true },
      { engaged: false },
      { fleeing: true },
      { hp: 0 },
      { returning: true },
      { salvaged: true },
    ]) {
      expect(hasCompactHullHud("ordinary", { ...engaged, ...change })).toBe(false);
    }
  });

  it("reserves every named boss for the large HUD regardless of engagement", () => {
    for (const id of [
      ANDROMEDA_REDACT.id,
      CARTWHEEL_CLAIM.id,
      NEEDLE_CADENCE.id,
      PHANTOM_FLAGSHIP,
      SUNFLOWER_CAPITAL_BOSS.id,
      WHIRLPOOL_CAPITAL_BOSS.id,
    ]) {
      expect(hasCompactHullHud(id, engaged)).toBe(false);
    }
  });

  it("draws one bar at the hull bounds with fill proportional to hull HP", () => {
    const ink = { fillRect: vi.fn(), fillStyle: vi.fn() };
    drawCompactHullHud(ink, { bottom: 230, left: 250, right: 350, top: 150 }, 16, 64);
    expect(ink.fillRect.mock.calls).toEqual([
      [268, 139, 64, 8],
      [269, 140, 15.5, 6],
    ]);
  });

  it("keeps a partially visible hull's bar in the camera and omits wholly clipped hulls", () => {
    const ink = { fillRect: vi.fn(), fillStyle: vi.fn() };
    const left = { bottom: 20, left: -25, right: 5, top: -10 };
    drawCompactHullHud(ink, { ...left, right: 0 }, 16, 16);
    drawCompactHullHud(ink, { ...left, bottom: 0 }, 16, 16);
    drawCompactHullHud(ink, left, 16, 16);
    expect(ink.fillRect.mock.calls).toEqual([
      [0, 0, 64, 8],
      [1, 1, 62, 6],
    ]);
  });

  it("sets every compact hull's bar 3 px above its drawn outline at every heading", () => {
    const point = { x: 640, y: 360 };
    const keys = new Set<string>();
    for (const position of [1, 2, 3, 4, 5, 6] as const) {
      for (const archetype of ["platform", "frigate", "capital", "hostileStation"] as const) {
        keys.add(enemyGeometryKey({ archetype, id: "ordinary" }, position));
        for (let heading = 0; heading < 16; heading++) {
          const angle = (heading * Math.PI) / 8;
          const facing = { x: Math.cos(angle), y: Math.sin(angle) };
          const outline = enemyHull({ archetype, facing, id: "ordinary" }, position)!;
          const top = Math.min(...outline.flat().map((vertex) => point.y + vertex.y));
          const ink = { fillRect: vi.fn(), fillStyle: vi.fn() };
          drawCompactHullHud(ink, drawnHullBounds(point, outline), 1, 1);
          const [x, y, width, height] = ink.fillRect.mock.calls[0]!;
          const xs = outline.flat().map((vertex) => point.x + vertex.x);
          expect(y + height).toBeCloseTo(top - 3, 9);
          expect(x + width / 2).toBeCloseTo((Math.min(...xs) + Math.max(...xs)) / 2, 9);
        }
      }
    }
    expect([...keys].sort()).toEqual([
      "capital",
      "capitalBroad",
      "capitalCrossbow",
      "capitalForked",
      "capitalManta",
      "capitalOutrigger",
      "frigate",
      "frigateTwin",
      "hostileStation",
      "hostileStationAndromeda",
      "hostileStationPhantom",
      "platform",
    ]);
  });
});
