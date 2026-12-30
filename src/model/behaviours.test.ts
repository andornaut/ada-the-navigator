import { safeGameArea } from "@andornaut/game-kit/runtime/view/playView";
import { describe, expect, it } from "vitest";

import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import { type EnemyActorKind, shipCatalogEntry } from "../data/enemyActors.ts";
import {
  closesForFrontGuns,
  DIFFICULTY_SCALE,
  encounterQuiet,
  encounterRate,
  type EnemyArchetype,
  enemyCatalog,
  type EnemyDefinition,
  enemyDefinition,
  escortTuning,
} from "../data/enemyCatalog.ts";
import { enemyEngineLevel, enemyEnginePhysics } from "../data/enemyEngineLevels.ts";
import { PHANTOM_FLAGSHIP_ID } from "../data/enemyIdentity.ts";
import { ENEMY_PRESS, ENEMY_STRAFE } from "../data/enemyNavigation.ts";
import { SPACING_RADII } from "../data/enemySpacing.ts";
import { GALAXY_NUMBERS, ROUTE_POSITION, type RoutePosition } from "../data/galaxies.ts";
import { PREFERRED_RANGES } from "../data/ranges.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { WEAPON_REACH } from "../data/weaponCatalog.ts";
import { fromScreen, toScreen } from "../lib/index.ts";
import { allRound } from "../testing/allRound.ts";
import { NOTCH } from "../testing/deviceViews.ts";
import { SAFE_AREA } from "../ui/layout/core/playView.ts";
import {
  aimDrift,
  circlingSide,
  createEnemy,
  damageEnemy,
  type EnemyContext,
  enemyEffects,
  type EnemyState,
  hardpointOffset,
  HEAVY_MANOEUVRES,
  heldRange,
  type ManoeuvreState,
  nextVolleyAim,
  RETALIATOR_MANOEUVRES,
  stepEnemy,
  viewEdgeDistance,
  viewExtent,
} from "./ai/index.ts";
import { encounterLatticeSpacing } from "./spawn/targets/index.ts";

const dt = 1 / 60;
/** `vector` turned by `angle` radians, as a ship's aim drift turns its line of fire. */
const rotate = (vector: { x: number; y: number }, angle: number) => ({
  x: vector.x * Math.cos(angle) - vector.y * Math.sin(angle),
  y: vector.x * Math.sin(angle) + vector.y * Math.cos(angle),
});
const ada = { x: 0, y: 0 };
const spawn = (archetype: EnemyArchetype, position: { x: number; y: number }, idle = false) => ({
  ...createEnemy(
    enemyCatalog[archetype],
    { archetype, id: archetype, packId: null, phase: 0.7 },
    position,
  ),
  engaged: !idle,
});
/** The visible game area at the 720x360 base, with no safe insets. */
const view = { bottom: 180, left: 360, right: 360, top: 180 };
const context = (peers: readonly EnemyState[], player = ada): EnemyContext => ({
  adaWidth: CONTENT.tuning.flight.shipRadius * 2,
  aim: 1,
  dt,
  initialPackSizes: {},
  peers,
  player,
  playerTrend: { x: 0, y: 0 },
  playerVelocity: { x: 0, y: 0 },
  routePosition: 1,
  targetable: true,
  view,
  visibility: "visible",
});
/** The ships a run steps, with the route position their context flies at. */
interface Fleet {
  definition: (archetype: EnemyActorKind) => EnemyDefinition;
  routePosition: RoutePosition;
}
/** The unscaled catalog at the first route position: engine level 1. */
const catalogFleet: Fleet = {
  definition: (archetype) => shipCatalogEntry(archetype)!,
  routePosition: 1,
};
/** The catalog with only its engines at Needle's (galaxy 4) level, the first at level 2. */
const needleEngineFleet: Fleet = {
  definition: (archetype) => {
    const entry = shipCatalogEntry(archetype)!;
    return {
      ...entry,
      physics:
        archetype === "hostileStation"
          ? entry.physics
          : enemyEnginePhysics(ROUTE_POSITION[4], archetype),
    };
  },
  routePosition: ROUTE_POSITION[4],
};
/** Each engine level's fleet, for checks that must hold at both. */
const FLEETS = [
  [enemyEngineLevel(catalogFleet.routePosition), catalogFleet],
  [enemyEngineLevel(needleEngineFleet.routePosition), needleEngineFleet],
] as const;
const range = (state: EnemyState, player = ada) =>
  Math.hypot(state.position.x - player.x, state.position.y - player.y);

/** Steps ships together, integrating positions as the runtime does without obstacles. */
function run(
  ships: EnemyState[],
  frames: number,
  options: {
    context?: (peers: readonly EnemyState[]) => EnemyContext;
    each?: () => void;
    fleet?: Fleet;
  } = {},
): { shots: number[] } {
  const shots = ships.map(() => 0);
  for (let frame = 0; frame < frames; frame++) {
    const peers = ships.map((ship) => ({ ...ship }));
    ships.forEach((ship, index) => {
      const fleet = options.fleet ?? catalogFleet;
      const result = stepEnemy(
        fleet.definition(ship.archetype),
        {
          ...(options.context ?? context)(peers),
          ...(options.fleet ? { routePosition: fleet.routePosition } : {}),
        },
        ship,
      );
      shots[index]! += result.fire.length;
      ships[index] = {
        ...result.state,
        position: {
          x: ship.position.x + result.velocity.x * dt,
          y: ship.position.y + result.velocity.y * dt,
        },
      };
    });
    options.each?.();
  }
  return { shots };
}

