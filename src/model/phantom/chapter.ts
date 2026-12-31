import { isPositive } from "@andornaut/game-kit/runtime/json";
import { randomStream } from "@andornaut/game-kit/runtime/random";

import type { CapitalBossHud } from "../../data/capitalBosses.ts";
import { ARCHIE_NAMED } from "../../data/conversations.ts";
import { type EnemyArchetype, storyEncounterTable } from "../../data/enemyCatalog.ts";
import { FIRST_STORY_DISTANCE } from "../../data/firstStoryPlace.ts";
import {
  PHANTOM_COPY,
  PHANTOM_DESTINATIONS,
  PHANTOM_FLAGSHIP,
  PHANTOM_TUNING as T,
} from "../../data/phantom.ts";
import { STORY_SPACING } from "../../data/storyPlaces.ts";
import type { Vec } from "../../data/types.ts";
import { CHARTING_RADIUS } from "../../data/world.ts";
import { distance } from "../../lib/index.ts";
import { encounterBossHud } from "../capitalBossEncounter.ts";
import type { ChapterContext, ChapterResult } from "../chapterProtocol.ts";
import { rayCircle } from "../convex.ts";
import { exclusionZoneRadius } from "../exclusionZones.ts";
import {
  activateRouteEncounter,
  awayFromStations,
  clearOfStations,
  ensureRememberedDestination,
  openingEscorts,
  questGuardPlacementContext,
  rollEncounter,
  salvage,
  salvageTarget,
  spawnChapterEnemy,
  storyPlacement,
  syncFlightRegion,
} from "../flight/index.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import { optionalAlly } from "../phantomAllyRoster.ts";
import { archieGone, stepPhantomLeavers } from "../phantomDeparture.ts";
import { stationFormationClear } from "../stations/formation/index.ts";
import type {
  DialogueState,
  FlightEvent,
  FlightState,
  GalaxyProgress,
  SpaceObject,
} from "../types.ts";
import { flightWorldContext, worldDelta, worldPoint, wrapPoint } from "../world/index.ts";
import {
  changeAllies,
  type PhantomAllySpec,
  rotatePhantomAllies,
  stepDepartures,
} from "./allies/index.ts";
import { phantomSettlementCopy } from "./authored/index.ts";
import {
  type PendingPhantomEncounter,
  readPendingPhantomEncounter,
  storePendingPhantomEncounter,
  takePendingPhantomEncounter,
} from "./pending/index.ts";
import { placePhantomEncounter } from "./placement/index.ts";
import { phantomFutureFlagshipGeometry } from "./reservations/index.ts";
import {
  blockadeFrigate,
  blockadeSite,
  type PhantomFlight,
  type PhantomProgress,
  type PhantomSettlement,
} from "./state/index.ts";

export type { PhantomDeparture } from "./allies/index.ts";
export {
  type PhantomFlight,
  type PhantomProgress,
  validPhantomFlight,
  validPhantomProgress,
} from "./state/index.ts";

/** Emitted by the hit owner only on the first hardpoint loss, unless that hit resolves the fight. */
interface PhantomHardpointEvent {
  readonly id: string;
  readonly type: "enemyFirstHardpointLost";
}
const BLOCKADE_WARNING_RANGE = 1_000;
const BLOCKADE_WARNING_SECONDS = 2.5;
const BLOCKADE_RECOVERY_RANGE = 500;
const BLOCKADE_RECOVERY_SECONDS = 4;

/** The story calls the fleet battle waits for. */
export type BattleCall = "battleAllies" | "flagshipAttack";

export interface PhantomContext extends ChapterContext {
  readonly allies?: readonly PhantomAllySpec[];
  /** Whether a call is still to be heard, so that what follows it waits. */
  readonly callAhead?: (call: BattleCall) => boolean;
}
type ChapterFlight = FlightState & {
  phantom?: PhantomFlight;
};
type ChapterProgress = GalaxyProgress & {
  phantom?: PhantomProgress;
};
const progressOf = (context: ChapterContext): PhantomProgress =>
  ((context.progress as ChapterProgress).phantom ??= {
    broken: [],
    flagshipKnown: false,
    freed: [],
  });
const stateOf = (context: ChapterContext) => (context.flight as ChapterFlight).phantom;

function hasActiveFlagship(context: ChapterContext): boolean {
  const state = stateOf(context);
  return (
    context.flight.galaxy === 6 &&
    !context.progress.questComplete &&
    state?.phase === "flagship" &&
    state.enemyIds.includes(PHANTOM_FLAGSHIP)
  );
}

