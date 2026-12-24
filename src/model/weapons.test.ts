import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATION_TUNING } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { FLIGHT_GUIDANCE_TUNING } from "../data/flightGuidance.ts";
import type { Weapon } from "../data/types.ts";
import { WEAPON_LEVEL_COUNT, weaponAt } from "../data/weaponCatalog.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { completeCartwheelHubIntroductionFixture } from "../testing/cartwheel.fixture.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { beginArrivalGrace, ensureDestination, stepFlight } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { stationShop } from "./stations/commerce/index.ts";
import { stationsNear } from "./stations/index.ts";
import type { FlightState } from "./types.ts";
import { noLevels } from "./upgrades.ts";
import { collectWeapon, lowAmmo, noAmmo, UPGRADE_WEAPONS } from "./weapons.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
function launched(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  model.state.flight!.objects = [];
  endArrivalGrace(model.state.flight!);
  return model;
}
/** Ada finds a weapon, as an upgrade pickup that gives it does. */
function pickup(model: GameModel, weapon: Exclude<Weapon, "laser">): void {
  const flight = model.state.flight!;
  collectWeapon(weapon, flight);
  stepFlight(CONTENT, 0.01, idle, flight);
}
function incoming(flight: FlightState, count = 1): void {
  for (let index = 0; index < count; index++) {
    flight.shots.push({
      ...flight.player,
      damage: 1,
      enemy: true,
      hitIds: [],
      id: `hit:${flight.nextId++}`,
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
    });
  }
}

