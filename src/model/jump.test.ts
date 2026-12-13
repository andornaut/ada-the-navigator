import { describe, expect, it } from "vitest";

import title from "../../public/art/title-screen.json";
import { CONTENT } from "../data/content.ts";
import { ECONOMY, type UpgradeWeapon } from "../data/economy.ts";
import { GALAXY_NUMBERS, ROUTE_POSITION } from "../data/galaxies.ts";
import { OVERNIGHT_SLEEP } from "../data/storybook.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { playOpening, relaunch, supportEntropy } from "../testing/launch.ts";
import { bedroomBackground } from "../ui/story/bedroom.ts";
import { GameModel } from "./game/gameModel.ts";
import { shipHeading } from "./nose.ts";
import { stationStock } from "./shop.ts";
import { type StationShop, stationShop } from "./stations/commerce/index.ts";
import { stationsNear } from "./stations/index.ts";
import type { FlightInput, FlightState, GameState } from "./types.ts";
import { noLevels } from "./upgrades.ts";
import { collectWeapon, grantedAmmo } from "./weapons.ts";

const idle: FlightInput = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

const anyStation = () => stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 })[0]!;

function launched(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  playOpening(model);
  model.state.flight!.objects = [];
  return model;
}
function incoming(flight: FlightState): void {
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
function deplete(model: GameModel): void {
  const flight = model.state.flight!;
  endArrivalGrace(flight);
  flight.objects = [];
  flight.shield = CONTENT.tuning.hazardDamage;
  incoming(flight);
  model.step(0.01, idle);
}
/** Ada finds a weapon, as an upgrade pickup that gives it does. */
function pickup(flight: FlightState, weapon: UpgradeWeapon) {
  collectWeapon(weapon, flight);
}

/** Ada owns weapons, each with a new weapon's starting ammo. */
function own(flight: FlightState, weapons: UpgradeWeapon[]): void {
  flight.ownedWeapons = weapons;
  flight.ammo = grantedAmmo(weapons);
}

describe("weapon switching", () => {
  it("switches repeatedly in combat without a notice or a cooldown reset", () => {
    const model = launched();
    const flight = model.state.flight!;
    own(flight, ["rapidMissile", "multiLaser"]);
    flight.dangerFor = 1;
    expect(model.weapons()).toEqual([
      { ammo: null, id: "laser", level: 1, selected: true },
      { ammo: 270, id: "multiLaser", level: 1, selected: false },
      { ammo: 780, id: "rapidMissile", level: 1, selected: false },
    ]);
    flight.fireCooldown = 0.24;
    expect(model.selectWeapon("rapidMissile")).toBe(true);
    expect(flight.weapon).toBe("rapidMissile");
    expect(model.selectWeapon("multiLaser")).toBe(true);
    expect(flight.weapon).toBe("multiLaser");
    expect(model.selectWeapon("multiLaser")).toBe(true);
    expect(flight.fireCooldown).toBe(0.24);
    expect(model.state.notice).toBeFalsy();
    model.step(0.01, { ...idle, aim: { x: 1, y: 0 } });
    expect(flight.shots.filter((shot) => !shot.enemy)).toEqual([]);
    expect(flight.fireCooldown).toBeCloseTo(0.23);
  });

  it("switches back to the unlimited Laser immediately, in or out of danger", () => {
    for (const dangerFor of [0, 1]) {
      const model = launched();
      const flight = model.state.flight!;
      own(flight, ["rapidMissile"]);
      expect(model.selectWeapon("rapidMissile")).toBe(true);
      flight.objects = [];
      flight.dangerFor = dangerFor;
      expect(model.selectWeapon("laser")).toBe(true);
      expect(flight.weapon).toBe("laser");
    }
  });
});

describe("picked-up weapons", () => {
  it("equips consecutive new weapons through the game step in combat", () => {
    const model = launched();
    const flight = model.state.flight!;
    // Fire in flight inside the battle square keeps Ada in danger for the whole check. The
    // chunks load first, and are then cleared so no rock stops the shot.
    flight.player = { x: 5000, y: 5000 };
    model.step(0.01, idle);
    flight.objects = [];
    incoming(flight);
    flight.shots.at(-1)!.y += 300;
    model.step(0.01, idle);
    expect(flight.dangerFor).toBeGreaterThan(0);
    pickup(flight, "phaser");
    model.step(0.01, idle);
    expect(flight.dangerFor).toBeGreaterThan(0);
    expect(flight.weapon).toBe("phaser");
    pickup(flight, "heavyMissile");
    model.step(0.01, idle);
    expect(flight.ownedWeapons).toEqual(["phaser", "heavyMissile"]);
    expect(flight.weapon).toBe("heavyMissile");
  });
});

describe("quantum jump home", () => {
  // Depletes the shield with the flight's objects in place.
  function depleteHere(model: GameModel): void {
    const flight = model.state.flight!;
    endArrivalGrace(flight);
    flight.shield = CONTENT.tuning.hazardDamage;
    incoming(flight);
    model.step(0.01, idle);
  }
  function seenHome(model: GameModel): void {
    // Seen, as after a real first launch: the opening never replays.
    model.state.progress[1].opened = true;
    model.state.prologueSeen = true;
  }

  it("costs only the flight: weapons, their levels and Stardust stay, with no fee", () => {
    const model = launched();
    const flight = model.state.flight!;
    own(flight, ["rapidMissile", "multiLaser"]);
    flight.weapon = "rapidMissile";
    flight.levels.weapons.rapidMissile = 3;
    flight.levels.weapons.multiLaser = 2;
    flight.levels.weapons.laser = 2;
    model.state.economy.stardust = 30;
    seenHome(model);
    deplete(model);
    expect(model.state.mode).toBe("home");
    expect(model.state.flight).toBeNull();
    expect(model.state.economy).toMatchObject({
      ownedWeapons: ["rapidMissile", "multiLaser"],
      stardust: 30,
      weapon: "rapidMissile",
    });
    expect(model.state.economy.levels.weapons).toMatchObject({
      laser: 2,
      multiLaser: 2,
      rapidMissile: 3,
    });
    expect(model.storyView?.page.text).toBe(CONTENT.labels.jumpHome);
    expect(CONTENT.labels).not.toHaveProperty("jumpWeaponLost");
    expect(CONTENT.labels).not.toHaveProperty("jumpRecharge");
    expect(ECONOMY).not.toHaveProperty("jumpFee");
    // The next flight still has the weapon at its level.
    model.startGalaxy(1);
    playOpening(model);
    expect(model.state.flight).toMatchObject({ weapon: "rapidMissile" });
    expect(model.state.flight!.levels.weapons.rapidMissile).toBe(3);
  });

  it("loses the flight and its undeposited ore, preserving quest progress and the story item", () => {
    const model = launched();
    const flight = model.state.flight!;
    const seed = flight.seed;
    const encounterSeed = flight.encounterSeed;
    flight.objects = [
      { hp: 1, id: "lost:pickup", kind: "pickup", radius: 10, upgrade: true, x: 900, y: 0 },
      {
        hp: 3,
        id: "lost:rock",
        kind: "rock",
        radius: 10,
        x: -900,
        y: 0,
      },
    ];
    flight.cargo = 3;
    const progress = model.state.progress[1];
    progress.stage = 2;
    progress.questItem = "toolkit";
    progress.known = ["growers", "workshop"];
    progress.deposited = 4;
    seenHome(model);
    depleteHere(model);
    // The carried story item stays with the story, and the quest stays open at its stage.
    expect(progress).toMatchObject({
      deposited: 4,
      known: ["growers", "workshop"],
      questComplete: false,
      questItem: "toolkit",
      stage: 2,
    });
    expect(model.state.flight).toBeNull();
    model.startGalaxy(1);
    playOpening(model);
    const next = model.state.flight!;
    expect(next.seed).toBe(seed);
    expect(next.encounterSeed).not.toBe(encounterSeed);
    expect(next.cargo).toBe(0);
    expect(next.objects.some(({ id }) => id.startsWith("lost:"))).toBe(false);
  });

  it.each(["shield failure", "Earth", "Jump", "Restart"] as const)(
    "drops an in-flight notice with its flight at %s, so the next flight starts with none",
    (ending) => {
      const model = launched();
      seenHome(model);
      model.state.unlocked = [1, 3];
      model.state.progress[3].opened = true;
      model.state.dialogue = null;
      const outOfAmmo = "Rapid Missile empty. Laser equipped.";
      model.state.notice = outOfAmmo;
      if (ending === "shield failure") {
        deplete(model);
      } else if (ending === "Earth") {
        model.returnHome();
      } else if (ending === "Jump") {
        expect(model.openGalaxyMap()).toBe(true);
        model.stepGalaxy(1);
        expect(model.jump()).toBe(true);
      } else {
        model.backToTitle();
        // Back to title keeps the flight, and with it its notice, for Continue.
        expect(JSON.parse(model.save())).toMatchObject({ notice: outOfAmmo });
        model.restart();
        model.start();
      }
      if (ending !== "Jump") {
        expect(model.state.mode).toBe("home");
        expect(model.state.notice).toBe("");
        model.startGalaxy(1);
      }
      expect(model.state.mode).toBe("space");
      expect(model.state.notice).toBe("");
    },
  );

  it.each(["Earth", "Jump"] as const)(
    "warns only on available voluntary %s with a connected tow and keeps the held rescue",
    (destination) => {
      const model = launched();
      seenHome(model);
      model.state.unlocked = [1, 3];
      model.state.progress[3].opened = true;
      model.state.dialogue = null;
      const flight = model.state.flight!;
      const rescue = {
        id: "rescue",
        item: "Stranded craft",
        kind: "job",
        reward: 100,
        rewardIsFinal: true,
        station: "hub",
        target: { id: "stranded", x: 10, y: 20 },
        type: "rescue",
      } as const;
      model.state.tasks[1] = rescue;
      expect(model.galaxyDepartureWarns(true)).toBe(false);
      expect(model.openGalaxyMap()).toBe(true);
      expect(model.galaxyDepartureWarns(true)).toBe(false);
      flight.tow = { x: 30, y: 40 };
      expect(model.galaxyDepartureWarns(false)).toBe(false);
      model.viewGalaxy(ROUTE_POSITION[2]);
      expect(model.galaxyDepartureWarns(false)).toBe(false);
      model.viewGalaxy(ROUTE_POSITION[3]);
      expect(model.galaxyDepartureWarns(false)).toBe(true);
      flight.dangerFor = 1;
      expect(model.galaxyDepartureWarns(true)).toBe(false);
      flight.dangerFor = 0;
      expect(model.galaxyDepartureWarns(true)).toBe(true);

      if (destination === "Earth") {
        model.leaveCockpit();
        expect(model.state.mode).toBe("home");
      } else {
        expect(model.jump()).toBe(true);
        expect(model.state.flight?.galaxy).toBe(3);
      }
      expect(model.state.tasks[1]).toEqual(rescue);
      expect(model.state.flight?.tow).toBeUndefined();
      expect(model.galaxyDepartureWarns(true)).toBe(false);
    },
  );

  it("says the jump-home line on its page only, never at the next boarding or flight", () => {
    const model = launched();
    model.state.flight!.cargo = 2;
    seenHome(model);
    deplete(model);
    const jumpLine = CONTENT.labels.jumpHome ?? "";
    const oreLine = CONTENT.labels.jumpHomeOreLost ?? "";
    const line = `${jumpLine}\n${oreLine}`;
    expect(model.storyView?.page).toMatchObject({ id: "jumpHome", text: line });
    expect(model.state.notice).toBe("");
    // Through the night to Ada's room, then the rock, boarding and the galaxy map's Jump.
    const shown: string[] = [];
    for (let turn = 0; turn < 40 && model.screen === "story"; turn++) {
      shown.push(model.storyView!.page.text);
      if (model.storyView!.page.sleep) {
        model.storyTick(OVERNIGHT_SLEEP.seconds, OVERNIGHT_SLEEP.seconds);
      } else {
        model.storyNext();
      }
    }
    expect(model.screen).toBe("selector");
    expect(shown.filter((text) => text.includes(jumpLine))).toEqual([line]);
    expect(shown.filter((text) => text.includes(oreLine))).toEqual([line]);
    model.jump();
    expect(model.state.mode).toBe("space");
    expect(model.state.notice).not.toContain(jumpLine);
    model.step(0.01, idle);
    expect(model.state.notice).not.toContain(jumpLine);
  });

  it("lands aboard in the emergency red, sleeps while Astra recharges, then wakes to morning", () => {
    const model = launched();
    seenHome(model);
    deplete(model);
    expect(model.storyView).toMatchObject({
      canGoBack: false,
      page: { background: "aboardEmergency", id: "jumpHome", text: CONTENT.labels.jumpHome },
    });
    model.storyNext();
    expect(model.storyView?.page).toMatchObject({
      background: "adaRoomSleep",
      id: "sleep",
      sleep: true,
    });
    model.storyTick(OVERNIGHT_SLEEP.seconds, OVERNIGHT_SLEEP.seconds - 0.1);
    expect(model.storyView?.page.id).toBe("sleep");
    model.storyTick(OVERNIGHT_SLEEP.seconds, 0.1);
    expect(model.storyView?.page).toMatchObject({
      background: "adaRoomMorningCats",
      id: "morning",
      text: "Astra recharges overnight. By morning, the rock is warm again. Gadget and Kiwi are curled at Ada's feet.",
    });
    model.storyNext();
    expect(model.storyView?.page).toMatchObject({
      action: CONTENT.labels.pickUpRock,
      background: "adaRoomMorningCats",
      text: CONTENT.premise.emptyHome,
    });
    model.storyNext();
    expect(model.storyView?.page.id).toBe("boarding:0");
    expect(bedroomBackground(model.storyView!.run.pages, model.storyView!.page.background)).toBe(
      "adaRoomMorningCats",
    );
    model.storyNext();
    expect(model.storyView?.page.background).toBe("aboard");
    model.storyPrevious();
    expect(model.storyView?.page.id).toBe("boarding:0");
    expect(bedroomBackground(model.storyView!.run.pages, model.storyView!.page.background)).toBe(
      "adaRoomMorningCats",
    );
  });

  it("continues a depletion return through the room and boarding to galaxy selection", () => {
    const model = launched();
    seenHome(model);
    deplete(model);
    expect(model.storyView).toMatchObject({ canGoBack: false, canSkip: false });
    model.storyNext();
    expect(model.storyView).toMatchObject({ canSkip: false, page: { sleep: true } });
    model.storyTick(OVERNIGHT_SLEEP.seconds, OVERNIGHT_SLEEP.seconds);
    expect(model.storyView).toMatchObject({ canSkip: false, page: { id: "morning" } });
    model.storyNext();
    expect(model.storyView).toMatchObject({
      canGoBack: true,
      canSkip: false,
      page: { id: "room" },
    });
    model.storyPrevious();
    expect(model.storyView?.page.id).toBe("morning");
    model.storySkip();
    expect(model.screen).toBe("selector");
  });

  it("counts the 25th real emergency once and celebrates in flight after Continue", () => {
    const model = launched();
    expect(model.state.achievements.emergencyReturns).toBeUndefined();
    seenHome(model);
    model.returnHome();
    expect(model.state.achievements.emergencyReturns).toBeUndefined();
    model.startGalaxy(1);

    model.state.achievements.emergencyReturns = 24;
    deplete(model);
    expect(model.state.achievements.emergencyReturns).toBe(25);
    expect(model.state.achievements.unlocked).toContain("stillFlying");
    expect(model.achievementNotice).toBeUndefined();

    const continued = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    continued.continueGame();
    expect(continued.storyView?.page.id).toBe("jumpHome");
    continued.storyNext();
    continued.storyTick(OVERNIGHT_SLEEP.seconds, OVERNIGHT_SLEEP.seconds);
    expect(continued.achievementNotice).toBeUndefined();
    continued.storySkip();
    expect(continued.jump()).toBe(true);
    for (let step = 0; step < 100; step++) {
      continued.step(0.1, idle);
      if (
        continued.conversation?.text ===
        "Twenty-five emergency jumps. Penny still takes the good seat."
      ) {
        break;
      }
      continued.dismissConversation();
    }
    expect(continued.achievementNotice).toEqual({ name: "Still Flying" });
    expect(continued.state.achievements.emergencyReturns).toBe(25);
    expect(continued.state.achievements.pendingFlightCelebrations).toBeUndefined();
    const after = relaunch(CONTENT, continued.save());
    after.step(0.1, idle);
    expect(after.achievementNotice).toBeUndefined();
    expect(after.state.achievements.emergencyReturns).toBe(25);
  });

  it("moves to morning after the sleep length it is given, as Art's reduced-motion 2.4 s", () => {
    const model = launched();
    seenHome(model);
    deplete(model);
    model.storyNext();
    model.storyTick(2.4, 2.35);
    expect(model.storyView?.page.id).toBe("sleep");
    model.storyTick(2.4, 0.1);
    expect(model.storyView?.page.id).toBe("morning");
  });

  it("lets a tap skip the sleep only after its moment, and shows no Skip there", () => {
    const model = launched();
    seenHome(model);
    deplete(model);
    model.storyNext();
    expect(OVERNIGHT_SLEEP.seconds).toBeGreaterThanOrEqual(2);
    expect(OVERNIGHT_SLEEP.seconds).toBeLessThanOrEqual(3);
    model.storyNext();
    model.storySkip();
    expect(model.storyView?.page.id).toBe("sleep");
    model.storyTick(OVERNIGHT_SLEEP.seconds, OVERNIGHT_SLEEP.skipAfterSeconds - 0.05);
    model.storyNext();
    expect(model.storyView?.page.id).toBe("sleep");
    model.storyTick(OVERNIGHT_SLEEP.seconds, 0.05);
    model.storyNext();
    expect(model.storyView?.page.id).toBe("morning");
    // Time only plays the sleep scene on; it never moves other pages.
    model.storyTick(OVERNIGHT_SLEEP.seconds, 10);
    expect(model.storyView?.page.id).toBe("morning");
  });

  it("does not replay an interlude after returning to its previous navigable page", () => {
    const model = launched();
    seenHome(model);
    deplete(model);
    model.storyNext();
    model.storyTick(OVERNIGHT_SLEEP.seconds, OVERNIGHT_SLEEP.skipAfterSeconds);
    model.storyPrevious();
    expect(model.storyView?.page.id).toBe("jumpHome");
    model.storyNext();
    expect(model.storyView?.page.id).toBe("morning");
  });

  it("plays a genuinely waiting home scene after the morning", () => {
    const model = launched();
    seenHome(model);
    Object.assign(model.state.progress[1], { holodisk: true, questComplete: true });
    deplete(model);
    model.storyNext();
    model.storyTick(OVERNIGHT_SLEEP.seconds, OVERNIGHT_SLEEP.seconds);
    expect(model.storyView?.page.id).toBe("morning");
    model.storyNext();
    expect(model.storyView?.page.background).toBe("gardenLot");
    // Skip stops at the waiting scene's explicit choice before it can resolve.
    model.storySkip();
    expect(model.storyView?.choices.length).toBeGreaterThan(0);
    expect(model.state.progress[1].resolved).toBe(false);
    model.storyChoose(0);
    model.storySkip();
    expect(model.state.progress[1].resolved).toBe(true);
  });

  it("has no night or sleep after a voluntary Return to Earth", () => {
    const model = launched();
    seenHome(model);
    model.returnHome();
    expect(model.storyView?.page).toMatchObject({
      action: CONTENT.labels.pickUpRock,
      background: "adaRoom",
      text: CONTENT.premise.emptyHome,
    });
    expect(model.roomPage).toBe(true);
    expect(model.state.notice).not.toBe(CONTENT.labels.jumpHome);
  });

  it("goes Back to title from flight even in danger, keeping the flight with no sleep scene", () => {
    const model = launched();
    seenHome(model);
    model.state.economy.stardust = 123;
    model.state.progress[1].known = ["growers"];
    model.state.flight!.dangerFor = 5;
    expect(model.inDanger).toBe(true);
    model.returnHome();
    expect(model.state.mode).toBe("space");
    const flight = model.state.flight!;
    model.backToTitle();
    expect(model.screen).toBe("start");
    expect(model.storyView).toBeNull();
    expect(model.state.notice).not.toBe(CONTENT.labels.jumpHome);
    // The save keeps the flight, as closing the app does.
    const saved = JSON.parse(model.save()) as { flight: { seed: number }; mode: string };
    expect(saved).toMatchObject({ flight: { seed: flight.seed }, mode: "space" });
    const reloaded = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    expect(reloaded.screen).toBe("start");
    expect(reloaded.state.economy.stardust).toBe(123);
    expect(reloaded.state.progress[1].known).toEqual(["growers"]);
  });

  it("launches facing the authored Start frame and loads the saved facing on Continue", () => {
    const model = launched();
    const flight = model.state.flight!;
    expect(shipHeading(flight.facing)).toBe(title.ship.frame);
    flight.facing = { x: -1, y: 0 };
    const restored = relaunch(CONTENT, model.save());
    expect(restored.state.flight!.facing).toEqual(flight.facing);
  });

  it("resumes the same flight on Continue after Back to title, even with a home scene waiting", () => {
    const model = launched();
    seenHome(model);
    const flight = model.state.flight!;
    model.backToTitle();
    model.continueGame();
    expect(model.state.mode).toBe("space");
    expect(model.state.flight).toBe(flight);
    expect(model.storyView).toBeNull();
    const waiting = launched();
    seenHome(waiting);
    Object.assign(waiting.state.progress[1], { holodisk: true, questComplete: true });
    waiting.backToTitle();
    waiting.continueGame();
    expect(waiting.state.mode).toBe("space");
  });

  it("holds both the room and an unresolved story page through Back to title", () => {
    const model = launched();
    seenHome(model);
    model.returnHome();
    model.backToTitle();
    expect(model.screen).toBe("start");
    const resolving = launched();
    seenHome(resolving);
    Object.assign(resolving.state.progress[1], { holodisk: true, questComplete: true });
    resolving.returnHome();
    expect(resolving.roomPage).toBe(false);
    const before = resolving.storyView;
    resolving.backToTitle();
    expect(resolving.screen).toBe("start");
    expect(resolving.state.progress[1].resolved).toBe(false);
    const loaded = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, resolving.save());
    loaded.continueGame();
    expect(loaded.storyView?.page).toEqual(before?.page);
    expect(loaded.storyView?.choices).toEqual(before?.choices);
    expect(loaded.state.progress[1].resolved).toBe(false);
  });
});

