import { readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import capitalFile from "../../public/art/enemies/fleetCapital-hardpoints.json";
import outriggerFile from "../../public/art/enemies/fleetCapitalOutrigger-hardpoints.json";
import frigateFile from "../../public/art/enemies/fleetFrigate-hardpoints.json";
import cargoFile from "../../public/art/enemies/fleetRetaliatorCargoHauler-hardpoints.json";
import { aimIndex } from "../art/index.ts";
import {
  enemyCatalog,
  type EnemyDefinition,
  type HardpointDefinition,
} from "../data/enemyCatalog.ts";
import { ENEMY_DISPLAY_SCALE, MUZZLE_ART, muzzleLayout } from "../data/enemyMuzzles.ts";
import { ART_MANIFEST } from "../testing/publicArt.ts";
import { createEnemy, type EnemyContext, type EnemyState, stepEnemy } from "./ai/index.ts";
import { drawnIndex, muzzleOffset } from "./muzzles.ts";

const at = (degrees: number) => ({
  x: Math.cos((degrees * Math.PI) / 180),
  y: Math.sin((degrees * Math.PI) / 180),
});
const spawn = (archetype: "capital" | "fighter" | "frigate" | "retaliator"): EnemyState =>
  createEnemy(
    enemyCatalog[archetype],
    { archetype, id: "enemy", packId: null, phase: 0 },
    { x: 0, y: 0 },
  );
const context = (state: EnemyState, player = { x: 300, y: 40 }): EnemyContext => ({
  adaWidth: 20,
  aim: 1,
  dt: 1 / 60,
  initialPackSizes: {},
  peers: [state],
  player,
  playerTrend: { x: 0, y: 0 },
  playerVelocity: { x: 0, y: 0 },
  routePosition: 1,
  targetable: true,
  view: { bottom: 180, left: 360, right: 360, top: 180 },
  visibility: "visible",
});
/** Display px about the hull centre to world units, as the view projects them. */
const world = (x: number, y: number) => ({ x: y + x / 2, y: y - x / 2 });
const MUZZLE_LAYOUTS = {
  capital: muzzleLayout(enemyCatalog.capital, MUZZLE_ART.capital),
  frigate: muzzleLayout(enemyCatalog.frigate, MUZZLE_ART.frigate),
  retaliator: muzzleLayout(enemyCatalog.retaliator, MUZZLE_ART.retaliator),
};
/** A capital whose weapon hardpoints fire `weapons` by id, as a position's loadout would. */
const armed = (weapons: Record<string, string>): EnemyDefinition => ({
  ...enemyCatalog.capital,
  hardpoints: Object.entries(weapons).map(([id, weapon]): HardpointDefinition => ({
    fire: { ...enemyCatalog.capital.fire, weapon: weapon as never },
    hp: 3,
    id,
    kind: "weapon",
    offset: { x: 0, y: 0 },
  })),
});

describe("drawn muzzles", () => {
  it("picks drawn frames with the renderer's rule: index i faces i * 22.5 degrees", () => {
    for (let degrees = -360; degrees <= 360; degrees += 3.7) {
      expect(drawnIndex(at(degrees))).toBe(aimIndex(at(degrees)));
    }
    expect(drawnIndex(at(22.5 * 5))).toBe(5);
  });

  it("places a shot at the pivot of the hull's drawn heading plus the drawn aim's muzzle", () => {
    const heading = frigateFile.headings[6]!;
    const pivot = heading.hardpoints.find((part) => part.id === "port")!.pivot!;
    const [tip] = frigateFile.tops.rail[11]!.muzzles;
    const half = frigateFile.frame / 2;
    const expected = world(
      (pivot[0]! + tip![0]! - half) * ENEMY_DISPLAY_SCALE,
      (pivot[1]! + tip![1]! - half) * ENEMY_DISPLAY_SCALE,
    );
    const offset = muzzleOffset(
      MUZZLE_LAYOUTS.frigate,
      "port",
      at(6 * 22.5 + 8),
      at(11 * 22.5 - 9),
      0,
    )!;
    expect(offset.x).toBeCloseTo(expected.x, 9);
    expect(offset.y).toBeCloseTo(expected.y, 9);
  });

  it("cycles a pod top's two shot origins by volley", () => {
    const tips = cargoFile.tops.turret[3]!.muzzles;
    expect(tips).toHaveLength(2);
    const layout = muzzleLayout(enemyCatalog.retaliator, MUZZLE_ART.retaliatorCargoHauler)!;
    const first = muzzleOffset(layout, null, at(0), at(3 * 22.5), 0)!;
    const second = muzzleOffset(layout, null, at(0), at(3 * 22.5), 1)!;
    expect(second).not.toEqual(first);
    expect(muzzleOffset(layout, null, at(0), at(3 * 22.5), 2)).toEqual(first);
  });

  it("defines no muzzle for a turretless part, an unknown turret or a ship without that art", () => {
    expect(muzzleOffset(MUZZLE_LAYOUTS.capital, "command", at(0), at(0), 0)).toBeUndefined();
    expect(muzzleOffset(MUZZLE_LAYOUTS.frigate, "missing", at(0), at(0), 0)).toBeUndefined();
    expect(muzzleOffset(MUZZLE_LAYOUTS.retaliator, "turret", at(0), at(0), 0)).toBeUndefined();
  });

  it("fires each weapon from the top it draws on its mount, the mine layer's held aft", () => {
    const layout = muzzleLayout(
      armed({
        "claw-left": "scattershot",
        "weapon-rear-left": "scattershot",
        "weapon-rear-right": "mineLayer",
      }),
      MUZZLE_ART.capitalOutrigger,
    )!;
    const tips = (top: string, aim: number) =>
      capitalFile.tops[top as keyof typeof capitalFile.tops][aim]!.muzzles.length;
    expect(layout.turrets.get("claw-left")!.tips[4]).toHaveLength(tips("spread", 4));
    expect(layout.turrets.get("weapon-rear-left")!.tips[4]).toHaveLength(tips("spread", 4));
    expect(layout.turrets.get("weapon-rear-right")!.aft).toBe(true);
    // Whatever the aim, the hopper's chute is the aim frame opposite the hull heading.
    const heading = 3;
    const pivot = outriggerFile.headings[heading]!.hardpoints.find(
      (part) => part.id === "weapon-rear-right",
    )!.pivot!;
    const [tip] = outriggerFile.tops.hopper[(heading + 8) % 16]!.muzzles;
    const half = outriggerFile.frame / 2;
    const expected = world(
      (pivot[0]! + tip![0]! - half) * ENEMY_DISPLAY_SCALE,
      (pivot[1]! + tip![1]! - half) * ENEMY_DISPLAY_SCALE,
    );
    for (const aim of [0, 90, 250]) {
      const offset = muzzleOffset(layout, "weapon-rear-right", at(heading * 22.5), at(aim), 0)!;
      expect(offset.x).toBeCloseTo(expected.x, 9);
      expect(offset.y).toBeCloseTo(expected.y, 9);
    }
    const lance = muzzleLayout(
      armed({ "claw-left": "scattershot", "weapon-left": "chargedLance" }),
      MUZZLE_ART.capital,
    )!;
    expect(lance.turrets.get("weapon-left")!.aft).toBe(false);
    expect(lance.turrets.get("weapon-left")!.tips[4]).toHaveLength(tips("lance", 4));
    expect(lance.turrets.has("weapon-rear-right")).toBe(false);
    expect(layout.turrets.has("weapon-left")).toBe(false);
  });

  it("fires a heavy turret from its drawn muzzle along the continuous smoothed aim", () => {
    const state = {
      ...spawn("frigate"),
      facing: at(30),
      inCombat: true,
      position: { x: 40, y: -20 },
    };
    const result = stepEnemy(enemyCatalog.frigate, context(state), state);
    const shots = result.fire.filter((shot) => shot.hardpointId === "port");
    expect(shots.length).toBeGreaterThan(0);
    const aim = result.state.hardpoints.find((part) => part.id === "port")!.aim!;
    const offset = muzzleOffset(MUZZLE_LAYOUTS.frigate, "port", state.facing, aim, 0)!;
    for (const shot of shots) {
      expect(shot.origin.x).toBeCloseTo(state.position.x + offset.x, 9);
      expect(shot.origin.y).toBeCloseTo(state.position.y + offset.y, 9);
      // The direction is the smoothed aim itself, not the snapped drawn frame.
      expect(shot.aim.x).toBeCloseTo(aim.x, 12);
      expect(shot.aim.y).toBeCloseTo(aim.y, 12);
    }
    expect(Math.atan2(aim.y, aim.x) % (Math.PI / 8)).not.toBeCloseTo(0, 6);
  });

  it("keeps the model origin for ships whose art defines no muzzles", () => {
    for (const archetype of ["fighter"] as const) {
      // An engaged ship with its nose on Ada, 100 units ahead, fires on this step. A hit would
      // start a hit-and-run retreat, which holds fire.
      const state = {
        ...spawn(archetype),
        engaged: true,
        facing: { x: 1, y: 0 },
        position: { x: 25, y: 10 },
      };
      const shots = stepEnemy(
        enemyCatalog[archetype],
        context(state, { x: 125, y: 10 }),
        state,
      ).fire;
      expect(shots.length).toBeGreaterThan(0);
      for (const shot of shots) {
        expect(shot.origin).toEqual(state.position);
      }
    }
  });

  it("reads every hardpoints file Art exports, at Art's enemy display scale", () => {
    // The claim family adds the platform's file; every fleet design reads its own
    // fleet{Key}-hardpoints.json in the core folder. Each hostile station reads its own design's
    // file: the Claim station for the claim family, garnet for Andromeda and coral for Phantom.
    const variants = new Map([
      ["hostileStationClaim", "hostileStation"],
      ["hostileStationGarnet", "hostileStationAndromeda"],
      ["hostileStationCoral", "hostileStationPhantom"],
      ["platformWheel", "platform"],
    ]);
    const key = (name: string) =>
      name.startsWith("fleet") ? `${name[5]!.toLowerCase()}${name.slice(6)}` : name;
    const files = ["enemies", "andromeda/enemies", "cartwheel/enemies"].flatMap((dir) =>
      readdirSync(new URL(`../../public/art/${dir}/`, import.meta.url))
        .filter((name) => name.endsWith("-hardpoints.json"))
        .map((name) => name.replace("-hardpoints.json", "")),
    );
    expect(Object.keys(MUZZLE_ART).sort()).toEqual(
      [...new Set(files.map((name) => variants.get(name) ?? key(name)))].sort(),
    );
    expect(Object.keys(MUZZLE_ART)).toContain("archie");
    const manifest = ART_MANIFEST as unknown as {
      assets: { displayWidth?: number; id: string; width: number }[];
    };
    // A family's design draws as that family's capital.
    const stations = new Map([
      ["capitalBroad", "enemy-garnet-capital-0"],
      ["capitalCrossbow", "enemy-needle-capital-0"],
      ["capitalOutrigger", "enemy-claim-capital-0"],
      ["hostileStation", "enemy-claim-hostileStation-0"],
      ["hostileStationAndromeda", "enemy-garnet-hostileStation-0"],
      ["hostileStationPhantom", "enemy-hostileStation-0"],
    ]);
    for (const archetype of Object.keys(MUZZLE_ART)) {
      const station = stations.get(archetype);
      const ids =
        station === undefined
          ? [`enemy-${archetype}-0`, `enemy-claim-${archetype}-0`, `enemy-claim-${archetype}`]
          : [station];
      const hull = manifest.assets.find((asset) => ids.includes(asset.id))!;
      expect(hull.displayWidth! / hull.width).toBe(ENEMY_DISPLAY_SCALE);
    }
  });
});
