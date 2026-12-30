import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { galaxyProjects } from "../data/projects.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { readStory, relaunch, supportEntropy } from "../testing/launch.ts";
import { GameModel } from "./game/gameModel.ts";
import type { GameSave } from "./types.ts";

// Reads story pages, the second choice on choice pages, until the unlocked galaxies change.
function readToUnlock(model: GameModel): void {
  const before = model.state.unlocked.length;
  for (let turn = 0; turn < 60 && model.state.unlocked.length === before; turn++) {
    const page = model.storyView?.page;
    if (!page) {
      return;
    }
    if (page.choices) {
      model.storyChoose(Math.min(1, page.choices.length - 1));
    } else {
      model.storyNext();
    }
  }
}

// A galaxy's quest done and its holodisk in, flown, so returning home plays its resolution.
function questDone(galaxy: GalaxyNumber, unlocked: GalaxyNumber[]): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked });
  for (const id of GALAXY_NUMBERS) {
    model.state.progress[id].opened = true;
  }
  model.startGalaxy(galaxy);
  Object.assign(model.state.progress[galaxy], {
    holodisk: true,
    introduced: true,
    questComplete: true,
    stage: galaxy === 1 ? 4 : 5,
  });
  return model;
}

describe("unlocking along the route", () => {
  it("unlocks Whirlpool after Sunflower", () => {
    const model = questDone(1, [1]);
    model.returnHome();
    readStory(model, 1);
    expect(model.state.unlocked).toEqual([1, 3]);
    // The route map flies the ship from Sunflower to Whirlpool, then rests there.
    expect(model.routeFlight).toEqual({ from: 1, opened: [2], to: 2 });
    model.finishRouteFlight();
    expect(model.galaxyMapSelection).toBe(3);
    expect(model.selectedPosition).toBe(2);
  });

  it("unlocks only Needle after Whirlpool and selects its mounted story", () => {
    const model = questDone(3, [1, 3]);
    model.returnHome();
    readStory(model, 1);
    expect(model.state.unlocked).toEqual([1, 3, 4]);
    // The route animation advances exactly one mounted chapter.
    expect(model.routeFlight).toEqual({ from: 2, opened: [3], to: 3 });
    expect(model.galaxyMapSelection).toBe(3);
    model.finishRouteFlight();
    // Needle's mounted story becomes the next selected chapter.
    expect(model.galaxyMapSelection).toBe(4);
    expect(model.selectedPosition).toBe(3);
    // Selection can return to Whirlpool and launch its existing chapter.
    model.stepGalaxy(-1);
    expect(model.galaxyMapSelection).toBe(3);
    expect(model.jump()).toBe(true);
    expect(model.state.flight?.galaxy).toBe(3);
  });

  it("announces each newly unlocked galaxy", () => {
    // Whirlpool unlocks the mounted Needle chapter.
    const whirlpool = questDone(3, [1, 3]);
    whirlpool.returnHome();
    readToUnlock(whirlpool);
    expect(whirlpool.state.unlocked).toEqual([1, 3, 4]);
    expect(whirlpool.state.announceGalaxy).toBe(true);
    // Cartwheel unlocks the mounted Phantom chapter and announces it.
    const cartwheel = questDone(2, [1, 3, 4, 5, 2]);
    cartwheel.returnHome();
    readToUnlock(cartwheel);
    expect(cartwheel.state.unlocked).toEqual([1, 3, 4, 5, 2, 6]);
    expect(cartwheel.state.announceGalaxy).toBe(true);
    readStory(cartwheel, 1);
    cartwheel.finishRouteFlight();
    expect(cartwheel.galaxyMapSelection).toBe(6);
    expect(cartwheel.selectedPosition).toBe(6);
  });
});

