import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import FLEET_TOPS from "../fleet-tops.json" with { type: "json" };
import { readMuzzleArt } from "../../src/data/enemyMuzzles.ts";
import { capitalUnarmedMounts, fleetCapitalDesign } from "./capital-tops.ts";
import { INDUSTRIAL_STEMS } from "./crafts.ts";
import { fleetCrafts, HEAVY_LAYOUTS } from "./fleet.ts";
import { readManifest, type SidecarKind, type Sidecars } from "./manifest.ts";
import { anchor, ENEMY_HEADINGS } from "./projection.ts";
import { strictlyConvex } from "./silhouette.ts";

type Parts = [number, number][][];
type File = Omit<Parameters<typeof readMuzzleArt>[0], "hardpoints" | "headings"> & {
  hardpoints: {
    id: string;
    role: string;
    top: string | null;
    aim?: string;
    states: string[];
    capped?: boolean;
    offset?: number[];
  }[];
  tiers?: { positions: number[]; mounts: Record<string, { armed: true } | null> }[];
  version: number;
  archetype: string;
  headings: {
    index: number;
    order?: string[];
    hardpoints: {
      id: string;
      hidden?: true;
      muzzles?: number[][];
      pivot?: number[];
      collision: Record<string, Parts>;
    }[];
  }[];
  tops: Record<string, { index: number; collision: Parts; muzzles: number[][] }[]>;
};

// Each family's manifest and the sidecars map the runtime reads its files from.
const families = ["core", "andromeda", "cartwheel", "needle"] as const;
const sidecars = new Map(
  families.map((family) => [family, (readManifest(family).sidecars ?? {}) as Sidecars]),
);
const installed = (family: (typeof families)[number], craft: string, kind: SidecarKind) => {
  const path = sidecars.get(family)![craft]?.[kind];
  assert.ok(path, `${family} sidecars has no ${craft}.${kind}`);
  return `public${path}`;
};
const stems = ["frigate", "capital", "retaliator", ...Object.values(INDUSTRIAL_STEMS)];
const files = families.flatMap((family) =>
  [
    ...stems,
    ...(family === "core" ? ["archie"] : []),
    ...(family === "cartwheel" ? ["platform"] : []),
    ...(family !== "needle" ? ["hostileStation"] : []),
  ].map((stem) => {
    const path = installed(family, stem, "hardpoints");
    return { path, stem, file: JSON.parse(readFileSync(path, "utf8")) as File };
  }),
);

test("installed v1 metadata keeps every physical state and independently aimed top within its raw frame", () => {
  for (const { file, path } of files) {
    assert.equal(file.version, 1, path);
    assert.equal(file.headings.length, 16, path);
    const inside = (x: number, y: number) =>
      assert.ok(
        Number.isFinite(x) &&
          Number.isFinite(y) &&
          x >= 0 &&
          y >= 0 &&
          x <= file.frame &&
          y <= file.frame,
        `${path}: ${x},${y} outside frame ${file.frame}`,
      );
    for (const heading of file.headings) {
      for (const part of heading.hardpoints) {
        for (const polygons of Object.values(part.collision)) {
          // A base the hull hides whole at a heading is an empty frame with no collision.
          assert.ok(polygons.length > 0 || part.hidden, path);
          for (const polygon of polygons) {
            assert.ok(strictlyConvex(polygon), path);
            for (const [x, y] of polygon) inside(x, y);
          }
        }
        if (!part.pivot) continue;
        const own = file.hardpoints.find(({ id }) => id === part.id)!.top;
        const names = own
          ? [own]
          : file.fill?.includes(part.id)
            ? Object.values(file.weaponTops!).map(({ top }) => top)
            : [];
        for (const name of names) {
          assert.equal(file.tops[name]!.length, 16, path);
          for (const top of file.tops[name]!) {
            assert.ok(top.muzzles.length > 0, path);
            for (const polygon of top.collision) {
              assert.ok(strictlyConvex(polygon), path);
              for (const [x, y] of polygon) inside(x + part.pivot[0]!, y + part.pivot[1]!);
            }
          }
        }
      }
    }
  }
});

test("installed retaliator bodies keep one pod turret and a flush Multi-Laser prow port with a shot origin at every heading", () => {
  for (const { file, path } of files.filter(({ stem }) =>
    ["retaliator", ...Object.values(INDUSTRIAL_STEMS)].some((name) => name === stem),
  )) {
    assert.equal(file.archetype, "retaliator", path);
    assert.deepEqual(
      file.hardpoints.map(({ id, role, top, aim, states }) => ({ id, role, top, aim, states })),
      [
        { id: "turret", role: "turret", top: "turret", aim: undefined, states: ["intact"] },
        { id: "prow", role: "turret", top: null, aim: "facing", states: ["intact"] },
      ],
      path,
    );
    // The prow stands ahead of the launcher (offset y is aft).
    const [turret, prow] = file.hardpoints;
    assert.ok(prow!.offset![1]! < turret!.offset![1]!, path);
    for (const heading of file.headings) {
      // The hull draws first, then the two bases far to near.
      const [hull, ...bases] = heading.order!;
      assert.equal(hull, "hull", path);
      assert.deepEqual(bases.sort(), ["prow", "turret"], path);
      const port = heading.hardpoints.find(({ id }) => id === "prow")!;
      assert.equal(port.muzzles?.length, 1, `${path} heading ${heading.index}`);
      assert.deepEqual(Object.keys(port.collision), ["intact"], path);
    }
    const art = readMuzzleArt(file);
    assert.equal(art.pivots.get("turret")!.length, 16, path);
    assert.ok(
      art.tops.get("turret")!.every((tips) => tips.length === 2),
      path,
    );
    // The runtime fires the retaliator's Multi-Laser from the prow's drawn shot origin.
    assert.deepEqual([...art.fixed.keys()], ["prow"], path);
    const origins = art.fixed.get("prow")!;
    assert.equal(origins.length, 16, path);
    for (let k = 0; k < 16; k += 1) assert.ok(origins[k], `${path} prow heading ${k}`);
    assert.ok(!art.own.has("prow"), path);
  }
});