describe("hitAndRun", () => {
  it("pulls away after a burst of volleys, then comes back", () => {
    const behaviour = enemyCatalog.fighter.behaviour;
    expect(behaviour.kind).toBe("hitAndRun");
    if (behaviour.kind !== "hitAndRun") {
      return;
    }
    const ships = [spawn("fighter", { x: 300, y: 0 })];
    let fired = 0;
    let frames = 0;
    while (ships[0]!.tactic.phase === "attack" && frames < 600) {
      fired += run(ships, 1).shots[0]!;
      frames++;
    }
    expect(ships[0]!.tactic.phase).toBe("retreat");
    expect(fired).toBe(behaviour.burstVolleys * enemyCatalog.fighter.fire.angles.length);
    const start = range(ships[0]!);
    run(ships, Math.round(enemyCatalog.fighter.retreats.hitAndRun.seconds / dt) - 1);
    expect(ships[0]!.tactic.phase).toBe("retreat");
    const farthest = range(ships[0]!);
    // It pulls out past the far edge of its range.
    expect(farthest).toBeGreaterThan(start);
    expect(farthest).toBeGreaterThan(enemyCatalog.fighter.preferredRange.max);
    run(ships, 2);
    expect(ships[0]!.tactic.phase).toBe("attack");
    let closest = farthest;
    for (let frame = 0; frame < 180; frame++) {
      run(ships, 1);
      closest = Math.min(closest, range(ships[0]!));
    }
    expect(closest).toBeLessThan(farthest - 100);
  });

  it("keeps closing when hit beyond its preferred range", () => {
    const ships = [spawn("fighter", { x: 600, y: 0 })];
    run(ships, 10);
    ships[0] = damageEnemy(enemyCatalog.fighter, { amount: 1, hardpointId: null }, ships[0]!);
    run(ships, 1);
    expect(ships[0]!.tactic.phase).toBe("attack");
  });

  it("pulls away as soon as it is hit within its preferred range", () => {
    const ships = [spawn("fighter", { x: 240, y: 0 })];
    run(ships, 10);
    expect(ships[0]!.tactic).toMatchObject({ phase: "attack", volleys: 0 });
    ships[0] = damageEnemy(enemyCatalog.fighter, { amount: 1, hardpointId: null }, ships[0]!);
    run(ships, 1);
    expect(ships[0]!.tactic.phase).toBe("retreat");
    const before = range(ships[0]!);
    run(ships, 60);
    expect(range(ships[0]!)).toBeGreaterThan(before);
  });
});

describe("strafe", () => {
  it("flies every roster's interceptors", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      expect(enemyDefinition(galaxy, "interceptor").behaviour, `${galaxy}`).toEqual({
        kind: "strafe",
      });
    }
  });

  it.each(FLEETS)(
    "passes beside Ada on momentum and loops back for another pass at engine level %i",
    (_, fleet) => {
      const held = enemyCatalog.interceptor.preferredRange;
      expect(fleet.definition("interceptor").behaviour.kind).toBe("strafe");
      const ships = [spawn("interceptor", { x: 600, y: 0 })];
      const phases: string[] = [];
      let crossed = false;
      let closest = Infinity;
      let farthestAfterPass = 0;
      run(ships, 60 * 12, {
        each: () => {
          const ship = ships[0]!;
          if (phases.at(-1) !== ship.tactic.phase) {
            phases.push(ship.tactic.phase);
          }
          crossed ||= ship.position.x < 0;
          closest = Math.min(closest, range(ship));
          if (phases.includes("pass")) {
            farthestAfterPass = Math.max(farthestAfterPass, range(ship));
          }
        },
        fleet,
      });
      // Past closest approach the pass loops on, then the next approach begins.
      expect(phases.slice(0, 5)).toEqual(["attack", "pass", "loop", "attack", "pass"]);
      // It crosses near its minimum, no closer, and loops out toward its maximum, capped by the
      // view's edge, turning back early enough that its momentum carries it little beyond.
      expect(closest).toBeGreaterThanOrEqual(held.min);
      expect(closest).toBeLessThan(held.min * ENEMY_STRAFE.floorMargin * 1.2);
      expect(crossed).toBe(true);
      expect(farthestAfterPass).toBeGreaterThan((held.min + held.max) / 2);
      expect(farthestAfterPass).toBeLessThan(held.max);
    },
  );
});

describe("swarm", () => {
  it("closes in erratically while peers separate", () => {
    const ships = [
      { x: 500, y: 0 },
      { x: 505, y: 4 },
      { x: 503, y: -5 },
      { x: 498, y: 6 },
    ].map((point, index) => ({
      ...spawn("swarm", point),
      id: `swarm:${index}`,
      phase: index,
    }));
    const spread = () =>
      Math.min(
        ...ships.flatMap((ship, index) =>
          ships
            .slice(index + 1)
            .map((other) =>
              Math.hypot(ship.position.x - other.position.x, ship.position.y - other.position.y),
            ),
        ),
      );
    expect(spread()).toBeLessThan(10);
    run(ships, 120);
    expect(spread()).toBeGreaterThan(25);
    for (const ship of ships) {
      expect(range(ship)).toBeLessThan(400);
    }
  });
});

describe("flee", () => {
  it("runs from Ada and holds fire once pack losses break morale", () => {
    const ships = [{ ...spawn("swarm", { x: 200, y: 0 }), packId: "pack" }];
    const lossContext = (peers: readonly EnemyState[]) => ({
      ...context(peers),
      initialPackSizes: { pack: 5 },
    });
    const { shots } = run(ships, 60, { context: lossContext });
    expect(ships[0]!.fleeing).toBe(true);
    expect(range(ships[0]!)).toBeGreaterThan(300);
    expect(shots[0]).toBe(0);
    run(ships, 60, { context: lossContext });
    expect(ships[0]!.fleeing).toBe(false);
    expect(ships[0]!.engaged).toBe(true);
  });
});

describe("retaliate", () => {
  it("ignores Ada until hit, then attacks from its preferred range", () => {
    const ships = [spawn("retaliator", { x: 200, y: 0 }, true)];
    const idle = run(ships, 180);
    expect(ships[0]!.engaged).toBe(false);
    expect(Math.hypot(ships[0]!.velocity.x, ships[0]!.velocity.y)).toBeGreaterThan(0);
    expect(Math.hypot(ships[0]!.velocity.x, ships[0]!.velocity.y)).toBeLessThanOrEqual(
      enemyCatalog.retaliator.physics.maxSpeed * enemyCatalog.retaliator.navigation!.patrolShare,
    );
    expect(idle.shots[0]).toBe(0);
    ships[0] = damageEnemy(enemyCatalog.retaliator, { amount: 1, hardpointId: null }, ships[0]!);
    const attack = run(ships, 180);
    expect(attack.shots[0]).toBeGreaterThan(0);
    const held = enemyCatalog.retaliator.preferredRange;
    expect(range(ships[0]!)).toBeGreaterThan(held.min - 50);
    expect(range(ships[0]!)).toBeLessThan(held.max + 50);
  });
});

