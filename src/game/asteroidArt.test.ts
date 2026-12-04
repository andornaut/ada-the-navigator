import { describe, expect, it } from "vitest";

import {
  asteroidFiles,
  asteroidOutline,
  backdropRock,
  backdropTint,
  drawnRockId,
  driftChips,
  footprintOutline,
  frameSilhouette,
  playDepth,
  rockArt,
} from "../art/asteroidArt.ts";
import { readBackdropRules } from "../art/index.ts";
import { ASTEROID_ART } from "../data/asteroidCatalog.ts";
import { hashUnit } from "../lib/index.ts";
import type { Vec } from "../model/types.ts";
import { CORE_MANIFEST, publicJson } from "../testing/publicArt.ts";

const ART = ASTEROID_ART;
const RULES = readBackdropRules(publicJson(CORE_MANIFEST.backdropLayers as string))!;

describe("footprint outlines", () => {
  it("outlines only the union boundary of a footprint with several parts", () => {
    const rock = ART.asteroids.find((entry) => entry.frames[0]!.footprint.length > 1)!;
    const footprint = rock.frames[0]!.footprint;
    const outline = asteroidOutline(footprint);
    const span = ([a, b]: readonly [Vec, Vec]) => Math.hypot(b.x - a.x, b.y - a.y);
    const perimeter = outline.parts
      .flatMap((part) => part.map((at, index) => [at, part[(index + 1) % part.length]!] as const))
      .reduce((sum, edge) => sum + span(edge), 0);
    const drawn = outline.edges.reduce((sum, edge) => sum + span(edge), 0);
    expect(outline.parts).toHaveLength(footprint.length);
    expect(drawn).toBeLessThan(perimeter);
    expect(drawn).toBeGreaterThan(perimeter / 3);
    expect(footprintOutline(rock, 0)).toBe(footprintOutline(rock, 0));
  });

  it("projects the world footprint to display px about the pivot, inside the drawn rock", () => {
    for (const rock of ART.asteroids) {
      const points = footprintOutline(rock, 0).parts.flat();
      const drawn = frameSilhouette(rock, 0).flat();
      const [first] = rock.frames[0]!.footprint[0]!;
      expect(points[0]!.x).toBeCloseTo(first!.x - first!.y);
      expect(points[0]!.y).toBeCloseTo((first!.x + first!.y) / 2);
      // The base sits within the silhouette's horizontal extent.
      const xs = drawn.map((at) => at.x);
      for (const at of points) {
        expect(at.x, rock.id).toBeGreaterThanOrEqual(Math.min(...xs) - 1);
        expect(at.x, rock.id).toBeLessThanOrEqual(Math.max(...xs) + 1);
      }
    }
  });
});

