import { ARCHIE_NAMED } from "../../data/conversations.ts";
import { ECONOMY } from "../../data/economy.ts";
import { galaxyProjects } from "../../data/projects.ts";
import { STATION_KEEPER_COPY } from "../../data/stationCopy.ts";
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
import { projectViews } from "../projects.ts";
import { type StationServices, stationShopSeed } from "../stations/commerce/index.ts";
import { flightStationContext, HUB_STATION, stationDisplayName } from "../stations/index.ts";
import type { GameState } from "../types.ts";

export interface StationGreetingVisit {
  index: number;
  readonly keeper: KeeperKey;
  readonly displayName: string;
  readonly lines: readonly string[];
}

type KeeperContext = Readonly<Pick<GameState, "flight" | "progress">>;
type DockedContext = Readonly<Pick<GameState, "docked" | "flight">>;

interface WelcomeOptions {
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

/**
 * Select one welcome for this visit. The local introduction and chart receipt have first claim
 * on its two lines after the salutation (gameplay/player-copy.md "Greeters").
 */
export function resolveStationGreeting(
  state: KeeperContext,
  galaxy: GalaxyNumber,
  id: string,
  docked: number,
  { news = [], savedLines, services }: WelcomeOptions,
): StationGreetingVisit | null {
  const keeper = keeperAt(state, galaxy, id);
  if (!keeper) {
    return null;
  }
  const station = keeperStationName(galaxy, id);
  const name = stationKeeperPersonalName(keeperLayout(state, galaxy), galaxy, id);
  const generatedName = id === HUB_STATION ? name : `${name} of ${station}`;
  const displayName = keeper.key === "archie" ? ARCHIE_NAMED.name : generatedName;
  const lines = savedLines ?? welcomeLines(state, galaxy, id, docked, keeper, news, services);
  return { displayName, index: 0, keeper: keeper.key, lines };
}

function welcomeLines(
  state: KeeperContext,
  galaxy: GalaxyNumber,
  id: string,
  docked: number,
  keeper: StationKeeper,
  news: readonly string[],
  services: WelcomeOptions["services"],
): readonly string[] {
  if (keeper.key === "archie") {
    // Archie introduces himself once a save, then says his later lines in turn across Phantom's
    // stations; the visit's news follows his first line.
    const own = greetingLines(keeper.greetings, state.progress[galaxy].archieGreetings ?? 0);
    return [...own.slice(0, 1), ...[...news, ...own.slice(1)].slice(0, 2)];
  }
  const copy = STATION_KEEPER_COPY;
  const progress = state.progress[galaxy];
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

  const hub = id === HUB_STATION;
  const first = docked === 0;
  const hubLines = hub && keeper.greetings ? greetingLines(keeper.greetings, docked) : [];
  const salutation =
    hubLines[0] ?? (first ? copy.intro : copy.returning[(docked - 1) % copy.returning.length]!);
  const flavor = [copy.flavor[galaxy], ...copy.flavorAlternates[galaxy]];
  const topics: (readonly string[])[] = [flavor];
  if (!first && !completed) {
    if (services?.jobs) {
      topics.push(copy.board.jobs);
    }
    if (services?.projects) {
      topics.push(copy.board.projects);
    }
  }
  const topic = pick(recognition) ?? pick(topics)!;
  const optional =
    first && hub && !recognition.length
      ? hubLines.slice(1)
      : [pick(topic)!, ...(first && !hub ? [copy.shop] : [])];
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