describe("owned upgrade weapons", () => {
  it("gives each weapon choice its upgrade level for the disc's tier", () => {
    const model = launched();
    const flight = model.state.flight!;
    pickup(model, "phaser");
    flight.levels.weapons.laser = 3;
    flight.levels.weapons.phaser = 2;
    expect(model.weapons().map(({ id, level }) => [id, level])).toEqual([
      ["laser", 3],
      ["phaser", 2],
    ]);
  });

  it("keeps collected upgrades selectable without spending ownership or resetting fire cooldown", () => {
    const model = launched();
    const flight = model.state.flight!;
    expect(model.weapons()).toEqual([{ ammo: null, id: "laser", level: 1, selected: true }]);
    pickup(model, "rapidMissile");
    pickup(model, "multiLaser");
    flight.fireCooldown = 0.25;
    expect(model.selectWeapon("rapidMissile")).toBe(true);
    expect(flight.fireCooldown).toBe(0.25);
    expect(model.selectWeapon("laser")).toBe(true);
    expect(model.selectWeapon("multiLaser")).toBe(true);
    expect(flight.fireCooldown).toBe(0.25);
    expect(flight.ownedWeapons).toEqual(["rapidMissile", "multiLaser"]);
    // Each found weapon includes its own starting ammo.
    expect(model.weapons()).toEqual([
      { ammo: null, id: "laser", level: 1, selected: false },
      { ammo: 180, id: "multiLaser", level: 1, selected: true },
      { ammo: 180, id: "rapidMissile", level: 1, selected: false },
    ]);
    const before = model.save();
    expect(model.selectWeapon("scattershot")).toBe(false);
    expect(model.save()).toBe(before);
  });

  it.each(["rapidMissile", "multiLaser", "scattershot"] as const)(
    "fires %s continuously without ammunition and preserves ownership",
    (weapon) => {
      const model = launched();
      pickup(model, weapon);
      const flight = model.state.flight!;
      // Over a second of held fire, counting every shot fired, short-lived ones included.
      const fired = new Set<string>();
      for (let slice = 0; slice < 60; slice++) {
        stepFlight(CONTENT, 1 / 60, { ...idle, aim: { x: 1, y: 0 } }, flight);
        flight.shots.forEach((shot) => fired.add(shot.id));
      }
      expect(flight.weapon).toBe(weapon);
      expect(flight.ownedWeapons).toEqual([weapon]);
      expect(fired.size).toBeGreaterThan(1);
    },
  );

  it("does not duplicate ownership when collecting the same upgrade repeatedly", () => {
    const model = launched();
    pickup(model, "rapidMissile");
    model.state.flight!.weaponSwitchFor = 0;
    expect(model.selectWeapon("laser")).toBe(true);
    pickup(model, "rapidMissile");
    pickup(model, "rapidMissile");
    expect(model.state.flight!.ownedWeapons).toEqual(["rapidMissile"]);
    expect(model.weapons().filter((choice) => choice.id === "rapidMissile")).toHaveLength(1);
  });

  it("depletes the shield without restoring it, so an equipped upgrade no longer absorbs depletion", () => {
    const model = launched();
    pickup(model, "rapidMissile");
    const flight = model.state.flight!;
    flight.shield = CONTENT.tuning.hazardDamage;
    incoming(flight);
    const events = stepFlight(CONTENT, 0.01, idle, flight);
    expect(events).toContainEqual({ type: "depleted" });
    expect(flight.shield).toBe(0);
  });

  it("jumps home on laser depletion despite reserves, preserving story and upgrades for a fresh flight", () => {
    const model = launched();
    pickup(model, "multiLaser");
    model.state.flight!.weaponSwitchFor = 0;
    expect(model.selectWeapon("laser")).toBe(true);
    const flight = model.state.flight!;
    const seed = flight.seed;
    const encounterSeed = flight.encounterSeed;
    model.state.progress[1].deposited = 42;
    flight.shield = CONTENT.tuning.hazardDamage;
    incoming(flight);
    model.step(0.01, idle);
    expect(model.state.mode).toBe("home");
    expect(model.state.flight).toBeNull();
    expect(model.state.progress[1].deposited).toBe(42);
    model.startGalaxy(1);
    expect(model.state.flight!.seed).toBe(seed);
    expect(model.state.flight!.encounterSeed).not.toBe(encounterSeed);
    expect(model.weapons()).toEqual([
      { ammo: null, id: "laser", level: 1, selected: true },
      { ammo: 180, id: "multiLaser", level: 1, selected: false },
    ]);
    expect(model.state.progress[1].deposited).toBe(42);
  });

  it("keeps Ada protected during her arrival grace without losing an owned upgrade", () => {
    const model = launched();
    pickup(model, "rapidMissile");
    const flight = model.state.flight!;
    beginArrivalGrace(CONTENT, flight);
    flight.shield = CONTENT.tuning.hazardDamage;
    flight.sinceDamage = 0;
    incoming(flight);
    stepFlight(CONTENT, 0.01, idle, flight);
    expect(flight.shield).toBe(CONTENT.tuning.hazardDamage);
    expect(flight.weapon).toBe("rapidMissile");
    expect(flight.ownedWeapons).toEqual(["rapidMissile"]);
  });

  it("restores selected upgrade ownership and its ammunition", () => {
    const source = launched();
    source.state.flight!.weapon = "scattershot";
    source.state.flight!.ammo.scattershot = 42;
    const saved = source.save();
    const model = relaunch(CONTENT, saved);
    expect(model.save()).toBe(saved);
    expect(model.weapons()).toContainEqual({
      ammo: 42,
      id: "scattershot",
      level: 1,
      selected: true,
    });
    expect(model.save()).toBe(saved);
    expect(model.selectWeapon("laser")).toBe(true);
    expect(model.state.flight!.ownedWeapons).toEqual(["scattershot"]);
    model.state.flight!.weaponSwitchFor = 0.75;
    model.state.flight!.fireCooldown = 0.18;
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.flight!.weaponSwitchFor).toBe(0.75);
    expect(resumed.selectWeapon("scattershot")).toBe(true);
    expect(resumed.state.flight!.fireCooldown).toBe(0.18);
    expect(restoreSave(resumed.save())).toEqual(resumed.state);
  });

  it("rejects malformed ownership metadata without weakening snapshot validation", () => {
    const model = launched();
    pickup(model, "rapidMissile");
    expect(restoreSave(model.save())).not.toBeNull();
    for (const ownedWeapons of [
      null,
      {},
      ["laser"],
      ["unknown"],
      ["rapidMissile", "rapidMissile"],
      ["rapidMissile", 1],
      [],
      ["multiLaser"],
      { rapidMissile: true },
      ["__proto__"],
    ]) {
      const snapshot = JSON.parse(model.save()) as { flight: { ownedWeapons: unknown } };
      snapshot.flight.ownedWeapons = ownedWeapons;
      expect(restoreSave(snapshot)).toBeNull();
    }
    // A flight's own roster is optional.
    const unowned = JSON.parse(model.save()) as { flight: { ownedWeapons?: unknown } };
    delete unowned.flight.ownedWeapons;
    expect(restoreSave(unowned)).not.toBeNull();
  });

  it("rejects selection outside live flight and during dialogue", () => {
    const model = launched();
    pickup(model, "multiLaser");
    model.state.dialogue = { choices: [], context: "test", text: "", title: "" };
    expect(model.selectWeapon("laser")).toBe(false);
    model.state.dialogue = null;
    model.returnHome();
    expect(model.selectWeapon("multiLaser")).toBe(false);
    expect(model.weapons()).toEqual([]);
  });
});

