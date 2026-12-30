import { randomStream } from "@andornaut/game-kit/runtime/random";

import { COURIER } from "../../../data/activities.ts";
import {
  ANDROMEDA_LOST_SHIPS,
  ANDROMEDA_PLACES,
  type AndromedaLostShip,
} from "../../../data/andromeda.ts";
import { BOSS_ESCORTS } from "../../../data/bossEscorts.ts";
import { ANDROMEDA_REDACT } from "../../../data/capitalBosses.ts";
import type { GameContent, Vec } from "../../../data/types.ts";
import type { ChapterContext } from "../../chapterProtocol.ts";
import {
  drawRandomPlace,
  ensureDestination,
  ensureDestinationAt,
  placedDestination,
  planLostShipRedact,
  planRequiredWorld,
  questGuardPlacementContext,
  randomPlaceOpen,
  randomPlaceSpaced,
  removeDestination,
  reserveRequiredSites,
  retireRouteGuard,
} from "../../flight/index.ts";
import { dueCaptain } from "../../requiredCaptains.ts";
import { readRequiredPlan } from "../../requiredEncounterPlans.ts";
import { routeGuardEvidence } from "../../routeGuardEvidence.ts";
import type { FlightState, GalaxyProgress } from "../../types.ts";
import { flightWorldContext, worldDelta } from "../../world/index.ts";

/** A helped ship is out of sight of Ada after this distance. */
const DEPARTURE_DISTANCE = 2000;

/** The lost ship whose turn it is. A save without drawn positions has none. */
export function lostShipDue(
  progress: Pick<GalaxyProgress, "andromeda" | "requiredSites" | "stage">,
): AndromedaLostShip | undefined {
  const helped = progress.andromeda?.lostShipsHelped;
  const id = helped === undefined ? undefined : ANDROMEDA_LOST_SHIPS[helped];
  return progress.stage === 4 && id && progress.requiredSites?.[id] ? id : undefined;
}

/** Whether Broad Wing still holds the lost ship `id`, which keeps its Talk closed. */
export const lostShipHeld = (progress: GalaxyProgress, id: string): boolean =>
  id === "secondLostShip" && dueCaptain(5, progress) !== undefined;

/** Draws both ships' positions for the save, each with room for what holds it. */
export function drawLostShips(
  { content, flight, progress }: ChapterContext,
  outposts: readonly Vec[],
): void {
  const next = randomStream(flight.seed, "andromeda:lost-ships");
  const escorts = BOSS_ESCORTS.get(ANDROMEDA_REDACT.id)!.initial;
  const places = [
    ...outposts,
    ...[ANDROMEDA_PLACES.beacon, ANDROMEDA_PLACES.pip].flatMap(
      (id) => placedDestination(flight, id) ?? [],
    ),
  ];
  const sites = (progress.requiredSites ??= {});
  for (const id of ANDROMEDA_LOST_SHIPS) {
    const site = drawRandomPlace(
      next,
      (point) =>
        randomPlaceSpaced(flight, places, point) &&
        randomPlaceOpen(content, flight, point) &&
        (id === "secondLostShip"
          ? planLostShipRedact(questGuardPlacementContext(content, flight), escorts, point) !== null
          : planRequiredWorld(content, flight, [id], { [id]: point }).status === "planned"),
    );
    sites[id] = site;
    places.push(site);
  }
}

/** Brings the ship whose turn it is into the galaxy, the first with its guard frigate. */
export function mountLostShip({ content, flight, progress }: ChapterContext): void {
  const id = lostShipDue(progress);
  if (id === "secondLostShip") {
    // An earlier save's guard frigate gives way to Broad Wing.
    if (readRequiredPlan(flight, id) || flight.combat?.routeEncounters.includes(id)) {
      retireRouteGuard(content, id, flight);
    }
    ensureDestinationAt(content, id, progress.requiredSites![id]!, flight);
    return;
  }
  if (!id || placedDestination(flight, id)) {
    return;
  }
  const guard = routeGuardEvidence(flight, id);
  if (guard.status === "unknown" && !guard.admissionRecorded && !readRequiredPlan(flight, id)) {
    reserveRequiredSites(content, progress, [id], flight);
  }
  if (readRequiredPlan(flight, id)) {
    ensureDestination(content, id, flight);
  } else {
    ensureDestinationAt(content, id, progress.requiredSites![id]!, flight);
  }
}

interface Departure {
  readonly from: Vec;
  readonly heading: Vec;
  readonly time: number;
}
const departures = new WeakMap<FlightState, Departure>();

/** The helped ship leaves the galaxy's places and flies toward `home` as scenery. */
export function sendLostShipHome(
  { content, flight, progress }: ChapterContext,
  id: AndromedaLostShip,
  home: Vec,
): void {
  const from = progress.requiredSites![id]!;
  const delta = worldDelta(flightWorldContext(flight), from, home);
  const length = Math.hypot(delta.x, delta.y);
  departures.set(flight, {
    from,
    heading: { x: delta.x / length, y: delta.y / length },
    time: flight.time,
  });
  removeDestination(content, id, flight);
  progress.known = progress.known.filter((known) => known !== id);
}

/** The helped ship on its way home, until it is out of sight. */
export function departingLostShip(
  content: GameContent,
  flight: FlightState,
): (Vec & { readonly heading: Vec }) | null {
  const departure = departures.get(flight);
  if (!departure) {
    return null;
  }
  const { from, heading, time } = departure;
  const distance = (flight.time - time) * content.tuning.physics.maxSpeed * COURIER.speedFraction;
  if (distance > DEPARTURE_DISTANCE) {
    departures.delete(flight);
    return null;
  }
  return { heading, x: from.x + heading.x * distance, y: from.y + heading.y * distance };
}
