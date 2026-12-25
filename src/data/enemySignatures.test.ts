import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "./capitalBosses.ts";
import { enemyCatalog, enemyDefinition, PHANTOM_FLAGSHIP_ID } from "./enemyCatalog.ts";
import {
  CAPITAL_MOUNTS_FRONT_TO_BACK,
  capitalProfile,
  drawPlatformWeapon,
  hostileStationHullHp,
  isPlatformWeapon,
  namedCapitalBoss,
  PLATFORM_SIGNATURE,
  signatureLoadout,
} from "./enemySignatures.ts";
import { ROUTE, ROUTE_POSITION, type RoutePosition } from "./galaxies.ts";
import type { GalaxyNumber } from "./types.ts";

it("keeps early capitals lance-only and late capital profiles exclusive with aft mines", () => {
  const mounts = [
    "weapon-left",
    "weapon-right",
    "weapon-rear-left",
    "weapon-rear-right",
    "claw-left",
    "claw-right",
    "stern-left",
    "stern-right",
  ];
  for (const position of [1, 2, 3, 4] as const) {
    expect(capitalProfile(position, "capital:saved")).toBe("lance");
  }
  for (const position of [5, 6] as const) {
    const profiles = new Set<string>();
    for (let index = 0; index < 16; index++) {
      const id = `capital:${index}`;
      const profile = capitalProfile(position, id);
      profiles.add(profile);
      const loadout = signatureLoadout("capital", position, id, mounts);
      const special = profile === "mine" ? "mineLayer" : "chargedLance";
      expect(loadout.get(profile === "mine" ? "stern-right" : "weapon-left")).toBe(special);
      expect([...loadout.values()].filter((weapon) => weapon === special)).toHaveLength(1);
      expect(new Set(loadout.values())).toEqual(new Set(["laser", "scattershot", special]));
      expect([...loadout.values()].filter((weapon) => weapon === "scattershot")).toHaveLength(2);
      expect([...signatureLoadout("capital", position, id, mounts)]).toEqual([...loadout]);
    }
    expect([...profiles].sort()).toEqual(["lance", "mine"]);
  }
});

it.each([
  [1, SUNFLOWER_CAPITAL_BOSS.id, { chargedLance: 1, rapidMissile: 1, scattershot: 2 }],
  [3, WHIRLPOOL_CAPITAL_BOSS.id, { chargedLance: 1, multiLaser: 2, rapidMissile: 1 }],
  [4, NEEDLE_CADENCE.id, { heavyMissile: 1, multiLaser: 2, phaser: 1, scattershot: 2 }],
  [5, ANDROMEDA_REDACT.id, { multiLaser: 2, phaser: 2, scattershot: 2 }],
  [2, CARTWHEEL_CLAIM.id, { laser: 2, mineLayer: 2, multiLaser: 2, scattershot: 2 }],
  [6, PHANTOM_FLAGSHIP_ID, { chargedLance: 2, mineLayer: 2, multiLaser: 2, scattershot: 2 }],
] as const)(
  "arms the authored capital in galaxy %i with its reviewed loadout",
  (galaxy, id, turrets) => {
    const guns = enemyDefinition(galaxy, "capital", id).hardpoints.filter(
      (part) => part.kind === "weapon",
    );
    expect(guns.filter((part) => part.fixed).map((part) => part.fire.weapon)).toEqual([
      "multiLaser",
      "multiLaser",
    ]);
    const counts = new Map<string, number>();
    for (const { fire, fixed } of guns) {
      if (!fixed) {
        counts.set(fire.weapon, (counts.get(fire.weapon) ?? 0) + 1);
      }
    }
    expect(Object.fromEntries(counts)).toEqual(turrets);
    expect(new Set(guns.map((part) => part.fire.weapon)).size).toBeLessThanOrEqual(4);
  },
);

/** Each capital design's turret mounts from Art's hardpoints file, `-y` forward. */
const artMountY = (assetKey: string): ReadonlyMap<string, number> => {
  const file = `fleet${assetKey[0]!.toUpperCase()}${assetKey.slice(1)}-hardpoints.json`;
  const art = JSON.parse(
    readFileSync(new URL(`../../public/art/enemies/${file}`, import.meta.url), "utf8"),
  ) as { hardpoints: { id: string; offset: [number, number]; role: string }[] };
  return new Map(art.hardpoints.map(({ id, offset }) => [id, offset[1]]));
};

/**
 * A capital's Scattershots lie no farther aft on its drawn hull than any of its Lasers, the
 * free mounts that took none; an ordinary capital carries two.
 */