describe("escort", () => {
  // The context's route position 1 flies the Hammer capital.
  const hull = SPACING_RADII.capital;
  const station = hull + escortTuning.stationGap;
  function battle(): EnemyState[] {
    const capital = damageEnemy(
      enemyCatalog.capital,
      { amount: 4, hardpointId: "engine-left" },
      { ...spawn("capital", { x: 0, y: 0 }), id: "capital" },
    );
    const escort = {
      ...createEnemy(
        enemyCatalog.fighter,
        { archetype: "fighter", escortOf: "capital", id: "escort", packId: null, phase: 0 },
        { x: station, y: 0 },
      ),
      engaged: true,
    };
    return [capital, escort];
  }

  it.each(FLEETS)(
    "circles its station ring around the capital at engine level %i while Ada stays clear of it",
    (_, fleet) => {
      const ships = battle();
      const far = { x: station + 590, y: 0 };
      expect(far.x).toBeGreaterThan(escortTuning.interceptRadius + hull);
      run(ships, 180, { context: (peers) => context(peers, far), fleet });
      const [capital, escort] = ships as [EnemyState, EnemyState];
      expect(escort.engaged).toBe(true);
      // The ring turns (gameplay/ships.md "Keep moving") around the sieging capital, so the escort
      // keeps its radius from the capital, not its point.
      expect(
        Math.abs(
          Math.hypot(
            escort.position.x - capital.position.x,
            escort.position.y - capital.position.y,
          ) - station,
        ),
      ).toBeLessThan(20);
      expect(Math.hypot(escort.position.x - station, escort.position.y)).toBeGreaterThan(15);
    },
  );

  it("intercepts Ada when she comes close to its capital, holding its range from her", () => {
    const ships = battle();
    const near = { x: 600, y: 0 };
    expect(near.x).toBeLessThanOrEqual(escortTuning.interceptRadius + hull);
    run(ships, 180, { context: (peers) => context(peers, near) });
    // It leaves its ring toward Ada, then strafes inside its range from her.
    expect(Math.hypot(ships[1]!.position.x, ships[1]!.position.y)).toBeGreaterThan(station + 100);
    expect(ships[1]!.position.x).toBeGreaterThan(station + 100);
    expect(range(ships[1]!, near)).toBeGreaterThan(enemyCatalog.fighter.preferredRange.min - 60);
  });

  it.each([
    ["without a loaded capital", false],
    ["when its capital is disabled", true],
  ] as const)("falls back to hitAndRun %s", (_, disabled) => {
    const [capital, escort] = battle();
    const ships = disabled ? [{ ...capital!, disabled: true }, escort!] : [escort!];
    const index = ships.length - 1;
    const before = range(ships[index]!, { x: 500, y: 0 });
    let retreated = false;
    for (let step = 0; step < 600 && !retreated; step++) {
      run(ships, 1, { context: (peers) => context(peers, { x: 500, y: 0 }) });
      retreated = ships[index]!.tactic.phase === "retreat";
    }
    // It closes on Ada, fires its volleys, then pulls away as hitAndRun does.
    expect(retreated).toBe(true);
    expect(range(ships[index]!, { x: 500, y: 0 })).toBeLessThan(before - 50);
  });
});

describe("siege", () => {
  it("advances slowly on Ada while its turrets fire", () => {
    const behaviour = enemyCatalog.frigate.behaviour;
    expect(behaviour.kind).toBe("siege");
    if (behaviour.kind !== "siege") {
      return;
    }
    const maxSpeed = enemyCatalog.frigate.physics.maxSpeed;
    const ships = [spawn("frigate", { x: 380, y: 0 })];
    let fastest = 0;
    const { shots } = run(ships, 180, {
      each: () => {
        fastest = Math.max(fastest, Math.hypot(ships[0]!.velocity.x, ships[0]!.velocity.y));
      },
    });
    expect(fastest).toBeGreaterThan(0);
    expect(fastest).toBeLessThanOrEqual(maxSpeed * behaviour.speedFraction + 1e-9);
    expect(range(ships[0]!)).toBeLessThan(430);
    expect(shots[0]).toBeGreaterThan(0);
  });

  it.each([
    ["frigate", ...FLEETS[0]],
    ["capital", ...FLEETS[1]],
  ] as const)(
    "circles a %s around Ada inside its preferred range at engine level %i, its centre in view",
    (archetype, _, fleet) => {
      const held = enemyCatalog[archetype].preferredRange;
      const ships = [spawn(archetype, { x: 600, y: 0 })];
      const seen: number[] = [];
      let frame = 0;
      let travelled = 0;
      run(ships, 60 * 40, {
        each: () => {
          if (++frame > 60 * 25) {
            seen.push(range(ships[0]!));
            travelled += Math.hypot(ships[0]!.velocity.x, ships[0]!.velocity.y) * dt;
            const screen = toScreen(ships[0]!.position);
            expect(Math.abs(screen.x)).toBeLessThanOrEqual(view.right + 5);
            expect(Math.abs(screen.y)).toBeLessThanOrEqual(view.bottom + 5);
          }
        },
        fleet,
      });
      expect(Math.min(...seen)).toBeGreaterThan(held.min);
      expect(Math.max(...seen)).toBeLessThan(held.max);
      // It circles rather than holding still.
      expect(travelled).toBeGreaterThan(200);
    },
  );
});