// Every manifest's sidecars name the fleet producer's jets: each family's own class keys and
// the coral galaxies' design keys (frigateTwin, capitalManta, capitalForked).
const crafts = new Map(fleetCrafts().map((craft) => [craft.key, craft]));
const fleetJets = (
  ["core", "whirlpool", "phantom", "andromeda", "cartwheel", "needle"] as const
).flatMap((manifest) =>
  Object.entries((readManifest(manifest).sidecars ?? {}) as Sidecars).flatMap(([key, entry]) => {
    const stem = /^\/art\/enemies\/(fleet[A-Za-z]+)-jets\.json$/u.exec(entry.jets ?? "")?.[1];
    return stem ? [{ key, manifest, path: `public${entry.jets}`, stem }] : [];
  }),
);

test("every fleet craft ships its producer's jets file, with each mouth's anchor", () => {
  assert.deepEqual(new Set(fleetJets.map(({ stem }) => stem)), new Set(crafts.keys()));
  for (const { key, manifest, path, stem } of fleetJets) {
    const craft = crafts.get(stem)!;
    assert.ok(craft, `${manifest} ${key}: ${path}`);
    const actual = JSON.parse(readFileSync(path, "utf8")) as {
      frame: number;
      headings: { mouths: { anchor: number[] }[] }[];
    };
    assert.equal(actual.frame, craft.frame, path);
    assert.equal(actual.headings.length, ENEMY_HEADINGS, path);
    for (const [yaw, { mouths }] of actual.headings.entries()) {
      // Mesh space (forward +x, port +y) to the projection's local space (forward -y).
      const expected = craft.mouths.map(({ at: [l, w, z] }) =>
        anchor(ENEMY_HEADINGS, craft.frame / 2, yaw, [w, -l, z]),
      );
      assert.deepEqual(
        mouths.map((mouth) => mouth.anchor),
        expected,
        `${path} heading ${yaw}`,
      );
    }
  }
});

// Each opposite pair weapon-i and weapon-(i+4) carries one weapon's fleet top.
const STATION_PAIRS = [
  ["heavyMissile", "rail", 1],
  ["ringBurst", "dome", 8],
  ["phaser", "dish", 1],
  ["rapidMissile", "pod", 2],
] as const;

test("every capital mount a loadout leaves unarmed ships a capped plate with a collision body", () => {
  const { fill, tiers } = HEAVY_LAYOUTS.capital;
  const keys = fleetCrafts()
    .filter(({ archetype }) => archetype === "capital")
    .map(({ key }) => key);
  for (const key of [...keys, "archie"]) {
    const design = key === "archie" ? key : fleetCapitalDesign(key);
    const path = `public/art/enemies/${key}-hardpoints.json`;
    const file = JSON.parse(readFileSync(path, "utf8")) as File;
    for (const id of capitalUnarmedMounts(design, fill, tiers)) {
      assert.equal(file.hardpoints.find((part) => part.id === id)?.capped, true, `${path} ${id}`);
      for (const { hardpoints, index } of file.headings) {
        const part = hardpoints.find((row) => row.id === id)!;
        assert.ok(part.hidden || part.collision.capped?.length, `${path} ${id} heading ${index}`);
      }
    }
  }
});

test("installed station families arm all eight paired mounts at every tier with rail, dome, dish and pod tops", () => {
  const stations = files.filter(({ stem }) => stem === "hostileStation");
  assert.equal(stations.length, 3);
  const ids = Array.from({ length: 8 }, (_, i) => `weapon-${i}`);
  for (const { file, path } of stations) {
    assert.equal(file.archetype, "hostileStation", path);
    assert.deepEqual(
      file.hardpoints.map(({ id, role, top, states, capped }) => ({
        id,
        role,
        top,
        states,
        capped,
      })),
      ids.map((id, i) => ({
        id,
        role: "turret",
        top: STATION_PAIRS[i % 4]![1],
        states: ["intact", "destroyed"],
        capped: false,
      })),
      path,
    );
    assert.deepEqual(file.fill, ids, path);
    assert.deepEqual(
      file.tiers!.map(({ positions, mounts }) => ({
        positions,
        armed: Object.entries(mounts)
          .filter(([, mount]) => mount?.armed)
          .map(([id]) => id),
      })),
      [4, 5, 6].map((position) => ({ positions: [position, position], armed: ids })),
      path,
    );
    assert.deepEqual(
      file.weaponTops,
      Object.fromEntries(STATION_PAIRS.map(([weapon, top]) => [weapon, { top, aim: "target" }])),
      path,
    );
    // The tops are the enemy fleet's (art/fleet-tops.json), with its muzzles.
    const art = readMuzzleArt(file);
    assert.deepEqual([...art.tops.keys()].sort(), ["dish", "dome", "pod", "rail"], path);
    for (const [, top, tips] of STATION_PAIRS) {
      assert.equal(FLEET_TOPS.tops[top].aims[0]!.muzzles.length, tips, top);
      assert.equal(art.tops.get(top)!.length, 16, `${path} ${top}`);
      assert.ok(
        art.tops.get(top)!.every((aim) => aim.length === tips),
        `${path} ${top}`,
      );
    }
  }
});