/** Consume only the combat owner's persisted latch at the admitted finale. */
export function settlePhantomSurrender(context: ChapterContext): boolean {
  const state = stateOf(context);
  if (
    !state ||
    !hasActiveFlagship(context) ||
    state.wave !== T.waves ||
    retained(context, PHANTOM_FLAGSHIP)?.enemy?.surrendered !== true
  ) {
    return false;
  }
  changeAllies(context.flight, state);
  delete progressOf(context).wavesGone;
  // With the holodisk already held no talk follows, so Archie leaves at once.
  if (context.progress.holodisk) {
    state.phase = "departed";
  } else {
    state.phase = "salvaged";
    progressOf(context).surrenderAftermathDue = true;
  }
  return true;
}

/** Project the live flagship into the shared HUD without changing the chapter state. */
export function phantomBossHud(
  context: ChapterContext,
  canSalvage: (object: SpaceObject) => boolean,
): CapitalBossHud | null {
  const state = stateOf(context);
  const pendingSurrender =
    context.flight.galaxy === 6 &&
    context.progress.phantom?.surrenderAftermathDue === true &&
    state?.phase === "salvaged" &&
    state.wave === T.waves &&
    state.enemyIds.includes(PHANTOM_FLAGSHIP) &&
    retained(context, PHANTOM_FLAGSHIP)?.enemy?.surrendered === true;
  if (!hasActiveFlagship(context) && !pendingSurrender) {
    return null;
  }
  return encounterBossHud(
    {
      captain: ARCHIE_NAMED.name,
      id: PHANTOM_FLAGSHIP,
      ship: context.content.labels[PHANTOM_FLAGSHIP],
    },
    context.flight,
    canSalvage,
  );
}
/** Waypoint search bearings and inward steps, in world units. */
const FLAGSHIP_BEARINGS = 32;
const FLAGSHIP_STEP = 100;

/** Whether the waypoint at `point` keeps the flagship's rules from the settlements and the start. */
function flagshipFits(settlements: readonly Vec[], point: Vec): boolean {
  const start = Math.hypot(point.x, point.y);
  return (
    start >= FIRST_STORY_DISTANCE.least &&
    start <= CHARTING_RADIUS &&
    settlements.every((settlement) => {
      const apart = distance(settlement, point);
      return apart >= T.flagshipDistance && apart <= STORY_SPACING.longestLeg;
    })
  );
}

/** The far-side point on the seed's bearing, `turn` farther round and `inward` nearer. */
function flagshipBearings(seed: number, settlements: readonly Vec[]) {
  const center = settlements.reduce(
    (sum, point) => ({
      x: sum.x + point.x / settlements.length,
      y: sum.y + point.y / settlements.length,
    }),
    { x: 0, y: 0 },
  );
  const reach =
    Math.max(0, ...settlements.map((point) => distance(center, point))) + T.flagshipDistance;
  const angle = randomStream(seed, PHANTOM_FLAGSHIP)() * Math.PI * 2;
  const at = (turn: number, inward: number): Vec => ({
    x: center.x + Math.cos(angle + turn) * (reach - inward),
    y: center.y + Math.sin(angle + turn) * (reach - inward),
  });
  return { at, reach };
}

/** Every site that fits, inward from the far-side point on the seed's bearing, then on the next ones. */
function* flagshipSites(seed: number, settlements: readonly Vec[]): Iterable<Vec> {
  const { at, reach } = flagshipBearings(seed, settlements);
  for (let spoke = 0; spoke < FLAGSHIP_BEARINGS; spoke++) {
    for (let inward = 0; inward <= reach; inward += FLAGSHIP_STEP) {
      const point = at((spoke * Math.PI * 2) / FLAGSHIP_BEARINGS, inward);
      if (flagshipFits(settlements, point)) {
        yield point;
      }
    }
  }
}

/**
 * The waypoint stands at least the flagship distance from every settlement and, since any
 * settlement can be freed last, within the longest story leg of each, in the charting circle and
 * off the flight start (gameplay/rules.md). Of the sites that fit it takes the first away from
 * every station (awayFromStations), and keeps the far-side point when none fits.
 */
export function phantomFlagshipPoint(flight: FlightState, settlements: readonly Vec[]): Vec {
  const [site] = awayFromStations(flight, T.battleReach, [
    ...flagshipSites(flight.seed, settlements),
  ]);
  return site ?? flagshipBearings(flight.seed, settlements).at(0, 0);
}