describe("the galaxy map's start at boarding", () => {
  /** Continue from the model's save, read to the galaxy map. */
  function reloaded(model: GameModel, change: (save: GameSave) => void = () => {}): GameModel {
    const save = model.saveDocument();
    change(save);
    const next = relaunch(CONTENT, JSON.stringify(save));
    next.continueGame();
    readStory(next);
    expect(next.screen).toBe("selector");
    return next;
  }
  /** Home from Sunflower with its resolution played, Whirlpool open and not yet shown. */
  function whirlpoolOpened(): GameModel {
    const model = questDone(1, [1]);
    model.returnHome();
    readToUnlock(model);
    expect(model.screen).toBe("story");
    return model;
  }
  /** Shields fail in flight: the emergency jump home, read to the galaxy map. */
  function loseShields(model: GameModel): void {
    const flight = model.state.flight!;
    endArrivalGrace(flight);
    flight.objects = [];
    flight.shield = CONTENT.tuning.hazardDamage;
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
    model.step(0.01, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    expect(model.state.mode).toBe("home");
    model.storyNext();
    expect(model.sleeping).toBe(true);
    model.storyTick(1, 1);
    readStory(model);
    expect(model.screen).toBe("selector");
  }

  it("starts on Sunflower before the first flight", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.start();
    readStory(model);
    expect(model.galaxyMapSelection).toBe(1);
    expect(model.routeFlight).toBeNull();
  });

  it("starts on a finished galaxy after an emergency jump, the next one already shown", () => {
    const model = whirlpoolOpened();
    readStory(model);
    model.finishRouteFlight();
    expect(model.galaxyMapSelection).toBe(3);
    model.viewGalaxy(1);
    expect(model.jump()).toBe(true);
    loseShields(model);
    expect(model.routeFlight).toBeNull();
    expect(model.galaxyMapSelection).toBe(1);
    expect(reloaded(model).galaxyMapSelection).toBe(1);
  });

  it("keeps an unlock's flight through a reload until it has played once", () => {
    const model = reloaded(whirlpoolOpened());
    expect(model.shipPosition).toBe(1);
    expect(model.routeFlight).toEqual({ from: 1, opened: [2], to: 2 });
    model.finishRouteFlight();
    expect(model.galaxyMapSelection).toBe(3);
    const later = reloaded(model);
    expect(later.routeFlight).toBeNull();
    expect(later.galaxyMapSelection).toBe(1);
  });

  it("flies from the last galaxy, not the one completed", () => {
    const model = questDone(3, [1, 3]);
    model.state.flight!.dangerFor = 0;
    expect(model.openGalaxyMap()).toBe(true);
    model.viewGalaxy(1);
    model.jump();
    model.state.flight!.dangerFor = 0;
    model.returnHome();
    readStory(model, 1);
    expect(model.state.unlocked).toEqual([1, 3, 4]);
    expect(model.routeFlight).toEqual({ from: 1, opened: [3], to: 3 });
  });

  it("has no unlock left to show once Ada has flown to the new galaxy", () => {
    const model = questDone(1, [1]);
    model.cheat("unlockAllGalaxies");
    model.state.flight!.dangerFor = 0;
    expect(model.openGalaxyMap()).toBe(true);
    model.viewGalaxy(6);
    model.jump();
    expect(model.state.flight?.galaxy).toBe(6);
    expect(model.state.newGalaxies).toBeUndefined();
  });

  it("loads a save without the field with its progress, on the last galaxy", () => {
    const source = whirlpoolOpened();
    const older = reloaded(source, (save) => {
      expect(save.newGalaxies).toEqual([3]);
      delete save.newGalaxies;
    });
    expect(older.state.unlocked).toEqual([1, 3]);
    expect(older.state.progress).toEqual(source.state.progress);
    expect(older.routeFlight).toBeNull();
    expect(older.galaxyMapSelection).toBe(1);
  });

  it("rejects new galaxies that are not a list of unlocked ones", () => {
    const save = whirlpoolOpened().saveDocument();
    expect(restoreSave(save)).not.toBeNull();
    for (const newGalaxies of [[], [4], 3, ["3"]]) {
      expect(restoreSave({ ...save, newGalaxies })).toBeNull();
    }
  });
});

describe("Astra's project reminder", () => {
  const reminder = (galaxy: GalaxyNumber) => CONTENT.premise.projectReminders[galaxy];
  const texts = (model: GameModel) => readStory(model).map(({ text }) => text);

  it.each([1, 2, 3, 4, 5, 6] as const)("ends galaxy %i's first boarding, once", (galaxy) => {
    const model = questDone(galaxy, [...GALAXY_NUMBERS]);
    // Phantom's page needs another galaxy with a project left to fund.
    model.state.progress[galaxy === 1 ? 3 : 1].resolved = true;
    model.returnHome();
    expect(texts(model).at(-1)).toBe(reminder(galaxy));
    expect(model.screen).toBe("selector");
    expect(model.state.projectReminder).toBeUndefined();
    model.jump();
    model.returnHome();
    expect(texts(model)).not.toContain(reminder(galaxy));
  });

  it("waits through Continue, on its page and before it", () => {
    const model = questDone(1, [1]);
    model.returnHome();
    for (let left = 40; model.storyView?.page.id !== "boarding:1" && left > 0; left--) {
      if (model.storyView?.page.choices) {
        model.storyChoose(0);
      } else {
        model.storyNext();
      }
      expect(restoreSave(model.save())).not.toBeNull();
    }
    const before = relaunch(CONTENT, model.save());
    before.continueGame();
    before.storyNext();
    expect(before.storyView?.page.text).toBe(reminder(1));
    const on = relaunch(CONTENT, before.save());
    on.continueGame();
    expect(on.storyView?.page.text).toBe(reminder(1));
  });

  it("stays away with nothing left to fund, and from saves already past the finish", () => {
    const funded = questDone(1, [1]);
    for (const { cost, id } of galaxyProjects(1)) {
      funded.state.progress[1].donated[id] = cost;
    }
    funded.returnHome();
    expect(texts(funded)).not.toContain(reminder(1));
    expect(funded.state.projectReminder).toBeUndefined();
    const old = questDone(1, [1]);
    Object.assign(old.state.progress[1], { opened: true, resolved: true });
    old.returnHome();
    expect(texts(old)).not.toContain(reminder(1));
  });
});