describe("manoeuvres", () => {
  it.each(["frigate", "capital"] as const)(
    "changes a %s's manoeuvre every 3 to 6 seconds and never repeats one or closes past its minimum",
    (archetype) => {
      const held = enemyCatalog[archetype].preferredRange;
      const ships = [spawn(archetype, { x: 300, y: 0 })];
      const flown: ManoeuvreState[] = [];
      const reach = new Map<string, number>();
      let nearest = Infinity;
      run(ships, 60 * 120, {
        each: () => {
          const manoeuvre = ships[0]!.manoeuvre!;
          if (flown.at(-1)?.draws !== manoeuvre.draws) {
            flown.push(manoeuvre);
          }
          nearest = Math.min(nearest, range(ships[0]!));
          if (ships[0]!.age > manoeuvre.until - dt) {
            reach.set(manoeuvre.kind, range(ships[0]!));
          }
        },
      });
      expect(new Set(flown.map(({ kind }) => kind))).toEqual(new Set(HEAVY_MANOEUVRES));
      flown.slice(1).forEach((next, index) => {
        expect(next.kind).not.toBe(flown[index]!.kind);
        const seconds = next.at - flown[index]!.at;
        expect(seconds).toBeGreaterThanOrEqual(3 - dt);
        expect(seconds).toBeLessThanOrEqual(6 + 2 * dt);
      });
      expect(nearest).toBeGreaterThan(held.min - 10);
      expect(reach.get("backOff")!).toBeGreaterThan(reach.get("face")!);
    },
  );

  it.each(["frigate", "capital"] as const)("turns a %s's nose to Ada in its Face", (archetype) => {
    const ships = [spawn(archetype, { x: 200, y: 0 })];
    let faced = 0;
    run(ships, 60 * 60, {
      each: () => {
        const { age, facing, manoeuvre, position } = ships[0]!;
        if (manoeuvre!.kind === "face" && age > manoeuvre!.until - dt) {
          const ahead = -(facing.x * position.x + facing.y * position.y);
          expect(ahead / Math.hypot(position.x, position.y)).toBeGreaterThan(0.95);
          faced++;
        }
      },
    });
    expect(faced).toBeGreaterThan(1);
  });

  it("finds the Outrigger Carrier the only heavy that has to close for its front guns", () => {
    const closing = GALAXY_NUMBERS.flatMap((galaxy) =>
      [
        ["frigate", "frigate"] as const,
        ["capital", "capital"] as const,
        ["capital", PHANTOM_FLAGSHIP_ID] as const,
        ...[
          SUNFLOWER_CAPITAL_BOSS,
          WHIRLPOOL_CAPITAL_BOSS,
          NEEDLE_CADENCE,
          ANDROMEDA_REDACT,
          CARTWHEEL_CLAIM,
        ].map(({ id }) => ["capital", id] as const),
      ]
        .filter(([archetype, id]) =>
          closesForFrontGuns(enemyActorDefinition(galaxy, archetype, id, 1)),
        )
        .map(([, id]) => `${galaxy}:${id}`),
    );
    expect(closing).toEqual([`2:${CARTWHEEL_CLAIM.id}`]);
  });

  it("turns the Outrigger Carrier's front guns to Ada, within reach, between its other manoeuvres", () => {
    const definition = enemyActorDefinition(2, "capital", CARTWHEEL_CLAIM.id, 1);
    const reach = WEAPON_REACH.enemy.scattershot;
    const flown: string[] = [];
    let nearest = Infinity;
    let bearing = 0;
    let faced = 0;
    const ships = [
      {
        ...createEnemy(
          definition,
          { archetype: "capital", id: CARTWHEEL_CLAIM.id, packId: null, phase: 0.7 },
          { x: 300, y: 0 },
        ),
        engaged: true,
      },
    ];
    let draws = 0;
    run(ships, 60 * 120, {
      each: () => {
        const ship = ships[0]!;
        const { age, facing, manoeuvre, move, position } = ship;
        const distance = range(ship);
        nearest = Math.min(nearest, distance);
        if (manoeuvre!.draws !== draws) {
          ({ draws } = manoeuvre!);
          flown.push(manoeuvre!.kind);
        }
        const moving = move !== undefined && move.phase !== "wait";
        if (manoeuvre!.kind === "face" && !moving && age - manoeuvre!.at > 2.5) {
          faced++;
          const ahead = -(facing.x * position.x + facing.y * position.y) / distance;
          bearing += ahead > 0.95 && distance < reach ? 1 : 0;
        }
      },
      fleet: { definition: () => definition, routePosition: ROUTE_POSITION[2] },
    });
    // It opens with its Face, then flies it after each other manoeuvre.
    expect(flown.length).toBeGreaterThan(15);
    flown.forEach((kind, index) => {
      expect(kind === "face").toBe(index % 2 === 0);
    });
    expect(faced).toBeGreaterThan(0);
    expect(bearing / faced).toBeGreaterThan(0.6);
    expect(nearest).toBeGreaterThan(definition.preferredRange!.min - 10);
  });

  it("cuts across ahead of Ada, no nearer than its minimum", () => {
    const ships = [
      {
        ...spawn("frigate", { x: 0, y: 200 }),
        manoeuvre: { at: 0, draws: 1, kind: "cutAcross" as const, until: 9 },
      },
    ];
    let time = 0;
    const player = () => ({ x: 40 * time, y: 0 });
    run(ships, 60 * 5, {
      context: (peers) => ({ ...context(peers, player()), playerVelocity: { x: 40, y: 0 } }),
      each: () => {
        time += dt;
        expect(range(ships[0]!, player())).toBeGreaterThan(
          enemyCatalog.frigate.preferredRange.min - 10,
        );
      },
    });
    expect(ships[0]!.position.x).toBeGreaterThan(player().x + 50);
  });

  it("reverses its circling side", () => {
    const ships = [spawn("frigate", { x: 200, y: 0 })];
    run(ships, 1);
    const side = circlingSide(ships[0]!);
    do {
      const { age, manoeuvre } = ships[0]!;
      ships[0] = { ...ships[0]!, manoeuvre: { ...manoeuvre!, until: age } };
      run(ships, 1);
    } while (ships[0]!.manoeuvre!.kind !== "reverse" && ships[0]!.manoeuvre!.draws < 40);
    expect(ships[0]!.manoeuvre!.kind).toBe("reverse");
    expect(circlingSide(ships[0]!)).toBe(-side);
  });

  it("sends a chasing fighter on one attack run between holds", () => {
    const fleet: Fleet = {
      definition: () => ({ ...enemyCatalog.fighter, behaviour: { kind: "chase" } }),
      routePosition: 2,
    };
    const ships = [spawn("fighter", { x: 220, y: 0 })];
    const flown: string[] = [];
    let retreats = 0;
    let retreating = false;
    run(ships, 60 * 60, {
      each: () => {
        const ship = ships[0]!;
        const kind = ship.manoeuvre?.kind;
        if (kind && flown.at(-1) !== kind) {
          flown.push(kind);
        }
        if (ship.tactic.phase === "retreat" && !retreating) {
          expect(kind).toBe("attackRun");
          retreats++;
        }
        retreating = ship.tactic.phase === "retreat";
      },
      fleet,
    });
    expect(flown[0]).toBe("hold");
    expect(retreats).toBeGreaterThan(2);
    expect(flown.filter((kind) => kind === "attackRun").length - retreats).toBeLessThanOrEqual(1);
  });
});

