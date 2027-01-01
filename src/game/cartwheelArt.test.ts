import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  type CartwheelAsset,
  craftArt,
  craftFrameSets,
  enemyJetsPath,
  HUB_PROJECT_ART,
  hubLayers,
  readCraftNose,
  readHubArt,
  readSidecars,
  storyCraftSets,
} from "../art/index.ts";
import { PROJECTS } from "../data/projects.ts";
import { STORY_NOSES, STORY_SHIP_CRAFT } from "../data/storyShips.ts";
import { ART_MANIFEST, CORE_MANIFEST, GALAXY_MANIFESTS } from "../testing/publicArt.ts";

const json = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../public${path}`, import.meta.url), "utf8"));
// A story craft's jets file, from Cartwheel's sidecars map or the core one (the miner's).
const cartwheelJets = (craft: string) =>
  (enemyJetsPath(GALAXY_MANIFESTS.get(2)!.sidecars, craft) ??
    enemyJetsPath(readSidecars(CORE_MANIFEST.sidecars)!, craft))!;
const manifest = ART_MANIFEST as unknown as {
  assets: CartwheelAsset[];
};
const assets = manifest.assets;
describe("Cartwheel art", () => {
  it("leaves out of the core manifest, which loads at boot, every galaxy's own art", () => {
    const boot = CORE_MANIFEST.assets.map(({ id }) => id);
    expect(
      boot.filter((id) =>
        /^(outpost-|mooring-buoy-|cartwheel-debris-|whale-calf-|whirlpool-)/.test(id),
      ),
    ).toEqual([]);
    // The craft and whales several galaxies draw.
    expect(
      [
        ...new Set(boot.flatMap((id) => /^(craft-[a-z]+|whale-[a-z]+)-/.exec(id)?.[1] ?? [])),
      ].sort(),
    ).toEqual(["craft-miner", "craft-pip", "whale-adult", "whale-whale"]);
  });

  it("reads the hub by destination: worn, repaired and the second bay overlay", () => {
    const hub = readHubArt(assets)!;
    expect(hub.worn.frames.map((frame) => frame.id)).toEqual(["outpost-hub-a", "outpost-hub-b"]);
    expect(hub.repaired!.frames.map((frame) => frame.id)).toEqual([
      "outpost-hub-repaired-a",
      "outpost-hub-repaired-b",
    ]);
    expect(hub.bay!.frames.map((frame) => frame.id)).toEqual([
      "outpost-hub-bay-a",
      "outpost-hub-bay-b",
    ]);
    expect(hubLayers(hub, true, false)).toEqual([hub.worn]);
    expect(hubLayers(hub, false, false)).toEqual([hub.repaired]);
    expect(hubLayers(hub, true, true)).toEqual([hub.worn, hub.bay]);
    expect(hubLayers(hub, false, true)).toEqual([hub.repaired, hub.bay]);
    expect(readHubArt(assets.filter((asset) => asset.variant !== "worn"))).toBeUndefined();
  });

  it("maps every Cartwheel project id to an art key on the hub's entries", () => {
    const keys = new Set(
      assets.flatMap((asset) => (asset.destination === "hub" && asset.project) || []),
    );
    const ids = PROJECTS[2]!.map(({ id }) => id);
    expect(Object.keys(HUB_PROJECT_ART).sort()).toEqual(ids.sort());
    for (const id of ids) {
      expect(keys.has(HUB_PROJECT_ART[id as keyof typeof HUB_PROJECT_ART])).toBe(true);
    }
  });

  it("reads each story craft's 16 headings and speed jets, leaving the stranded craft out", () => {
    // Cartwheel's own craft, then the shared ones in core (the miner).
    const sets = storyCraftSets(
      GALAXY_MANIFESTS.get(2)!.assets as unknown as CartwheelAsset[],
      CORE_MANIFEST.assets as unknown as CartwheelAsset[],
    );
    expect(Object.values(STORY_SHIP_CRAFT).filter((craft) => !sets.has(craft))).toEqual([]);
    expect(sets.has("stranded")).toBe(false);
    // Each craft's jets file is in the sidecars map of the manifest that lists its frames.
    const sidecars = new Map([
      ...readSidecars(CORE_MANIFEST.sidecars)!,
      ...GALAXY_MANIFESTS.get(2)!.sidecars,
    ]);
    const art = craftArt((craft) => json(enemyJetsPath(sidecars, craft)!), sets);
    for (const [craft, entry] of art) {
      expect(entry.frames.map((frame) => frame.directionIndex)).toEqual(
        Array.from({ length: 16 }, (_, k) => k),
      );
      expect(entry.frames.every((frame) => frame.id.startsWith(`craft-${craft}-`))).toBe(true);
      expect(entry.jets?.headings).toHaveLength(16);
    }
    expect(
      craftFrameSets(assets.filter((asset) => asset.id !== "craft-miner-7")).has("miner"),
    ).toBe(false);
  });

  it("finds a story craft in its galaxy's manifest first, then in core", () => {
    const core = craftFrameSets(assets).get("miner")!;
    const own = core.map((frame) => ({ ...frame, path: frame.path.replace("/art/", "/art/own/") }));
    expect(storyCraftSets([], core).get("miner")).toEqual(core);
    expect(storyCraftSets(own, core).get("miner")).toEqual(own);
  });

  it("read each story craft's nose by heading, its distance following Art's projection rule", () => {
    for (const craft of new Set(Object.values(STORY_SHIP_CRAFT))) {
      const nose = readCraftNose(json(cartwheelJets(craft)))!;
      expect(nose, craft).toHaveLength(16);
      // distance = 0.4375 * reach * sqrt(7/8 + sin(2a) / 8) at a = k * 22.5 degrees, so each
      // heading's distance over heading 0's is that root over sqrt(7/8).
      const aspect = (k: number) => Math.sqrt(7 / 8 + Math.sin(2 * k * (Math.PI / 8)) / 8);
      nose.forEach(({ distance, tip }, k) => {
        expect(distance / nose[0]!.distance, `${craft} ${k}`).toBeCloseTo(aspect(k) / aspect(0), 3);
        expect(Number.isFinite(tip.x) && Number.isFinite(tip.y)).toBe(true);
      });
    }
    // The regulars dock by the distances their own craft's files give.
    for (const [id, distances] of Object.entries(STORY_NOSES)) {
      const craft = STORY_SHIP_CRAFT[id as keyof typeof STORY_NOSES];
      expect(distances).toEqual(
        readCraftNose(json(cartwheelJets(craft)))!.map(({ distance }) => distance),
      );
    }
    // A file without a full, well-formed nose array reads as none.
    const jets = json(cartwheelJets("miner")) as { nose: unknown[] };
    expect(readCraftNose({ ...jets, nose: jets.nose.slice(1) })).toBeUndefined();
    expect(
      readCraftNose({ ...jets, nose: [{ distance: -1, tip: [0, 0] }, ...jets.nose.slice(1)] }),
    ).toBeUndefined();
    expect(readCraftNose({})).toBeUndefined();
  });
});
