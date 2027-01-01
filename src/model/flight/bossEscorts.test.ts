import { describe, expect, it } from "vitest";

import {
  BOSS_ESCORT_INTERCEPTORS,
  BOSS_ESCORT_KINDS,
  BOSS_ESCORTS,
  BOSS_WAVE_GRACE_SECONDS,
} from "../../data/bossEscorts.ts";
import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../../data/capitalBosses.ts";
import { CONTENT } from "../../data/content.ts";
import { encounterTable } from "../../data/enemyCatalog.ts";
import { ENEMY_RECOVERY_DELAY } from "../../data/enemyNavigation.ts";
import { spacingRadius } from "../../data/enemySpacing.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import { SPAWNER_POLICIES } from "../../data/spawnerCatalog.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";
import { gameplayDoc, markdownSection, markdownTables } from "../../testing/markdownTable.ts";
import { placementRadius } from "../asteroids.ts";
import { bossPursuit } from "../bossPursuit.ts";
import { outlinesContact } from "../convex.ts";
import { enemyPhysicalBody } from "../enemyBody.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { requiredFrigateEscortId } from "../frigateEscorts.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import { worldEncounterNeighbours } from "../spawn/encounters/index.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { bossHullContact, enterBoss, launchBossWave, openingEscorts } from "./bossEscorts.ts";
import { createUnpopulatedFlight, stepFlight } from "./index.ts";
import { spawnEnemy } from "./placement.ts";

const GALAXIES: Readonly<Record<string, GalaxyNumber>> = {
  [ANDROMEDA_REDACT.id]: 5,
  [CARTWHEEL_CLAIM.id]: 2,
  [NEEDLE_CADENCE.id]: 4,
  [PHANTOM_FLAGSHIP]: 6,
  [SUNFLOWER_CAPITAL_BOSS.id]: 1,
  [WHIRLPOOL_CAPITAL_BOSS.id]: 3,
};
const BOSSES = [...BOSS_ESCORTS].map(([id, sizes]) => ({ galaxy: GALAXIES[id]!, id, ...sizes }));

const only = (...ids: readonly string[]) => BOSSES.filter(({ id }) => ids.includes(id));
/** A roster without interceptors and one with them. */
const ROSTERS = only(SUNFLOWER_CAPITAL_BOSS.id, PHANTOM_FLAGSHIP);
/** The most waves, of different sizes. */
const WAVES = only(PHANTOM_FLAGSHIP);
/** The largest hull and one whose outline fills hollows. */
const HULLS = only(CARTWHEEL_CLAIM.id, ANDROMEDA_REDACT.id);

/** Ada at the origin of an empty flight, fighting the boss `away` to her right. */
function fight(id: string, away = 250, seed = 977) {
  const flight = createUnpopulatedFlight(CONTENT, GALAXIES[id]!, seed);
  flight.player = { x: 0, y: 0 };
  const boss = spawnEnemy(CONTENT, flight, "capital", id, { x: away, y: 0 });
  boss.persistent = true;
  boss.enemy!.engaged = true;
  flight.objects = [boss];
  return { boss, flight, full: boss.hp };
}

function step(flight: FlightState, dt = 0.001): void {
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
}

function setHull(boss: SpaceObject, hull: number): void {
  boss.hp = boss.enemy!.hp = hull;
}

const escortsOf = (flight: FlightState) =>
  stationPopulationObjects(flight).filter(({ enemy }) => enemy && enemy.escortOf !== null);

const apart = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