describe("retaliator press", () => {
  const provoked = (id: string, position: { x: number; y: number }) =>
    damageEnemy(
      enemyCatalog.retaliator,
      { amount: 1, hardpointId: null },
      { ...spawn("retaliator", position, true), id },
    );
  /** The farthest from her that it begins to stand. */
  const near = ENEMY_PRESS.stopDistance + ENEMY_PRESS.arrival;

  it.each(FLEETS)(
    "comes straight at Ada, stops clear of her, backs off slowly and comes again at engine level %i",
    (_, fleet) => {
      const top = fleet.definition("retaliator").physics.maxSpeed;
      const ships = [provoked("press", { x: 240, y: 0 })];
      const stages: string[] = [];
      const stood: number[] = [];
      const backed: number[] = [];
      run(ships, 60 * 20, {
        each: () => {
          const { manoeuvre, position, velocity } = ships[0]!;
          if (stages.at(-1) !== manoeuvre!.kind) {
            stages.push(manoeuvre!.kind);
          }
          // It keeps to its line to her instead of circling.
          expect(Math.abs(Math.atan2(position.y, position.x))).toBeLessThan(Math.PI / 36);
          expect(position.x).toBeGreaterThan(enemyCatalog.retaliator.preferredRange.min);
          expect(velocity.x).toBeLessThanOrEqual(ENEMY_PRESS.backOffShare * top + 1e-6);
          if (manoeuvre!.kind === "stand") {
            expect(position.x).toBeLessThanOrEqual(near);
            stood.push(Math.abs(velocity.x));
          } else if (manoeuvre!.kind === "withdraw") {
            backed.push(position.x);
          }
        },
        fleet,
      });
      expect(stages.slice(0, 5)).toEqual(["approach", "stand", "withdraw", "approach", "stand"]);
      expect(Math.min(...stood)).toBeLessThan(0.1 * top);
      expect(Math.max(...backed)).toBeGreaterThan(near + 30);
    },
  );

  it("fires in bursts at an Ada who keeps out of its reach to stand, and never while it backs off", () => {
    const ships = [provoked("kited", { x: 320, y: 0 })];
    const shots = { approach: 0, stand: 0, withdraw: 0 };
    let bursts = 0;
    let last: string | undefined;
    for (let frame = 0; frame < 60 * 20; frame++) {
      const player = { x: ships[0]!.position.x - 320, y: 0 };
      const { shots: fired } = run(ships, 1, { context: (peers) => context(peers, player) });
      const kind = ships[0]!.manoeuvre!.kind as keyof typeof shots;
      shots[kind] += fired[0]!;
      bursts += kind === "approach" && last !== kind ? 1 : 0;
      last = kind;
    }
    expect(shots.approach).toBeGreaterThan(0);
    expect(shots).toMatchObject({ stand: 0, withdraw: 0 });
    expect(bursts).toBeGreaterThan(2);
  });

  it("keeps two in a group out of step", () => {
    const ships = [provoked("pair:a", { x: 240, y: 0 }), provoked("pair:b", { x: 0, y: 240 })];
    let apart = 0;
    const frames = 60 * 60;
    run(ships, frames, {
      each: () => {
        apart += ships[0]!.manoeuvre!.kind === ships[1]!.manoeuvre!.kind ? 0 : 1;
      },
    });
    expect(apart / frames).toBeGreaterThan(0.15);
  });

  it("flies on the same after a save in each stage", () => {
    const ships = [provoked("saved", { x: 240, y: 0 })];
    for (const stage of RETALIATOR_MANOEUVRES) {
      while (ships[0]!.manoeuvre?.kind !== stage) {
        run(ships, 1);
      }
      run(ships, 10);
      const continued = [JSON.parse(JSON.stringify(ships[0])) as EnemyState];
      const flown = [ships[0]!];
      run(continued, 60 * 6);
      run(flown, 60 * 6);
      expect(continued).toEqual(flown);
    }
  });
});