/** Whether the other settlements and the flagship, away from stations, fit with the first at a point. */
export function phantomFits({ content, flight }: ChapterContext): (point: Vec) => boolean {
  const [first, ...later] = PHANTOM_DESTINATIONS;
  const away = clearOfStations(flight, T.battleReach);
  return (point) => {
    const placed = new Map<string, Vec>([[first, point]]);
    for (const id of later) {
      const site = storyPlacement(content, flight, id, placed);
      if (!site || Math.hypot(site.x, site.y) > CHARTING_RADIUS) {
        return false;
      }
      placed.set(id, site);
    }
    const settlements = [...placed.values()];
    for (const site of flagshipSites(flight.seed, settlements)) {
      if (away(site)) {
        return true;
      }
    }
    return false;
  };
}

function spawnGroup(
  context: ChapterContext,
  archetype: EnemyArchetype,
  count: number,
  pack: string,
  center: Vec,
  home: Vec,
  routeId?: string,
  actors?: SpaceObject[],
): string[] {
  const ids: string[] = [];
  for (let index = 0; index < count; index++) {
    const id = `${pack}:${index}`;
    const angle = (index * Math.PI * 2) / count;
    const ring = count > 1 ? Math.max(110, 110 / (2 * Math.sin(Math.PI / count))) : 0;
    const point = { x: center.x + Math.cos(angle) * ring, y: center.y + Math.sin(angle) * ring };
    const spawned = spawnChapterEnemy(context.content, archetype, id, point, context.flight, {
      home,
      packId: pack,
      ...(routeId === undefined ? {} : { routeId }),
    });
    if (actors && spawned) {
      actors.push(
        spawned,
        ...stationPopulationObjects(context.flight).filter((actor) => actor.enemy?.escortOf === id),
      );
    }
    ids.push(id);
  }
  return ids;
}
/** Initializes only a new flight; saved flight battle state is not restarted on Continue. */
export function initPhantom(context: PhantomContext): void {
  if (context.flight.galaxy !== 6 || stateOf(context)) {
    return;
  }
  const progress = progressOf(context);
  const settlements: SpaceObject[] = [];
  for (const id of PHANTOM_DESTINATIONS) {
    settlements.push(
      ensureRememberedDestination(context.content, context.progress, id, context.flight),
    );
  }
  const { questComplete } = context.progress;
  const gone = archieGone(context.progress);
  const state: PhantomFlight = {
    allies: [],
    allyTurn: 0,
    blockadePhases: {},
    blockades: {},
    chatter: [],
    disabledCued: false,
    enemyIds: [],
    phase: gone
      ? "departed"
      : questComplete
        ? "salvaged"
        : progress.flagshipKnown
          ? "approach"
          : "blockades",
    resolvedIds: [],
    // A surrendered flagship's waves are gone too, which marks the flight Archie leaves in.
    wave: !gone && (questComplete || progress.wavesGone) ? T.waves : 0,
    waypoint: phantomFlagshipPoint(context.flight, settlements),
  };
  (context.flight as ChapterFlight).phantom = state;
  if (gone) {
    return;
  }
  if (questComplete) {
    const hulk = spawnChapterEnemy(
      context.content,
      "capital",
      PHANTOM_FLAGSHIP,
      state.waypoint,
      context.flight,
      { home: state.waypoint },
    );
    if (hulk?.enemy) {
      hulk.hp = hulk.enemy.hp = 1;
      hulk.enemy.hardpoints.forEach((part) => {
        part.hp = 0;
      });
      hulk.enemy.disabled = true;
      hulk.enemy.salvaged = true;
      hulk.enemy.engaged = false;
      hulk.enemy.velocity = { x: 0, y: 0 };
    }
    return;
  }
  const fighter = storyEncounterTable().find((entry) => entry.archetype === "fighter")!;
  for (const settlement of settlements) {
    if (progress.broken.includes(settlement.id)) {
      continue;
    }
    const ids: string[] = [];
    const next = randomStream(context.flight.seed, `phantom:blockade:${settlement.id}`);
    for (let group = 0; group < 3; group++) {
      const angle = (group * Math.PI * 2) / 3;
      const center = {
        x: settlement.x + Math.cos(angle) * 400,
        y: settlement.y + Math.sin(angle) * 400,
      };
      const count = group ? rollEncounter([fighter], next(), next()).count : 1;
      ids.push(
        ...spawnGroup(
          context,
          group ? "fighter" : "frigate",
          count,
          `phantom:blockade:${settlement.id}:${group}`,
          center,
          settlement,
          settlement.id,
        ),
      );
    }
    state.blockades[settlement.id] = ids;
  }
  prepareNextPhantomEncounter(context);
}
function retained(context: ChapterContext, id: string): SpaceObject | null | undefined {
  return (
    context.flight.objects.find((object) => object.id === id) ?? context.flight.world.notables[id]
  );
}
/** An unloaded enemy still blocks; absence alone is never a victory condition. */
function finished(
  context: ChapterContext,
  ids: readonly string[],
  arena: Vec,
  reach: number,
): boolean {
  const state = stateOf(context)!;
  for (const id of ids) {
    if (state.resolvedIds.includes(id)) {
      continue;
    }
    const object = retained(context, id);
    if (
      object === null ||
      (object &&
        (object.hp <= 0 ||
          object.enemy?.disabled ||
          (object.enemy?.fleeing && distance(object, arena) > reach)))
    ) {
      state.resolvedIds.push(id);
    }
  }
  return ids.every((id) => state.resolvedIds.includes(id));
}
/** Only existing chapter members are gated, including the frigate's actual attached escorts. */
export function phantomBlockadeAdmits(flight: FlightState, actor: SpaceObject): boolean {
  const state = flight.galaxy === 6 ? flight.phantom : undefined;
  if (!state?.blockadePhases) {
    return true;
  }
  for (const site of PHANTOM_DESTINATIONS) {
    const ids = state.blockades[site];
    const leader = blockadeFrigate(site);
    const primary = ids?.includes(actor.id);
    const escort = actor.enemy?.escortOf === leader && ids?.includes(leader);
    if (!primary && !escort) {
      continue;
    }
    const phase = state.blockadePhases[site]?.phase;
    if (actor.id === leader || escort) {
      return phase === "frigate" || phase === "clear";
    }
    return !state.resolvedIds.includes(actor.id) && (phase === "fighters" || phase === "frigate");
  }
  return true;
}

