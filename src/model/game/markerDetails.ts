import { landmarkLabel, type LandmarkSite } from "../landmarks.ts";
import type { MarkerDetails, PennyMarker } from "../pennyMarkers.ts";
import type { QuestEntry } from "../questDetails.ts";
import { questsForObject } from "../questObjectLinks.ts";
import type { FlightState, OptionalTask } from "../types.ts";
import { CURRENT_FLIGHT_TOPOLOGY, flightWorldContext, wrappedDistance } from "../world/index.ts";

interface MarkerDetailContext {
  readonly label: (key: string) => string;
  readonly placeName?: (id: string) => string | undefined;
  readonly quests: () => readonly QuestEntry[];
  readonly scannableSites: () => readonly LandmarkSite[];
  readonly task: () => Readonly<OptionalTask> | undefined;
}

/** Project the details for a marker whose display identity has already been checked. */
export function projectMarkerDetails(
  context: MarkerDetailContext,
  flight: Pick<FlightState, "galaxy" | "player" | "topology">,
  projection: {
    readonly known: Pick<ReadonlySet<string>, "has">;
    readonly storyTargets: readonly string[];
    /** Each tracked waypoint's quest, by the waypoint's id. */
    readonly waypoints: ReadonlyMap<string, string>;
  },
  marker: PennyMarker,
): MarkerDetails {
  const { known, storyTargets, waypoints } = projection;
  const { category, id, identified, symbol } = marker;
  // Point cards use the same chart fallback as the Local Map, including for legacy flights.
  const side = flightWorldContext(flight).worldSide ?? CURRENT_FLIGHT_TOPOLOGY.side;
  const distance = wrappedDistance(side, flight.player, marker);
  if (!identified) {
    return { kind: "point", point: { category, distance, identified, symbol } };
  }
  const task = context.task();
  const entries = context.quests();
  const tracked = waypoints.get(id);
  const quests =
    tracked !== undefined
      ? entries.filter((entry) => entry.id === tracked)
      : questsForObject(
          {
            galaxy: flight.galaxy,
            knownIds: known,
            quests: entries,
            storyTargets,
            ...(task ? { task } : {}),
          },
          id,
        );
  if (quests.length) {
    return { details: { quests, targetId: id }, kind: "quest" };
  }
  const site =
    category === "discovery" ? context.scannableSites().find((site) => site.id === id) : undefined;
  const label = site
    ? landmarkLabel(context.label, site)
    : context.placeName?.(id) ||
      context.label(id) ||
      (marker.trackedLabel !== context.label("station") ? marker.trackedLabel : undefined) ||
      (symbol === "holodisk" ? context.label("mapHolodiskWaypoint") : "") ||
      (category === "station" ? context.label("station") : "") ||
      (id.startsWith("settlement:") ? context.label("settlement") : "");
  return {
    kind: "point",
    point: { category, distance, identified, symbol, ...(label ? { label } : {}) },
  };
}
