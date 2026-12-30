/**
 * What each flight step hands the flight simulation besides Ada's input: which enemies a chapter
 * admits, the drawn points of interest rocks pass beneath, and the exploration pacing callback.
 */
import { NEEDLE_CADENCE, WHIRLPOOL_CAPITAL_BOSS } from "../../data/capitalBosses.ts";
import type { Vec } from "../../data/types.ts";
import { andromedaCourierActor } from "../andromeda/index.ts";
import { formationUntouched, inFormation } from "../bossPursuit.ts";
import {
  advanceExplorationPacing,
  EMPTY_EXPLORATION_PACING,
  type ExplorationSiteRegion,
  OUTER_OPPORTUNITY_SECONDS,
} from "../explorationPacing.ts";
import { whirlpoolSounderIdle } from "../flight/index.ts";
import type { LandmarkSite } from "../landmarks.ts";
import { inNeedleChannel, needleCourses } from "../needle/index.ts";
import { phantomBlockadeAdmits } from "../phantom/index.ts";
import type { ProceduralPoi } from "../proceduralPois.ts";
import type { FlightInput, FlightState, GalaxyProgress, GameState } from "../types.ts";
import { visitedChunk } from "../visited.ts";
import { explorationRoute } from "./routeUpkeep.ts";

/** The route check and the site attempt one step's exploration pacing worked out. */
export interface ExplorationTravel {
  nearRoute?: (point: Vec) => boolean;
  attempt?: { cell: string; region: ExplorationSiteRegion; ordinal: number };
}

/** Whether Crossbow holds its fire: Ada is still in the Eye's channel and has not hit its crew. */
function needleCadenceIdle(flight: FlightState): boolean {
  const eye = needleCourses(flight)?.eye;
  return (
    eye !== undefined &&
    inNeedleChannel({}, eye, flight.player) &&
    formationUntouched(NEEDLE_CADENCE.id, flight)
  );
}

/**
 * The chapter's enemy admission for the step: the Phantom blockade's phases and Andromeda's held
 * or ended courier admit no enemy, and the idle boss of Whirlpool or Needle keeps its own crew out;
 * otherwise Ada's input decides. Undefined outside those chapters.
 */
export function chapterEnemyAdmission(
  input: FlightInput,
  f: FlightState,
  progress: Pick<GalaxyProgress, "capitalBoss" | "requiredSites" | "sounder">,
): FlightInput["admitEnemy"] {
  if (f.galaxy === 3 || f.galaxy === 4) {
    const [boss, idle] =
      f.galaxy === 3
        ? [
            WHIRLPOOL_CAPITAL_BOSS.id,
            progress.sounder?.phase === "active" &&
              whirlpoolSounderIdle(progress.requiredSites?.holodisk, f),
          ]
        : [NEEDLE_CADENCE.id, progress.capitalBoss?.phase === "active" && needleCadenceIdle(f)];
    return idle
      ? (flight, enemy) => !inFormation(boss, enemy) && input.admitEnemy?.(flight, enemy) !== false
      : undefined;
  }
  return f.phantom?.blockadePhases || f.galaxy === 5
    ? (flight, enemy) => {
        if (flight.phantom?.blockadePhases && !phantomBlockadeAdmits(flight, enemy)) {
          return false;
        }
        const courier = flight.galaxy === 5 ? andromedaCourierActor(flight, enemy.id) : undefined;
        return (
          courier !== "held" && courier !== "ended" && input.admitEnemy?.(flight, enemy) !== false
        );
      }
    : undefined;
}

/**
 * The drawn landmarks and exploration sites. Rocks pass beneath these except for salvage sites.
 */
export function drawnPointsOfInterest(sites: readonly (LandmarkSite | ProceduralPoi)[]) {
  return sites.map(({ kind, x, y, ...site }) => ({
    kind,
    wreck: "opportunity" in site && site.opportunity.kind === "salvage",
    x,
    y,
  }));
}

/**
 * The exploration pacing callback for one flight step: it advances the pacing by the fresh
 * distance Ada flies, near the authored route or in the outer region, and records in `travel` a
 * site attempt once an opportunity falls due in a new cell.
 */
export function explorationPacer(
  state: GameState,
  f: FlightState,
  travel: ExplorationTravel,
  cellOf: (point: Vec) => string,
) {
  return (distance: number, seconds: number, point: Vec): void => {
    const nearRoute = (travel.nearRoute ??= explorationRoute(state, f));
    const region = nearRoute(point) ? "near" : "far";
    const next = advanceExplorationPacing(f.exploration?.pacing ?? EMPTY_EXPLORATION_PACING, {
      freshDistance: distance,
      piloting: true,
      region:
        region === "near"
          ? { kind: "nearRoute" }
          : { kind: "outer", targetSeconds: OUTER_OPPORTUNITY_SECONDS },
      seconds,
    });
    const exploration = (f.exploration ??= { renewals: {}, version: 1 });
    exploration.pacing = next.state;
    if (next.opportunity === undefined) {
      return;
    }
    const cell = cellOf(point);
    const pending = next.state.pending;
    if (!pending) {
      exploration.pacing = { ...next.state, pending: { cell, region } };
    } else if (
      pending.cell !== cell &&
      pending.region === region &&
      (f.freshChunk === cell || !visitedChunk(f.visited, cell))
    ) {
      travel.attempt = { cell, ordinal: next.opportunity, region };
    }
  };
}
