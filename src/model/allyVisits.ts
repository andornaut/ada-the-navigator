import { AMBIENT_PACK_PREFIX } from "../data/enemyIdentity.ts";
import {
  ALLY_VISITS,
  allyVisitLines,
  PROJECT_FRIENDS,
  projectAllyId,
} from "../data/projectAllies.ts";
import { type CommunityProject, galaxyProjects } from "../data/projects.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { add, fromScreen, toScreen } from "../lib/index.ts";
import type { EnemyState } from "./ai/index.ts";
import type { AllyVisit } from "./allyVisitState.ts";
import { bossEngaged, bossFormation } from "./bossPursuit.ts";
import type { ConversationDirector } from "./conversations/flight/index.ts";
import { attacksAda } from "./flight/index.ts";
import { encounterOf, escortPackId, liveEnemy } from "./geography.ts";
import {
  arrivingAlly,
  changeAllies,
  phantomWhaleKind,
  phantomWhaleReach,
  rotatePhantomAllies,
  stepDepartures,
  whaleAlly,
} from "./phantom/allies/index.ts";
import { type PhantomAllySpec, projectAllySpec } from "./phantomAllyRoster.ts";
import { fundedProjects } from "./projects.ts";
import type { FlightState, GameState } from "./types.ts";
import { flightWorldContext, worldDelta, worldDistance } from "./world/index.ts";

type VisitState = Pick<GameState, "allyVisitWait" | "flight" | "progress">;

/** What a step of the visits needs of the game around it. */
export interface AllyVisitHost {
  /** A uniform draw in [0, 1). */
  readonly draw: () => number;
  /** The drawn reach of an ally's craft, world units. */
  readonly radius: number;
  /** Whether Ada flies in the open with no card or scene over the flight. */
  readonly speechFits: () => boolean;
  readonly state: VisitState;
  readonly talk: Pick<ConversationDirector, "pending" | "poiArrival">;
}

/** A project's ally as it flies in the finale, except that a whale sings when she comes alone. */
function visitorSpec(
  radius: number,
  galaxy: GalaxyNumber,
  { ally, id }: CommunityProject,
): PhantomAllySpec {
  const spec = projectAllySpec(radius, galaxy, { ally, project: id });
  return { ...spec, ...(spec.behavior === "whale" ? { song: true } : {}) };
}

/** Records that a project's ally flies with Ada now, last in the order that visits follow. */
function flewWithAda(state: VisitState, galaxy: GalaxyNumber, project: string): void {
  const progress = state.progress[galaxy];
  progress.metAllies = [...(progress.metAllies ?? []).filter((id) => id !== project), project];
}

/** Starts the interval before the next visit as an ally leaves. */
function startInterval(state: VisitState): void {
  state.allyVisitWait = ALLY_VISITS.intervalSeconds;
}

/** Sends the ally off without a farewell as Ada docks; it flies out once she undocks. */
export function endVisitAtDock(state: VisitState): void {
  const visit = state.flight?.allyVisit;
  if (visit?.allies.length) {
    startInterval(state);
    changeAllies(state.flight!, visit);
  }
}

/** Ends the visit at once, as Ada jumps or ends the flight. */
export function dropAllyVisit(state: VisitState): void {
  if (state.flight?.allyVisit?.allies.length) {
    startInterval(state);
  }
  delete state.flight?.allyVisit;
}

/**
 * Where an ally waits for Ada: a little below her on the screen, clear of the speech box above her
 * and of the controls in the corners, on the side away from the station. It takes the first of a
 * few such places clear of rocks and everything else, or the nearest one.
 */