it("collects every nearby cargo piece above the former limit and preserves large deposits", () => {
  const model = launched();
  const flight = model.state.flight!;
  flight.cargo = 1000;
  for (let index = 0; index < 25; index++) {
    flight.objects.push({
      ...flight.player,
      hp: 1,
      id: `cargo:${index}`,
      kind: "pickup",
      radius: 5,
      role: "cargo",
    });
  }
  stepFlight(CONTENT, 0.01, idle, flight);
  expect(flight.cargo).toBe(1025);
  expect(flight.objects.filter((object) => object.role === "cargo")).toHaveLength(0);
  expect(restoreSave(model.save())?.flight?.cargo).toBe(1025);
  model.state.selectedGalaxy = 2;
  model.state.unlocked.push(2);
  flight.galaxy = 2;
  const destination = ensureDestination(CONTENT, "hub", flight);
  model.state.progress[2].known.push("hub");
  flight.player = { x: destination.x, y: destination.y };
  expect(model.contextAction).toBe("talk");
  completeCartwheelHubIntroductionFixture(model);
  expect(flight.cargo).toBe(1025);
  expect(model.contextAction).toBe("deposit");
  model.interact();
  expect(model.state.progress[2].deposited).toBe(1025);
  expect(flight.cargo).toBe(0);
});

