import { ARCHIE_NAMED } from "../../data/conversations.ts";
import { ECONOMY } from "../../data/economy.ts";
import { galaxyProjects, projectsWelcomeKey } from "../../data/projects.ts";
import {
  STATION_KEEPER_COPY,
  STATION_WELCOMES,
  type StationStage,
} from "../../data/stationCopy.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { chartSalePayoutRange } from "../chartSales.ts";
import { layoutContext } from "../galaxyGeography.ts";
import {
  greetingLines,
  type KeeperKey,
  type StationGreeting,
  type StationKeeper,
  stationKeeperPersonalName,
  worldStationKeeper,
} from "../keepers.ts";
import { invitedProject, projectViews } from "../projects.ts";
import { dueCaptain } from "../requiredCaptains.ts";
import { fill } from "../shop.ts";
import { type StationServices, stationShopSeed } from "../stations/commerce/index.ts";
import { flightStationContext, HUB_STATION, stationDisplayName } from "../stations/index.ts";
import type { GalaxyProgress, GameState } from "../types.ts";

export interface StationGreetingVisit {
  index: number;
  readonly keeper: KeeperKey;
  readonly displayName: string;
  readonly lines: readonly string[];
}

type KeeperContext = Readonly<Pick<GameState, "flight" | "progress">>;
/** A project invitation also reads Ada's Stardust and whether the projects were introduced. */
type WelcomeContext = KeeperContext & Readonly<Pick<GameState, "economy" | "seenConversations">>;
type DockedContext = Readonly<Pick<GameState, "docked" | "flight">>;

interface WelcomeOptions {
  readonly continuing?: boolean;
  readonly news?: readonly string[];
  readonly savedLines?: readonly string[];
  readonly services: Pick<StationServices, "jobs" | "projects"> | null;
}

/** The layout that draws a galaxy's keepers: the flight's in its own galaxy, else the saved one. */
export const keeperLayout = ({ flight, progress }: KeeperContext, galaxy: GalaxyNumber) =>
  flight?.galaxy === galaxy
    ? flightStationContext(flight)
    : layoutContext(progress[galaxy].geography);

export function keeperAt(state: KeeperContext, galaxy: GalaxyNumber, id: string) {
  const progress = state.progress[galaxy];
  return worldStationKeeper(
    {
      ...keeperLayout(state, galaxy),
      phantomComplete:
        progress.phantom?.aftermathComplete === true && progress.questComplete && progress.holodisk,
    },
    ECONOMY,
    galaxy,
    id,
  );
}

/** The galaxy names no part of the label; labels are unique within it. */
export function keeperStationName(_galaxy: GalaxyNumber, id: string): string {
  return stationDisplayName(id);
}

/** From when Ada's quest is under way, short of a due boss and the holodisk. */
const PARTWAY: Readonly<Partial<Record<GalaxyNumber, (progress: GalaxyProgress) => boolean>>> = {
  // Clover's food is aboard.
  1: ({ stage }) => stage >= 1,
  // The first ore milestone's scene.
  2: ({ stage }) => stage >= 2,
  // The last rock around Marlo is gone.
  3: ({ stage }) => stage >= 2,
  // Elder Loom has set the Practice Channel.
  4: ({ needle }) => needle?.briefed === true,
  // Pip has owned up to Wick.
  5: ({ stage }) => stage >= 4,
};

/** The quest stage a galaxy's keepers greet Ada by (gameplay/player-copy.md "Ordinary station welcome"). */
export function stationStage(galaxy: GalaxyNumber, progress: GalaxyProgress): StationStage {
  if (galaxy === 6) {
    const broken = progress.phantom?.broken.length ?? 0;
    return broken === 0 ? "none" : broken < 3 ? "some" : "all";
  }
  if (progress.holodisk) {
    return "done";
  }
  // Whirlpool's guard is due from the family's reunion and is no captain's step.
  const guard = galaxy === 3 && progress.sounder && progress.sounder.phase !== "resolved";
  if (guard || dueCaptain(galaxy, progress)) {
    return "boss";
  }
  return PARTWAY[galaxy]?.(progress) ? "partway" : "arrival";
}

export function recordStationGreeting(
  state: KeeperContext,
  galaxy: GalaxyNumber,
  id: string,
  keeper: KeeperKey,
): void {
  const progress = state.progress[galaxy];
  progress.greetings[id] = (progress.greetings[id] ?? 0) + 1;
  if (keeper === "archie") {
    progress.archieGreetings = (progress.archieGreetings ?? 0) + 1;
    return;
  }
  const stage = stationStage(galaxy, progress);
  if (progress.stageGreetings?.stage !== stage) {
    progress.stageGreetings = { stage, visits: {} };
  }
  const { visits } = progress.stageGreetings;
  visits[id] = (visits[id] ?? 0) + 1;
}

/** Dockings in a galaxy from one project invitation to the next. */
const INVITATION_DOCKINGS = 3;