describe("shop through the model", () => {
  function docked(shop: StationShop = ["equipment", "ammo"]): GameModel {
    const model = launched();
    const site = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).find(
      (site) => stationShop(1, site.id).join() === shop.join(),
    )!;
    model.state.docked = site.id;
    return model;
  }

  it("adds a bought weapon to the flight's roster and keeps it on later flights", () => {
    const model = docked(["weapons", "ammo"]);
    expect(model.stationServices?.shop).toEqual(["weapons", "ammo"]);
    model.state.economy.stardust = 400;
    expect(model.requestPurchase({ kind: "weapon", weapon: "multiLaser" })).toEqual({
      kind: "confirm",
      left: 0,
      price: 400,
    });
    expect(model.buy({ kind: "weapon", weapon: "multiLaser" })).toEqual({
      kind: "bought",
      price: 400,
    });
    expect(model.weapons().map((choice) => choice.id)).toEqual(["laser", "multiLaser"]);
    model.undock();
    model.returnHome();
    model.startGalaxy(1);
    playOpening(model);
    expect(model.weapons().map((choice) => choice.id)).toEqual(["laser", "multiLaser"]);
    expect(model.state.economy.stardust).toBe(0);
  });

  it("refuses weapon confirmation and purchase at a station selling Equipment and Ammo", () => {
    const model = docked(["equipment", "ammo"]);
    model.state.economy.stardust = 400;
    expect(model.stationServices?.shop).toEqual(["equipment", "ammo"]);
    const economy = structuredClone(model.state.economy);
    const ammo = structuredClone(model.state.flight!.ammo);
    const roster = model.weapons();
    expect(model.requestPurchase({ kind: "weapon", weapon: "multiLaser" })).toEqual({
      kind: "refused",
      reason: "notForSale",
    });
    expect(model.buy({ kind: "weapon", weapon: "multiLaser" })).toEqual({
      kind: "refused",
      reason: "notForSale",
    });
    expect(model.state.economy).toEqual(economy);
    expect(model.state.flight!.ammo).toEqual(ammo);
    expect(model.weapons()).toEqual(roster);
  });

  it("raises the shield capacity and current charge when a shield level is bought", () => {
    const model = launched();
    model.state.docked = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).find(
      (site) =>
        stationShop(1, site.id).includes("equipment") &&
        stationStock(ECONOMY, ROUTE_POSITION[1], site.id).equipment.some(
          (item) => item.kind === "track" && item.track === "shield",
        ),
    )!.id;
    model.state.economy.stardust = 450;
    model.state.flight!.shield = 5;
    model.buy({ kind: "track", track: "shield" });
    expect(model.shieldMax).toBe(15);
    expect(model.state.flight!.shield).toBe(10);
    expect(model.state.flight!.levels.shield).toBe(2);
  });

  it("applies an owned paint scheme at once and saves it with purchases", () => {
    const galaxy = 1;
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.unlocked = [...GALAXY_NUMBERS];
    model.startGalaxy(galaxy);
    playOpening(model);
    const site = stationsNear(ECONOMY, galaxy, 40000, model.state.flight!.player).find(
      (site) =>
        stationShop(galaxy, site.id).includes("equipment") &&
        stationStock(ECONOMY, ROUTE_POSITION[galaxy], site.id).equipment.some(
          (item) => item.kind === "paint" && item.scheme === "iris",
        ),
    )!;
    model.state.docked = site.id;
    expect(model.shopRows("ship").map(({ item }) => item)).toContainEqual({
      kind: "paint",
      scheme: "iris",
    });
    model.state.economy.stardust = 1500;
    const cheated = relaunch(CONTENT, model.save());
    expect(cheated.cheat("unlockAllEquipment")).toBe(true);
    expect(cheated.buy({ kind: "paint", scheme: "iris" })).toEqual({
      kind: "refused",
      reason: "notForSale",
    });
    expect(cheated.state.achievements.earnedPaints).toEqual([ECONOMY.defaultPaint]);
    const oldPartial = structuredClone(model.saveDocument());
    delete oldPartial.achievements.earnedPaints;
    oldPartial.achievements.paints = ECONOMY.paintOrder.filter((scheme) => scheme !== "iris");
    const mixed = relaunch(CONTENT, oldPartial);
    expect(mixed.buy({ kind: "paint", scheme: "iris" })).toEqual({ kind: "bought", price: 1500 });
    expect(mixed.state.achievements.unlocked).not.toContain("fullPalette");
    expect(mixed.achievements.find(({ id }) => id === "fullPalette")?.progress).toEqual({
      have: 2,
      need: ECONOMY.paintOrder.length,
    });
    expect(model.buy({ kind: "paint", scheme: "iris" })).toEqual({ kind: "bought", price: 1500 });
    expect(model.state.achievements.earnedPaints).toEqual([ECONOMY.defaultPaint, "iris"]);
    const legacy = structuredClone(model.saveDocument());
    delete legacy.achievements.earnedPaints;
    legacy.achievements.paints = [...ECONOMY.paintOrder];
    expect(relaunch(CONTENT, legacy).state.achievements.earnedPaints).toEqual([
      ECONOMY.defaultPaint,
      "iris",
    ]);

    legacy.achievements.unlocked.push("fullPalette");
    const historical = relaunch(CONTENT, legacy);
    historical.backToTitle();
    historical.restart();
    expect(historical.state.achievements.unlocked).toContain("fullPalette");
    expect(historical.state.achievements.earnedPaints).toEqual([ECONOMY.defaultPaint, "iris"]);
    expect(historical.state.economy.paints).toEqual([ECONOMY.defaultPaint]);

    expect(model.selectPaint("classic")).toBe(true);
    expect(model.selectPaint("seafoam")).toBe(false);
    expect(restoreSave(model.save())?.economy).toMatchObject({
      paint: "classic",
      paints: ["classic", "iris"],
      stardust: 0,
    });
  });
});

