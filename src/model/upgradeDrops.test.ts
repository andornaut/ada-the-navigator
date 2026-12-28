import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import { ModelFeedback } from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY, worldAmmoPack } from "../data/economy.ts";
import type { Weapon } from "../data/types.ts";
import { FINAL_UPGRADE_LEVEL } from "../data/upgradeLevels.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { rollAmmoDrop, rollRockAmmoDrop } from "./drops.ts";
import { GameModel } from "./game/gameModel.ts";
import { gainSnapshot, type ItemGain, itemGains } from "./itemGains.ts";
import { onSale } from "./shop.ts";
import type { EconomyState } from "./types.ts";
import { applyUpgrade, chooseAmmoPack, chooseUpgrade, type UpgradeGift } from "./upgradeDrops.ts";
import { newEconomy } from "./upgrades.ts";
import { UPGRADE_WEAPONS } from "./weapons.ts";

const ALL_WEAPONS: readonly Weapon[] = ["laser", ...UPGRADE_WEAPONS];
/** Phantom's route position, where every weapon is unlocked. */
const PHANTOM = 6;
/** The gift a draw gives, as `kind:item`. */
const label = (drawn: UpgradeGift | null): string => {
  const gift = drawn!;
  switch (gift.kind) {
    case "track":
      return `track:${gift.track}`;
    case "paint":
      return "paint";
    default:
      return `weapons:${gift.weapon}`;
  }
};
/** Each gift's share over `draws` seeded draws for the economy as it is. */
function shares(economy: EconomyState, draws = 60000): Map<string, number> {
  const counts = new Map<string, number>();
  for (let index = 0; index < draws; index++) {
    const key = label(
      chooseUpgrade(ECONOMY, economy, PHANTOM, randomStream(7, `upgrade:${index}`)),
    );
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return new Map([...counts].map(([key, count]) => [key, count / draws]));
}
/** Every weapon owned and at its last level, and every track maxed. */
function maxed(level = FINAL_UPGRADE_LEVEL): EconomyState {
  const economy = newEconomy(ECONOMY);
  economy.ownedWeapons = [...UPGRADE_WEAPONS];
  for (const weapon of ALL_WEAPONS) {
    economy.levels.weapons[weapon] = level;
  }
  economy.levels.shield = level;
  economy.levels.engine = level;
  economy.levels.tractor = level;
  economy.levels.radar = level;
  return economy;
}

describe("upgrade drop selection", () => {
  it.each([4, 5, 6] as const)(
    "opens level five gifts starting at route position %i",
    (position) => {
      const economy = maxed();
      economy.levels.weapons.laser = 4;
      expect(chooseUpgrade(ECONOMY, economy, 3, () => 0)?.kind).toBe("ammo");
      expect(chooseUpgrade(ECONOMY, economy, position, () => 0)).toEqual({
        kind: "weaponLevel",
        level: 5,
        weapon: "laser",
      });
      economy.levels.weapons.laser = 5;
      economy.levels.shield = 4;
      expect(chooseUpgrade(ECONOMY, economy, 3, () => 0)?.kind).toBe("ammo");
      expect(chooseUpgrade(ECONOMY, economy, position, () => 0)).toEqual({
        kind: "track",
        level: 5,
        track: "shield",
      });
    },
  );

  it("weighs Weapons, Shield, Engine tuning, Tractor beam and Radar equally, with paint excluded", () => {
    const share = shares(newEconomy(ECONOMY));
    const category = (prefix: string) =>
      [...share]
        .filter(([key]) => key.startsWith(prefix))
        .reduce((sum, [, value]) => sum + value, 0);
    const total = 5;
    for (const prefix of [
      "weapons:",
      "track:shield",
      "track:engine",
      "track:tractor",
      "track:radar",
    ]) {
      expect(Math.abs(category(prefix) - 1 / total)).toBeLessThan(0.01);
    }
    expect(category("paint")).toBe(0);
  });

  it("gives each weapon's next step at 64, 32, 16, 8, 4 and 2 in weapon order", () => {
    const share = shares(newEconomy(ECONOMY));
    const weapons = ALL_WEAPONS.map((weapon) => share.get(`weapons:${weapon}`) ?? 0);
    const sum = weapons.reduce((total, value) => total + value, 0);
    const expected = [64, 32, 16, 8, 4, 2].map((weight) => weight / 126);
    weapons.forEach((value, index) => {
      expect(Math.abs(value / sum - expected[index]!)).toBeLessThan(0.015);
    });
    // An unowned weapon comes itself with its packs; Laser, always owned, its next level.
    const gifts = Array.from({ length: 400 }, (_, index) =>
      chooseUpgrade(ECONOMY, newEconomy(ECONOMY), PHANTOM, randomStream(3, `w:${index}`)),
    );
    expect(gifts.find((gift) => gift?.kind === "weaponLevel")).toMatchObject({
      level: 2,
      weapon: "laser",
    });
    expect(gifts.some((gift) => gift?.kind === "weapon" && gift.weapon === "multiLaser")).toBe(
      true,
    );
  });

  it("gives Weapons steps only for Laser and the weapons the galaxy unlocks", () => {
    const economy = newEconomy(ECONOMY);
    economy.ownedWeapons = ["phaser"];
    const weapons = (position: 1 | 3) =>
      new Set(
        Array.from({ length: 4000 }, (_, index) =>
          chooseUpgrade(ECONOMY, economy, position, randomStream(8, `g:${index}`)),
        ).flatMap((gift) =>
          gift?.kind === "weapon" || gift?.kind === "weaponLevel" ? [gift.weapon] : [],
        ),
      );
    // Sunflower unlocks Multi-Laser; Cartwheel adds Rapid and Heavy Missile. The owned Phaser
    // levels only where it is unlocked.
    expect([...weapons(1)].sort()).toEqual(["laser", "multiLaser"]);
    expect([...weapons(3)].sort()).toEqual(["heavyMissile", "laser", "multiLaser", "rapidMissile"]);
  });

  it("gives only weapons, equipment and levels that the galaxy's shops sell", () => {
    for (const [position, cap] of [
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 5],
      [6, 5],
    ] as const) {
      const economy = newEconomy(ECONOMY);
      let level = 1;
      for (let index = 0; ; index++) {
        const gift = chooseUpgrade(ECONOMY, economy, position, randomStream(11, `s:${index}`));
        if (!gift || gift.kind === "ammo" || gift.kind === "paint") {
          expect(gift?.kind).toBe("ammo");
          break;
        }
        const item =
          gift.kind === "track"
            ? ({ kind: "track", track: gift.track } as const)
            : gift.weapon === "laser"
              ? ({ kind: "weaponUpgrade", weapon: "laser" } as const)
              : ({ kind: "weapon", weapon: gift.weapon } as const);
        expect(onSale(position, item)).toBe(true);
        level = Math.max(level, gift.kind === "weapon" ? 1 : gift.level);
        applyUpgrade(ECONOMY, gift, economy);
      }
      expect(level, `position ${position}`).toBe(cap);
    }
  });

  it("drops what has nothing left from the pool and keeps the others' relative weights", () => {
    const economy = newEconomy(ECONOMY);
    economy.levels.shield = FINAL_UPGRADE_LEVEL;
    economy.levels.engine = FINAL_UPGRADE_LEVEL;
    economy.levels.weapons.laser = FINAL_UPGRADE_LEVEL;
    economy.ownedWeapons = ["multiLaser"];
    economy.levels.weapons.multiLaser = FINAL_UPGRADE_LEVEL;
    const share = shares(economy);
    expect(share.has("track:shield")).toBe(false);
    expect(share.has("track:engine")).toBe(false);
    expect(share.has("weapons:laser")).toBe(false);
    expect(share.has("weapons:multiLaser")).toBe(false);
    // Weapons, Tractor beam and Radar keep equal weights.
    const total = 3;
    expect(Math.abs((share.get("track:tractor") ?? 0) - 1 / total)).toBeLessThan(0.01);
    expect(share.has("paint")).toBe(false);
    // Rapid Missile 16, Heavy Missile 8, Scattershot 4 and Phaser 2 of the Weapons share.
    const rapid = share.get("weapons:rapidMissile") ?? 0;
    expect(Math.abs(rapid / (1 / total) - 16 / 30)).toBeLessThan(0.02);
    expect(Math.abs((share.get("weapons:phaser") ?? 0) / (1 / total) - 2 / 30)).toBeLessThan(0.01);
  });

  it("gives only a usable step: never an owned weapon itself, a maxed level or an owned paint", () => {
    const economy = newEconomy(ECONOMY);
    economy.ownedWeapons = ["rapidMissile"];
    economy.levels.weapons.rapidMissile = FINAL_UPGRADE_LEVEL;
    economy.levels.tractor = FINAL_UPGRADE_LEVEL;
    economy.paints.push("cobalt");
    for (let index = 0; index < 4000; index++) {
      const gift = chooseUpgrade(ECONOMY, economy, PHANTOM, randomStream(9, `u:${index}`));
      expect(gift).not.toMatchObject({ kind: "weapon", weapon: "rapidMissile" });
      expect(gift).not.toMatchObject({ kind: "weaponLevel", weapon: "rapidMissile" });
      expect(gift).not.toMatchObject({ kind: "track", track: "tractor" });
      expect(gift).not.toMatchObject({ kind: "paint", scheme: "cobalt" });
      expect(gift).not.toMatchObject({ kind: "paint", scheme: "classic" });
    }
  });

  it("falls back to ammo even while every paid paint is unowned", () => {
    const economy = maxed();
    for (let index = 0; index < 200; index++) {
      expect(chooseUpgrade(ECONOMY, economy, PHANTOM, randomStream(2, `p:${index}`))?.kind).toBe(
        "ammo",
      );
    }
    expect(economy.paints).toEqual([ECONOMY.defaultPaint]);
  });

  it("falls back to one ammunition pack for an owned weapon by the ammo pack weights", () => {
    const economy = maxed();
    economy.paints = [...ECONOMY.paintOrder];
    const counts = new Map<string, number>();
    const draws = 49000;
    for (let index = 0; index < draws; index++) {
      const gift = chooseUpgrade(ECONOMY, economy, PHANTOM, randomStream(4, `a:${index}`));
      expect(gift?.kind).toBe("ammo");
      const weapon = gift?.kind === "ammo" ? gift.weapon : "";
      counts.set(weapon, (counts.get(weapon) ?? 0) + 1);
    }
    // Multi-Laser 16, Rapid Missile 12, Heavy Missile 9, Scattershot 7 and Phaser 5, of 49.
    for (const [weapon, weight] of [
      ["multiLaser", 16],
      ["rapidMissile", 12],
      ["heavyMissile", 9],
      ["scattershot", 7],
      ["phaser", 5],
    ] as const) {
      expect((counts.get(weapon) ?? 0) / draws).toBeCloseTo(weight / 49, 2);
    }
    // With everything maxed, Sunflower also gives ammunition for weapons it does not unlock.
    const sunflower = new Set(
      Array.from({ length: 2000 }, (_, index) => {
        const gift = chooseUpgrade(ECONOMY, economy, 1, randomStream(4, `a:${index}`));
        return gift?.kind === "ammo" ? gift.weapon : "";
      }),
    );
    expect([...sunflower].sort()).toEqual([...UPGRADE_WEAPONS].sort());
    const before = economy.ammo.phaser;
    applyUpgrade(ECONOMY, { kind: "ammo", weapon: "phaser" }, economy);
    expect(economy.ammo.phaser).toBe(before + 25);
  });

  it("gives the same gift for the same seed", () => {
    const economy = newEconomy(ECONOMY);
    expect(chooseUpgrade(ECONOMY, economy, PHANTOM, randomStream(5, "upgrade:drop:3"))).toEqual(
      chooseUpgrade(ECONOMY, economy, PHANTOM, randomStream(5, "upgrade:drop:3")),
    );
  });

  it("applies levels and world ammo while preserving starting ammo with a new weapon", () => {
    const economy = newEconomy(ECONOMY);
    applyUpgrade(ECONOMY, { kind: "weapon", weapon: "heavyMissile" }, economy);
    expect(economy.ownedWeapons).toEqual(["heavyMissile"]);
    expect(economy.ammo.heavyMissile).toBe(150);
    applyUpgrade(ECONOMY, { kind: "track", level: 2, track: "shield" }, economy);
    expect(economy.levels.shield).toBe(2);
    applyUpgrade(ECONOMY, { kind: "weaponLevel", level: 2, weapon: "laser" }, economy);
    expect(economy.levels.weapons.laser).toBe(2);
    applyUpgrade(ECONOMY, { kind: "ammo", weapon: "heavyMissile" }, economy);
    expect(economy.ammo.heavyMissile).toBe(175);
  });
});

