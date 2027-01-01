import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY, worldAmmoPack } from "../data/economy.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { rollAmmoDrop, rollRockAmmoDrop } from "./drops.ts";
import { createFlight } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { buy, onSale, packCount, shopRow } from "./shop.ts";
import { applyUpgrade } from "./upgradeDrops.ts";
import { newEconomy } from "./upgrades.ts";
import { addPacks, addWorldAmmo, collectWeapon, grantedAmmo, noAmmo } from "./weapons.ts";

const PACKS = [
  ["multiLaser", 90, 30, 180, 25],
  ["rapidMissile", 90, 30, 180, 25],
  ["heavyMissile", 45, 15, 90, 50],
  ["scattershot", 45, 15, 90, 50],
  ["phaser", 45, 15, 90, 40],
] as const;
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function launched() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  model.state.flight!.objects = [];
  model.state.flight!.shots = [];
  return model;
}

describe("world ammunition quantities", () => {
  it.each(PACKS)("adds the separate %s world and shop quantities", (weapon, shop, world) => {
    expect(ECONOMY.ammo.pack[weapon]).toBe(shop);
    expect(worldAmmoPack(ECONOMY, weapon)).toBe(world);
    const ammo = noAmmo();
    ammo[weapon] = 7;
    expect(addWorldAmmo(ECONOMY, weapon, ammo)).toBe(world);
    expect(ammo[weapon]).toBe(7 + world);
    expect(addPacks(ECONOMY, weapon, 1, ammo)).toBe(shop);
    expect(ammo[weapon]).toBe(7 + world + shop);
  });

  it.each(PACKS.filter(([weapon]) => weapon === "phaser"))(
    "collects an ordinary world ammo item for %s and saves its exact amount",
    (weapon, _shop, world) => {
      const model = launched();
      const flight = model.state.flight!;
      flight.ownedWeapons = [weapon];
      flight.ammo[weapon] = 5;
      flight.objects = [
        { ...flight.player, ammoPack: true, hp: 1, id: "world-ammo", kind: "pickup", radius: 10 },
      ];
      model.step(0.01, idle);
      expect(flight.ammo[weapon]).toBe(5 + world);
      expect(model.state.economy.ammo[weapon]).toBe(5 + world);
      expect(restoreSave(model.save())!.flight!.ammo[weapon]).toBe(5 + world);
    },
  );

  it.each(PACKS)(
    "shows and sells %s shop packs at their own price while preserving acquisition and duplicate grants",
    (weapon, shop, _world, grant, price) => {
      const economy = newEconomy(ECONOMY);
      economy.stardust = 10000;
      expect(buy(ECONOMY, { kind: "weapon", weapon }, economy).kind).toBe("bought");
      expect(economy.ammo[weapon]).toBe(grant);
      const item = { kind: "ammo", weapon } as const;
      expect(onSale(6, item)).toBe(true);
      expect(packCount(ECONOMY, CONTENT.labels, weapon)).toBe(`×${shop}`);
      expect(shopRow(ECONOMY, economy, item)).toMatchObject({ price });
      const before = economy.stardust;
      expect(buy(ECONOMY, item, economy)).toEqual({ kind: "bought", price });
      expect(economy.stardust).toBe(before - price);
      expect(economy.ammo[weapon]).toBe(grant + shop);
      economy.stardust = 24;
      expect(buy(ECONOMY, item, economy).kind).toBe("refused");
      expect(economy.stardust).toBe(24);
      expect(economy.ammo[weapon]).toBe(grant + shop);
      const gift = newEconomy(ECONOMY);
      expect(applyUpgrade(ECONOMY, { kind: "weapon", weapon }, gift)).toBe(grant);
      expect(gift.ammo[weapon]).toBe(grant);
      const flight = createFlight(CONTENT, 1, 7, { known: [] });
      expect(collectWeapon(weapon, flight)).toBe(true);
      expect(flight.ammo[weapon]).toBe(grant);
      expect(collectWeapon(weapon, flight)).toBe(false);
      expect(flight.ammo[weapon]).toBe(grant + shop);
      expect(grantedAmmo([weapon])[weapon]).toBe(grant);
    },
  );
});

describe("world ammunition odds", () => {
  it("uses a strict 12 percent ammo boundary for a light enemy", () => {
    expect(rollAmmoDrop(ECONOMY, ["phaser"], "fighter", () => 0.12 - Number.EPSILON)).toBe(true);
    expect(rollAmmoDrop(ECONOMY, ["phaser"], "fighter", () => 0.12)).toBe(false);
  });

  it.each([
    ["small", 0.01],
    ["medium", 0.03],
    ["large", 0.06],
    ["huge", 0.09],
  ] as const)("uses the strict %s asteroid boundary at %f", (size, chance) => {
    expect(rollRockAmmoDrop(ECONOMY, ["phaser"], size, () => chance - Number.EPSILON)).toBe(true);
    expect(rollRockAmmoDrop(ECONOMY, ["phaser"], size, () => chance)).toBe(false);
  });

  it("preserves real ownership eligibility, heavy exclusions and upgrade odds", () => {
    const unexpectedRoll = () => {
      throw new Error("Ineligible payout consumed an ammo roll");
    };
    for (const owned of [[], ["laser"]] as const) {
      expect(rollAmmoDrop(ECONOMY, owned, "fighter", unexpectedRoll)).toBe(false);
      expect(rollRockAmmoDrop(ECONOMY, owned, "huge", unexpectedRoll)).toBe(false);
    }
    for (const archetype of ["frigate", "platform", "capital", "hostileStation"] as const) {
      expect(rollAmmoDrop(ECONOMY, ["phaser"], archetype, unexpectedRoll)).toBe(false);
    }
    expect(ECONOMY.upgradeDropChance).toEqual({
      capital: 0.05,
      fighter: 0.0025,
      frigate: 0.02,
      hostileStation: 0.05,
      interceptor: 0.0025,
      platform: 0.05,
      retaliator: 0.01,
      swarm: 0.0025,
    });
  });
});
