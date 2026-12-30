import { randomStream } from "@andornaut/game-kit/runtime/random";

import {
  ANDROMEDA_LOST_SHIPS,
  ANDROMEDA_PLACES,
  type AndromedaLostShip,
} from "../../../data/andromeda.ts";
import { BOSS_ESCORTS } from "../../../data/bossEscorts.ts";
import { ANDROMEDA_REDACT } from "../../../data/capitalBosses.ts";
import { STORY_DRAWN_HALF } from "../../../data/storyShips.ts";
import type { Vec } from "../../../data/types.ts";
import type { ChapterContext } from "../../chapterProtocol.ts";
import {
  bossPlacementContext,
  drawRandomPlace,
  ensureDestination,
  ensureDestinationAt,
  placedDestination,
  planLostShipRedact,
  planRequiredWorld,
  randomPlaceOpen,
  randomPlaceSpaced,
  removeDestination,
  reserveRequiredSites,
  retireRouteGuard,
} from "../../flight/index.ts";
import { type FlyingShip, flyOut, flyTo, shipInView } from "../../friendlyFlight.ts";
import { dueCaptain } from "../../requiredCaptains.ts";
import { readRequiredPlan } from "../../requiredEncounterPlans.ts";
import { routeGuardEvidence } from "../../routeGuardEvidence.ts";
import { CRAFT_FLIGHT } from "../../storyShips.ts";
import type { FlightState, GalaxyProgress } from "../../types.ts";
import { flightWorldContext, worldDelta, worldPoint } from "../../world/index.ts";
import { laneHome, laneLamps, nextLamp } from "../lamps/index.ts";

/** The lost ship whose turn it is, until it is home. A save without drawn positions has none. */
export function lostShipDue(
  progress: Pick<GalaxyProgress, "andromeda" | "requiredSites" | "stage">,
): AndromedaLostShip | undefined {
  const helped = progress.andromeda?.lostShipsHelped;
  const id = helped === undefined ? undefined : ANDROMEDA_LOST_SHIPS[helped];
  return progress.stage === 4 && id && progress.requiredSites?.[id] ? id : undefined;
}

/** The lost ship that follows its lamps: from its talk until its last lamp lights. */
export function lampLaneShip(
  progress: Pick<GalaxyProgress, "andromeda" | "requiredSites" | "stage">,
): AndromedaLostShip | undefined {
  const ship = lostShipDue(progress);
  return ship && progress.andromeda?.lampsLit?.[ship] !== undefined ? ship : undefined;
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
          ? planLostShipRedact(bossPlacementContext(content, flight), escorts, point) !== null
          : planRequiredWorld(content, flight, [id], { [id]: point }).status === "planned"),
    );
    sites[id] = site;
    places.push(site);
  }
}

/** Brings the ship whose turn it is into the galaxy, the first with its guard frigate. */
export function mountLostShip({ content, flight, progress }: ChapterContext): void {
  const id = lostShipDue(progress);
  const lit = id && progress.andromeda?.lampsLit?.[id];
  if (id && lit !== undefined) {
    // After its talk it waits unguarded, and it leaves its place for the first lamp.
    if (lit === 0) {
      ensureDestinationAt(content, id, progress.requiredSites![id]!, flight);
    } else if (!followers.has(flight)) {
      const { wait, x, y } = laneLamps(flight).findLast((lamp) => lamp.ship === id && lamp.lit)!;
      const facing = worldDelta(flightWorldContext(flight), wait, { x, y });
      const size = Math.hypot(facing.x, facing.y);
      followers.set(flight, {
        ...wait,
        facing: { x: facing.x / size, y: facing.y / size },
        ship: id,
        velocity: { x: 0, y: 0 },
      });
    }
    return;
  }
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

/** A lost ship on its lane, which is never saved: a resumed flight finds it at the newest lamp. */
interface Follower extends FlyingShip {
  readonly ship: AndromedaLostShip;
  /** The seconds and the way it has been leaving. */
  leaving?: { age: number; heading: Vec };
}
const followers = new WeakMap<FlightState, Follower>();

/** How near the last lamp the ship turns for home, in world units. */
const HOMEWARD_WITHIN = 120;

/** The ship leaves its place, facing Ada as it stood, to follow its lamps. */
export function setOffLostShip(
  { content, flight, progress }: ChapterContext,
  ship: AndromedaLostShip,
): void {
  const { x, y } = progress.requiredSites![ship]!;
  const delta = worldDelta(flightWorldContext(flight), { x, y }, flight.player);
  const size = Math.hypot(delta.x, delta.y);
  followers.set(flight, {
    facing: size ? { x: delta.x / size, y: delta.y / size } : { x: 0, y: -1 },
    ship,
    velocity: { x: 0, y: 0 },
    x,
    y,
  });
  removeDestination(content, ship, flight);
  progress.known = progress.known.filter((known) => known !== ship);
}

/** Flies the lost ship to the newest lit lamp and, from the last one, home and out of view. */
export function stepLostShip(dt: number, flight: FlightState): void {
  const ship = followers.get(flight);
  if (!ship) {
    return;
  }
  const world = flightWorldContext(flight);
  if (!ship.leaving) {
    const newest = laneLamps(flight).findLast((lamp) => lamp.ship === ship.ship && lamp.lit);
    if (!newest) {
      return;
    }
    const at = worldPoint(world, ship, newest.wait);
    const home = laneHome(flight, ship.ship)!;
    flyTo(CRAFT_FLIGHT, dt, { at }, ship);
    if (
      nextLamp(flight)?.ship === ship.ship ||
      Math.hypot(at.x - ship.x, at.y - ship.y) > HOMEWARD_WITHIN
    ) {
      return;
    }
    const delta = worldDelta(world, ship, home);
    const size = Math.hypot(delta.x, delta.y);
    ship.leaving = { age: 0, heading: { x: delta.x / size, y: delta.y / size } };
    return;
  }
  ship.leaving.age += dt;
  flyOut(dt, ship.leaving, ship);
  if (!shipInView(flight.player, STORY_DRAWN_HALF, worldPoint(world, flight.player, ship))) {
    followers.delete(flight);
  }
}

/** The lost ship on its lane, as it flies. */
export const followingLostShip = (flight: FlightState): FlyingShip | undefined =>
  followers.get(flight);
