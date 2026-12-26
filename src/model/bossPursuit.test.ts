import { describe, expect, it } from "vitest";

import {
  ANDROMEDA_REDACT,
  BOSS_GAP_SECONDS,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import { PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import { enemyPerception } from "../data/ranges.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { createEnemy, type EnemyContext, type EnemyState, stepEnemy } from "./ai/enemyAi.ts";
import { bossPursuit } from "./bossPursuit.ts";
import { encounterBossHud } from "./capitalBossEncounter.ts";
import { createUnpopulatedFlight, stepFlight } from "./flight/index.ts";
import type { FlightState, SpaceObject } from "./types.ts";

const { maxSpeed } = enemyCatalog.capital.physics;
const { perception, pursuit } = enemyCatalog.capital;

/** A flight in `galaxy` with Ada at its start and an engaged boss and escort `away` from her. */
function fight(galaxy: GalaxyNumber, id: string, away: number) {
  const flight: FlightState = createUnpopulatedFlight(CONTENT, galaxy, 977);
  flight.player = { x: 0, y: 0 };
  const ship = (name: string, archetype: "capital" | "fighter", escortOf: string | null) => {
    const at = { x: away, y: 0 };
    const enemy = createEnemy(
      enemyCatalog[archetype],
      { archetype, id: name, packId: null, phase: 0 },
      at,
    );
    enemy.escortOf = escortOf;
    enemy.engaged = escortOf === null;
    return { ...at, enemy, hp: enemy.hp, id: name, kind: "enemy", radius: 40 } as SpaceObject;
  };
  const boss = ship(id, "capital", null);
  const escort = ship(`${id}:escort`, "fighter", id);
  const stranger = ship("stranger", "fighter", null);
  flight.objects = [boss, escort, stranger];
  return { boss, escort, flight, stranger };
}

const meter = (id: string, flight: FlightState) =>
  encounterBossHud({ captain: "", id, ship: "" }, flight, () => false) !== null;

const BOSS_IDS: readonly (readonly [GalaxyNumber, string])[] = [
  [1, SUNFLOWER_CAPITAL_BOSS.id],
  [2, CARTWHEEL_CLAIM.id],
  [3, WHIRLPOOL_CAPITAL_BOSS.id],
  [4, NEEDLE_CADENCE.id],
  [5, ANDROMEDA_REDACT.id],
  [6, PHANTOM_FLAGSHIP],
];

describe("a boss's formation", () => {
  it("knows where Ada is exactly while the boss's meter shows", () => {
    const { id } = SUNFLOWER_CAPITAL_BOSS;
    const near = fight(1, id, perception - 50);
    expect(meter(id, near.flight)).toBe(true);
    const known = bossPursuit(near.flight, {})!;
    expect([near.boss, near.escort, near.stranger].map(known)).toEqual([
      "closes",
      "knows",
      undefined,
    ]);
    near.boss.enemy!.returning = true;
    expect(meter(id, near.flight)).toBe(false);
    expect(bossPursuit(near.flight, {})).toBeUndefined();
  });

  it.each(BOSS_IDS)("shows the meter in galaxy %i until the boss turns home", (galaxy, id) => {
    const { boss, escort, flight } = fight(galaxy, id, enemyPerception(galaxy) + 50);
    const sites = { requiredSites: { holodisk: { x: 3 * enemyPerception(galaxy), y: 0 } } };
    // It has not turned home yet, so it still fights; its step then ends the chase.
    expect(meter(id, flight)).toBe(true);
    expect([boss, escort].map(bossPursuit(flight, sites)!)).toEqual(["ends", undefined]);
    boss.x = boss.enemy!.position.x = 300;
    expect(bossPursuit(flight, sites)!(boss)).toMatch(/closes|knows/);
    boss.enemy!.returning = true;
    expect(meter(id, flight)).toBe(false);
  });

  it.each(BOSS_IDS)("hides the meter in galaxy %i once Ada outruns its ships", (galaxy, id) => {
    const { boss, escort, flight } = fight(galaxy, id, 900);
    flight.objects = [boss, escort];
    const place = (away: number, dt = 0.05) => {
      for (const ship of [boss, escort]) {
        Object.assign(ship, { x: flight.player.x + away, y: flight.player.y });
        Object.assign(ship.enemy!, { cooldown: 99, position: { x: ship.x, y: ship.y } });
      }
      flight.shots = [];
      flight.shield = 1000;
      stepFlight(
        CONTENT,
        dt,
        {
          aim: { x: 0, y: 0 },
          bossPursuit: (state) => bossPursuit(state, {}),
          move: { x: 0, y: 0 },
          use: false,
        },
        flight,
      );
    };
    const shown = () => meter(id, flight);
    for (let time = 0; time < BOSS_GAP_SECONDS - 0.2; time += 0.05) {
      place(900);
    }
    expect([shown(), boss.enemy!.engaged]).toEqual([true, true]);
    for (let time = 0; time < 0.4; time += 0.05) {
      place(900);
    }
    expect([shown(), boss.enemy!.engaged, boss.enemy!.returning]).toEqual([false, true, false]);
    expect(bossPursuit(flight, {})!(boss)).toMatch(/closes|knows/);
    place(150);
    place(150);
    expect(shown()).toBe(true);
  });

  it("leaves the flagship at its siege speed", () => {
    const { boss, escort, flight } = fight(6, PHANTOM_FLAGSHIP, 500);
    const known = bossPursuit(flight, {})!;
    expect([boss, escort].map(known)).toEqual(["knows", "knows"]);
  });
});

describe("a boss that Ada's rocks hide her from", () => {
  /** An engaged boss at the origin and a step that hides Ada from it. */
  function hidden(player: Vec) {
    const definition = enemyCatalog.capital;
    let state: EnemyState = {
      ...createEnemy(
        definition,
        { archetype: "capital", id: "boss", packId: null, phase: 0.4 },
        { x: 0, y: 0 },
      ),
      engaged: true,
    };
    let shots = 0;
    const step = (extra: Partial<EnemyContext>) => {
      const intent = stepEnemy(
        definition,
        {
          adaWidth: 20,
          aim: 1,
          dt: 0.1,
          initialPackSizes: {},
          peers: [state],
          player,
          playerTrend: { x: 0, y: 0 },
          playerVelocity: { x: 0, y: 0 },
          routePosition: 1,
          targetable: true,
          view: { bottom: 180, left: 360, right: 360, top: 180 },
          visibility: "occluded",
          ...extra,
        },
        state,
      );
      shots += intent.fire.length;
      const { velocity } = intent;
      state = {
        ...intent.state,
        position: {
          x: state.position.x + velocity.x * 0.1,
          y: state.position.y + velocity.y * 0.1,
        },
      };
      return state;
    };
    return { shots: () => shots, step };
  }
  const speed = ({ velocity }: EnemyState) => Math.hypot(velocity.x, velocity.y);

  it("comes at top speed, slows to its siege speed on screen and holds its fire", () => {
    const boss = hidden({ x: 900, y: 0 });
    let fastest = 0;
    let state = boss.step({ pursuit: "closes" });
    for (let i = 0; i < 200; i++) {
      state = boss.step({ pursuit: "closes" });
      fastest = Math.max(fastest, speed(state));
    }
    expect(fastest).toBeGreaterThan(maxSpeed * 0.95);
    expect(speed(state)).toBeLessThan(maxSpeed * 0.6);
    expect(Math.hypot(state.position.x - 900, state.position.y)).toBeLessThan(400);
    expect(boss.shots()).toBe(0);
  });

  it("asks for a way around rocks only once its hull is on screen", () => {
    let asked = 0;
    const navigationQuery = () => {
      asked++;
      return { away: { x: -1, y: 0 }, gap: 100 };
    };
    const far = hidden({ x: 900, y: 0 });
    let state = far.step({ navigationQuery, pursuit: "closes" });
    for (let i = 0; i < 55; i++) {
      state = far.step({ navigationQuery, pursuit: "closes" });
    }
    expect(asked).toBe(0);
    expect(state.velocity.x).toBeGreaterThan(5);
    expect(Math.abs(state.velocity.y)).toBeLessThan(state.velocity.x / 3);
    hidden({ x: 300, y: 0 }).step({ navigationQuery, pursuit: "closes" });
    expect(asked).toBeGreaterThan(0);
  });

  it("flies for its way round a zone until its hull is on screen", () => {
    const summonTarget = { x: 0, y: 500 };
    const far = hidden({ x: 900, y: 0 });
    let state = far.step({ pursuit: "closes", summonTarget });
    for (let i = 0; i < 55; i++) {
      state = far.step({ pursuit: "closes", summonTarget });
    }
    expect(state.velocity.y).toBeGreaterThan(5);
    expect(Math.abs(state.velocity.x)).toBeLessThan(state.velocity.y / 3);
    const near = hidden({ x: 300, y: 0 });
    expect(near.step({ pursuit: "closes", summonTarget }).velocity).toEqual(
      hidden({ x: 300, y: 0 }).step({ pursuit: "closes" }).velocity,
    );
  });

  it("turns home at once when Ada leaves its perception", () => {
    const state = hidden({ x: perception + 50, y: 0 }).step({ pursuit: "ends" });
    expect([state.engaged, state.returning]).toEqual([false, true]);
  });

  it("turns home by the pursuit clock, not by the loss of sight", () => {
    const chasing = hidden({ x: 900, y: 0 });
    const searching = hidden({ x: 900, y: 0 });
    const secondsToTurn = (step: () => EnemyState): number => {
      for (let i = 1; i <= 400; i++) {
        if (step().returning) {
          return i / 10;
        }
      }
      return Infinity;
    };
    expect(secondsToTurn(() => searching.step({}))).toBeCloseTo(pursuit.unseenSeconds, 0);
    expect(secondsToTurn(() => chasing.step({ pursuit: "closes" }))).toBeCloseTo(
      pursuit.maxSeconds,
      0,
    );
  });
});