function expectFrontScattershots(galaxy: GalaxyNumber, id: string): void {
  const definition = enemyDefinition(galaxy, "capital", id);
  const turrets = definition.hardpoints.flatMap((part) =>
    part.kind === "weapon" && !part.fixed ? [{ id: part.id, weapon: part.fire.weapon }] : [],
  );
  const scattershots = turrets.filter(({ weapon }) => weapon === "scattershot");
  if (!namedCapitalBoss(ROUTE_POSITION[galaxy], id)) {
    expect(scattershots, `${galaxy} ${id}`).toHaveLength(2);
  }
  const y = artMountY(definition.assetKey ?? "capital");
  const lasers = turrets.filter(({ weapon }) => weapon === "laser");
  for (const scattershot of scattershots) {
    for (const laser of lasers) {
      expect(y.get(scattershot.id)!, `${galaxy} ${id} ${scattershot.id}`).toBeLessThanOrEqual(
        y.get(laser.id)!,
      );
    }
  }
}

it("puts every capital's Scattershots on its front-most free turret mounts", () => {
  // The mount order is the catalog's offsets from bow to stern, level mounts in fill order.
  const { fill, offsets } = enemyCatalog.capital.mounts;
  expect(CAPITAL_MOUNTS_FRONT_TO_BACK).toEqual(
    [...fill].sort(
      (a, b) => offsets[a as keyof typeof offsets].y - offsets[b as keyof typeof offsets].y,
    ),
  );
  const bosses: readonly string[] = [
    SUNFLOWER_CAPITAL_BOSS.id,
    WHIRLPOOL_CAPITAL_BOSS.id,
    NEEDLE_CADENCE.id,
    ANDROMEDA_REDACT.id,
    CARTWHEEL_CLAIM.id,
  ];
  const ids = [...Array.from({ length: 8 }, (_, index) => `capital:${index}`), ...bosses];
  for (const galaxy of ROUTE) {
    for (const id of ids) {
      expectFrontScattershots(galaxy, id);
    }
  }
  // Ordinary capitals: the free shoulder, then the rear pair's port mount by fill order, at
  // positions 1 and 2; the claws from position 3.
  expect(
    signatureLoadout("capital", 1, "capital:0", [
      "weapon-left",
      "weapon-right",
      "weapon-rear-left",
      "weapon-rear-right",
    ]),
  ).toEqual(
    new Map([
      ["weapon-left", "chargedLance"],
      ["weapon-right", "scattershot"],
      ["weapon-rear-left", "scattershot"],
      ["weapon-rear-right", "laser"],
    ]),
  );
  const claws = enemyDefinition(4, "capital", "capital:0").hardpoints.filter(
    (part) => part.kind === "weapon" && part.fire.weapon === "scattershot",
  );
  expect(claws.map((part) => part.id)).toEqual(["claw-left", "claw-right"]);
  // Outrigger Carrier's stern Mine Layers leave the claws front-most.
  const outrigger = enemyDefinition(2, "capital", CARTWHEEL_CLAIM.id).hardpoints.filter(
    (part) => part.kind === "weapon" && part.fire.weapon === "scattershot",
  );
  expect(outrigger.map((part) => part.id)).toEqual(["claw-left", "claw-right"]);
});

it("uses explicit station hull HP without early station tiers", () => {
  expect(ROUTE.map((galaxy) => hostileStationHullHp(ROUTE_POSITION[galaxy]))).toEqual([
    undefined,
    undefined,
    undefined,
    200,
    225,
    250,
  ]);
});

it("draws the Multi-Laser or Rapid Missile platform with equal weight", () => {
  expect(PLATFORM_SIGNATURE.variants).toEqual(["multiLaser", "rapidMissile"]);
  expect([0, 0.4999, 0.5, 0.9999].map((roll) => drawPlatformWeapon(() => roll))).toEqual([
    "multiLaser",
    "multiLaser",
    "rapidMissile",
    "rapidMissile",
  ]);
  for (const roll of [-0.1, 1, NaN]) {
    expect(() => drawPlatformWeapon(() => roll)).toThrow(RangeError);
  }
  expect(isPlatformWeapon("rapidMissile")).toBe(true);
  expect(isPlatformWeapon("laser")).toBe(false);
});

it("names the five capital bosses apart from the flagship and ordinary capitals", () => {
  expect(
    [
      [1, SUNFLOWER_CAPITAL_BOSS.id],
      [2, WHIRLPOOL_CAPITAL_BOSS.id],
      [3, NEEDLE_CADENCE.id],
      [4, ANDROMEDA_REDACT.id],
      [5, CARTWHEEL_CLAIM.id],
    ].every(([position, id]) => namedCapitalBoss(position as RoutePosition, id as string)),
  ).toBe(true);
  expect(namedCapitalBoss(6, PHANTOM_FLAGSHIP_ID)).toBe(false);
  expect(namedCapitalBoss(1, "capital:0")).toBe(false);
  expect(namedCapitalBoss(2, SUNFLOWER_CAPITAL_BOSS.id)).toBe(false);
});