describe("ammo pack drops", () => {
  const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

  it("drops from a destroyed small craft at 15% while Ada owns a weapon other than Laser", () => {
    const rolls = (owned: readonly Weapon[], archetype: "fighter" | "frigate") =>
      Array.from({ length: 20000 }, (_, index) =>
        rollAmmoDrop(ECONOMY, owned, archetype, randomStream(9, `ammo:${index}`)),
      ).filter(Boolean).length / 20000;
    expect(ECONOMY.ammo.dropChance).toBe(0.15);
    expect(rolls(["scattershot"], "fighter")).toBeCloseTo(0.15, 2);
    expect(rolls([], "fighter")).toBe(0);
    expect(rolls(["laser"], "fighter")).toBe(0);
    expect(rolls(["scattershot"], "frigate")).toBe(0);
  });

  it("uses the seeded 9% huge rock odds while Ada owns an upgrade weapon", () => {
    const rolls = (owned: readonly Weapon[]) =>
      Array.from({ length: 100000 }, (_, index) =>
        rollRockAmmoDrop(ECONOMY, owned, "huge", randomStream(9, `ammo:rock:${index}`)),
      ).filter(Boolean).length / 100000;
    expect(Math.abs(rolls(["phaser"]) - 0.09)).toBeLessThan(0.0015);
    expect(rolls([])).toBe(0);
    expect(rolls(["laser"])).toBe(0);
  });

  it("holds a pack for any owned weapon other than Laser, by the weights among those", () => {
    const pick = (owned: readonly Weapon[], index: number) =>
      chooseAmmoPack(ECONOMY, owned, randomStream(3, `p:${index}`));
    expect(pick([], 0)).toBeNull();
    expect(pick(["laser"], 0)).toBeNull();
    // Rapid Missile 12 to Phaser 5 when only those two are owned.
    const draws = 17000;
    const rapid = Array.from({ length: draws }, (_, index) =>
      pick(["phaser", "rapidMissile"], index),
    ).filter((weapon) => weapon === "rapidMissile").length;
    expect(rapid / draws).toBeCloseTo(12 / 17, 2);
  });

  it("drops packs for an owned weapon the galaxy does not unlock, which its shop still does not sell", () => {
    // Sunflower unlocks only Multi-Laser; Phaser unlocks in Phantom.
    expect(rollAmmoDrop(ECONOMY, ["phaser"], "fighter", () => 0)).toBe(true);
    expect(rollRockAmmoDrop(ECONOMY, ["phaser"], "small", () => 0)).toBe(true);
    expect(chooseAmmoPack(ECONOMY, ["phaser"], () => 0.5)).toBe("phaser");
    expect(onSale(1, { kind: "ammo", weapon: "phaser" })).toBe(false);
    expect(onSale(1, { kind: "weapon", weapon: "phaser" })).toBe(false);
    expect(onSale(1, { kind: "weaponUpgrade", weapon: "phaser" })).toBe(false);
    expect(onSale(PHANTOM, { kind: "ammo", weapon: "phaser" })).toBe(true);
  });

  it("gives its pack as Ada collects it, an item notice's ammo gain", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    const flight = model.state.flight!;
    model.state.economy.ownedWeapons = ["multiLaser"];
    flight.ownedWeapons = ["multiLaser"];
    flight.ammo.multiLaser = 5;
    model.state.economy.ammo.multiLaser = 5;
    flight.objects = [
      { ...flight.player, ammoPack: true, hp: 1, id: "drop:1", kind: "pickup", radius: 10 },
    ];
    const before = gainSnapshot(model.state.economy.paints, model.ship);
    model.step(0.01, idle);
    const gains = itemGains(false, before, gainSnapshot(model.state.economy.paints, model.ship));
    expect(model.state.flight!.objects.filter(({ kind }) => kind === "pickup")).toHaveLength(0);
    expect(model.state.flight!.ammo.multiLaser).toBe(5 + worldAmmoPack(ECONOMY, "multiLaser"));
    expect(model.state.economy.ammo.multiLaser).toBe(5 + worldAmmoPack(ECONOMY, "multiLaser"));
    expect(gains).toEqual([]);
    expect(model.drainPickupFeedback()).toEqual([
      { added: worldAmmoPack(ECONOMY, "multiLaser"), kind: "ammo", weapon: "multiLaser" },
    ]);
    expect(model.drainPickupFeedback()).toEqual([]);
  });
});

