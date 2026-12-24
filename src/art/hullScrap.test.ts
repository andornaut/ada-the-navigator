import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { SCRAP_RULES } from "../data/featureTrails.ts";
import { GALAXY_MANIFESTS } from "../testing/publicArt.ts";
import { featureSprite } from "./artManifest.ts";
import { readHullScrap } from "./hullScrap.ts";
import type { SheetSprite } from "./spriteMesh.ts";
import { vectorSheet } from "./svg/sheet.ts";

const PLATES = GALAXY_MANIFESTS.get(1)!.assets.filter(featureSprite) as readonly SheetSprite[];
const TEXT = readFileSync(new URL(`../../public${PLATES[0]!.path}`, import.meta.url), "utf8");
const SHEET = vectorSheet(TEXT)!;
const SCRAP = readHullScrap(PLATES, SHEET)!;
const ALL = { bottom: 1e5, cleared: 0, left: -1e5, right: 1e5, seconds: 0, top: -1e5 };

/** The plates of one seed's scrap: each one's sprite, box in screen px and place in world units. */
function plates(seed: number) {
  const part = SCRAP.scatter(seed, { id: "salvagers", place: { x: 0, y: 0 } });
  part.fill(ALL);
  return Array.from({ length: part.quads }, (_, quad) => {
    const [first, last] = [0, 6].map((corner) => {
      const at = part.indices[quad * 8 + corner]! * 4;
      const [x, y, u, v] = part.vertices.subarray(at, at + 4) as unknown as number[];
      return { u: u! * SHEET.size.width, v: (1 - v!) * SHEET.size.height, x: x!, y: y! };
    });
    const sprite = PLATES.find(({ id }) => {
      const box = SHEET.box(id)!;
      return Math.abs(box.x - first!.u) < 0.1 && Math.abs(box.y - first!.v) < 0.1;
    })!;
    const sx = (first!.x + last!.x) / 2;
    const sy = (first!.y + last!.y) / 2;
    return { first: first!, id: sprite.id, last: last!, sprite, x: sy + sx / 2, y: sy - sx / 2 };
  });
}

describe("hull scrap", () => {
  it("draws none without its sheet or a sprite the sheet holds", () => {
    expect(PLATES).toHaveLength(12);
    expect(readHullScrap(PLATES, undefined)).toBeUndefined();
    expect(readHullScrap([], SHEET)).toBeUndefined();
    expect(readHullScrap([{ ...PLATES[0]!, id: "none" }], SHEET)).toBeUndefined();
  });

  it("places every plate at its distance, spaced out and with none over another", () => {
    const [least, most] = SCRAP_RULES.distance;
    for (let seed = 1; seed <= 200; seed++) {
      const all = plates(seed);
      expect(all, `seed ${seed}`).toHaveLength(SCRAP_RULES.count);
      // Each sprite twice: none a third time before all are placed.
      expect(new Set(all.slice(0, 12).map(({ id }) => id)).size).toBe(12);
      expect(new Set(all.slice(12).map(({ id }) => id)).size).toBe(12);
      for (const [index, a] of all.entries()) {
        const out = Math.hypot(a.x, a.y);
        expect(out).toBeGreaterThan(least - 0.1);
        expect(out).toBeLessThan(most + 0.1);
        for (const b of all.slice(0, index)) {
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(SCRAP_RULES.spacing - 0.1);
          const apart =
            Math.max(a.first.x - b.last.x, b.first.x - a.last.x) > -0.1 ||
            Math.max(a.first.y - b.last.y, b.first.y - a.last.y) > -0.1;
          expect(apart, `seed ${seed}: ${a.id} over ${b.id}`).toBe(true);
        }
      }
    }
  });

  it("stands every plate upright at its display size, and lies thicker near the yard", () => {
    const [least, most] = SCRAP_RULES.distance;
    const middle = (least + most) / 2;
    let near = 0;
    let far = 0;
    for (let seed = 1; seed <= 50; seed++) {
      for (const { first, last, sprite, x, y } of plates(seed)) {
        expect(last.x - first.x).toBeCloseTo(sprite.displayWidth!, 2);
        expect(last.y - first.y).toBeCloseTo(sprite.displayHeight!, 2);
        expect(last.u - first.u).toBeCloseTo(sprite.width, 1);
        expect(last.v - first.v).toBeCloseTo(sprite.height, 1);
        near += Math.hypot(x, y) < middle ? 1 : 0;
        far += Math.hypot(x, y) < middle ? 0 : 1;
      }
    }
    const share = (count: number, from: number, to: number) => count / (to ** 2 - from ** 2);
    expect(share(near, least, middle)).toBeGreaterThan(1.3 * share(far, middle, most));
  });

  it("scatters the same plates again for the same seed, and others for another", () => {
    expect(plates(7)).toEqual(plates(7));
    expect(plates(8)).not.toEqual(plates(7));
  });
});
