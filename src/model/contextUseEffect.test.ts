import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { helpLostShips } from "../testing/andromedaStory.fixture.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { worldNearestSettlerStation } from "./andromeda/places/index.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { flightStationContext } from "./stations/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function launch(galaxy: GalaxyNumber): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  for (const progress of Object.values(model.state.progress)) {
    progress.opened = true;
  }
  model.startGalaxy(galaxy);
  return model;
}

/** Ada at `id`, stopped, after one short step, with any approach line or panel dismissed. */
function at(model: GameModel, id: string): boolean {
  const flight = model.state.flight;
  if (!flight) {
    return false;
  }
  const target = flight.objects.find((object) => object.id === id) ?? flight.world.notables[id];
  if (!target) {
    return false;
  }
  Object.assign(flight.player, { x: target.x, y: target.y });
  flight.velocity = { x: 0, y: 0 };
  model.step(0.001, idle);
  if (model.state.dialogue) {
    model.closeInteraction();
  }
  return !model.state.dialogue && !model.state.docked;
}

/** Everything a press can change that the player sees or the save keeps. */
function observable(model: GameModel): string {
  return JSON.stringify({
    conversation: model.conversation?.text ?? null,
    screen: model.screen,
    state: model.state,
    stationTalk: model.stationTalk,
  });
}

/**
 * For every place in `model`'s flight: when Use shows an action there, pressing Use has an
 * effect by the next frame. Returns the places where it had none, as `place:action`.
 */
function silentUses(model: GameModel): string[] {
  const saved = model.save();
  const places = model.state
    .flight!.objects.filter(({ kind }) => kind === "destination" || kind === "station")
    .map(({ id }) => id);
  const silent: string[] = [];
  for (const id of new Set(places)) {
    const probe = relaunch(CONTENT, saved);
    if (!at(probe, id)) {
      continue;
    }
    const action = probe.contextAction;
    if (action === undefined) {
      continue;
    }
    const before = observable(probe);
    let details = false;
    probe.interact(() => (details = true));
    // A queued line counts once the next frame shows it, as Needle's prelude does.
    if (!details && observable(probe) === before) {
      probe.step(1 / 60, idle);
    }
    if (!details && observable(probe) === before) {
      silent.push(`${id}:${action}`);
    }
  }
  return silent;
}

describe("a shown Use action always has an effect", () => {
  it.each([1, 2, 3, 4, 6] as const)("at every place in galaxy %i's first flight", (galaxy) => {
    expect(silentUses(launch(galaxy))).toEqual([]);
  });

  it("at every place in each Andromeda chapter stage, Pip's scooter included", () => {
    const model = launch(5);
    const press = (id: string) => {
      expect(at(model, id), id).toBe(true);
      model.interact();
    };
    const advance = () => {
      for (let turn = 0; turn < 8; turn++) {
        if (model.state.dialogue) {
          model.choose("continue");
        } else if (model.stationTalk?.panel) {
          model.chooseStationTalk(model.stationTalk.panel, "continue");
        } else {
          break;
        }
      }
      if (model.state.docked) {
        model.undock();
      }
    };
    const stages: number[] = [];
    const check = () => {
      stages.push(model.state.progress[5].stage);
      expect(model.state.mode).toBe("space");
      expect(
        silentUses(model),
        `stage ${model.state.progress[5].stage}, quest complete ${model.state.progress[5].questComplete}`,
      ).toEqual([]);
    };
    // Before the station arrival, Pip's scooter is already in flight.
    expect(model.state.flight!.objects.some(({ id }) => id === "pip")).toBe(true);
    check();
    const flight = model.state.flight!;
    const station = worldNearestSettlerStation(
      flightStationContext(flight),
      ECONOMY,
      flight.player,
    );
    ensureStation(CONTENT, station.id, flight);
    press(station.id);
    advance();
    check();
    press("darkBeacon");
    advance();
    check();
    press("pip");
    advance();
    check();
    press(model.state.progress[5].andromeda!.station!);
    advance();
    check();
    helpLostShips(model);
    press(model.state.progress[5].andromeda!.settlement!);
    advance();
    check();
    press("darkBeacon");
    advance();
    check();
    expect(stages).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(model.state.progress[5].questComplete).toBe(true);
  });
});