export function phantomBlockadeSignal(context: PhantomContext, id: string) {
  const phase = blockadeSite(id) ? stateOf(context)?.blockadePhases?.[id] : undefined;
  const site = retained(context, id);
  if (!phase || !site) {
    return null;
  }
  if (phase.phase === "warning") {
    return { phase: "warning" as const, site: { x: site.x, y: site.y } };
  }
  if (phase.phase === "recovery") {
    return {
      cuePending: phase.cuePending === true,
      phase: "recovery" as const,
      site: { x: site.x, y: site.y },
      withdrawal: phase.withdrawal,
    };
  }
  return null;
}

/** The display owner acknowledges only after the recovery cue actually shows. */
export function acknowledgePhantomBlockadeRecovery(context: PhantomContext, id: string): void {
  const phase = blockadeSite(id) ? stateOf(context)?.blockadePhases?.[id] : undefined;
  if (phase?.phase === "recovery") {
    delete phase.cuePending;
  }
}

/** The first inbound intersection, using the same wrapped image for the whole step. */
function crossedRecoveryLine(
  flight: FlightState,
  site: Vec,
  previous: Vec,
  seconds: number,
  until: number,
): boolean {
  const world = flightWorldContext(flight);
  const centre = worldPoint(world, previous, site);
  const travel = worldDelta(world, previous, flight.player);
  const range = Math.hypot(travel.x, travel.y);
  if (
    range === 0 ||
    distance(previous, centre) <= BLOCKADE_RECOVERY_RANGE ||
    Math.hypot(previous.x + travel.x - centre.x, previous.y + travel.y - centre.y) >
      BLOCKADE_RECOVERY_RANGE
  ) {
    return false;
  }
  const entry = rayCircle(
    previous,
    { x: travel.x / range, y: travel.y / range },
    range,
    centre,
    BLOCKADE_RECOVERY_RANGE,
  );
  return entry !== null && flight.time - seconds * (1 - entry / range) + 1e-9 >= until;
}