describe("collecting an upgrade pickup", () => {
  const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
  /** Launch with one eligible upgrade left and place its pickup on Ada. */
  function onlyLeft(
    gift: "shield" | "multiLaser",
    galaxy: 1 | 2 = 1,
  ): {
    gains: readonly ItemGain[];
    model: GameModel;
  } {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.unlocked = [1, 2];
    model.startGalaxy(galaxy);
    const flight = model.state.flight!;
    const full = maxed(galaxy === 2 ? 5 : 3);
    if (gift === "shield") {
      full.levels.shield = galaxy === 2 ? 4 : 1;
    } else {
      full.ownedWeapons = full.ownedWeapons.filter((weapon) => weapon !== "multiLaser");
      full.levels.weapons.multiLaser = 1;
    }
    flight.ownedWeapons = [...full.ownedWeapons];
    flight.levels = structuredClone(full.levels);
    model.state.economy.paints = [...ECONOMY.paintOrder];
    flight.objects = [
      { ...flight.player, hp: 1, id: "drop:1", kind: "pickup", radius: 10, upgrade: true },
    ];
    const before = gainSnapshot(model.state.economy.paints, model.ship);
    const feedback = new ModelFeedback();
    feedback.baseline(model.state);
    model.step(0.01, idle);
    expect(feedback.observe(20, model.state, model.flightEvents)).toContain("upgrade");
    expect(feedback.pulses.filter(({ kind }) => kind === "pickup")).toHaveLength(1);
    const gains = itemGains(false, before, gainSnapshot(model.state.economy.paints, model.ship));
    return { gains, model };
  }

  it("installs a level-five upgrade immediately when collected in Cartwheel", () => {
    const { gains, model } = onlyLeft("shield", 2);
    expect(model.state.flight?.galaxy).toBe(2);
    expect(model.state.flight?.levels.shield).toBe(5);
    expect(model.state.economy.levels.shield).toBe(5);
    expect(gains).toEqual([{ kind: "level", level: 5, track: "shield" }]);
  });

  it("gives the one level left to both the economy and the flight, an item notice's gain", () => {
    const { gains, model } = onlyLeft("shield");
    expect(model.state.flight!.objects.filter(({ kind }) => kind === "pickup")).toHaveLength(0);
    expect(model.state.economy.levels.shield).toBe(2);
    expect(model.state.flight!.levels.shield).toBe(2);
    expect(gains).toEqual([{ kind: "level", level: 2, track: "shield" }]);
  });

  it("gives a new weapon as a find: owned, with its packs, and equipped", () => {
    const { gains, model } = onlyLeft("multiLaser");
    const flight = model.state.flight!;
    expect(model.state.economy.ownedWeapons).toContain("multiLaser");
    expect(flight.weapon).toBe("multiLaser");
    expect(flight.ammo.multiLaser).toBe(180);
    expect(gains).toEqual([{ kind: "weapon", weapon: "multiLaser" }]);
    expect(model.drainPickupFeedback()).toEqual([]);
  });
});