describe("stationary", () => {
  it.each([
    ["platform", 2],
    ["hostileStation", 5],
  ] as const)(
    "keeps a %s still while its turrets fire within each weapon's reach",
    (archetype, galaxy) => {
      const definition = enemyDefinition(galaxy, archetype);
      expect(definition.behaviour).toEqual({ kind: "stationary" });
      expect(definition.preferredRange).toBeUndefined();
      const reaches = definition.hardpoints.flatMap((part) =>
        part.kind === "weapon" ? [part.fire.weapon] : [],
      );
      let ship: EnemyState = {
        ...createEnemy(
          definition,
          { archetype, id: archetype, packId: null, phase: 0 },
          { x: 0, y: 0 },
        ),
        engaged: true,
      };
      const fired = new Set<string>();
      for (const distance of [150, 400, 600]) {
        const player = { x: distance, y: 0 };
        for (let frame = 0; frame < 60 * 8; frame++) {
          const intent = stepEnemy(definition, { ...context([ship], player), peers: [ship] }, ship);
          expect(intent.velocity).toEqual({ x: 0, y: 0 });
          for (const shot of intent.fire) {
            fired.add(`${distance}:${shot.weapon}`);
          }
          ship = intent.state;
        }
      }
      expect(ship.position).toEqual({ x: 0, y: 0 });
      for (const weapon of new Set(reaches)) {
        const reach = WEAPON_REACH.enemy[weapon as keyof typeof WEAPON_REACH.enemy];
        expect(fired.has(`150:${weapon}`), weapon).toBe(true);
        expect(fired.has(`600:${weapon}`), weapon).toBe(false);
        // At 400 only the weapons that reach it fire; a Ring burst's reach is from the hull's edge.
        if (weapon !== "ringBurst") {
          expect(fired.has(`400:${weapon}`), weapon).toBe(reach >= 400);
        }
      }
    },
  );
});

describe("preferred range", () => {
  /** An attacking ship at `point`; a retaliator attacks once hit. */
  const attacker = (archetype: EnemyArchetype, point: { x: number; y: number }, phase = 0.7) => {
    const ship = { ...spawn(archetype, point), phase };
    return archetype === "retaliator"
      ? damageEnemy(enemyCatalog.retaliator, { amount: 1, hardpointId: null }, ship)
      : ship;
  };
  /** Ranges from Ada each frame after the first `settle` seconds. */
  const ranges = (
    ship: EnemyState,
    seconds: number,
    settle: number,
    fleet = catalogFleet,
  ): number[] => {
    const ships = [ship];
    const seen: number[] = [];
    let frame = 0;
    run(ships, Math.round(seconds / dt), {
      each: () => {
        if (++frame > settle / dt) {
          seen.push(range(ships[0]!));
        }
      },
      fleet,
    });
    return seen;
  };

  it("gives Gameplay's ranges to every mobile archetype and none to the stationary platform", () => {
    expect(
      Object.fromEntries(
        Object.entries(enemyCatalog).map(([archetype, ship]) => [
          archetype,
          ship.preferredRange ?? null,
        ]),
      ),
    ).toEqual({
      capital: { max: 350, min: 100 },
      fighter: { max: 250, min: 100 },
      frigate: { max: 350, min: 100 },
      interceptor: { max: 300, min: 80 },
      platform: null,
      retaliator: { max: 300, min: 100 },
      swarm: { max: 150, min: 80 },
    });
    expect(enemyCatalog.platform.behaviour).toEqual({ kind: "stationary" });
  });

  it("caps the maximum at the visible game area's edge toward the ship, never below the minimum", () => {
    const across = fromScreen({ x: 1, y: 0 });
    const down = fromScreen({ x: 0, y: 1 });
    // Half the view, 360 across and 180 down, is 180 times root 2 along either screen axis.
    expect(viewEdgeDistance(view, across)).toBeCloseTo(180 * Math.SQRT2, 9);
    expect(viewEdgeDistance(view, down)).toBeCloseTo(180 * Math.SQRT2, 9);
    expect(viewEdgeDistance(view, { x: 1, y: 0 })).toBeCloseTo(360, 9);
    expect(heldRange(view, across, PREFERRED_RANGES.capital).max).toBeCloseTo(180 * Math.SQRT2, 9);
    expect(heldRange(view, { x: -1, y: 0 }, PREFERRED_RANGES.capital)).toEqual(
      PREFERRED_RANGES.capital,
    );
    expect(heldRange(view, down, PREFERRED_RANGES.fighter)).toEqual(PREFERRED_RANGES.fighter);
    const small = { bottom: 20, left: 40, right: 40, top: 20 };
    expect(heldRange(small, across, PREFERRED_RANGES.capital)).toEqual({ max: 100, min: 100 });
    // Every minimum lies within the smallest on-screen distance and every reach of Ada's.
    for (const held of Object.values(PREFERRED_RANGES)) {
      expect(held.min).toBeLessThan(180 * Math.SQRT2);
      expect(held.min).toBeLessThan(Math.min(...Object.values(WEAPON_REACH.ada)));
    }
  });

  it("caps the maximum inside the safe game area with the phone insets", () => {
    // The notched phone at 874x402: 62 CSS px left and right and 21 below, at s = 402 / 360.
    const bottom = 180 - (21 * 360) / 402;
    const safe = viewExtent(
      { viewportHeight: NOTCH.view.height, viewportWidth: NOTCH.view.width },
      safeGameArea(SAFE_AREA, NOTCH.insets, NOTCH.view),
    );
    expect(safe.top).toBe(180);
    expect(safe.bottom).toBeCloseTo(bottom, 9);
    expect(safe.left).toBeLessThan(360);
    expect(safe.right).toBeLessThan(360);
    // Without a safe area, the whole game area.
    expect(viewExtent({ viewportHeight: 360, viewportWidth: 720 })).toEqual(view);
    // A ship below Ada along the screen's vertical holds within the inset bottom edge, and one
    // above her within the full top edge.
    const below = fromScreen({ x: 0, y: Math.SQRT1_2 });
    const towardAda = (from: { x: number; y: number }) => ({ x: -from.x, y: -from.y });
    expect(heldRange(safe, towardAda(below), PREFERRED_RANGES.fighter).max).toBeCloseTo(
      bottom * Math.SQRT2,
      9,
    );
    expect(
      heldRange(safe, below, PREFERRED_RANGES.fighter).max,
      "a ship above Ada keeps its full 250",
    ).toBe(250);
    // Along the screen's horizontal each side caps at its own inset edge.
    const right = fromScreen({ x: Math.SQRT1_2, y: 0 });
    expect(heldRange(safe, towardAda(right), PREFERRED_RANGES.capital).max).toBeCloseTo(
      safe.right / Math.SQRT2,
      9,
    );
    expect(heldRange(safe, right, PREFERRED_RANGES.capital).max).toBeCloseTo(
      safe.left / Math.SQRT2,
      9,
    );
  });

  it.each([
    ["swarm", ...FLEETS[0]],
    ["swarm", ...FLEETS[1]],
  ] as const)(
    "holds %s inside its range once it has closed in at engine level %i, strafing rather than stopping",
    (archetype, _, fleet) => {
      const held = PREFERRED_RANGES[archetype];
      for (const point of [
        { x: 500, y: 0 },
        { x: -300, y: 300 },
      ]) {
        const seen = ranges(attacker(archetype, point), 14, 6, fleet);
        expect(Math.min(...seen)).toBeGreaterThan(held.min - 50);
        expect(Math.max(...seen)).toBeLessThan(held.max + 50);
      }
      // Holding the range still moves it around Ada.
      const ships = [attacker(archetype, { x: 500, y: 0 })];
      run(ships, 60 * 6, { fleet });
      expect(Math.hypot(ships[0]!.velocity.x, ships[0]!.velocity.y)).toBeGreaterThan(
        fleet.definition(archetype).physics.maxSpeed * 0.5,
      );
    },
  );

  it.each(FLEETS)(
    "keeps a retaliator's centre in view where the view's edge caps its range at engine level %i",
    (_, fleet) => {
      // Off screen below Ada, where the edge is 180 root 2 away, under its 300 maximum.
      const down = fromScreen({ x: 0, y: Math.SQRT1_2 });
      const ship = attacker("retaliator", { x: down.x * 700, y: down.y * 700 });
      const ships = [ship];
      let frame = 0;
      let worst = 0;
      run(ships, 60 * 16, {
        each: () => {
          if (++frame > 60 * 8) {
            const screen = toScreen(ships[0]!.position);
            worst = Math.max(worst, Math.abs(screen.x) / 360, Math.abs(screen.y) / 180);
          }
        },
        fleet,
      });
      expect(worst).toBeLessThanOrEqual(1);
    },
  );

  it.each(["swarm", "fighter"] as const)(
    "backs %s off when Ada is inside its minimum",
    (archetype) => {
      const held = PREFERRED_RANGES[archetype];
      const ships = [attacker(archetype, { x: 20, y: 10 })];
      run(ships, 60 * 3);
      expect(range(ships[0]!)).toBeGreaterThan(held.min - 30);
    },
  );

  it.each(
    FLEETS.flatMap(([level, fleet]) =>
      (["swarm", "fighter", "retaliator"] as const).map(
        (archetype) => [archetype, level, fleet] as const,
      ),
    ),
  )("never presses %s in to ram a waiting Ada at engine level %i", (archetype, _, fleet) => {
    for (const [point, phase] of [
      [{ x: 500, y: 0 }, 0.7],
      [{ x: -300, y: 300 }, 4],
      [{ x: 0, y: -600 }, 2.5],
    ] as const) {
      expect(Math.min(...ranges(attacker(archetype, point, phase), 14, 0, fleet))).toBeGreaterThan(
        PREFERRED_RANGES[archetype].min * 0.6,
      );
    }
  });

  it.each(FLEETS)(
    "keeps the interceptor's passes no closer than its minimum from every side at engine level %i",
    (_, fleet) => {
      const held = PREFERRED_RANGES.interceptor;
      for (let index = 0; index < 8; index++) {
        const angle = (index * Math.PI) / 4;
        const point = { x: Math.cos(angle) * 600, y: Math.sin(angle) * 600 };
        const closest = Math.min(...ranges(attacker("interceptor", point, index), 20, 0, fleet));
        expect(closest).toBeGreaterThanOrEqual(held.min);
      }
    },
  );
});

