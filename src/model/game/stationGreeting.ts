import { ARCHIE_NAMED } from "../../data/conversations.ts";
import { ECONOMY } from "../../data/economy.ts";
import { galaxyProjects, projectsWelcomeKey } from "../../data/projects.ts";
import {
  STATION_KEEPER_COPY,
  STATION_WELCOMES,
  type StationWelcomeStage,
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

function welcomeStage(
  stages: readonly [StationWelcomeStage, ...StationWelcomeStage[]],
  progress: GalaxyProgress,
): StationWelcomeStage {
  const broken = progress.phantom?.broken.length ?? 0;
  return stages.findLast(({ minimumBroken }) => minimumBroken <= broken) ?? stages[0];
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
  const welcome = STATION_WELCOMES[galaxy];
  if ("stages" in welcome) {
    const { minimumBroken } = welcomeStage(welcome.stages, progress);
    if (progress.stageGreetings?.minimumBroken !== minimumBroken) {
      progress.stageGreetings = { minimumBroken, visits: {} };
    }
    const { visits } = progress.stageGreetings;
    visits[id] = (visits[id] ?? 0) + 1;
  }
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
 * Select one welcome for this visit. The local introduction and chart receipt have first claim
 * on its two lines after the salutation, then a project invitation (gameplay/player-copy.md "Greeters").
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
  const seed = stationShopSeed(id) + galaxy;
  const pick = <T>(choices: readonly T[]): T | undefined =>
    choices[(seed + docked) % choices.length];
  const fundedCopy: Readonly<Partial<Record<string, readonly string[]>>> = copy.funded;
  const recognition: (readonly string[])[] = [];
  if (progress.questComplete && progress.holodisk) {
    recognition.push(copy.story[galaxy]);
  }
  for (const project of projectViews(galaxyProjects(galaxy), progress)) {
    const lines = fundedCopy[project.id];
    if (project.funded && lines) {
      recognition.push(lines);
    }
  }
  const completed = progress.lastCompletedStationJob;
  if (completed) {
    recognition.push(copy.job[completed]);
  }

  const welcome = STATION_WELCOMES[galaxy];
  if ("stages" in welcome) {
    const stage = welcomeStage(welcome.stages, progress);
    const recorded = progress.stageGreetings;
    const visits = recorded?.minimumBroken === stage.minimumBroken ? recorded.visits[id] : 0;
    const index = visitIndex(visits);
    const own = greetingLines(stage, index);
    const recognized = pick(pick(recognition) ?? []);
    const followUp = recognized === undefined ? own.slice(1) : [recognized];
    // News takes the follow-up space before optional copy; the specialty is for quiet arrivals.
    const optional = news.length
      ? [...news, ...(recognized === undefined ? [] : [recognized])]
      : [...followUp, ...(index === 0 ? [copy.shop] : [])];
    return [own[0]!, ...optional.slice(0, 2)];
  }

  const hub = id === HUB_STATION;
  const first = docked === 0;
  const hubLines = hub && keeper.greetings ? greetingLines(keeper.greetings, docked) : [];
  const salutation =
    hubLines[0] ?? (first ? copy.intro : copy.returning[(docked - 1) % copy.returning.length]!);
  const topics: (readonly string[])[] = [welcome.flavor];
  if (!first && !completed) {
    if (services?.jobs) {
      topics.push(copy.board.jobs);
    }
  }
  const topic = pick(recognition) ?? pick(topics)!;
  const invitation = projectInvitation(state, galaxy, options);
  const optional =
    first && hub && !recognition.length && invitation === undefined
      ? hubLines.slice(1)
      : [invitation ?? pick(topic)!, ...(first && !hub ? [copy.shop] : [])];
  return [salutation, ...[...news, ...optional].slice(0, 2)];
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