function stepBlockade(
  context: PhantomContext,
  seconds: number,
  previous: Vec,
  site: SpaceObject,
  id: PhantomSettlement,
  ids: readonly string[],
): void {
  const flight = context.flight;
  const phases = stateOf(context)?.blockadePhases;
  if (!phases) {
    return;
  }
  const phase = phases[id];
  if (!phase) {
    const world = flightWorldContext(flight);
    const approach = worldDelta(world, site, previous);
    const before = Math.hypot(approach.x, approach.y);
    const now = worldDelta(world, site, flight.player);
    const gap = Math.hypot(now.x, now.y);
    if (gap <= BLOCKADE_WARNING_RANGE && gap < before) {
      const withdrawal = {
        x: site.x + (approach.x / before) * BLOCKADE_WARNING_RANGE,
        y: site.y + (approach.y / before) * BLOCKADE_WARNING_RANGE,
      };
      phases[id] = {
        phase: "warning",
        until: flight.time + BLOCKADE_WARNING_SECONDS,
        withdrawal:
          world.worldSide === undefined ? withdrawal : wrapPoint(world.worldSide, withdrawal),
      };
    }
    return;
  }
  if (phase.phase === "warning" && flight.time + 1e-9 >= phase.until) {
    phases[id] = { phase: "fighters", withdrawal: phase.withdrawal };
  } else if (
    phase.phase === "fighters" &&
    finished(
      context,
      ids.filter((actor) => actor !== blockadeFrigate(id)),
      site,
      T.blockadeReach,
    )
  ) {
    phases[id] = {
      cuePending: true,
      phase: "recovery",
      until: flight.time + BLOCKADE_RECOVERY_SECONDS,
      withdrawal: phase.withdrawal,
    };
  } else if (
    phase.phase === "recovery" &&
    crossedRecoveryLine(flight, site, previous, seconds, phase.until)
  ) {
    phases[id] = { phase: "frigate" };
  }
}

/** Only the next phase is constructed; the original per-wave stream and draw order are unchanged. */
function prepareNextPhantomEncounter(context: PhantomContext): void {
  const state = stateOf(context);
  if (
    !state ||
    context.progress.questComplete ||
    state.phase === "flagship" ||
    state.phase === "salvaged" ||
    state.phase === "departed" ||
    readPendingPhantomEncounter(context.flight)
  ) {
    return;
  }
  const projection = structuredClone(context.flight);
  projection.objects = [];
  projection.world = { notables: {}, version: 1 };
  delete projection.combat;
  delete projection.phantom!.pendingEncounter;
  const projected = { ...context, flight: projection };
  const actors: SpaceObject[] = [];
  const groups: SpaceObject[][] = [];
  const enemyIds: string[] = [];
  let pending: PendingPhantomEncounter;
  if (state.wave < T.waves) {
    const wave = state.wave + 1;
    const table = storyEncounterTable().filter((entry) => entry.archetype !== "capital");
    const next = randomStream(context.flight.seed, `phantom:wave:${wave}`);
    for (let group = 0; group < T.encountersPerWave; group++) {
      const entry = rollEncounter(table, next(), next());
      const angle = next() * Math.PI * 2;
      const center = {
        x: state.waypoint.x + Math.cos(angle) * 700,
        y: state.waypoint.y + Math.sin(angle) * 700,
      };
      const first = actors.length;
      enemyIds.push(
        ...spawnGroup(
          projected,
          entry.archetype,
          entry.count,
          `phantom:wave:${wave}:${group}`,
          center,
          state.waypoint,
          undefined,
          actors,
        ),
      );
      groups.push(actors.slice(first));
    }
    pending = { actors, enemyIds, kind: "wave", wave };
  } else {
    const leader = spawnChapterEnemy(
      context.content,
      "capital",
      PHANTOM_FLAGSHIP,
      state.waypoint,
      projection,
      { home: state.waypoint },
    );
    if (!leader) {
      throw new Error("Required flagship construction failed");
    }
    actors.push(leader);
    groups.push([leader]);
    enemyIds.push(PHANTOM_FLAGSHIP);
    const escorts = openingEscorts(context.content, projection, leader);
    actors.push(...escorts);
    groups.push(escorts);
    pending = { actors, enemyIds, kind: "flagship" };
  }
  const represented = stationPopulationObjects(context.flight);
  const fixed =
    pending.kind === "flagship"
      ? []
      : phantomFutureFlagshipGeometry(context.content, context.flight);
  const placementFlight = (objects: readonly SpaceObject[]): FlightState => ({
    ...context.flight,
    objects: [...objects, ...fixed],
    world: { notables: {}, version: 1 },
  });
  const placement = (objects: readonly SpaceObject[], playerAbsent: boolean) => ({
    ...questGuardPlacementContext(context.content, placementFlight(objects)),
    fixedIds: new Set([PHANTOM_FLAGSHIP]),
    playerAbsent,
    waypoint: state.waypoint,
  });
  const placed =
    placePhantomEncounter(placement(represented, true), groups) ??
    placePhantomEncounter(
      placement(
        represented.filter((actor) => exclusionZoneRadius(context.content, actor) !== null),
        true,
      ),
      groups,
    );
  if (placed) {
    storePendingPhantomEncounter(context.flight, { ...pending, actors: placed });
  }
}

