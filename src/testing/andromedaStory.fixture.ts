import { ANDROMEDA_LOST_SHIPS } from "../data/andromeda.ts";
import { ANDROMEDA_REDACT } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { nextLamp } from "../model/andromeda/index.ts";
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
