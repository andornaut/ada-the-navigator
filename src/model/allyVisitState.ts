import { hasFiniteFields, isNonnegative, isRecord } from "@andornaut/game-kit/runtime/json";

import { PROJECT_FRIENDS, projectAllyId } from "../data/projectAllies.ts";
import { galaxyProjects } from "../data/projects.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import type { AllyWing } from "./phantom/allies/index.ts";
import { validAllyWing } from "./phantom/state/index.ts";
import { fundedProjects } from "./projects.ts";
import type { GameState } from "./types.ts";

/** A project's ally flying with Ada in its own galaxy (gameplay/ships.md "Project ally visits"). */
export interface AllyVisit extends AllyWing {
  /** The project whose ally it is. */
  readonly project: string;
  /** Flight time when it came, which keys its lines. */
  readonly since: number;
  /** Seconds a first meeting has left once its lines end; absent on a later visit. */
  meeting?: number;
  /** The ally still waits where it meets Ada, at `place`. */
  waiting?: true;
  place?: Vec;
  /** The draw in [0, 1) for its arrival line, until the line shows; absent at a first meeting. */
  arrival?: number;
  /** The draw in [0, 1) for its farewell. */
  readonly farewell: number;
  /** Its farewell has shown, so it leaves once the lines end. */
  leaving?: true;
}

/** A saved visit holds its galaxy's own ally, at most one, with its lines and clocks in range. */
export function validAllyVisit(galaxy: GalaxyNumber, value: unknown): value is AllyVisit {
  if (!isRecord(value) || !validAllyWing(value)) {
    return false;
  }
  const visit = value as Partial<AllyVisit> & AllyWing;
  const project = galaxyProjects(galaxy).find(({ id }) => id === visit.project);
  if (!project || !Object.hasOwn(PROJECT_FRIENDS, project.id)) {
    return false;
  }
  const id = projectAllyId(galaxy, project.id);
  const drawn = (draw: unknown) => isNonnegative(draw) && draw < 1;
  return (
    visit.allies.length <= 1 &&
    visit.allies.every((ally) => ally.id === id) &&
    (visit.departures ?? []).every((ally) => ally.id.startsWith(`project:${galaxy}:`)) &&
    (visit.place === undefined || hasFiniteFields(["x", "y"], visit.place)) &&
    isNonnegative(visit.since) &&
    drawn(visit.farewell) &&
    (visit.arrival === undefined || drawn(visit.arrival)) &&
    (visit.meeting === undefined || isNonnegative(visit.meeting)) &&
    [visit.waiting, visit.leaving].every((flag) => flag === undefined || flag === true)
  );
}

/** Each ally met appears once and is one of the galaxy's, its project funded. */
export function validMetAllies(
  galaxy: GalaxyNumber,
  donated: GameState["progress"][GalaxyNumber]["donated"],
  value: unknown,
): value is string[] {
  const funded = fundedProjects(galaxyProjects(galaxy), { donated });
  return (
    Array.isArray(value) &&
    new Set(value).size === value.length &&
    value.every((met) => funded.some(({ id }) => id === met))
  );
}
