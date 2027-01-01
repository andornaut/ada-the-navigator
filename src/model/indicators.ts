import { ANDROMEDA_PLACES } from "../data/andromeda.ts";
import { ECONOMY } from "../data/economy.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { type CaptainProgress, dueCaptain } from "./requiredCaptains.ts";
import { worldStationIndicatorTarget } from "./stations/index.ts";
import type { FlightState, GalaxyProgress } from "./types.ts";
import { nearestImage } from "./world/index.ts";

// Direction indicators (gameplay/rules.md "Space encounters and feedback"): rare arrows that
// mark only the current objective's destination, where a carried quest item goes, the holodisk
// waypoint, the held station job's target (gameplay/quests.md) and an undiscovered station, each
// within the radar's points of interest range (gameplay/quests.md "Unified target markers") while off
// screen. Optional discoveries get none;
// Penny senses those instead. Seen enemies, heavies and stations get edge markers
// (edgeMarkers.ts) instead, which give way to an indicator on the same object. Each kind is one
// source below, so a kind gains its rule without touching the others.

/** Earlier kinds win when two mark the same place. */
const INDICATOR_KINDS = ["holodisk", "objective", "questItem", "job", "station"] as const;
export type IndicatorKind = (typeof INDICATOR_KINDS)[number];

export interface IndicatorTarget {
  readonly id: string;
  readonly kind: IndicatorKind;
  readonly x: number;
  readonly y: number;
}

export interface IndicatorContext {
  readonly worldSide?: number;
  /** The radar's points of interest range, beyond which nothing is indicated. */
  readonly range: number;
  readonly flight: Pick<FlightState, "objects" | "player">;
  /** The galaxy's holodisk waypoint shows until the holodisk is recovered. */
  readonly holodiskWaypoint: boolean;
  /** Where the held station job sends Ada now, if anywhere. */
  readonly job: IndicatorTarget | null;
  /** The current objective's destination, if it has one. */
  readonly objective: string | null;
  /** A chapter target may be known by its briefing before ordinary destination discovery. */
  readonly objectivePoint?: { readonly id: string; readonly x: number; readonly y: number };
  readonly progress: Pick<GalaxyProgress, "known" | "stations">;
  /** Where the carried quest item goes, if Ada carries one. */
  readonly questItem: string | null;
  readonly galaxy: GalaxyNumber;
}

export type IndicatorSource = (context: IndicatorContext) => readonly IndicatorTarget[];

/** A mapped destination in the flight, marked as kind. */
function mappedDestination(
  context: IndicatorContext,
  id: string | null,
  kind: IndicatorKind,
): IndicatorTarget[] {
  const object = context.flight.objects.find(
    (entry) => entry.kind === "destination" && entry.id === id,
  );
  return object && context.progress.known.includes(object.id)
    ? [{ id: object.id, kind, x: object.x, y: object.y }]
    : [];
}

export const INDICATOR_SOURCES: Readonly<Record<IndicatorKind, IndicatorSource>> = {
  holodisk: ({ flight, holodiskWaypoint }) =>
    flight.objects
      .filter((object) => holodiskWaypoint && object.id === "holodisk")
      .map(({ id, x, y }) => ({ id, kind: "holodisk", x, y })),
  job: ({ job }) => (job ? [job] : []),
  objective: (context) =>
    context.objectivePoint
      ? [{ ...context.objectivePoint, kind: "objective" }]
      : mappedDestination(context, context.objective, "objective"),
  questItem: (context) => mappedDestination(context, context.questItem, "questItem"),
  // The nearest undiscovered station within the indicator range (stations/sites.ts).
  station: (context) => {
    const { flight, galaxy, progress, range } = context;
    const site = worldStationIndicatorTarget(
      context,
      ECONOMY,
      range,
      galaxy,
      progress.stations,
      flight.player,
    );
    return site ? [{ id: site.id, kind: "station", x: site.x, y: site.y }] : [];
  },
};

/** The places to mark, one per place, in INDICATOR_KINDS order. */
export function indicatorTargets(
  sources: Readonly<Record<IndicatorKind, IndicatorSource>>,
  context: IndicatorContext,
): IndicatorTarget[] {
  const marked = new Set<string>();
  return INDICATOR_KINDS.flatMap((kind) => sources[kind](context))
    .map((target) =>
      context.worldSide === undefined
        ? target
        : { ...target, ...nearestImage(context.worldSide, context.flight.player, target).point },
    )
    .filter((target) => {
      if (
        marked.has(target.id) ||
        Math.hypot(target.x - context.flight.player.x, target.y - context.flight.player.y) >
          context.range
      ) {
        return false;
      }
      marked.add(target.id);
      return true;
    });
}

const QUEST_ITEM_DESTINATIONS: Readonly<Record<string, string>> = {
  beaconParts: ANDROMEDA_PLACES.beacon,
  food: "workshop",
  parts: "workshop",
  toolkit: "salvagers",
};

/** The place that takes a quest item. */
export const questItemPlace = (item: string): string | null =>
  QUEST_ITEM_DESTINATIONS[item] ?? null;

/** Where the carried quest item goes now: nowhere while a captain holds the way there. */
export function questItemDestination(
  galaxy: GalaxyNumber,
  progress: CaptainProgress & Pick<GalaxyProgress, "questItem">,
): string | null {
  return progress.questItem === null || dueCaptain(galaxy, progress)
    ? null
    : questItemPlace(progress.questItem);
}

/** The optional first leg is guidance; the parts are still delivered to the Workshop. */
export function sunflowerApproachWaypoint(
  progress: Pick<GalaxyProgress, "sunflowerViaGrowers">,
): "growers" | null {
  return progress.sunflowerViaGrowers ? "growers" : null;
}

/**
 * The destination the current objective sends Ada to: the galaxy's first outpost until she is
 * introduced, then each stage's place; none once only the holodisk (its own kind) or the return
 * home remains. minerReady says the hub's deposits have called the miner.
 */
export function objectiveDestination(
  galaxy: GalaxyNumber,
  progress: Pick<GalaxyProgress, "introduced" | "questItem" | "sunflowerViaGrowers"> &
    CaptainProgress,
  minerReady: boolean,
): string | null {
  if (progress.questComplete) {
    // The hub sells galaxy two's holodisk.
    return !progress.holodisk && galaxy === 2 ? "hub" : null;
  }
  // Only the first three galaxies open at a fixed destination.
  if (!progress.introduced) {
    return (
      ({ 1: "growers", 2: "hub", 3: "whale" } as Partial<Record<GalaxyNumber, string>>)[galaxy] ??
      null
    );
  }
  const captain = dueCaptain(galaxy, progress);
  if (captain) {
    return sunflowerApproachWaypoint(progress) ?? captain.id;
  }
  const { questItem, stage } = progress;
  const stages: Partial<Record<GalaxyNumber, readonly (string | null)[]>> = {
    1: [
      "growers",
      questItem === "food" ? "workshop" : "growers",
      questItem === "toolkit" ? "salvagers" : "workshop",
      questItem === "parts" ? (sunflowerApproachWaypoint(progress) ?? "workshop") : "salvagers",
    ],
    2: ["hub", "hub", minerReady ? "miner" : "hub", "visitors", "hub"],
    3: ["whale", "whale", "whale", "family", "whale"],
  };
  return stages[galaxy]?.[stage] ?? null;
}