describe("ammunition", () => {
  const aim = { ...idle, aim: { x: 0, y: -1 } };

  it("switches to Laser at once when the equipped weapon runs out", () => {
    const model = launched();
    pickup(model, "rapidMissile");
    const flight = model.state.flight!;
    expect(flight.weapon).toBe("rapidMissile");
    flight.ammo.rapidMissile = 1;
    model.step(0.01, aim);
    expect(flight.ammo.rapidMissile).toBe(0);
    expect(flight.weapon).toBe("laser");
    expect(model.state.notice).toBe("Rapid Missile empty. Laser equipped.");
    expect(model.state.economy.ammo.rapidMissile).toBe(0);
  });

  it("refuses an empty weapon until ammunition is bought", () => {
    // Sunflower's shops sell Multi-Laser's ammunition, the weapon unlocked there.
    const model = launched();
    pickup(model, "multiLaser");
    const flight = model.state.flight!;
    flight.weaponSwitchFor = 0;
    expect(model.selectWeapon("laser")).toBe(true);
    flight.weaponSwitchFor = 0;
    flight.ammo.multiLaser = 0;
    expect(model.weapons()).toContainEqual({
      ammo: 0,
      id: "multiLaser",
      level: 1,
      selected: false,
    });
    expect(model.selectWeapon("multiLaser")).toBe(false);
    expect(flight.weapon).toBe("laser");
    const vendors = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 });
    model.state.economy.stardust = 25;
    // Undocked, nothing is for sale.
    expect(model.buy({ kind: "ammo", weapon: "multiLaser" })).toEqual({
      kind: "refused",
      reason: "notForSale",
    });
    expect(flight.ammo.multiLaser).toBe(0);
    expect(model.state.economy.stardust).toBe(25);
    // Every shop sells Ammo in its right pane.
    model.state.docked = vendors[0]!.id;
    expect(model.stationServices?.shop[1]).toBe("ammo");
    expect(model.buy({ kind: "ammo", weapon: "multiLaser" })).toEqual({
      kind: "bought",
      price: 25,
    });
    expect(flight.ammo.multiLaser).toBe(90);
    expect(model.state.economy.stardust).toBe(0);
    model.state.docked = null;
    expect(model.selectWeapon("multiLaser")).toBe(true);
  });

  it("sells no ammunition for a weapon the galaxy has not unlocked", () => {
    // Sunflower unlocks only Multi-Laser: a found Phaser keeps its ammunition, with none sold.
    const model = launched();
    pickup(model, "phaser");
    model.state.docked = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).find((site) =>
      stationShop(1, site.id).includes("ammo"),
    )!.id;
    expect(model.stationServices?.shop).toContain("ammo");
    model.state.economy.stardust = 10;
    expect(model.buy({ kind: "ammo", weapon: "phaser" })).toEqual({
      kind: "refused",
      reason: "notForSale",
    });
    expect(model.state.economy.stardust).toBe(10);
  });

  it("keeps every weapon's ammunition across flights and the jump home", () => {
    const model = launched();
    pickup(model, "multiLaser");
    pickup(model, "scattershot");
    const flight = model.state.flight!;
    flight.ammo.multiLaser = 123;
    flight.ammo.scattershot = 45;
    expect(flight.weapon).toBe("scattershot");
    flight.shield = CONTENT.tuning.hazardDamage;
    incoming(flight);
    model.step(0.01, idle);
    expect(model.state.mode).toBe("home");
    expect(model.state.economy.ownedWeapons).toEqual(["multiLaser", "scattershot"]);
    expect(model.state.economy.ammo).toMatchObject({ multiLaser: 123, scattershot: 45 });
    model.startGalaxy(1);
    expect(model.state.flight!.ammo).toMatchObject({ multiLaser: 123, scattershot: 45 });
    // Finding it again gives one pack, as for any weapon Ada owns.
    model.state.flight!.objects = [];
    pickup(model, "multiLaser");
    expect(model.state.flight!.ammo.multiLaser).toBe(123 + 90);
  });
});

