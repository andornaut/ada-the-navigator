import { ANDROMEDA_LOST_SHIPS } from "../data/andromeda.ts";
import { ANDROMEDA_REDACT } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import type { Vec } from "../data/types.ts";
import { glimLane, nextLamp } from "../model/andromeda/index.ts";
import { worldNearestSettlerStation } from "../model/andromeda/places/index.ts";
import { chooseAndromeda, useAndromeda } from "../model/andromeda/runtime.ts";
import { hit } from "../model/flight/hitResolution.ts";
import { placedDestination, syncFlightRegion } from "../model/flight/index.ts";
import { GameModel } from "../model/game/gameModel.ts";
import { dueCaptain } from "../model/requiredCaptains.ts";
import { routeGuardEvidence } from "../model/routeGuardEvidence.ts";
import { flightStationContext } from "../model/stations/index.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { beatBossFixture } from "./cartwheel.fixture.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

/** Test support: Pip has just owned up at the settlers' station nearest the flight start. */
export function searching(seed = 11): GameModel {
  const model = new GameModel(CONTENT, () => seed, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  for (const progress of Object.values(model.state.progress)) {
    progress.opened = true;
  }
  model.startGalaxy(5);
  const flight = model.state.flight!;
  const progress = model.state.progress[5];
  const station = worldNearestSettlerStation(flightStationContext(flight), ECONOMY, flight.player);
  Object.assign(progress, { andromeda: { station: station.id }, introduced: true, stage: 3 });
  const context = { content: CONTENT, flight, progress };
  chooseAndromeda(context, useAndromeda(context, station.id)!.dialogue!, "continue");
  return model;
}

/** Test support: Ada at rest beside place `id`, its guard frigate or Broad Wing beaten. */
export function besideLostShip(model: GameModel, id: string): void {
  const flight = model.state.flight!;
  if (dueCaptain(5, model.state.progress[5])) {
    beatBossFixture(CONTENT, ANDROMEDA_REDACT.id, model);
  }
  const { x, y } = placedDestination(flight, id)!;
  flight.player = { x, y: y + 100 };
  flight.velocity = { x: 0, y: 0 };
  syncFlightRegion(CONTENT, flight);
  const evidence = routeGuardEvidence(flight, id);
  if (evidence.status === "admitted") {
    hit(CONTENT, evidence.guard.enemy!.hp, null, evidence.guard, flight, []);
  }
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
  flight.shots = [];
  flight.dangerFor = 0;
  model.step(0.001, idle);
}

/** Test support: Ada at rest beside the next dark lamp. */
export function besideNextLamp(model: GameModel): void {
  const flight = model.state.flight!;
  const { x, y } = nextLamp(flight)!;
  flight.player = { x, y: y + 60 };
  flight.velocity = { x: 0, y: 0 };
  syncFlightRegion(CONTENT, flight);
  model.step(0.001, idle);
}

/** Test support: lights every lamp of the lane under way. */
export function lightLane(model: GameModel): void {
  while (nextLamp(model.state.flight!)) {
    besideNextLamp(model);
    model.interact();
  }
}

/** Test support: sends both lost ships home after Pip owns up. */
export function helpLostShips(model: GameModel): void {
  for (const id of ANDROMEDA_LOST_SHIPS) {
    besideLostShip(model, id);
    model.interact();
    model.choose("continue");
    lightLane(model);
  }
}

/** Test support: Ada beside Pip in a new flight with the chapter complete and its story due. */
export function letterDue(): GameModel {
  const model = searching();
  helpLostShips(model);
  Object.assign(model.state.progress[5], {
    holodisk: true,
    questComplete: true,
    questItem: null,
    resolved: true,
    stage: 6,
  });
  model.returnHome();
  model.startGalaxy(5);
  model.state.dialogue = null;
  besidePlace(model, placedDestination(model.state.flight!, "pip")!);
  return model;
}

/** Test support: Ada at rest beside `place` in calm space. */
export function besidePlace(model: GameModel, { x, y }: Vec): void {
  const flight = model.state.flight!;
  flight.player = { x: x + 40, y: y + 40 };
  flight.velocity = { x: 0, y: 0 };
  syncFlightRegion(CONTENT, flight);
  model.step(0.001, idle);
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
  flight.shots = [];
  flight.dangerFor = 0;
  model.step(0.001, idle);
}

/** Test support: Pip has just given Ada the letter. */
export function letterTaken(): GameModel {
  const model = letterDue();
  model.interact();
  model.converse("accept");
  model.closeInteraction();
  model.step(0.001, idle);
  return model;
}

/** Test support: lights the lamps to Glim until `lit` of them are lit, or all of them. */
export function lightGlimLane(model: GameModel, lit = Infinity): void {
  for (const { index, x, y } of glimLane(model.state.flight!)!.lamps) {
    if (index >= (model.state.progress[5].friendStory!.lane?.lit ?? 0) && index < lit) {
      besidePlace(model, { x, y });
      model.interact();
      model.step(0.001, idle);
    }
  }
}
