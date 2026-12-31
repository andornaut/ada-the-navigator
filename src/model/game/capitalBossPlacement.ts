/**
 * Capital encounter placement: each galaxy's named boss returns where it was saved, or is placed
 * near Ada once its chapter allows. A flight tries one placement per world cell Ada enters.
 */
import { BOSS_ESCORTS } from "../../data/bossEscorts.ts";
import {
  CARTWHEEL_CLAIM,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../../data/capitalBosses.ts";
import type { BossMarkerKind } from "../../data/edgeMarkers.ts";
import { NEEDLE } from "../../data/needle.ts";
import { NEEDLE_LEARNING } from "../../data/needleCopy.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import type { GalaxyNumber, GameContent } from "../../data/types.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import {
  ANDROMEDA_REDACT,
  andromedaRedactEligible,
  andromedaRelayWaypoint,
  reserveAndromedaRedact,
} from "../andromeda/index.ts";
import { capitalBossActor } from "../capitalBossEncounter.ts";
import { CARTWHEEL_CLAIM_SEARCH_RADIUS } from "../cartwheel/claim/index.ts";
import type { ChapterContext } from "../chapterProtocol.ts";
import {
  activateRequiredRolePlan,
  admitRedactEncounter,
  type ClaimSearch,
  clearWhirlpoolDiskSite,
  ensureDestination,
  ensureDestinationAt,
  enterFlight,
  holdCartwheelClaimField,
  placeCartwheelClaim,
  placeNeedleCadence,
  placeSunflowerCapitalBoss,
  planLostShipRedact,
  planRedactEncounter,
  planRequiredWhirlpoolRoutes,
  reserveAndromedaRelaySite,
  reserveDiskSite,
  restoreWhirlpoolSounder,
  retireLegacyWhirlpoolDiskGuard,
  sunflowerBossCache,
} from "../flight/index.ts";
import { liveEnemy, worldSyncFlightRegion } from "../geography.ts";
import { needleCourses } from "../needle/index.ts";
import { NEEDLE_CADENCE } from "../needle/runtime/index.ts";
import { dueCaptain, placeCaptain, storyBossOver } from "../requiredCaptains.ts";
import { rememberRequiredSite } from "../requiredEncounterPlans.ts";
import { readRequiredRolePlan } from "../requiredRolePlans.ts";
import { HUB_STATION } from "../stations/index.ts";
import type { FlightEvent, FlightState, GalaxyProgress, SpaceObject } from "../types.ts";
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
 * Whether `id` is the galaxy's boss, the Phantom flagship included: its map chip is the story
 * chip, the waypoint glyph on the story tint (gameplay/quests.md "Marker state and presentation").
 */
export const storyBoss = (galaxy: GalaxyNumber, id: string): boolean =>
  NAMED_CAPITAL_IDS[galaxy] === id;

/** The galaxies whose story boss is always the quest's; another's is while its captain is due. */
const STORY_BOSS_GALAXIES: ReadonlySet<GalaxyNumber> = new Set([3, 6]);

/** The boss marker of a live boss that still fights, or null for every other object. */
export function bossMarkerKind(
  galaxy: GalaxyNumber,
  progress: Parameters<typeof storyBossOver>[1],
  object: SpaceObject,
): BossMarkerKind | null {
  if (!storyBoss(galaxy, object.id) || !liveEnemy(object) || object.enemy?.disabled) {
    return null;
  }
  return (STORY_BOSS_GALAXIES.has(galaxy) && !storyBossOver(galaxy, progress)) ||
    dueCaptain(galaxy, progress)
    ? "storyBoss"
    : "optionalBoss";
}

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

/** A boss's placement attempts: with its whole opening group, then with fewer escorts, then none. */
function escortAttempts<Placement>(
  id: string,
  place: (escorts: number) => Placement | null,
): (() => Placement | null)[] {
  const { initial } = BOSS_ESCORTS.get(id)!;
  return Array.from({ length: initial + 1 }, (_, lost) => () => place(initial - lost));
}

/**
 * Brings Cartwheel's carrier back, or places it once Ada knows the hub (stage 3 on). While the quest
 * needs it, it takes the nearest field anywhere when none near the hub fits, then one Ada has seen.
 */
export function prepareCartwheelClaim(
  capital: CapitalBossPlacement,
  progress: GalaxyProgress,
  flight: FlightState,
): void {
  if (flight.galaxy !== 2 || progress.stage < 3 || !progress.known.includes(HUB_STATION)) {
    return;
  }
  const claim = progress.claim;
  if (claim?.phase === "away") {
    const { actor, escorts = [], ...saved } = claim;
    holdCartwheelClaimField(flight, claim.fieldId);
    enterFlight(capital.content, [actor, ...escorts], flight);
    progress.claim = { ...saved, phase: "active" };
    return;
  }
  if (claim || progress.captainReleased) {
    return;
  }
  const hub =
    flight.objects.find((object) => object.kind === "destination" && object.id === HUB_STATION) ??
    progress.requiredSites?.[HUB_STATION];
  if (!hub) {
    return;
  }
  const due = dueCaptain(2, progress) !== undefined;
  if (!due && !admitPlacementCell(capital, flight)) {
    return;
  }
  const place = (search: ClaimSearch) => () =>
    placeCartwheelClaim(capital.content, flight, search, hub);
  const placement = placeCaptain(2, progress, [
    place({ radius: CARTWHEEL_CLAIM_SEARCH_RADIUS }),
    ...(due ? [place({ radius: GALAXY_SIDE }), place({ radius: GALAXY_SIDE, visited: true })] : []),
  ]);
  if (placement) {
    progress.claim = { ...placement, phase: "active" };
  }
}

/**
 * Brings Needle's Crossbow back, or places it once every gate of the Eye is lit, with fewer escorts
 * where its formation fits nowhere. Astra names it as it comes to hold the holodisk.
 */
export function prepareNeedleBoss(capital: CapitalBossPlacement, context: ChapterContext): void {
  const { flight, progress } = context;
  const boss = progress.capitalBoss;
  if (boss?.phase === "away") {
    const { actor, escorts = [], ...saved } = boss;
    enterFlight(capital.content, [actor, ...escorts], flight);
    progress.capitalBoss = { ...saved, phase: "active" };
    return;
  }
  const courses = needleCourses(flight);
  if (boss || progress.captainReleased || progress.needle?.eyeLit !== NEEDLE.eyeGates || !courses) {
    return;
  }
  const due = dueCaptain(4, progress) !== undefined;
  if (!due && !admitPlacementCell(capital, flight)) {
    return;
  }
  const site = placeCaptain(
    4,
    progress,
    escortAttempts(NEEDLE_CADENCE.id, (escorts) =>
      placeNeedleCadence(capital.content, flight, courses, escorts),
    ),
  );
  if (site) {
    progress.capitalBoss = { phase: "active", site };
    if (due) {
      flight.needle!.chatter.push({ speaker: "astra", text: NEEDLE_LEARNING.crossbow });
    }
  }
}

/**
 * Brings Broad Wing and its relay back, or places them: beside the second lost ship while the quest
 * needs it, with fewer escorts when the group does not fit, else once a finished quest never met it.
 */
export function prepareRedact(capital: CapitalBossPlacement, context: ChapterContext): void {
  const { flight, progress } = context;
  if (flight.galaxy !== 5) {
    return;
  }
  const boss = progress.redact;
  if (boss) {
    reserveAndromedaRelaySite(flight, boss.relay);
    if (boss.phase === "away") {
      const { actor, escorts = [], ...saved } = boss;
      enterFlight(capital.content, [actor, ...escorts], flight);
      progress.redact = { ...saved, phase: "active" };
    } else {
      const relay = andromedaRelayWaypoint(boss);
      if (relay) {
        ensureDestinationAt(capital.content, relay.id, relay, flight);
      }
    }
    return;
  }
  const due = dueCaptain(5, progress) !== undefined;
  if (!andromedaRedactEligible(context) || (!due && !admitPlacementCell(capital, flight))) {
    return;
  }
  const ship = progress.requiredSites?.secondLostShip;
  const stops = [progress.andromeda?.station, progress.andromeda?.settlement].filter(
    (id): id is string => id !== undefined,
  );
  const reservation = reserveAndromedaRedact(
    context,
    (placement) =>
      placeCaptain(
        5,
        progress,
        due && ship
          ? escortAttempts(ANDROMEDA_REDACT.id, (escorts) =>
              planLostShipRedact(placement, escorts, ship),
            )
          : [() => planRedactEncounter(placement, stops)],
      ),
    boss,
  );
  if (reservation) {
    progress.redact = reservation;
    admitRedactEncounter(capital.content, flight, reservation.site, reservation.relay);
  }
}

/**
 * Brings the Whirlpool holodisk's Sounder back, or plans and activates its route once the
 * quest is complete. From the lead on, the site holds a living boss or the collectible disk
 * (gameplay/quests.md "Captain Sounder"). `pendingPanel` reads the open or suspended dialogue's context, which only a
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
    reserveDiskSite(flight, site);
  }
  const { sounder } = progress;
  if (sounder.phase === "hidden") {
    return;
  }
  if (sounder.phase === "resolved") {
    placeWhirlpoolDisk(capital.content, progress, flight);
    return;
  }
  const isBoss = ({ id }: SpaceObject) => id === WHIRLPOOL_CAPITAL_BOSS.id;
  if (sounder.phase === "active" && capitalBossActor(flight, WHIRLPOOL_CAPITAL_BOSS.id)) {
    return;
  }
  if (sounder.phase === "away" && sounder.actors.some(isBoss)) {
    restoreWhirlpoolSounder(capital.content, sounder.actors, flight);
    progress.sounder = { phase: "active" };
    return;
  }
  // The waypoint shows with neither boss nor disk, so this placement always ends with one of them.
  clearWhirlpoolDiskSite(capital.content, progress, flight);
  planRequiredWhirlpoolRoutes(capital.content, progress, flight, ["holodisk"], true);
  if (readRequiredRolePlan(flight, "holodisk")) {
    activateRequiredRolePlan(capital.content, progress, flight, "holodisk");
    progress.sounder = { phase: "active" };
  } else {
    progress.sounder = { outcome: "released", phase: "resolved" };
    placeWhirlpoolDisk(capital.content, progress, flight);
  }
}

/** The collectible disk at its saved site, or at a new site when the save has none. */
function placeWhirlpoolDisk(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
): void {
  const site = progress.requiredSites?.holodisk;
  if (site) {
    ensureDestinationAt(content, "holodisk", site, flight);
  } else {
    const disk = ensureDestination(content, "holodisk", flight);
    reserveDiskSite(flight, rememberRequiredSite(progress, "holodisk", disk));
  }
}

/**
 * Brings Sunflower's Hammer or its cache back, or places it once Ada has the spare parts (stage 3
 * on), with all its escorts if any site near the workshop has room for them.
 */
export function prepareSunflowerBoss(
  capital: CapitalBossPlacement,
  progress: GalaxyProgress,
  flight: FlightState,
): void {
  if (flight.galaxy !== 1 || progress.stage < 3) {
    return;
  }
  const saved = progress.capitalBoss;
  if (saved?.phase === "away") {
    enterFlight(capital.content, [saved.actor, ...(saved.escorts ?? [])], flight);
    progress.capitalBoss = { phase: "active", site: saved.site };
    return;
  }
  if (saved) {
    if (saved.phase === "resolved" && !saved.cacheClaimed) {
      const cache = capitalBossActor(flight, SUNFLOWER_CAPITAL_BOSS.cacheId);
      if (cache === undefined) {
        flight.objects.push(sunflowerBossCache(capital.content, saved.site));
        worldSyncFlightRegion(flightWorldContext(flight), capital.content, flight);
      } else if (cache?.kind === "pickup" && cache.amount === undefined) {
        cache.amount = SUNFLOWER_CAPITAL_BOSS.cacheOre;
      }
    }
    return;
  }
  if (
    progress.captainReleased ||
    (!dueCaptain(1, progress) && !admitPlacementCell(capital, flight))
  ) {
    return;
  }
  const [workshop, salvagers] = ["workshop", "salvagers"].map(
    (id) =>
      flight.objects.find((object) => object.kind === "destination" && object.id === id) ??
      progress.requiredSites?.[id],
  );
  if (workshop && salvagers) {
    const site = placeCaptain(
      1,
      progress,
      escortAttempts(SUNFLOWER_CAPITAL_BOSS.id, (escorts) =>
        placeSunflowerCapitalBoss(capital.content, flight, escorts, workshop, salvagers),
      ),
    );
    if (site) {
      progress.capitalBoss = { phase: "active", site };
    }
  }
}

/** A capital encounter one flight step resolves. */
type CapitalOutcome =
  | { readonly kind: "claim" | "needle" | "phantomSurrendered" | "redact" | "sunflower" }
  | { readonly kind: "sounder"; readonly outcome: "defeated" | "disabled" }
  | { readonly kind: "sunflowerCacheClaimed" };

/**
 * The capital encounters a flight step's events resolve, in the order GameModel applies them:
 * the Phantom flagship's surrender, the Whirlpool Sounder destroyed or disabled while it fought,
 * Sunflower's boss destroyed and its cache collected once resolved, and the Needle's Cadence,
 * Andromeda's Redact and Cartwheel's claim platform destroyed while active. `sounderFighting` is
 * whether the Sounder fought as a capital when the step began.
 */
export function capitalOutcomes(
  progress: GalaxyProgress,
  flight: FlightState,
  events: readonly FlightEvent[],
  sounderFighting: boolean,
): CapitalOutcome[] {
  const destroyed = (id: string) =>
    events.some((event) => event.type === "enemyDestroyed" && event.id === id);
  const outcomes: CapitalOutcome[] = [];
  if (events.some((event) => event.type === "enemySurrendered" && event.id === PHANTOM_FLAGSHIP)) {
    outcomes.push({ kind: "phantomSurrendered" });
  }
  if (sounderFighting) {
    if (destroyed(WHIRLPOOL_CAPITAL_BOSS.id)) {
      outcomes.push({ kind: "sounder", outcome: "defeated" });
    } else if (capitalBossActor(flight, WHIRLPOOL_CAPITAL_BOSS.id)?.enemy?.disabled) {
      outcomes.push({ kind: "sounder", outcome: "disabled" });
    }
  }
  const boss = progress.capitalBoss;
  if (flight.galaxy === 1 && boss) {
    const defeated = destroyed(SUNFLOWER_CAPITAL_BOSS.id);
    if (defeated) {
      outcomes.push({ kind: "sunflower" });
    }
    // Defeating the active boss resolves it before its cache can count.
    const resolved = boss.phase === "resolved" || (defeated && boss.phase === "active");
    if (
      resolved &&
      events.some(
        (event) => event.type === "collected" && event.id === SUNFLOWER_CAPITAL_BOSS.cacheId,
      )
    ) {
      outcomes.push({ kind: "sunflowerCacheClaimed" });
    }
  }
  if (flight.galaxy === 4 && boss?.phase === "active" && destroyed(NEEDLE_CADENCE.id)) {
    outcomes.push({ kind: "needle" });
  }
  if (
    flight.galaxy === 5 &&
    progress.redact?.phase === "active" &&
    destroyed(ANDROMEDA_REDACT.id)
  ) {
    outcomes.push({ kind: "redact" });
  }
  if (flight.galaxy === 2 && progress.claim?.phase === "active" && destroyed(CARTWHEEL_CLAIM.id)) {
    outcomes.push({ kind: "claim" });
  }
  return outcomes;
}