describe("galaxy difficulty", () => {
  it("gives every route position Gameplay's hull and hardpoint HP and retreat time", () => {
    const archetypes = [
      "swarm",
      "fighter",
      "interceptor",
      "retaliator",
      "frigate",
      "capital",
      "platform",
    ] as const;
    // Galaxies in route order: Sunflower, Whirlpool, Needle, Andromeda, Cartwheel, Phantom.
    const rows = ([1, 3, 4, 5, 2, 6] as const).map((galaxy) => [
      ...archetypes.map((archetype) => enemyDefinition(galaxy, archetype).hp),
      enemyDefinition(galaxy, "capital").hardpoints[0]!.hp,
      enemyDefinition(galaxy, "frigate").hardpoints.at(-1)!.hp,
    ]);
    expect(rows).toEqual([
      [2, 4, 4, 20, 60, 90, 75, 10, 10],
      [2, 4, 4, 20, 65, 95, 80, 10, 10],
      [3, 6, 6, 25, 70, 100, 85, 12, 12],
      [3, 6, 6, 25, 75, 105, 90, 12, 12],
      [4, 8, 8, 30, 80, 110, 95, 14, 14],
      [4, 8, 8, 30, 85, 115, 100, 14, 14],
    ]);
    const retreat = (galaxy: GalaxyNumber) => {
      const behaviour = enemyDefinition(galaxy, "fighter").behaviour;
      return behaviour.kind === "hitAndRun"
        ? enemyDefinition(galaxy, "fighter").retreats.hitAndRun.seconds
        : null;
    };
    // Sunflower and Cartwheel fighters hit and run; Phantom home guards chase.
    expect([1, 2, 6].map((galaxy) => retreat(galaxy as GalaxyNumber))).toEqual([1.6, 1.6, null]);
    expect(DIFFICULTY_SCALE).toBe(1);
    expect(enemyDefinition(2, "fighter").behaviour.kind).toBe("hitAndRun");
    expect(enemyDefinition(2, "interceptor").behaviour.kind).toBe("strafe");
    expect(enemyDefinition(6, "fighter").behaviour.kind).toBe("chase");
    expect(enemyDefinition(6, "interceptor").behaviour.kind).toBe("strafe");
    expect(enemyDefinition(3, "fighter").behaviour.kind).toBe("chase");
    expect(enemyDefinition(3, "interceptor").behaviour.kind).toBe("strafe");
    expect(enemyDefinition(1, "interceptor").behaviour.kind).toBe("strafe");
  });

  it("uses the approved additive route encounter curve without changing combat difficulty", () => {
    const rates = [1.725, 1.8975, 2.07, 2.2425, 2.415, 2.5875];
    for (const [index, galaxy] of ([1, 3, 4, 5, 2, 6] as const).entries()) {
      const rate = rates[index]!;
      expect(encounterRate(galaxy)).toBe(rate);
      expect(rate / rates[0]!).toBeCloseTo(1 + index * 0.1, 12);
      expect(encounterQuiet(galaxy).distance).toBeCloseTo(1800 / rate, 9);
      expect(encounterQuiet(galaxy).seconds).toBeCloseTo(12 / rate, 9);
      const spacing = encounterLatticeSpacing(galaxy);
      expect(spacing).toBeCloseTo(4 / Math.sqrt(rate), 9);
      expect(spacing * CONTENT.tuning.chunkSize).toBeGreaterThanOrEqual(
        encounterQuiet(galaxy).distance,
      );
    }
  });
});