describe("low ammunition guidance", () => {
  const WEAPON_NAMES = {
    heavyMissile: "Heavy Missile",
    multiLaser: "Multi-Laser",
    phaser: "Phaser",
    rapidMissile: "Rapid Missile",
    scattershot: "Scattershot",
  } as const;
  const aim = { ...idle, aim: { x: 0, y: -1 } };
  const warning = (name: string) => `${name} ammo's low. The Laser's ready.`;
  /** The most shots that leave at most the low-ammo seconds of sustained fire. */
  function threshold(weapon: Exclude<Weapon, "laser">, level: number): number {
    const { intervalSeconds } = weaponAt(weapon, level);
    let shots = 0;
    while ((shots + 1) * intervalSeconds <= FLIGHT_GUIDANCE_TUNING.lowAmmoSeconds) {
      shots++;
    }
    return shots;
  }
  function armed(weapon: Exclude<Weapon, "laser">, ammo: number): GameModel {
    const model = launched();
    model.state.seenConversations.push("lesson:move", "lesson:aim");
    pickup(model, weapon);
    const flight = model.state.flight!;
    flight.weapon = weapon;
    flight.ammo[weapon] = ammo;
    flight.fireCooldown = 0;
    return model;
  }

  it.each(
    UPGRADE_WEAPONS.flatMap((weapon) =>
      Array.from({ length: WEAPON_LEVEL_COUNT }, (_, index) => [weapon, index + 1] as const),
    ),
  )("counts ten seconds of %s fire at level %i", (weapon, level) => {
    const flight = { ammo: noAmmo(), levels: noLevels() };
    flight.levels.weapons[weapon] = level;
    const shots = threshold(weapon, level);
    flight.ammo[weapon] = shots;
    expect(lowAmmo(weapon, flight)).toBe(true);
    flight.ammo[weapon] = shots + 1;
    expect(lowAmmo(weapon, flight)).toBe(false);
    flight.ammo[weapon] = 0;
    expect(lowAmmo(weapon, flight)).toBe(false);
  });

  // Exercise a volley, missile and beam. The unit contract above covers every weapon tier.
  it.each(["multiLaser", "rapidMissile", "phaser"] as const)(
    "warns once when a fired %s attack crosses down",
    (weapon) => {
      const model = armed(weapon, threshold(weapon, 1) + 1);
      const flight = model.state.flight!;
      const name = WEAPON_NAMES[weapon];
      model.step(0.01, aim);
      expect(flight.ammo[weapon]).toBe(threshold(weapon, 1));
      expect(model.conversation?.text).toBe(warning(name));
      model.dismissConversation();
      flight.fireCooldown = 0;
      model.step(0.01, aim);
      expect(flight.ammo[weapon]).toBe(threshold(weapon, 1) - 1);
      expect(model.conversation?.text).not.toBe(warning(name));
    },
  );

  // A refill above the threshold re-arms the warning for the next crossing, which plays again once
  // Ada is the repeat distance away and the repeat time has passed.
  it("warns again at the next crossing after a refill", () => {
    const weapon = "rapidMissile";
    const model = armed(weapon, threshold(weapon, 1) + 1);
    const flight = model.state.flight!;
    const name = WEAPON_NAMES[weapon];
    model.step(0.01, aim);
    expect(model.conversation?.text).toBe(warning(name));
    model.dismissConversation();
    flight.player = { ...flight.player, x: flight.player.x + CONVERSATION_TUNING.repeatDistance };
    // Idle, shielded and with nothing in reach, the wait needs no fine steps.
    for (let waited = 0; waited < CONVERSATION_TUNING.repeatSeconds; waited += 5) {
      flight.objects = [];
      flight.shots = [];
      flight.shield = model.shieldMax;
      model.step(5, idle);
      model.dismissConversation();
    }
    flight.ammo[weapon] = threshold(weapon, 1) + 1;
    flight.fireCooldown = 0;
    model.step(0.01, aim);
    // Another line may hold the box first; the warning follows it, the gap apart.
    for (let waited = 0; waited < 3 * CONVERSATION_TUNING.gapSeconds; waited += 0.5) {
      if (model.conversation?.text === warning(name)) {
        break;
      }
      model.dismissConversation();
      flight.shield = model.shieldMax;
      model.step(0.5, idle);
    }
    expect(model.conversation?.text).toBe(warning(name));
  });

  it("says nothing when the weapon already starts low", () => {
    const model = armed("rapidMissile", threshold("rapidMissile", 1));
    model.step(0.01, aim);
    expect(model.conversation?.text).not.toBe(warning("Rapid Missile"));
  });

  it.each(["switch", "refill", "empty"] as const)(
    "drops a waiting warning after a %s",
    (change) => {
      const model = armed("rapidMissile", threshold("rapidMissile", 1) + 1);
      const flight = model.state.flight!;
      model.step(0.01, aim);
      if (change === "switch") {
        flight.weapon = "laser";
      } else if (change === "refill") {
        flight.ammo.rapidMissile = threshold("rapidMissile", 1) + 1;
      } else {
        flight.ammo.rapidMissile = 0;
      }
      expect(model.conversation?.text).not.toBe(warning("Rapid Missile"));
    },
  );

  it("names the emptied weapon and gives no low warning at zero", () => {
    const model = armed("scattershot", 1);
    const flight = model.state.flight!;
    model.step(0.01, aim);
    expect(flight.weapon).toBe("laser");
    expect(model.state.notice).toBe("Scattershot empty. Laser equipped.");
    expect(model.conversation?.text).not.toBe(warning("Scattershot"));
  });
});
