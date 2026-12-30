import { ANDROMEDA_LOST_SHIPS } from "../data/andromeda.ts";
import { ANDROMEDA_REDACT } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { hit } from "../model/flight/hitResolution.ts";
import { placedDestination, syncFlightRegion } from "../model/flight/index.ts";
import type { GameModel } from "../model/game/gameModel.ts";
import { dueCaptain } from "../model/requiredCaptains.ts";
import { routeGuardEvidence } from "../model/routeGuardEvidence.ts";
import { beatBossFixture } from "./cartwheel.fixture.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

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

/** Test support: sends both lost ships home after Pip owns up. */
export function helpLostShips(model: GameModel): void {
  for (const id of ANDROMEDA_LOST_SHIPS) {
    besideLostShip(model, id);
    model.interact();
    model.choose("continue");
  }
}
