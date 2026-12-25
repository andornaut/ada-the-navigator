import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { TRAIL_RULES } from "../data/featureTrails.ts";
import { armPoint, trailLayout } from "../model/index.ts";
import { GALAXY_MANIFESTS, publicJson } from "../testing/publicArt.ts";
import { featureSprite, galaxyLoadsAtOnce } from "./artManifest.ts";
import type { FeaturePart } from "./featureMesh.ts";
import { readSpentRocks, readSpentRocksArt } from "./spentRocks.ts";
import type { SheetSprite } from "./spriteMesh.ts";
import { vectorSheet } from "./svg/sheet.ts";

const MANIFEST = GALAXY_MANIFESTS.get(2)!;
const DATA = publicJson(MANIFEST.links.spentRocks!) as Record<string, unknown>;
const ART = readSpentRocksArt(DATA)!;
const SPRITES = MANIFEST.assets.filter(featureSprite) as readonly SheetSprite[];
const TEXT = readFileSync(new URL(`../../public${SPRITES[0]!.path}`, import.meta.url), "utf8");
const SHEET = vectorSheet(TEXT)!;
const LAYOUT = trailLayout(TRAIL_RULES, 11, [{ id: "hub", place: { x: 0, y: 9000 } }]);
const build = () =>
  readSpentRocks(SPRITES, SHEET, DATA)!
    .parts(LAYOUT, TRAIL_RULES)
    .map(({ build: make }) => make(() => false)!);
const ALL = { bottom: 1e5, cleared: 0, left: -1e5, right: 1e5, seconds: 0, top: -1e5 };

/** The listed sprites: each one's pivot in world units, its box in screen px and its texture box. */
function rocks(part: FeaturePart) {
  return Array.from({ length: part.quads }, (_, quad) => {
    const [first, , , last] = [0, 1, 2, 6].map((corner) => {
      const at = part.indices[quad * 8 + corner]! * 4;
      const [x, y, u, v] = part.vertices.subarray(at, at + 4) as unknown as number[];
      return { u: u!, v: v!, x: x!, y: y! };
    });
    const x = Math.round(first!.u * SHEET.size.width);
    const sprite = SPRITES.find(({ id }) => SHEET.box(id)!.x === x)!;
    const sx = first!.x + sprite.pivot!.x * sprite.displayWidth!;
    const sy = first!.y + sprite.pivot!.y * sprite.displayHeight!;
    return { first: first!, last: last!, sprite, x: sy + sx / 2, y: sy - sx / 2 };
  });
}

describe("spent rocks", () => {
  it("rejects data, a sheet or sprites it cannot draw", () => {
    const trail = DATA.trail as Record<string, unknown>;
    for (const wrong of [
      { version: 2 },
      { sprites: ["spent-rock-large-0"] },
      { trail: { ...trail, clear: -1 } },
      { trail: { ...trail, rocks: [[0, 0, 0, 99]] } },
    ]) {
      expect(readSpentRocksArt({ ...DATA, ...wrong }), JSON.stringify(wrong)).toBeUndefined();
    }
    expect(readSpentRocks(SPRITES, undefined, DATA)).toBeUndefined();
    expect(readSpentRocks(SPRITES.slice(1), SHEET, DATA)).toBeUndefined();
    const wider = [{ ...SPRITES[0]!, width: 1 }, ...SPRITES.slice(1)];
    expect(readSpentRocks(wider, SHEET, DATA)).toBeUndefined();
  });

  it("draws every sprite from one sheet, which none of them loads alone", () => {
    expect(SPRITES.map(({ id }) => id)).toEqual(ART.sprites);
    expect(new Set(SPRITES.map(({ path }) => path)).size).toBe(1);
    expect(
      (SPRITES as unknown as Parameters<typeof galaxyLoadsAtOnce>[0][]).some(galaxyLoadsAtOnce),
    ).toBe(false);
    expect(ART.patch.length).toBeLessThanOrEqual(TRAIL_RULES.lookalikes.length);
    expect(ART.patch.width).toBeLessThanOrEqual(TRAIL_RULES.lookalikes.width);
    expect(ART.trail.width).toBe(TRAIL_RULES.armWidth);
  });

  it("stands every rock upright and whole at its display size", () => {
    for (const part of build()) {
      part.fill(ALL);
      for (const { first, last, sprite } of rocks(part)) {
        expect(last.x - first.x).toBeCloseTo(sprite.displayWidth!, 2);
        expect(last.y - first.y).toBeCloseTo(sprite.displayHeight!, 2);
        expect((last.u - first.u) * SHEET.size.width).toBeCloseTo(sprite.width, 2);
        expect((first.v - last.v) * SHEET.size.height).toBeCloseTo(sprite.height, 2);
      }
    }
  });

  it("thickens towards the hub, clear of it and never past a tip", () => {
    const [part] = build();
    part!.fill(ALL);
    const all = rocks(part!);
    const near = (out: number) =>
      LAYOUT.trails[0]!.arms.reduce((sum, arm) => {
        const at = armPoint(arm, out);
        return sum + all.filter(({ x, y }) => Math.hypot(x - at.x, y - at.y) < 1200).length;
      }, 0);
    expect(near(2000)).toBeGreaterThan(near(4400));
    expect(near(4400)).toBeGreaterThan(near(6800));
    const distances = all.map(({ x, y }) => Math.hypot(x, y));
    expect(Math.min(...distances)).toBeGreaterThanOrEqual(ART.trail.clear - 0.1);
    expect(Math.max(...distances)).toBeLessThan(TRAIL_RULES.armLength + TRAIL_RULES.armWidth / 2);
  });

  it("ends each arm at the hub, so no rock lies over another", () => {
    const [part] = build();
    part!.fill(ALL);
    // A circle inside each sprite, on screen.
    const circles = rocks(part!).map(({ first, last }) => ({
      r: 0.45 * Math.min(last.x - first.x, last.y - first.y),
      x: (first.x + last.x) / 2,
      y: (first.y + last.y) / 2,
    }));
    let closest = Infinity;
    for (const [index, a] of circles.entries()) {
      for (const b of circles.slice(0, index)) {
        closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r);
      }
    }
    expect(closest).toBeGreaterThanOrEqual(0);
    expect(closest).toBeLessThan(Infinity);
  });

  it("lists every rock a view shows and few it does not, and each lookalike whole", () => {
    const [part, lookalike] = build();
    const view = { ...ALL, bottom: 180, left: -360, right: 360, top: -180 };
    const inside = ({ first, last }: ReturnType<typeof rocks>[number]) =>
      last.x >= view.left && first.x <= view.right && last.y >= view.top && first.y <= view.bottom;
    part!.fill(view);
    const near = rocks(part!);
    expect(near.length).toBeGreaterThan(20);
    part!.fill(ALL);
    expect(rocks(part!).filter(inside)).toEqual(near);
    lookalike!.fill(ALL);
    expect(lookalike!.quads).toBe(ART.patch.rocks.length);
  });
});