describe("Art's asteroid sprites", () => {
  it("finds each rock by its own id", () => {
    for (const rock of ART.asteroids) {
      expect(rockArt(rock.id)).toBe(rock);
    }
    expect(rockArt("placeholder-small-0")).toBeUndefined();
  });

  it("scales a frame's silhouette to display px about the pivot", () => {
    const rock = ART.asteroids[0]!;
    const parts = frameSilhouette(rock, 0);
    const scale = rock.display.width / rock.frame.width;
    const [x, y] = [rock.frames[0]!.collision[0]![0]!.x, rock.frames[0]!.collision[0]![0]!.y];
    expect(parts[0]![0]!.x).toBeCloseTo((x - rock.pivot.x * rock.frame.width) * scale);
    expect(parts[0]![0]!.y).toBeCloseTo(
      (y - rock.pivot.y * rock.frame.height) * (rock.display.height / rock.frame.height),
    );
    const xs = parts.flat().map((at: Vec) => at.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(rock.display.width);
  });

  it("trails four shrinking, fading chips behind a drifting rock, outside its silhouette", () => {
    const rock = ART.asteroids.find((entry) => entry.size === "medium")!;
    const chips = driftChips(rock, 3, 0, "drifter", { x: -1, y: 0 });
    expect(chips.map((chip) => [chip.size, chip.alpha])).toEqual([
      [2, 0.9],
      [2, 0.7],
      [1, 0.5],
      [1, 0.35],
    ]);
    const points = frameSilhouette(rock, 0).flat();
    const xs = points.map((at) => at.x);
    const ys = points.map((at) => at.y);
    const left = Math.min(...xs);
    const middle = (Math.min(...ys) + Math.max(...ys)) / 2;
    // Straight left, the ellipse edge is the bounds' left edge: chip i sits 4 + 6.5 i past it,
    // at most 1.5 to either side.
    chips.forEach((chip, index) => {
      expect(chip.x).toBeCloseTo(left - 4 - 6.5 * index);
      expect(Math.abs(chip.y - middle)).toBeLessThanOrEqual(1.5);
    });
    expect(driftChips(rock, 3, 0, "drifter", { x: 0, y: 0 })).toEqual([]);
  });

  it("seeds each rock depth by its own salt on the checker, the near depth on the backdrop hashes", () => {
    for (const rule of [RULES.rocks, RULES.farRocks]) {
      const { cell, salt } = rule;
      const [low, high] = rule.scale;
      let filled = 0;
      for (let x = -30; x < 30; x++) {
        for (let y = -30; y < 30; y++) {
          const id = `${x},${y}`;
          const rock = backdropRock(ART, rule, 9, x, y);
          const even = (x + y) % 2 === 0;
          expect(rock !== null, `${salt} ${id}`).toBe(even && hashUnit(9, id, salt) < rule.chance);
          if (!rock) {
            continue;
          }
          filled++;
          expect(rock.x).toBe((x + hashUnit(9, id, `${salt}-x`)) * cell);
          expect(rock.y).toBe((y + hashUnit(9, id, `${salt}-y`)) * cell);
          expect(rock.scale).toBe(low + hashUnit(9, id, `${salt}-scale`) * (high - low));
          expect(rock.scale).toBeGreaterThanOrEqual(low);
          expect(rock.scale).toBeLessThanOrEqual(high);
        }
      }
      // Every even cell holds a rock, so no two rocks share a cell edge.
      expect(rule).toMatchObject({ chance: 1, checker: true });
      expect(filled, salt).toBe(1800);
    }
    expect(backdropRock(ART, { ...RULES.rocks, checker: false }, 9, 4, 5)).not.toBeNull();
    // The near depth keeps the backdrop salt, so its rocks keep their places.
    expect(RULES.rocks.salt).toBe("backdrop");
    expect(backdropRock(ART, RULES.rocks, 9, 4, 4)).toEqual(
      backdropRock(ART, RULES.rocks, 9, 4, 4),
    );
    expect(backdropRock(ART, RULES.farRocks, 9, 4, 4)).not.toEqual(
      backdropRock(ART, RULES.rocks, 9, 4, 4),
    );
  });

  it("tints the backdrop by galaxy, sorts play objects by pivot y and lists every SVG", () => {
    expect(backdropTint(ART, 1)).toEqual(ART.tints.sunflower);
    expect(backdropTint(ART, 3)).toEqual(ART.tints.whirlpool);
    expect(backdropTint(ART, null)).toEqual(ART.tints.base);
    expect(playDepth(100)).toBeLessThan(playDepth(101));
    expect(playDepth(-50)).toBeGreaterThan(1.9);
    expect(playDepth(5000)).toBeLessThan(3);
    // 204 plain and backdrop SVGs, and 201 crystal frames: eight 24-frame medium variants and nine
    // still large and huge ones.
    expect(asteroidFiles(ART)).toHaveLength(405);
  });

  it("draws a crystal rock as its plain rock's variant for its flag, else the plain rock", () => {
    expect(drawnRockId(ART.crystals, { asteroid: "asteroid-m1", crystals: "small" })).toBe(
      "asteroid-m1-crystals-small",
    );
    expect(drawnRockId(ART.crystals, { asteroid: "asteroid-l3", crystals: "full" })).toBe(
      "asteroid-l3-crystals-full",
    );
    expect(drawnRockId(ART.crystals, { asteroid: "asteroid-m1" })).toBe("asteroid-m1");
    expect(drawnRockId(ART.crystals, { asteroid: "asteroid-s1", crystals: "small" })).toBe(
      "asteroid-s1",
    );
    for (const variant of ART.crystals.rocks) {
      expect(rockArt(variant.id)).toBe(variant);
    }
  });
});