/**
 * Where the next group enters: as prepared, or moved clear of what has loaded there since, first
 * away from Ada, then anywhere in the battle's reach, then among loose rocks. The arrival calm
 * never holds the battle back, since Ada may start beside its waypoint.
 */
function admittedActors(
  context: PhantomContext,
  actors: readonly SpaceObject[],
): readonly SpaceObject[] | null {
  const { content, flight } = context;
  const placement = {
    ...questGuardPlacementContext(content, flight),
    arrivals: [],
    fixedIds: new Set<string>(),
    waypoint: stateOf(context)!.waypoint,
  };
  if (stationFormationClear(placement, actors)) {
    return actors;
  }
  const packs = new Map(actors.map(({ enemy, id }) => [id, enemy?.packId ?? id]));
  const groups = new Map<string, SpaceObject[]>();
  for (const actor of actors) {
    // Escorts move with the ship they guard.
    const key = packs.get(actor.enemy?.escortOf ?? actor.id) ?? packs.get(actor.id)!;
    groups.set(key, [...(groups.get(key) ?? []), actor]);
  }
  const rocks = new Set(
    flight.objects.filter(({ kind }) => kind === "rock" || kind === "debris").map(({ id }) => id),
  );
  for (const attempt of [
    { ...placement, arrivals: [flight.player] },
    placement,
    { ...placement, ignoreIds: rocks },
  ]) {
    const placed = placePhantomEncounter(attempt, [...groups.values()]);
    if (placed) {
      return placed;
    }
  }
  return null;
}

/** Fit is proved before removing hidden ownership or changing any chapter phase metadata. */
function activateNextPhantomEncounter(context: PhantomContext): boolean {
  prepareNextPhantomEncounter(context);
  const pending = readPendingPhantomEncounter(context.flight);
  const actors =
    pending && pending.kind !== "blockades" ? admittedActors(context, pending.actors) : null;
  if (!pending || pending.kind === "blockades" || !actors) {
    return false;
  }
  const batch = pending;
  if (takePendingPhantomEncounter(context.flight) !== batch) {
    throw new Error("Pending Phantom ownership changed during synchronous activation");
  }
  const state = stateOf(context)!;
  context.flight.objects.push(...actors);
  const combat = (context.flight.combat ??= { initialPackSizes: {}, routeEncounters: [] });
  for (const actor of actors) {
    const pack = actor.enemy?.packId;
    if (pack) {
      combat.initialPackSizes[pack] = (combat.initialPackSizes[pack] ?? 0) + 1;
    }
  }
  if (batch.kind === "wave") {
    state.wave = batch.wave;
    state.allyTurn = state.wave - 1;
    state.phase = "waves";
  } else {
    state.allyTurn = T.waves;
    state.phase = "flagship";
  }
  state.enemyIds = [...batch.enemyIds];
  const { allies: roster = [], flight } = context;
  changeAllies(flight, state, rotatePhantomAllies(roster, state.allyTurn, flight, state));
  syncFlightRegion(context.content, context.flight);
  prepareNextPhantomEncounter(context);
  return true;
}
export function beforeStepPhantom(context: PhantomContext, seconds = 0): void {
  const state = stateOf(context);
  if (state) {
    stepDepartures(seconds, context.flight, state);
    stepPhantomLeavers(context.content, seconds, context.flight);
  }
  prepareNextPhantomEncounter(context);
  if (!state || context.progress.questComplete || !progressOf(context).flagshipKnown) {
    return;
  }
  if (
    state.phase !== "approach" ||
    distance(context.flight.player, state.waypoint) > T.battleReach
  ) {
    return;
  }
  // The flagship lets her allies fly in, even when its call has played.
  const retry = state.wave === T.waves;
  if ((retry && !alliesArrived(state)) || context.callAhead?.(approachCall(state))) {
    if (!state.allies.length) {
      const roster = context.allies ?? [];
      changeAllies(
        context.flight,
        state,
        rotatePhantomAllies(roster, state.wave, context.flight, state),
      );
    }
    return;
  }
  activateNextPhantomEncounter(context);
}
const approachCall = ({ wave }: PhantomFlight): BattleCall =>
  wave === T.waves ? "flagshipAttack" : "battleAllies";