describe("a boss's escorts", () => {
  it("carry the values in Gameplay's tables", () => {
    const [bosses, values] = markdownTables(
      markdownSection(gameplayDoc("ships.md"), "### Boss escorts"),
    );
    expect(bosses!.rows.map((row) => row.slice(1))).toEqual(
      BOSSES.map(({ initial, waves }) => [
        String(initial),
        ...[0, 1, 2].map((index) => {
          const wave = waves[index];
          return wave ? `${wave.ships} at ${wave.hull * 100}%` : "None";
        }),
      ]),
    );
    expect(values!.rows.map(([value]) => value)).toEqual([
      String(BOSS_ESCORT_INTERCEPTORS),
      `${BOSS_WAVE_GRACE_SECONDS} seconds`,
    ]);
  });

  it.each(ROSTERS)("open $id's fight with kinds drawn by its roster", ({ galaxy, id, initial }) => {
    const roster = encounterTable(galaxy).map(({ archetype }) => archetype);
    const drawn = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      const { boss, flight } = fight(id, 250, seed);
      const kinds = openingEscorts(CONTENT, flight, boss).map(({ enemy }) => enemy!.archetype);
      expect(kinds).toHaveLength(initial);
      expect(kinds.filter((kind) => kind === "interceptor").length).toBeLessThanOrEqual(
        BOSS_ESCORT_INTERCEPTORS,
      );
      kinds.forEach((kind) => drawn.add(kind));
    }
    expect([...drawn].sort()).toEqual(
      BOSS_ESCORT_KINDS.filter((kind) => roster.includes(kind)).sort(),
    );
  });

  it("shrink an opening group to the ships that fit, and send no replacement", () => {
    const { boss, flight } = fight(CARTWHEEL_CLAIM.id, 3000);
    const [blocked, ...rest] = openingEscorts(CONTENT, flight, boss);
    flight.objects = [
      {
        asteroid: "asteroid-s1",
        hp: 1,
        id: "rock",
        kind: "rock",
        radius: 20,
        x: blocked!.x,
        y: blocked!.y,
      },
    ];
    enterBoss(CONTENT, boss, flight);
    expect(escortsOf(flight).map(({ id }) => id)).toEqual(rest.map(({ id }) => id));
  });

  it.each(WAVES)("leave $id wave by wave, one at a time", ({ id, waves }) => {
    const { boss, flight, full } = fight(id);
    setHull(boss, full * (waves[0]!.hull + 0.01));
    step(flight);
    expect(escortsOf(flight)).toEqual([]);

    // Every threshold is passed at once, so each wave waits for the one before.
    setHull(boss, full * 0.2);
    for (const { ships } of waves) {
      step(flight);
      const wave = escortsOf(flight);
      expect(wave).toHaveLength(ships);
      step(flight);
      expect(escortsOf(flight)).toHaveLength(ships);
      // One survivor still holds the next wave back.
      flight.objects = [boss, wave[0]!];
      step(flight);
      expect(escortsOf(flight)).toHaveLength(1);
      flight.objects = [boss];
    }
  });

  it.each(WAVES)("send no wave of $id again once its hull has recovered", ({ id, waves }) => {
    const { boss, flight, full } = fight(id);
    for (const { hull, ships } of waves) {
      setHull(boss, full * (hull - 0.01));
      step(flight);
      expect(escortsOf(flight)).toHaveLength(ships);

      // Its hull fills again on its own, 30 seconds after the last hit.
      flight.objects = [boss];
      flight.time += ENEMY_RECOVERY_DELAY + CONTENT.tuning.shieldFillSeconds;
      step(flight);
      expect(boss.enemy!.hp).toBe(full);
      // The next step sees the full hull.
      step(flight);
      setHull(boss, full * (hull - 0.01));
      step(flight);
      expect(escortsOf(flight)).toEqual([]);
    }
  });

  it.each(WAVES)("launch $id's first wave past its opening group", ({ id, waves }) => {
    const { boss, flight, full } = fight(id);
    const opening = openingEscorts(CONTENT, flight, boss);
    flight.objects.push(...opening);
    setHull(boss, full * 0.45);
    step(flight);
    expect(escortsOf(flight)).toHaveLength(opening.length + waves[0]!.ships);
  });

  it.each(HULLS)(
    "start each wave of $id whole at its far edge, clear of rocks",
    ({ galaxy, id, waves }) => {
      const { boss, flight, full } = fight(id);
      const position = ROUTE_POSITION[galaxy];
      const { memberSpacing } = SPAWNER_POLICIES[galaxy];
      const hull = spacingRadius(position, boss.enemy!);
      const rock: SpaceObject = {
        asteroid: "asteroid-s1",
        hp: 1,
        id: "rock",
        kind: "rock",
        radius: 20,
        x: boss.x + hull + 30,
        y: 0,
      };
      setHull(boss, full * 0.2);
      for (const [released, rocks] of waves.flatMap((_, index) => [
        [index, []] as const,
        [index, [rock]] as const,
      ])) {
        flight.objects = [boss, ...rocks];
        boss.enemy!.wavesReleased = released;
        const at = { ...boss };
        launchBossWave(CONTENT, () => true, flight, []);
        const ships = escortsOf(flight);
        expect(ships).toHaveLength(waves[released]!.ships);
        for (const [index, ship] of ships.entries()) {
          const reach = spacingRadius(position, ship.enemy!);
          expect(apart(ship, at)).toBeGreaterThan(hull + reach);
          expect(ship.x).toBeGreaterThan(at.x);
          for (const other of rocks) {
            expect(apart(ship, other)).toBeGreaterThanOrEqual(placementRadius(other) + reach - 0.1);
          }
          for (const other of ships.slice(index + 1)) {
            expect(apart(ship, other)).toBeGreaterThan(
              Math.min(reach + spacingRadius(position, other.enemy!), memberSpacing) - 1.1,
            );
          }
        }
        if (!rocks.length && ships.length > 1) {
          expect(Math.abs(ships[0]!.y - ships[1]!.y)).toBeCloseTo(memberSpacing, 0);
        }
      }
    },
  );

  it("wait for a live ship that a saved larger opening group left under a wave's id", () => {
    const { boss, flight, full } = fight(WHIRLPOOL_CAPITAL_BOSS.id);
    const { initial } = BOSS_ESCORTS.get(boss.id)!;
    const [escort] = openingEscorts(CONTENT, flight, boss);
    escort!.id = requiredFrigateEscortId(boss.id, initial);
    flight.objects.push(escort!);
    setHull(boss, full * 0.2);
    launchBossWave(CONTENT, () => true, flight, []);
    expect(escortsOf(flight)).toEqual([escort]);
    flight.objects = [boss];
    launchBossWave(CONTENT, () => true, flight, []);
    expect(new Set(escortsOf(flight).map(({ id }) => id)).size).toBe(2);
  });

  it("wait while the boss is off screen, turning home or beaten", () => {
    const launched = (away: number, change: (boss: SpaceObject) => void = () => {}) => {
      const { boss, flight, full } = fight(ANDROMEDA_REDACT.id, away);
      setHull(boss, full * 0.45);
      change(boss);
      step(flight);
      return escortsOf(flight).length > 0;
    };
    expect(launched(250)).toBe(true);
    expect(launched(1200)).toBe(false);
    expect(launched(250, ({ enemy }) => Object.assign(enemy!, { returning: true }))).toBe(false);
    expect(launched(250, ({ enemy }) => Object.assign(enemy!, { disabled: true }))).toBe(false);
  });

  it.each(WAVES)("of $id hold fire for the launch grace, then fire", ({ id }) => {
    const { boss, flight, full } = fight(id);
    setHull(boss, full * 0.45);
    step(flight);
    expect(escortsOf(flight).length).toBeGreaterThan(0);
    const from = flight.time;
    let firstShot: number | undefined;
    while (firstShot === undefined && flight.time < from + 12) {
      // Only the wave can fire.
      for (const part of boss.enemy!.hardpoints) {
        part.cooldown = 99;
      }
      flight.shots = [];
      step(flight, 0.05);
      if (flight.shots.some((shot) => shot.enemy)) {
        firstShot = flight.time - from;
      }
    }
    expect(firstShot).toBeGreaterThan(BOSS_WAVE_GRACE_SECONDS - 0.05);
  });

  it("hold both guns of a launched interceptor for the grace", () => {
    const launched = Array.from({ length: 60 }, (_, seed) => {
      const { boss, flight, full } = fight(PHANTOM_FLAGSHIP, 250, seed);
      setHull(boss, full * 0.45);
      step(flight);
      return escortsOf(flight).find(({ enemy }) => enemy!.archetype === "interceptor");
    }).find((ship) => ship !== undefined);
    const { primaryCooldown, secondCooldown } = launched!.enemy!;
    expect(primaryCooldown).toBeGreaterThan(BOSS_WAVE_GRACE_SECONDS - 0.1);
    expect(secondCooldown).toBeGreaterThan(primaryCooldown);
  });

  /** Whether two ships' drawn shapes meet. */
  const overlap = (galaxy: GalaxyNumber, a: SpaceObject, b: SpaceObject) => {
    const drawn = (ship: SpaceObject) => enemyPhysicalBody(ROUTE_POSITION[galaxy], ship.enemy!)!;
    return outlinesContact(drawn(a), a, drawn(b), b) !== null;
  };

  it.each(HULLS)("fly round the drawn hull of $id to reach Ada", ({ galaxy, id }) => {
    const { boss, flight } = fight(id);
    const escort = openingEscorts(CONTENT, flight, boss)[0]!;
    Object.assign(escort, { x: boss.x + 160, y: 0 });
    escort.enemy!.engaged = true;
    flight.objects.push(escort);
    let met = 0;
    let passed = false;
    for (let frame = 0; frame < 750 && !passed; frame++) {
      step(flight, 1 / 30);
      met += Number(overlap(galaxy, boss, escort));
      passed ||= apart(escort, flight.player) < apart(boss, flight.player);
    }
    // A turn of the hull may touch it for a moment while it moves aside.
    expect(met).toBeLessThan(3);
    expect(passed).toBe(true);
  });

  it.each(BOSSES)("launch clear of the hull of $id at every heading", ({ id, waves }) => {
    const { boss, flight, full } = fight(id);
    // Straight down the screen from the boss, so the wave leaves at its top, where hulls stand tall.
    flight.player = { x: boss.x + 180, y: boss.y + 180 };
    setHull(boss, full * 0.2);
    for (let heading = 0; heading < 16; heading++) {
      const angle = (heading * Math.PI) / 8;
      boss.enemy!.facing = { x: Math.cos(angle), y: Math.sin(angle) };
      flight.objects = [boss];
      boss.enemy!.wavesReleased = 0;
      launchBossWave(CONTENT, () => true, flight, []);
      const ships = escortsOf(flight);
      expect(ships).toHaveLength(waves[0]!.ships);
      expect(ships.map((ship) => bossHullContact(flight, boss, ship, ship))).toEqual(
        ships.map(() => null),
      );
    }
  });

  it.each(WAVES)("move aside at their own speed when $id turns into them", ({ galaxy, id }) => {
    const { boss, flight } = fight(id);
    const escort = openingEscorts(CONTENT, flight, boss)[0]!;
    flight.objects.push(escort);
    step(flight);
    // Well inside the outline, as after a turn of the hull.
    Object.assign(escort, { x: boss.x, y: boss.y + 40 });
    const { maxSpeed } = enemyEquipmentDefinition(galaxy, escort.enemy!).physics;
    let largest = 0;
    for (let frame = 0; frame < 60; frame++) {
      const from = { x: escort.x, y: escort.y };
      step(flight, 1 / 60);
      largest = Math.max(largest, apart(escort, from));
    }
    // Its own flight and the push, each at most its top speed.
    expect(largest).toBeLessThanOrEqual((2 * maxSpeed) / 60 + 0.01);
    expect(overlap(galaxy, boss, escort)).toBe(false);
  });

  it("fight on after losses and count toward no limit", () => {
    const { boss, flight, full } = fight(CARTWHEEL_CLAIM.id);
    setHull(boss, full * 0.45);
    step(flight);
    const last = escortsOf(flight).at(-1)!;
    flight.objects = [boss, last];
    step(flight, 0.05);
    expect([last.enemy!.engaged, last.enemy!.fleeing]).toEqual([true, false]);
    const counted = worldEncounterNeighbours(
      {},
      SPAWNER_POLICIES[2],
      ROUTE_POSITION[2],
      flight.objects,
      boss,
      { archetype: "fighter", count: 1 },
    );
    expect(counted).toEqual([boss]);
  });
});
