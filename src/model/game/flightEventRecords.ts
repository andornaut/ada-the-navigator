/**
 * What a flight step's events record in progress and marker knowledge: guards that block a place Ada reached,
 * which discoveries confirm a place, the Whirlpool whale freed of its debris, and Cartwheel's hub
 * counted among the discovered stations.
 */
import { ANDROMEDA_PLACES } from "../../data/andromeda.ts";
import { liveEnemy } from "../geography.ts";
import { HUB_STATION } from "../stations/index.ts";
import type { TargetKnowledgeStore } from "../targetMarkers.ts";
import type { FlightState, GalaxyProgress, SpaceObject } from "../types.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";

/**
 * Identifies each live, undisabled guard of route `routeId` that is not an escort, seen or not, so
 * its edge marker shows what blocks the place (gameplay/quests.md "Marker eligibility").
 */
export function identifyRouteGuards(
  store: TargetKnowledgeStore,
  flight: FlightState,
  routeId: string,
): void {
  for (const guard of flight.objects) {
    if (
      guard.routeId === routeId &&
      liveEnemy(guard) &&
      !guard.enemy?.disabled &&
      guard.enemy?.escortOf == null &&
      store.get(guard.id) !== "identified"
    ) {
      store.set(guard.id, "identified");
    }
  }
}

/**
 * Identifies every ship still holding the blockade of a Phantom settlement within `talkRange` of
 * Ada. Those ships are admitted in turns, so no guard cue covers them.
 */
export function identifyBlockades(
  store: TargetKnowledgeStore,
  talkRange: number,
  broken: readonly string[],
  flight: FlightState,
): void {
  const phantom = flight.phantom;
  if (!phantom) {
    return;
  }
  for (const object of flight.objects) {
    const ships = object.kind === "destination" ? phantom.blockades[object.id] : undefined;
    if (
      ships &&
      !broken.includes(object.id) &&
      worldDistance(flightWorldContext(flight), object, flight.player) <= talkRange
    ) {
      for (const id of ships) {
        if (!phantom.resolvedIds.includes(id) && store.get(id) !== "identified") {
          store.set(id, "identified");
        }
      }
    }
  }
}

/**
 * Whether discovering `id` confirms a place, with the place and its Andromeda settlement role:
 * not the Needle's holodisk, nor Sunflower's growers before the introduction. Null when it does
 * not.
 */
export function discoveryConfirmation(
  progress: GalaxyProgress,
  flight: FlightState,
  id: string,
): {
  readonly place: SpaceObject | undefined;
  readonly role: typeof ANDROMEDA_PLACES.settlement | undefined;
} | null {
  if (
    (id === "holodisk" && flight.galaxy === 4) ||
    (flight.galaxy === 1 && id === "growers" && !progress.introduced)
  ) {
    return null;
  }
  const place = flight.objects.find((object) => object.id === id);
  const role =
    flight.galaxy === 5 && place?.role === ANDROMEDA_PLACES.settlement ? place.role : undefined;
  return { place, role };
}

const whaleDebris = (id: string): boolean => id.startsWith("whale-debris:");

/** Whether rocks still trap the Whirlpool whale in this flight. */
export function whaleTrapped(progress: GalaxyProgress, flight: FlightState): boolean {
  return (
    flight.galaxy === 3 &&
    progress.stage <= 1 &&
    flight.objects.some(({ hp, id }) => whaleDebris(id) && hp > 0)
  );
}

/** Whether breaking debris `id` freed the Whirlpool whale, before stage 2. */
export function whaleDebrisCleared(
  progress: GalaxyProgress,
  flight: FlightState,
  id: string,
): boolean {
  return (
    flight.galaxy === 3 && progress.stage <= 1 && whaleDebris(id) && !whaleTrapped(progress, flight)
  );
}

/**
 * However Cartwheel's hub became known, it is one of the galaxy's discovered stations; true when
 * this adds it.
 */
export function recordHubStation(progress: GalaxyProgress, flight: FlightState): boolean {
  if (
    flight.galaxy !== 2 ||
    !progress.known.includes(HUB_STATION) ||
    progress.stations.includes(HUB_STATION)
  ) {
    return false;
  }
  progress.stations.push(HUB_STATION);
  return true;
}