const alliesArrived = ({ allies }: PhantomFlight): boolean =>
  allies.length > 0 && allies.every(({ jumpAge }) => jumpAge >= T.arrivalSeconds);
const thirdWaveGone = (context: ChapterContext, state: PhantomFlight): boolean =>
  state.phase === "waves" &&
  state.wave === T.waves &&
  finished(context, state.enemyIds, state.waypoint, T.battleReach);

/** The story call the finale waits to open (gameplay/rules.md "Story calls"). */
export function phantomCallDue(
  context: PhantomContext,
): "battleAllies" | "battleAlone" | "flagshipAttack" | "flagshipSurrender" | null {
  const state = stateOf(context);
  if (!state) {
    return null;
  }
  const { holodisk, phantom, questComplete } = context.progress;
  if (questComplete) {
    return holodisk && phantom?.surrenderAftermathDue ? "flagshipSurrender" : null;
  }
  if (state.phase === "approach") {
    const call = approachCall(state);
    if (!alliesArrived(state) || !context.callAhead?.(call)) {
      return null;
    }
    if (call === "flagshipAttack") {
      return call;
    }
    return state.allies.some(optionalAlly) ? "battleAllies" : "battleAlone";
  }
  return thirdWaveGone(context, state) && context.callAhead?.("flagshipAttack")
    ? "flagshipAttack"
    : null;
}
export function afterStepPhantom(
  context: PhantomContext,
  seconds?: number,
  previous?: Vec,
  events: readonly (FlightEvent | PhantomHardpointEvent)[] = [],
): void {
  const state = stateOf(context);
  if (!state || context.progress.questComplete) {
    return;
  }
  // A separate final hit in this update still leaves the first loss ahead of surrender.
  if (
    hasActiveFlagship(context) &&
    events.some(
      (event) => event.type === "enemyFirstHardpointLost" && event.id === PHANTOM_FLAGSHIP,
    ) &&
    !state.chatter.includes("flagshipHardpoint")
  ) {
    state.chatter.push("flagshipHardpoint");
  }
  const progress = progressOf(context);
  for (const [id, ids] of Object.entries(state.blockades)) {
    const settlement = retained(context, id);
    if (settlement && !progress.broken.includes(id)) {
      if (blockadeSite(id) && previous && isPositive(seconds)) {
        stepBlockade(context, seconds, previous, settlement, id, ids);
      }
      if (finished(context, ids, settlement, T.blockadeReach)) {
        progress.broken.push(id);
        if (blockadeSite(id) && state.blockadePhases) {
          state.blockadePhases[id] = { phase: "clear" };
        }
      }
    }
    if (progress.broken.includes(id)) {
      // Unindex dormant guards before clearing their route membership. Survivors keep their AI and identity.
      activateRouteEncounter(context.content, id, context.flight);
      for (const object of context.flight.objects) {
        if (ids.includes(object.id) && object.routeId === id) {
          delete object.routeId;
        }
      }
    }
  }
  // A save from before the retry may already hold the flagship's fight.
  if (state.phase === "flagship" || thirdWaveGone(context, state)) {
    progress.wavesGone = true;
  }
  if (
    state.phase === "waves" &&
    finished(context, state.enemyIds, state.waypoint, T.battleReach) &&
    !(state.wave === T.waves && context.callAhead?.("flagshipAttack"))
  ) {
    activateNextPhantomEncounter(context);
  }

  if (
    state.phase === "flagship" &&
    !state.disabledCued &&
    retained(context, PHANTOM_FLAGSHIP)?.enemy?.disabled
  ) {
    state.disabledCued = true;
    state.chatter.push("flagshipDisabled");
  }
}
export function phantomObjective(context: ChapterContext): string | null {
  if (context.progress.questComplete) {
    return null;
  }
  const progress = progressOf(context);
  const ids = PHANTOM_DESTINATIONS.filter((id) => !progress.broken.includes(id));
  const objects = ids
    .map(
      (id) =>
        context.flight.objects.find((object) => object.id === id) ??
        context.flight.world.notables[id],
    )
    .filter((object): object is SpaceObject => Boolean(object));
  const nearest = objects.sort(
    (a, b) => distance(a, context.flight.player) - distance(b, context.flight.player),
  )[0];
  return (
    nearest?.id ??
    PHANTOM_DESTINATIONS.find((id) => !progress.freed.includes(id)) ??
    (progress.flagshipKnown ? PHANTOM_FLAGSHIP : null)
  );
}
/** The flagship's waypoint, from the last settlement's word of it until Archie leaves. */
export function phantomWaypoint(context: ChapterContext): Vec | null {
  return progressOf(context).flagshipKnown && !archieGone(context.progress)
    ? (stateOf(context)?.waypoint ?? null)
    : null;
}
/**
 * Whether Phantom's quest has started (gameplay/rules.md "First story place"). `introduced`
 * records a settlement coming on screen; the later facts cover a save that never recorded it.
 */