describe("engine thrust", () => {
  /** Commands full thrust independently of patrol and investigation speed. */
  function cruise(state: EnemyState): number {
    // Summoned toward its cue point, the far Ada beyond its perception.
    const ships = [
      {
        ...state,
        engaged: false,
        home: { x: 100000, y: 0 },
        lastSeen: { x: 100000, y: 0 },
        returning: true,
      },
    ];
    run(ships, 60 * 20, {
      context: (peers) => ({
        ...context(peers),
        player: { x: 100000, y: 0 },
        summoned: true,
        visibility: "unknown",
      }),
    });
    return Math.hypot(ships[0]!.velocity.x, ships[0]!.velocity.y);
  }
  const capital = () => spawn("capital", { x: 0, y: 0 }, true);
  const legacyEngineDamage = (ids: readonly string[], state: EnemyState): EnemyState => ({
    ...state,
    hardpoints: state.hardpoints.map((part) => (ids.includes(part.id) ? { ...part, hp: 0 } : part)),
  });

  it.each([[[]], [["engine-left"]], [["engine-left", "engine-right"]]] as const)(
    "keeps capital top speed with legacy engine damage %j",
    (ids) => {
      const state = legacyEngineDamage(ids, capital());
      expect(enemyEffects(enemyCatalog.capital, state)).toMatchObject({
        defeated: false,
        movementStopped: false,
        thrust: 1,
      });
      expect(cruise(state)).toBeCloseTo(enemyCatalog.capital.physics.maxSpeed, 0);
    },
  );

  it("keeps a frigate moving and firing with its legacy engine HP at zero", () => {
    const original = {
      ...spawn("frigate", { x: 300, y: 0 }),
      velocity: { x: -20, y: 0 },
    };
    const state = legacyEngineDamage(["engine"], original);
    const result = stepEnemy(enemyCatalog.frigate, context([state]), state);
    const healthy = stepEnemy(enemyCatalog.frigate, context([original]), original);
    expect(result.velocity).toEqual(healthy.velocity);
    expect(result.fire).toEqual(healthy.fire);
    expect(result.fire.length).toBeGreaterThan(0);
  });

  it("destroys a heavy at 0 hull, whatever its parts", () => {
    const definition = enemyCatalog.capital;
    const engines = legacyEngineDamage(["engine-left", "engine-right"], capital());
    expect(engines.hp).toBe(definition.hp);
    expect(enemyEffects(definition, engines)).toMatchObject({ defeated: false, disabled: false });
    const broken = damageEnemy(definition, { amount: definition.hp, hardpointId: null }, engines);
    expect(enemyEffects(definition, broken).defeated).toBe(true);
    expect(broken.hardpoints).toEqual(engines.hardpoints);
  });
});

describe("independent weapon aim", () => {
  const between = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.abs(Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y));
  const target = { x: 0, y: 3000 };
  const unseen = (peers: readonly EnemyState[]) => ({
    ...context(peers),
    visibility: "unknown" as const,
  });

  it.each(["frigate", "capital"] as const)(
    "turns each %s turret toward its own target line with aimTurnSeconds, whatever the hull faces",
    (archetype) => {
      const definition = allRound(enemyCatalog[archetype]);
      const base = spawn(archetype, { x: 0, y: 0 }, true);
      for (const facing of [
        { x: 0, y: -1 },
        { x: 1, y: 0 },
      ]) {
        const state = {
          ...base,
          facing,
          hardpoints: base.hardpoints.map((part) => ({ ...part, aim: { x: 1, y: 0 } })),
          lastSeen: target,
        };
        const next = stepEnemy(definition, unseen([state]), state).state;
        const decay = Math.exp(-dt / definition.physics.aimTurnSeconds);
        // Every turret, not the fixed front Lasers.
        for (const part of definition.hardpoints.flatMap((entry) =>
          entry.kind === "weapon" && !entry.fixed ? [entry] : [],
        )) {
          const offset = hardpointOffset(definition, 20, facing, part);
          const cooldown = state.hardpoints.find((entry) => entry.id === part.id)!.cooldown;
          const wanted = rotate(
            { x: target.x - offset.x, y: target.y - offset.y },
            part.fire.projectile === "beam"
              ? 0
              : aimDrift(state.id, state.age) +
                  nextVolleyAim(unseen([state]).aim, definition, part.id, cooldown, state).error,
          );
          const aim = next.hardpoints.find((entry) => entry.id === part.id)!.aim!;
          expect(between(aim, wanted)).toBeCloseTo(between({ x: 1, y: 0 }, wanted) * decay, 9);
        }
      }
    },
  );

  it("points the retaliator's fixed forward launcher along its hull", () => {
    const definition = enemyCatalog.retaliator;
    const base = {
      ...spawn("retaliator", { x: 0, y: 0 }, true),
      aim: { x: 1, y: 0 },
      lastSeen: target,
    };
    for (const facing of [
      { x: 0, y: -1 },
      { x: -1, y: 0 },
    ]) {
      const { state } = stepEnemy(definition, unseen([base]), { ...base, facing });
      expect(state.aim).toEqual(state.facing);
    }
  });
});