/** The project invitation due at this docking, counted over the galaxy's stations. */
function projectInvitation(
  { economy, progress: galaxies, seenConversations }: WelcomeContext,
  galaxy: GalaxyNumber,
  { continuing = false, services }: WelcomeOptions,
): string | undefined {
  const progress = galaxies[galaxy];
  const recorded = Object.values(progress.greetings).reduce((sum, visits) => sum + visits, 0);
  const docking = recorded + (continuing ? 0 : 1);
  if (
    !services?.projects ||
    docking % INVITATION_DOCKINGS !== 0 ||
    !seenConversations.includes(projectsWelcomeKey(galaxy))
  ) {
    return undefined;
  }
  const project = invitedProject(galaxyProjects(galaxy), progress, economy.stardust);
  const lines = STATION_KEEPER_COPY.projectInvitations;
  const line = lines[(docking / INVITATION_DOCKINGS - 1) % lines.length];
  return project && line && fill(line, { project: project.name.toLowerCase() });
}

/**
 * Select one welcome for this visit. The local introduction, a chart receipt and a project
 * invitation take the place of the lines after the first (gameplay/player-copy.md "Greeters").
 */
export function resolveStationGreeting(
  state: WelcomeContext,
  galaxy: GalaxyNumber,
  id: string,
  options: WelcomeOptions,
): StationGreetingVisit | null {
  const keeper = keeperAt(state, galaxy, id);
  if (!keeper) {
    return null;
  }
  const station = keeperStationName(galaxy, id);
  const name = stationKeeperPersonalName(keeperLayout(state, galaxy), galaxy, id);
  const generatedName = id === HUB_STATION ? name : `${name} of ${station}`;
  const displayName = keeper.key === "archie" ? ARCHIE_NAMED.name : generatedName;
  const lines = options.savedLines ?? welcomeLines(state, galaxy, id, keeper, options);
  return { displayName, index: 0, keeper: keeper.key, lines };
}

function welcomeLines(
  state: WelcomeContext,
  galaxy: GalaxyNumber,
  id: string,
  keeper: StationKeeper,
  options: WelcomeOptions,
): readonly string[] {
  const { continuing = false, news = [], services } = options;
  const progress = state.progress[galaxy];
  const visitIndex = (visits = 0) => (continuing ? Math.max(0, visits - 1) : visits);
  if (keeper.key === "archie") {
    // Archie introduces himself once a save, then says his later lines in turn across Phantom's
    // stations; the visit's news follows his first line.
    const own = greetingLines(keeper.greetings, progress.archieGreetings ?? 0);
    return [...own.slice(0, 1), ...[...news, ...own.slice(1)].slice(0, 2)];
  }
  const copy = STATION_KEEPER_COPY;
  const docked = visitIndex(progress.greetings[id]);
  const stage = stationStage(galaxy, progress);
  const recorded = progress.stageGreetings;
  // The hub counts all its dockings through Quartz's own lines.
  const hub = id === HUB_STATION ? keeper.greetings : undefined;
  const visit = hub
    ? docked
    : visitIndex(recorded?.stage === stage ? recorded.visits[id] : undefined);
  const own = greetingLines(hub ?? STATION_WELCOMES[galaxy][stage]!, visit);
  const invitation = projectInvitation(state, galaxy, options);
  const told = invitation === undefined ? news : [...news, invitation];
  if (told.length) {
    return [own[0]!, ...told.slice(0, 2)];
  }
  if (visit === 0) {
    return hub ? own : [...own, copy.shop];
  }
  const fundedCopy: Readonly<Partial<Record<string, readonly string[]>>> = copy.funded;
  const completed = progress.lastCompletedStationJob;
  const recognition = [
    ...projectViews(galaxyProjects(galaxy), progress).flatMap(({ funded, id: project }) =>
      funded ? (fundedCopy[project] ?? []) : [],
    ),
    ...(completed ? copy.job[completed] : []),
  ];
  const turn = stationShopSeed(id) + galaxy + docked;
  if (recognition.length) {
    return [own[0]!, recognition[turn % recognition.length]!];
  }
  // Every other docking, outside Phantom, points a pilot without a local job to the board.
  const { jobs } = copy.board;
  return services?.jobs && galaxy !== 6 && turn % 2 === 0
    ? [own[0]!, jobs[(turn / 2) % jobs.length]!]
    : own;
}

export function projectStationGreeting(
  docked: GameState["docked"],
  greeting: Readonly<StationGreetingVisit> | null,
): StationGreeting | null {
  return docked && greeting
    ? {
        count: greeting.lines.length,
        displayName: greeting.displayName,
        index: greeting.index,
        keeper: greeting.keeper,
        line: greeting.lines[greeting.index]!,
      }
    : null;
}

export function compactStationGreeting(
  state: DockedContext,
  greeting: StationGreeting | null,
): StationGreeting | null {
  const { docked, flight } = state;
  return greeting && greeting.keeper !== "archie" && docked && flight
    ? {
        ...greeting,
        displayName: stationKeeperPersonalName(flightStationContext(flight), flight.galaxy, docked),
      }
    : greeting;
}

export function projectStationWelcome(
  visit: Readonly<StationGreetingVisit> | null,
  greeting: StationGreeting,
): StationGreeting | null {
  if (!visit) {
    return null;
  }
  const line = visit.lines.join(" ");
  let offset = 0;
  for (const sentence of visit.lines) {
    const payout = chartSalePayoutRange(sentence);
    if (payout) {
      return { ...greeting, chartPayout: [offset + payout[0], offset + payout[1]], line };
    }
    offset += sentence.length + 1;
  }
  return { ...greeting, line };
}