describe("economy save", () => {
  it("round-trips Stardust, purchases, levels, stations and the ignored legacy switch timer", () => {
    const model = launched();
    const economy = model.state.economy;
    economy.stardust = 321;
    economy.paints.push("cobalt");
    economy.paint = "cobalt";
    const flight = model.state.flight!;
    flight.ownedWeapons = ["scattershot"];
    flight.levels = { ...noLevels(), engine: 2, tractor: 1 };
    flight.levels.weapons.scattershot = 3;
    flight.weaponSwitchFor = 0.5;
    const site = anyStation();
    model.state.progress[1].stations = [site.id];
    const restored = relaunch(CONTENT, model.save());
    expect(restored.state).toEqual(model.state);
    expect(restored.state.achievements.earnedPaints).toEqual([ECONOMY.defaultPaint]);
    expect(restored.state.economy).toMatchObject({
      ownedWeapons: ["scattershot"],
      paint: "cobalt",
      stardust: 321,
    });
    expect(restored.state.economy.levels.weapons.scattershot).toBe(3);
  });

  it.each([
    ["negative Stardust", (save: GameState) => (save.economy.stardust = -1)],
    ["fractional Stardust", (save: GameState) => (save.economy.stardust = 1.5)],
    ["a level past the last", (save: GameState) => (save.economy.levels.tractor = 5)],
    ["a level below the base", (save: GameState) => (save.economy.levels.shield = 0)],
    ["an unknown paint", (save: GameState) => save.economy.paints.push("gold")],
    ["a paint not owned", (save: GameState) => (save.economy.paint = "iris")],
    ["an unowned weapon", (save: GameState) => (save.economy.weapon = "rapidMissile")],
    ["an unknown station", (save: GameState) => save.progress[1].stations.push("station:bad")],
    ["a negative legacy switch timer", (save: GameState) => (save.flight!.weaponSwitchFor = -1)],
    ["negative ammunition", (save: GameState) => (save.economy.ammo.phaser = -1)],
    ["fractional ammunition", (save: GameState) => (save.flight!.ammo.phaser = 0.5)],
    [
      "ammunition for an unknown weapon",
      (save: GameState) => Object.assign(save.economy.ammo, { laser: 3 }),
    ],
    [
      "docking at home",
      (save: GameState) => Object.assign(save, { docked: "x", flight: null, mode: "home" }),
    ],
  ])("rejects %s", (_, corrupt) => {
    const model = launched();
    const save = JSON.parse(model.save()) as GameState;
    corrupt(save);
    expect(restoreSave(save)).toBeNull();
  });
});
