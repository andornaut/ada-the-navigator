import { describe, expect, it } from "vitest";

import { BOSS_MOVES, type BossMoveKind, bossMoveOf } from "../../data/bossMoves.ts";
import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../../data/capitalBosses.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import { PREFERRED_RANGES } from "../../data/ranges.ts";
import { SHIP_PHYSICS } from "../../data/shipPhysics.ts";
import { stepShipMotion } from "../shipPhysics.ts";
import { type BossMoveInput, type BossMoveState, cloaked, stepBossMove } from "./bossMoves.ts";

const dt = 1 / 60;
const open = () => ({ away: { x: 0, y: -1 }, gap: 1000 });

interface Step {
  readonly cloaked: boolean;
  readonly distance: number;
  readonly move: BossMoveState | undefined;
  readonly position: { x: number; y: number };
  readonly speed: number;
}

/** Flies a boss for `seconds` round an Ada who flies `course`, with no manoeuvres of its own. */
function fly(
  id: string,
  seconds: number,
  {
    course = { x: 0, y: 0 },
    ...input
  }: Partial<BossMoveInput> & { course?: { x: number; y: number } } = {},
): Step[] {
  let position = { x: 250, y: 0 };
  let motion = { heading: null as { x: number; y: number } | null, velocity: { x: 0, y: 30 } };
  let move: BossMoveState | undefined;
  const ada = { x: 0, y: 0 };
  const steps: Step[] = [];
  for (let time = 0; time < seconds; time += dt) {
    ada.x += course.x * dt;
    ada.y += course.y * dt;
    const to = { x: ada.x - position.x, y: ada.y - position.y };
    const distance = Math.hypot(to.x, to.y);
    const stepped = stepBossMove(
      {
        aim: { x: to.x / distance, y: to.y / distance },
        bearing: distance <= PREFERRED_RANGES.capital.max,
        clear: true,
        distance,
        dt,
        id,
        maxSpeed: SHIP_PHYSICS.capital.maxSpeed,
        onScreen: true,
        playerVelocity: course,
        position,
        query: open,
        range: PREFERRED_RANGES.capital,
        thrust: 1,
        velocity: motion.velocity,
        waves: 0,
        ...input,
      },
      move,
    );
    move = stepped.move;
    if (stepped.flight) {
      const { physics, request, speed } = stepped.flight;
      motion = stepShipMotion(
        physics,
        dt,
        { maxSpeed: physics.maxSpeed },
        { direction: request, speed: speed * Math.min(1, Math.hypot(request.x, request.y)) },
        motion,
      );
    } else {
      // Between moves it matches Ada's course and returns to 250 units from her.
      const back = Math.max(-1, Math.min(1, (distance - 250) / 20)) * (60 / distance);
      motion = {
        heading: null,
        velocity: { x: course.x + to.x * back, y: course.y + to.y * back + 0.1 },
      };
    }
    position = {
      x: position.x + motion.velocity.x * dt,
      y: position.y + motion.velocity.y * dt,
    };
    steps.push({
      cloaked: cloaked({ ...(move ? { move } : {}) }),
      distance,
      move,
      position,
      speed: Math.hypot(motion.velocity.x, motion.velocity.y),
    });
  }
  return steps;
}
/** The phases of `steps` in order, and the seconds in each. */
function phases(steps: readonly Step[]): [string, number][] {
  const list: [string, number][] = [];
  for (const { move } of steps) {
    const phase = move?.phase ?? "none";
    if (list.at(-1)?.[0] === phase) {
      list.at(-1)![1] += dt;
    } else {
      list.push([phase, dt]);
    }
  }
  return list;
}
const names = (steps: readonly Step[]) => phases(steps).map(([phase]) => phase);

const BOSSES: readonly (readonly [BossMoveKind, string])[] = [
  ["charge", SUNFLOWER_CAPITAL_BOSS.id],
  ["currentPass", WHIRLPOOL_CAPITAL_BOSS.id],
  ["aimAndDash", NEEDLE_CADENCE.id],
  ["goDark", ANDROMEDA_REDACT.id],
  ["mineLine", CARTWHEEL_CLAIM.id],
];

