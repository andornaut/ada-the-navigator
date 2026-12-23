import { describe, expect, it } from "vitest";

import { SPAWNER_POLICIES, spawnerStageAtDistance } from "../../data/spawnerCatalog.ts";
import { AHEAD, type AheadScene, kindsAhead, workAhead } from "./aheadOfContact.ts";

function scene(over: Partial<AheadScene> = {}) {
  const built: string[] = [];
  const parts: string[] = [];
  const fake: AheadScene = {
    buildSilhouette: (id) => {
      built.push(id);
      return true;
    },
    frames: (kind) => [`${kind}-0`, `${kind}-1`, `${kind}-2`],
    heldSilhouetteBytes: () => built.length * 100,
    holdsSilhouette: (id) => built.includes(id),
    keylined: true,
    loadParts: (kind) => {
      if (parts.includes(kind)) {
        return false;
      }
      parts.push(kind);
      return true;
    },
    loading: () => false,
    partBytes: () => 1024,
    silhouetteAllowance: 10_000,
    silhouetteBytes: () => 100,
    ...over,
  };
  return { built, fake, parts };
}

describe("work ahead of first contact", () => {
  it("lists the region's kinds with their escorts, likeliest first and once each", () => {
    const { roster } = spawnerStageAtDistance(SPAWNER_POLICIES[3], 40_000);
    const kinds = kindsAhead(3, 40_000);

    expect(new Set(kinds)).toEqual(
      new Set(
        roster.flatMap(({ archetype, escorts }) => [archetype, escorts?.archetype ?? archetype]),
      ),
    );
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(kinds[0]).toBe([...roster].sort((a, b) => b.weight - a.weight)[0]!.archetype);
  });

  it("loads one kind's parts each time it plans, while the loader is idle", () => {
    const { fake, parts } = scene();

    workAhead(fake, () => ({ present: [], spawnable: ["frigate", "capital"] }), 0, false);
    workAhead(fake, () => ({ present: [], spawnable: ["frigate", "capital"] }), 100, false);
    expect(parts).toEqual(["frigate"]);
    workAhead(
      fake,
      () => ({ present: [], spawnable: ["frigate", "capital"] }),
      AHEAD.everyMs,
      false,
    );
    expect(parts).toEqual(["frigate", "capital"]);
  });

  it("loads no parts while the loader is busy or past the memory limit", () => {
    const busy = scene({ loading: () => true });
    workAhead(busy.fake, () => ({ present: [], spawnable: ["frigate"] }), 0, false);
    expect(busy.parts).toEqual([]);

    const full = scene({ partBytes: () => AHEAD.partBytes });
    workAhead(full.fake, () => ({ present: [], spawnable: ["frigate", "capital"] }), 0, false);
    workAhead(
      full.fake,
      () => ({ present: [], spawnable: ["frigate", "capital"] }),
      AHEAD.everyMs,
      false,
    );
    expect(full.parts).toEqual(["frigate"]);
  });

  it("builds a few silhouettes a frame, the present kinds first, more under a jump's cover", () => {
    const { built, fake } = scene();

    workAhead(fake, () => ({ present: ["fighter"], spawnable: ["swarm"] }), 0, false);
    expect(built).toEqual(["fighter-0", "fighter-1"]);
    workAhead(fake, () => ({ present: ["fighter"], spawnable: ["swarm"] }), 16, true);
    expect(built).toEqual(["fighter-0", "fighter-1", "fighter-2", "swarm-0", "swarm-1", "swarm-2"]);
  });

  it("builds none off a light field, for an unloaded frame or past its share of the allowance", () => {
    const dark = scene({ keylined: false });
    workAhead(dark.fake, () => ({ present: [], spawnable: ["swarm"] }), 0, true);
    expect(dark.built).toEqual([]);

    const unloaded = scene({ silhouetteBytes: () => 0 });
    workAhead(unloaded.fake, () => ({ present: [], spawnable: ["swarm"] }), 0, true);
    expect(unloaded.built).toEqual([]);

    const small = scene({ silhouetteAllowance: 400 });
    workAhead(small.fake, () => ({ present: [], spawnable: ["swarm"] }), 0, true);
    expect(small.built).toEqual(["swarm-0", "swarm-1"]);
  });
});