function waitingPlace(reach: number, station: string, flight: FlightState): Vec {
  const { objects, player } = flight;
  const world = flightWorldContext(flight);
  const berth = objects.find(({ id }) => id === station);
  const away = berth && toScreen(worldDelta(world, player, berth)).x > 0 ? -1 : 1;
  const places = [away, -away].flatMap((side) =>
    [0, 1, 2, 3].map((step) => {
      const across = side * (ALLY_VISITS.waitAcross + reach + step * reach);
      return add(player, fromScreen({ x: across, y: ALLY_VISITS.waitBelow }));
    }),
  );
  return (
    places.find((place) =>
      objects.every((object) => worldDistance(world, object, place) > object.radius + reach),
    ) ?? places[0]!
  );
}

/** As Ada undocks, the first funded project's ally she has not met flies in to wait beside her. */
export function awaitAda(
  { draw, radius, state }: Pick<AllyVisitHost, "draw" | "radius" | "state">,
  station: string,
  flight: FlightState,
): void {
  const { galaxy } = flight;
  const progress = state.progress[galaxy];
  const project = fundedProjects(galaxyProjects(galaxy), progress).find(
    ({ id }) => !progress.metAllies?.includes(id),
  );
  if (!project || flight.phantom || flight.claimAllies || bossEngaged(flight)) {
    return;
  }
  const spec = visitorSpec(radius, galaxy, project);
  const reach = whaleAlly(spec.id) ? phantomWhaleReach(phantomWhaleKind(spec)) : radius;
  const place = waitingPlace(reach, station, flight);
  const departures = flight.allyVisit?.departures ?? [];
  flight.allyVisit = {
    allies: [arrivingAlly(flight, spec, place, departures)],
    departures: departures.filter(({ id }) => id !== spec.id),
    farewell: draw(),
    meeting: ALLY_VISITS.meetingSeconds,
    place,
    project: project.id,
    since: flight.time,
    waiting: true,
  };
}

/** The group an enemy fights in: its encounter, else its leader's, else itself. */
const groupOf = ({ escortOf, packId }: Pick<EnemyState, "escortOf" | "packId">, id: string) =>
  packId ? encounterOf(packId) : (escortOf ?? id);

/**
 * Forgets the ambient groups that are gone, since a later one takes the same id. Every other
 * group's id is its own.
 */
function forgetGoneGroups(flight: FlightState): void {
  const groups = flight.engagedGroups;
  for (let index = (groups?.length ?? 0) - 1; index >= 0; index--) {
    const group = groups![index]!;
    const sizes = flight.combat?.initialPackSizes;
    if (
      group.startsWith(AMBIENT_PACK_PREFIX) &&
      sizes?.[group] === undefined &&
      sizes?.[escortPackId(group)] === undefined &&
      !flight.objects.some(
        (object) => object.enemy && liveEnemy(object) && groupOf(object.enemy, object.id) === group,
      )
    ) {
      groups!.splice(index, 1);
    }
  }
}

/**
 * Rolls the visit chance once for each ordinary group as it engages Ada, and brings the ally she
 * has not flown with for longest. A group that engages while no visit can come is spent.
 */
function rollVisits({ draw, radius, state }: AllyVisitHost, flight: FlightState): void {
  const { galaxy } = flight;
  const progress = state.progress[galaxy];
  forgetGoneGroups(flight);
  const formation = bossFormation(flight.galaxy);
  for (const object of flight.objects) {
    if (!attacksAda(object) || formation(object)) {
      continue;
    }
    const group = groupOf(object.enemy!, object.id);
    if (flight.engagedGroups?.includes(group)) {
      continue;
    }
    (flight.engagedGroups ??= []).push(group);
    const project = galaxyProjects(galaxy).find(({ id }) => id === progress.metAllies?.[0]);
    if (
      !project ||
      flight.allyVisit ||
      flight.claimAllies ||
      state.allyVisitWait !== undefined ||
      bossEngaged(flight) ||
      draw() >= ALLY_VISITS.chance
    ) {
      continue;
    }
    flight.allyVisit = {
      allies: rotatePhantomAllies([visitorSpec(radius, galaxy, project)], 0, flight),
      arrival: draw(),
      farewell: draw(),
      project: project.id,
      since: flight.time,
    };
    flewWithAda(state, galaxy, project.id);
  }
}