describe("boss moves", () => {
  it("gives each boss its own, and the flagship one for each wave it has launched", () => {
    for (const [kind, id] of BOSSES) {
      expect(bossMoveOf(id, 0)).toBe(kind);
    }
    expect([0, 1, 2, 3, 4].map((waves) => bossMoveOf(PHANTOM_FLAGSHIP, waves))).toEqual([
      null,
      "charge",
      "aimAndDash",
      "goDark",
      "goDark",
    ]);
    expect(bossMoveOf("enemy:1", 0)).toBeNull();
    expect(fly(PHANTOM_FLAGSHIP, 20).every(({ move }) => move === undefined)).toBe(true);
  });

  it.each(BOSSES)("times %s with a wait, a one second warning and a recovery", (kind, id) => {
    const steps = fly(id, 60);
    const list = phases(steps);
    expect(list[0]![0]).toBe("wait");
    expect(list[0]![1]).toBeGreaterThan(BOSS_MOVES.interval[0] - 0.1);
    expect(list[0]![1]).toBeLessThan(BOSS_MOVES.interval[1] + 0.1);
    const warning = list.find(([phase]) => phase === "warn")!;
    expect(warning[1]).toBeCloseTo(BOSS_MOVES.warningSeconds, 1);
    const recovery = list.find(([phase]) => phase === "recover")!;
    expect(recovery[1]).toBeCloseTo(BOSS_MOVES.recoverySeconds, 1);
    expect(list.filter(([phase]) => phase === "warn").length).toBeGreaterThan(1);
    expect(steps.some((step) => step.cloaked)).toBe(kind === "goDark");
  });

  it("charges through the place Ada held for the charge's length", () => {
    const steps = fly(SUNFLOWER_CAPITAL_BOSS.id, 25);
    const charge = steps.filter(({ move }) => move?.phase === "go");
    const [first, last] = [charge[0]!.position, charge.at(-1)!.position];
    expect(Math.hypot(last.x - first.x, last.y - first.y)).toBeCloseTo(
      BOSS_MOVES.charge.length,
      -2,
    );
    expect(Math.min(...charge.map(({ distance }) => distance))).toBeLessThan(10);
    expect(Math.max(...charge.map(({ speed }) => speed))).toBeCloseTo(BOSS_MOVES.charge.speed, -1);
  });

  it.each([
    ["currentPass", WHIRLPOOL_CAPITAL_BOSS.id],
    ["aimAndDash", NEEDLE_CADENCE.id],
    ["goDark", ANDROMEDA_REDACT.id],
    ["mineLine", CARTWHEEL_CLAIM.id],
  ])("keeps %s at least the preferred minimum from Ada", (_, id) => {
    for (const course of [
      { x: 0, y: 0 },
      { x: 0, y: 40 },
      { x: 40, y: 0 },
    ]) {
      const moving = fly(id, 40, { course }).filter(
        ({ move }) => move && move.phase !== "wait" && move.phase !== "recover",
      );
      expect(Math.min(...moving.map(({ distance }) => distance))).toBeGreaterThan(
        PREFERRED_RANGES.capital.min * 0.95,
      );
    }
  });

  it("passes Ada twice, on opposite sides", () => {
    const steps = fly(WHIRLPOOL_CAPITAL_BOSS.id, 25);
    const sides = new Set(
      steps.filter(({ move }) => move?.phase === "go").map(({ move }) => move!.side),
    );
    expect(sides.size).toBe(2);
  });

  it("hides from its fade out to its fade in, and shows itself only on a clear place", () => {
    const list = names(fly(ANDROMEDA_REDACT.id, 30));
    const from = list.indexOf("warn");
    expect(list.slice(from, from + 6)).toEqual([
      "warn",
      "fadeOut",
      "dark",
      "shimmer",
      "fadeIn",
      "recover",
    ]);
    const steps = fly(ANDROMEDA_REDACT.id, 30, { clear: false });
    expect(names(steps)).not.toContain("fadeIn");
    expect(steps.at(-1)!.cloaked).toBe(true);
  });

  it("skips a move with no clear path until the next interval", () => {
    const blocked = () => ({ away: { x: 0, y: -1 }, gap: -1 });
    for (const id of [SUNFLOWER_CAPITAL_BOSS.id, NEEDLE_CADENCE.id, ANDROMEDA_REDACT.id]) {
      expect(new Set(names(fly(id, 40, { query: blocked })))).toEqual(new Set(["wait"]));
    }
  });
});
