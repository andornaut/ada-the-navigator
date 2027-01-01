import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  craftFrame,
  craftHeading,
  readStrandedCraft,
  readTowedStoryCraft,
  STRANDED_CRAFT,
  type StrandedCraftArt,
  strandedCraftId,
  towCurve,
  type TowFrame,
  towOffset,
} from "../art/index.ts";
import { carriedItemName } from "../data/itemNames.ts";
import { JOB_POOL, JOB_TUNING } from "../data/jobs.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { ART_MANIFEST, GALAXY_MANIFESTS } from "../testing/publicArt.ts";

const json = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../public${path}`, import.meta.url), "utf8"));
const manifest = ART_MANIFEST as unknown as { assets: TowFrame[]; tow: string };
const tow = json(manifest.tow);

/** A galaxy's stranded craft from its own manifest's `tow` data and assets. */
const galaxyCraft = (galaxy: GalaxyNumber): Map<string, StrandedCraftArt> => {
  const own = GALAXY_MANIFESTS.get(galaxy)!;
  return readStrandedCraft(json(own.tow!), own.assets as unknown as TowFrame[]);
};
const POOL = Object.entries(JOB_POOL).map(([galaxy, pool]) => ({
  galaxy: Number(galaxy) as GalaxyNumber,
  items: pool.craft,
}));
const BLINKERS = [
  "stranded-lamp-buoy",
  "stranded-needle-pod",
  "stranded-ore-pod",
  "stranded-seed-pod",
  "stranded-traveler-pod",
  "stranded-whirlpool-pod",
];

describe("tow art", () => {
  it("names a stranded craft for each galaxy's rescue items", () => {
    for (const { galaxy, items } of POOL) {
      expect(Object.keys(STRANDED_CRAFT[galaxy] ?? {}), `galaxy ${galaxy}`).toEqual(
        expect.arrayContaining([...items]),
      );
    }
    expect(strandedCraftId(1, "an ore pod")).toBeUndefined();
    expect(strandedCraftId(1, "constructor")).toBeUndefined();
  });

  it("resolves each galaxy's rescue items to its own craft at 16 headings", () => {
    for (const { galaxy, items } of POOL) {
      const craft = galaxyCraft(galaxy);
      for (const item of items) {
        const art = craft.get(strandedCraftId(galaxy, item)!);
        expect(art, `${galaxy} ${item}`).toBeDefined();
        expect(art!.frames).toHaveLength(16);
        expect(art!.tow).toHaveLength(16);
      }
    }
  });

  it("shows the saucer for a job saved under its earlier name", () => {
    expect(strandedCraftId(4, "a stuck glider")).toBe(strandedCraftId(4, "a stuck saucer"));
    expect(carriedItemName("a stuck glider")).toBe("Stuck saucer");
  });

  it("tows the pilot's ship by its nose, once its jets file has loaded", () => {
    const own = GALAXY_MANIFESTS.get(2)!.assets as unknown as TowFrame[];
    const id = strandedCraftId(2, "the pilot's ship")!;
    const art = readTowedStoryCraft(id, json("/art/cartwheel/friendly-blocker-jets.json"), own)!;
    expect(art.frames.map(([frame]) => frame!.id)).toEqual(
      art.frames.map((_, k) => `craft-blocker-${k}`),
    );
    expect(art.tow).toHaveLength(16);
    expect(readTowedStoryCraft(id, undefined, own)).toBeUndefined();
  });

  it("blinks the pods and the lamp buoy a then b every 700 ms, and draws the rest in one frame", () => {
    const blinkers: string[] = [];
    for (const { galaxy } of POOL) {
      for (const [id, art] of galaxyCraft(galaxy)) {
        const ids = art.frames.map((set) => set.map((frame) => frame.id));
        if (ids.every((set) => set.length === 2)) {
          blinkers.push(id);
          expect(art.frameMs, id).toBe(700);
          expect(ids).toEqual(ids.map((_, k) => [`craft-${id}-${k}-a`, `craft-${id}-${k}-b`]));
          expect(craftFrame(art, 5, false, 700).id).toBe(`craft-${id}-5-b`);
          expect(craftFrame(art, 5, true, 700).id).toBe(`craft-${id}-5-a`);
        } else {
          expect(ids, id).toEqual(ids.map((_, k) => [`craft-${id}-${k}`]));
        }
      }
    }
    expect(blinkers.sort()).toEqual(BLINKERS);
  });

  it("puts every heading's tow point inside its frame", () => {
    for (const { galaxy } of POOL) {
      for (const [id, art] of galaxyCraft(galaxy)) {
        art.tow.forEach((point, k) => {
          const frame = art.frames[k]![0]!;
          const inside =
            Number.isFinite(point.x) &&
            Number.isFinite(point.y) &&
            point.x >= 0 &&
            point.x <= frame.width &&
            point.y >= 0 &&
            point.y <= frame.height;
          expect(inside, `${id} ${k}`).toBe(true);
        });
      }
    }
  });

  it("leaves out a craft with a missing heading frame", () => {
    const partial = manifest.assets.filter(({ id }) => id !== "craft-stranded-hauler-7");
    expect(readStrandedCraft(tow, partial).has("stranded-hauler")).toBe(false);
  });

  it("faces the craft toward Ada and offsets the tow point in display px", () => {
    expect(craftHeading({ x: 0, y: 0 }, { x: 10, y: 0 })).toBe(0);
    expect(craftHeading({ x: 0, y: 0 }, { x: 0, y: 10 })).toBe(4);
    const pod = readStrandedCraft(tow, manifest.assets).get("stranded-ore-pod")!;
    const frame = pod.frames[2]![0]!;
    // Heading 2's tow point at (36, 48.986) of the 72 px frame, shown at 31.5 px.
    expect(towOffset(pod, frame, 2).x).toBeCloseTo(0, 9);
    expect(towOffset(pod, frame, 2).y).toBeCloseTo((48.986 - 36) * (31.5 / 72), 9);
  });

  it("draws the line straight when taut and sagged by sqrt(3 d (L - d) / 8) when slack", () => {
    const length = JOB_TUNING.tow.line;
    const still = { x: 0, y: 0 };
    const taut = towCurve(length, still, { x: 0, y: 0 }, { x: length, y: 0 });
    expect(taut.every(({ y }) => Math.abs(y) < 1e-9)).toBe(true);
    const chord = 40;
    const slack = towCurve(length, still, { x: 0, y: 0 }, { x: chord, y: 0 });
    const middle = slack[(slack.length - 1) / 2]!;
    expect(middle.x).toBeCloseTo(chord / 2, 9);
    // With no sideways velocity it sags screen-down: world +y here.
    expect(middle.y).toBeCloseTo(Math.sqrt((3 * chord * (length - chord)) / 8), 9);
    // Away from Ada's sideways velocity.
    const moving = towCurve(length, { x: 0, y: 50 }, { x: 0, y: 0 }, { x: chord, y: 0 });
    expect(moving[(moving.length - 1) / 2]!.y).toBeLessThan(0);
  });
});