const lineId = ({ project, since }: AllyVisit, galaxy: GalaxyNumber, moment: string): string =>
  `${projectAllyId(galaxy, project)}:${moment}:${Math.floor(since)}`;

/** Asks for the lines the visit has due, and tells whether any of its lines still plays. */
function speak(
  { speechFits, state, talk }: AllyVisitHost,
  calm: boolean,
  flight: FlightState,
  visit: AllyVisit,
): boolean {
  const { galaxy } = flight;
  const { project } = visit;
  const relevant = () => state.flight?.allyVisit === visit && visit.allies.length > 0;
  const meeting = `${projectAllyId(galaxy, project)}:meeting`;
  if (visit.meeting !== undefined && !state.progress[galaxy].metAllies?.includes(project)) {
    talk.poiArrival(meeting, PROJECT_FRIENDS[project]!.meeting, {
      chapterArrival: true,
      onFirstShowing: () => flewWithAda(state, galaxy, project),
      onceId: meeting,
      ready: speechFits,
      relevant,
    });
    return true;
  }
  const arrival = lineId(visit, galaxy, "arrival");
  if (visit.arrival !== undefined) {
    talk.poiArrival(arrival, allyVisitLines(visit.arrival, "arrival", project), {
      chapterArrival: true,
      onFirstShowing: () => delete visit.arrival,
      ready: speechFits,
      relevant,
    });
    return true;
  }
  const farewell = lineId(visit, galaxy, "farewell");
  const plays = (id: string) => talk.pending(`poi:arrival:${galaxy}:${id}`);
  if (talk.pending(meeting) || plays(arrival)) {
    return true;
  }
  if (calm && !visit.meeting && !visit.leaving) {
    talk.poiArrival(farewell, allyVisitLines(visit.farewell, "farewell", project), {
      chapterArrival: true,
      onFirstShowing: () => {
        visit.leaving = true;
      },
      ready: () => speechFits() && !engaged(flight),
      relevant,
    });
  }
  return plays(farewell);
}

/** Whether an enemy is engaged with Ada, or a shot of one still flies near her. */
const engaged = (flight: FlightState): boolean =>
  flight.dangerFor > 0 || flight.objects.some(attacksAda);

/**
 * One step of the visits, `dt` seconds of running flight: the interval between them, a roll for
 * each group that engages Ada, and the stay, lines and leaving of the ally with her.
 */
export function stepAllyVisits(host: AllyVisitHost, dt: number, flight: FlightState): void {
  const { state } = host;
  if (state.allyVisitWait !== undefined) {
    state.allyVisitWait -= dt;
    if (state.allyVisitWait <= 0) {
      delete state.allyVisitWait;
    }
  }
  if (flight.phantom) {
    return;
  }
  if (flight.allyVisit) {
    stepDepartures(dt, flight, flight.allyVisit);
    if (!flight.allyVisit.allies.length && !flight.allyVisit.departures?.length) {
      delete flight.allyVisit;
    }
  }
  if (state.progress[flight.galaxy].metAllies?.length || flight.allyVisit) {
    rollVisits(host, flight);
  }
  const visit = flight.allyVisit;
  const ally = visit?.allies[0];
  if (!visit || !ally) {
    return;
  }
  const speaking = speak(host, !engaged(flight), flight, visit);
  if (speaking) {
    visit.close = true;
  } else {
    delete visit.close;
  }
  if (bossEngaged(flight) || (visit.leaving && !speaking)) {
    changeAllies(flight, visit);
    startInterval(state);
    return;
  }
  if (
    visit.waiting &&
    (!speaking ||
      engaged(flight) ||
      worldDistance(flightWorldContext(flight), visit.place ?? ally, flight.player) >
        ALLY_VISITS.waitRange)
  ) {
    delete visit.waiting;
    delete visit.place;
  }
  if (visit.meeting !== undefined && !speaking) {
    visit.meeting = Math.max(0, visit.meeting - dt);
  }
}