export function phantomQuestStarted(
  progress: Pick<GalaxyProgress, "holodisk" | "introduced" | "known" | "phantom" | "questComplete">,
): boolean {
  return (
    progress.introduced ||
    progress.questComplete ||
    progress.holodisk ||
    Boolean(progress.phantom?.broken.length) ||
    PHANTOM_DESTINATIONS.some((id) => progress.known.includes(id))
  );
}
/** The chapter's approved objective text follows its actual blockade and battle state. */
export function phantomObjectiveIndex(context: ChapterContext): number {
  if (context.progress.questComplete || context.progress.holodisk) {
    return 6;
  }
  if (!phantomQuestStarted(context.progress)) {
    return 0;
  }
  const progress = progressOf(context);
  if (progress.broken.length < PHANTOM_DESTINATIONS.length) {
    return 1;
  }
  if (progress.freed.length < PHANTOM_DESTINATIONS.length) {
    return 2;
  }
  const state = stateOf(context);
  if (!state || state.phase === "approach" || state.phase === "blockades") {
    return 3;
  }
  if (state.phase === "salvaged") {
    return 6;
  }
  return retained(context, PHANTOM_FLAGSHIP)?.enemy?.disabled ? 5 : 4;
}
function panel(key: string, copyKey = key): DialogueState {
  const copy = PHANTOM_COPY[copyKey]!;
  return {
    choices: [{ id: "continue", label: "Continue" }],
    context: `phantom.${key}`,
    text: copy.lines.map((line) => line.text).join("\n\n"),
    title: "The Garden Party",
  };
}
function settlementTalkCopy(context: ChapterContext, id: string): string | null {
  const progress = context.progress.phantom;
  return progress?.broken.includes(id) ? phantomSettlementCopy(progress.freed, id) : null;
}

/** The settlement offers Talk only when its existing blockade outcome admits an exchange. */
export function phantomAction(context: ChapterContext, id: string): "talk" | undefined {
  return settlementTalkCopy(context, id) === null ? undefined : "talk";
}

export function usePhantom(context: PhantomContext, id: string): ChapterResult | undefined {
  if (blockadeSite(id)) {
    const copy = settlementTalkCopy(context, id);
    return copy ? { dialogue: panel(id, copy) } : {};
  }
  const target = salvageTarget(context.content, context.flight);
  if (id === PHANTOM_FLAGSHIP && target?.id === PHANTOM_FLAGSHIP && !context.progress.holodisk) {
    return { dialogue: panel("flagshipSalvage") };
  }
  return undefined;
}
export function phantomSalvageFollows(context: PhantomContext): boolean {
  return (
    !context.progress.holodisk &&
    salvageTarget(context.content, context.flight)?.id === PHANTOM_FLAGSHIP
  );
}

/** Only the offered Continue commits the settlement or holodisk outcome. */
export function choosePhantom(
  context: PhantomContext,
  dialogue: DialogueState,
  choice: string,
): ChapterResult | undefined {
  if (!dialogue.context.startsWith("phantom.")) {
    return undefined;
  }
  if (
    choice !== "continue" ||
    !dialogue.choices.some((offered) => offered.id === choice && !offered.refused)
  ) {
    return {};
  }
  const key = dialogue.context.slice("phantom.".length);
  const progress = progressOf(context);
  if (PHANTOM_DESTINATIONS.some((id) => id === key) && progress.broken.includes(key)) {
    if (!progress.freed.includes(key)) {
      progress.freed.push(key);
      const state = stateOf(context)!;
      if (
        progress.freed.length === PHANTOM_DESTINATIONS.length &&
        !progress.flagshipKnown &&
        state.phase === "blockades"
      ) {
        progress.flagshipKnown = true;
        state.phase = "approach";
      }
    }
    return {};
  }
  if (
    key === "flagshipSalvage" &&
    phantomSalvageFollows(context) &&
    salvage(context.content, context.flight)
  ) {
    const state = stateOf(context)!;
    changeAllies(context.flight, state);
    state.phase = "salvaged";
    progressOf(context).surrenderAftermathDue = true;
    return { complete: true, holodisk: {} };
  }
  return {};
}
