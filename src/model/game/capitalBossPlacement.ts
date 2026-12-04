/**
 * Capital encounter placement: each galaxy's named boss returns where it was saved, or is placed
 * near Ada once its chapter allows. A flight tries one placement per world cell Ada enters.
 */
import {
  CARTWHEEL_CLAIM,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../../data/capitalBosses.ts";
import { NEEDLE } from "../../data/needle.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import type { GalaxyNumber, GameContent } from "../../data/types.ts";
import {
  ANDROMEDA_REDACT,
  andromedaRedactEligible,
  andromedaRelayWaypoint,
  reserveAndromedaRedact,
} from "../andromeda/index.ts";
import { capitalBossActor } from "../capitalBossEncounter.ts";
import type { ChapterContext } from "../chapterProtocol.ts";
import {
  activateRequiredWhirlpoolRoute,
  admitRedactEncounter,
  ensureDestinationAt,
  holdCartwheelClaimField,
  placeCartwheelClaim,
  placeNeedleCadence,
  placeSunflowerCapitalBoss,
  planRedactEncounter,
  planRequiredWhirlpoolRoutes,
  reserveAndromedaRelaySite,
  reserveWhirlpoolDiskSite,
  restoreWhirlpoolSounder,
  retireLegacyWhirlpoolDiskGuard,
  sunflowerBossCache,
} from "../flight/index.ts";
import { worldSyncFlightRegion } from "../geography.ts";
import { NEEDLE_CADENCE, needleCadenceSite } from "../needle/runtime/index.ts";
import { readRequiredRolePlan } from "../requiredRolePlans.ts";
import { HUB_STATION } from "../stations/index.ts";
import type { FlightState, GalaxyProgress } from "../types.ts";
import {
  flightWorldContext,
  periodicWorldGrid,
  worldCellAt,
  worldCellKey,
} from "../world/index.ts";

/** Each galaxy's named capital boss, the Phantom flagship included. */
export const NAMED_CAPITAL_IDS: Partial<Record<GalaxyNumber, string>> = {
  1: SUNFLOWER_CAPITAL_BOSS.id,
  2: CARTWHEEL_CLAIM.id,
  3: WHIRLPOOL_CAPITAL_BOSS.id,
  4: NEEDLE_CADENCE.id,
  5: ANDROMEDA_REDACT.id,
  6: PHANTOM_FLAGSHIP,
};
/**
 * Whether `id` is the galaxy's boss, the Phantom flagship included: its edge marker and map chip
 * are the story chip, the waypoint glyph on the story tint (gameplay/rules.md "Space encounters
 * and feedback").
 */
export const storyBoss = (galaxy: GalaxyNumber, id: string): boolean =>
  NAMED_CAPITAL_IDS[galaxy] === id;

/** The content, and the cell each flight last tried a placement in. */
export interface CapitalBossPlacement {
  readonly cells: WeakMap<FlightState, string>;
  readonly content: GameContent;
}

/** Whether Ada has entered a cell this flight has not yet tried a placement in; records it. */
function admitPlacementCell(capital: CapitalBossPlacement, flight: FlightState): boolean {
  const grid = periodicWorldGrid(flightWorldContext(flight), capital.content.tuning.chunkSize);
  const cell = worldCellKey(grid, worldCellAt(grid, flight.player));
  if (capital.cells.get(flight) === cell) {
    return false;
  }
  capital.cells.set(flight, cell);
  return true;
}

/** Brings Cartwheel's claim platform back, or places it once Ada knows the hub (stage 3 on). */
export function prepareCartwheelClaim(
  capital: CapitalBossPlacement,
  progress: GalaxyProgress,
  flight: FlightState,
): void {
  if (flight.galaxy !== 2 || progress.stage < 3 || !progress.known.includes(HUB_STATION)) {
    return;
  }
  const claim = progress.claim;
  const world = flightWorldContext(flight);
  if (claim?.phase === "away") {
    const { actor, ...saved } = claim;
    holdCartwheelClaimField(flight, claim.fieldId);
    flight.objects.push(actor);
    progress.claim = { ...saved, phase: "active" };
    worldSyncFlightRegion(world, capital.content, flight);
    return;
  }
  if (claim) {
    return;
  }
  const hub = flight.objects.find(
    (object) => object.kind === "destination" && object.id === HUB_STATION,
  );
  if (!hub) {
    return;
  }
  if (!admitPlacementCell(capital, flight)) {
    return;
  }
  const placement = placeCartwheelClaim(capital.content, flight, hub);
  if (placement) {
    progress.claim = { ...placement, phase: "active" };
  }
}

/** Brings the Needle's Cadence back, or places it once every eye gate is lit. */
export function prepareNeedleBoss(capital: CapitalBossPlacement, context: ChapterContext): void {
  const { flight, progress } = context;
  const boss = progress.capitalBoss;
  const world = flightWorldContext(flight);
  if (boss?.phase === "away") {
    const { actor, ...saved } = boss;
    flight.objects.push(actor);
    progress.capitalBoss = { ...saved, phase: "active" };
    worldSyncFlightRegion(world, capital.content, flight);
    return;
  }
  if (boss || progress.needle?.eyeLit !== NEEDLE.eyeGates) {
    return;
  }
  if (!admitPlacementCell(capital, flight)) {
    return;
  }
  const site = placeNeedleCadence(capital.content, flight, (placement) =>
    needleCadenceSite(context, placement),
  );
  if (site) {
    progress.capitalBoss = { phase: "active", site };
  }
}

/** Brings Andromeda's Redact and its relay back, or reserves them once the run is eligible. */
export function prepareRedact(capital: CapitalBossPlacement, context: ChapterContext): void {
  const { flight, progress } = context;
  if (!andromedaRedactEligible(context)) {
    return;
  }
  const boss = progress.redact;
  const world = flightWorldContext(flight);
  if (boss) {
    reserveAndromedaRelaySite(flight, boss.relay);
    if (boss.phase === "away") {
      const { actor, ...saved } = boss;
      flight.objects.push(actor);
      progress.redact = { ...saved, phase: "active" };
      worldSyncFlightRegion(world, capital.content, flight);
    } else {
      const relay = andromedaRelayWaypoint(boss);
      if (relay) {
        ensureDestinationAt(capital.content, relay.id, relay, flight);
      }
    }
    return;
  }
  if (!admitPlacementCell(capital, flight)) {
    return;
  }
  const stops = [progress.andromeda?.station, progress.andromeda?.settlement].filter(
    (id): id is string => id !== undefined,
  );
  const reservation = reserveAndromedaRedact(
    context,
    (placement) => planRedactEncounter(placement, stops),
    boss,
  );
  if (reservation) {
    progress.redact = reservation;
    admitRedactEncounter(capital.content, flight, reservation.site, reservation.relay);
  }
}

/**
 * Brings the Whirlpool holodisk's Sounder back, or plans and activates its route once the
 * quest is complete. `pendingPanel` reads the open or suspended dialogue's context, which only a
 * legacy save without the reveal flag needs.
 */
export function prepareWhirlpoolDisk(
  capital: CapitalBossPlacement,
  pendingPanel: () => string | undefined,
  progress: GalaxyProgress,
  flight: FlightState,
): void {
  if (flight.galaxy !== 3 || progress.holodisk || !progress.questComplete || progress.stage !== 5) {
    return;
  }
  if (!progress.sounder) {
    // Legacy saves had no reveal flag. Preserve any still-unread lead sequence, including
    // a temporarily dismissed panel, and treat an already finished sequence as revealed.
    const panel = pendingPanel();
    const hidden = panel === "reunion" || panel === "reunionDeparture" || panel === "holodiskLead";
    retireLegacyWhirlpoolDiskGuard(capital.content, progress, flight);
    progress.sounder = { phase: hidden ? "hidden" : "revealed" };
  }
  const site = progress.requiredSites?.holodisk;
  if (site) {
    reserveWhirlpoolDiskSite(flight, site);
  }
  if (progress.sounder.phase === "resolved") {
    if (site) {
      ensureDestinationAt(capital.content, "holodisk", site, flight);
    }
    return;
  }
  if (progress.sounder.phase === "away") {
    restoreWhirlpoolSounder(capital.content, progress.sounder.actors, flight);
    progress.sounder = { phase: "active" };
    return;
  }
  if (progress.sounder.phase !== "revealed") {
    return;
  }
  if (!readRequiredRolePlan(flight, "holodisk")) {
    if (!admitPlacementCell(capital, flight)) {
      return;
    }
    planRequiredWhirlpoolRoutes(capital.content, progress, flight, ["holodisk"]);
  }
  if (
    readRequiredRolePlan(flight, "holodisk")?.role === "whirlpool-sounder" &&
    activateRequiredWhirlpoolRoute(capital.content, progress, flight, "holodisk")
  ) {
    progress.sounder = { phase: "active" };
  }
}

/** Brings Sunflower's capital boss or its cache back, or places the boss at stage 4. */
export function prepareSunflowerBoss(
  capital: CapitalBossPlacement,
  progress: GalaxyProgress,
  flight: FlightState,
): void {
  if (flight.galaxy !== 1 || !progress.questComplete || progress.stage !== 4) {
    return;
  }
  const saved = progress.capitalBoss;
  if (saved?.phase === "away") {
    flight.objects.push(saved.actor);
    worldSyncFlightRegion(flightWorldContext(flight), capital.content, flight);
    progress.capitalBoss = { phase: "active", site: saved.site };
    return;
  }
  if (saved) {
    if (
      saved.phase === "resolved" &&
      !saved.cacheClaimed &&
      capitalBossActor(flight, SUNFLOWER_CAPITAL_BOSS.cacheId) === undefined
    ) {
      flight.objects.push(sunflowerBossCache(capital.content, saved.site));
      worldSyncFlightRegion(flightWorldContext(flight), capital.content, flight);
    }
    return;
  }
  if (!admitPlacementCell(capital, flight)) {
    return;
  }
  const [growers, workshop, salvagers] = ["growers", "workshop", "salvagers"].map(
    (id) =>
      flight.objects.find((object) => object.kind === "destination" && object.id === id) ??
      progress.requiredSites?.[id],
  );
  if (growers && workshop && salvagers) {
    const site = placeSunflowerCapitalBoss(capital.content, flight, [growers, workshop, salvagers]);
    if (site) {
      progress.capitalBoss = { phase: "active", site };
    }
  }
}
