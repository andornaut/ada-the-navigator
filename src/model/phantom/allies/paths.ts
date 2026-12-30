import { ALLY_PATHS, type AllyPath } from "../../../data/phantom.ts";
import type { Vec } from "../../../data/types.ts";
import { add, distance, scale, subtract } from "../../../lib/index.ts";
import type { PhantomAllySpec } from "../../phantomAllyRoster.ts";

// Where an ally with nothing to fight flies round Ada (gameplay/ships.md "Finale allies"). A path
// follows from the ally's place in the saved wing and from flight time alone.

/** Spreads any number of allies evenly over the turns of their paths. */
const GOLDEN = (Math.sqrt(5) - 1) / 2;
/** The seconds over which a path's velocity is measured. */
const MOMENT = 0.05;

/** An uneven swing between -1 and 1: a slow wave with a quicker one on it. */
function swing(time: number, [slow, quick]: readonly [number, number], turn: number): number {
  const wave = (period: number, phase: number) => Math.sin(2 * Math.PI * (time / period + phase));
  return 0.7 * wave(slow, turn) + 0.3 * wave(quick, 2 * turn);
}

function pathPoint(path: AllyPath, turn: number, way: 1 | -1, time: number): Vec {
  const [nearest, farthest] = path.distance;
  const reach =
    (nearest + farthest) / 2 + ((farthest - nearest) / 2) * swing(time, path.distanceSeconds, turn);
  const angle =
    2 * Math.PI * (turn + (way * time) / path.circleSeconds) +
    path.sway * swing(time, path.swaySeconds, 3 * turn);
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
}

/**
 * An ally's place on its path, from Ada, and the velocity it moves there with. Whales circle her
 * from opposite sides. The others wander, half of them each way round. `close` keeps the ally in
 * view for a talk.
 */
export function allyPath(
  allies: readonly PhantomAllySpec[],
  ally: PhantomAllySpec,
  { close = false, time }: { readonly close?: boolean | undefined; readonly time: number },
): { readonly offset: Vec; readonly velocity: Vec } {
  const whale = ally.behavior === "whale";
  const index = allies.filter(({ behavior }) => (behavior === "whale") === whale).indexOf(ally);
  const path = {
    ...(whale ? ALLY_PATHS.whale : ALLY_PATHS.wander),
    ...(close ? { distance: ALLY_PATHS.closeDistance } : {}),
  };
  const turn = index * (whale ? 1 / 2 : GOLDEN);
  const way = whale || index % 2 === 0 ? 1 : -1;
  const offset = pathPoint(path, turn, way, time);
  const next = pathPoint(path, turn, way, time + MOMENT);
  return { offset, velocity: scale(1 / MOMENT, subtract(next, offset)) };
}

/** A place moved away from each craft nearer to the ship than the ally spacing. */
export function spacedPlace(
  crafts: readonly { readonly at: Vec; readonly reach: number }[],
  ship: { readonly at: Vec; readonly reach: number },
  place: Vec,
): Vec {
  return crafts.reduce((moved, { at, reach }) => {
    const gap = distance(ship.at, at);
    const short = ship.reach + reach + ALLY_PATHS.spacing.distance - gap;
    return short > 0 && gap > 0
      ? add(moved, scale((ALLY_PATHS.spacing.push * short) / gap, subtract(ship.at, at)))
      : moved;
  }, place);
}
