import { describe, expect, it } from "vitest";

import {
  BOSS_ESCORT_INTERCEPTORS,
  BOSS_ESCORT_KINDS,
  BOSS_ESCORTS,
  BOSS_WAVE_GRACE_SECONDS,
  BOSS_WAVE_HULLS,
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
import type { GalaxyNumber } from "../../data/types.ts";
import { gameplayDoc, markdownSection, markdownTables } from "../../testing/markdownTable.ts";
import { placementRadius } from "../asteroids.ts";
import { bossPursuit } from "../bossPursuit.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import { worldEncounterNeighbours } from "../spawn/encounters/index.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { enterBoss, launchBossWave, openingEscorts } from "./bossEscorts.ts";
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
const WITH_WAVES = BOSSES.filter(({ waves }) => waves > 0);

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

const apart = (a: SpaceObject, b: SpaceObject) => Math.hypot(a.x - b.x, a.y - b.y);

describe("a boss's escorts", () => {
  it("carry the values in Gameplay's tables", () => {
    const [bosses, values] = markdownTables(
      markdownSection(gameplayDoc("ships.md"), "### Boss escorts"),
    );
    expect(bosses!.rows.map((row) => row.slice(1).map(Number))).toEqual(
      BOSSES.map(({ initial, waves }) => [initial, waves]),
    );
    expect(values!.rows.map(([value]) => value)).toEqual([
      BOSS_WAVE_HULLS.map((share) => `${share * 100}%`).join(" and "),
      String(BOSS_ESCORT_INTERCEPTORS),
      `${BOSS_WAVE_GRACE_SECONDS} seconds`,
    ]);
  });

  it.each(BOSSES)("open $id's fight with kinds drawn by its roster", ({ galaxy, id, initial }) => {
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

  it.each(WITH_WAVES)("leave $id in two waves, one at a time", ({ id, waves }) => {
    const { boss, flight, full } = fight(id);
    const sizes = [Math.floor(waves / 2), Math.ceil(waves / 2)];
    setHull(boss, full * 0.67);
    step(flight);
    expect(escortsOf(flight)).toEqual([]);

    // Both thresholds are passed at once, so the second wave waits for the first.
    setHull(boss, full * 0.3);
    step(flight);
    const first = escortsOf(flight);
    expect(first).toHaveLength(sizes[0]!);
    step(flight);
    expect(escortsOf(flight)).toHaveLength(sizes[0]!);

    // One survivor still holds the next wave back.
    flight.objects = [boss, first[0]!];
    step(flight);
    expect(escortsOf(flight)).toHaveLength(1);
    flight.objects = [boss];
    step(flight);
    expect(escortsOf(flight)).toHaveLength(sizes[1]!);

    // Neither wave comes again, also after the hull recovers.
    flight.objects = [boss];
    setHull(boss, full);
    step(flight);
    setHull(boss, full * 0.3);
    step(flight);
    expect(escortsOf(flight)).toEqual([]);
  });

  it.each(WITH_WAVES)("send no wave of $id again once its hull has recovered", ({ id, waves }) => {
    const { boss, flight, full } = fight(id);
    const next = Math.ceil(waves / 2);
    setHull(boss, full * 0.6);
    step(flight);
    expect(escortsOf(flight)).toHaveLength(waves - next);

    // Its hull fills again on its own, 30 seconds after the last hit.
    flight.objects = [boss];
    flight.time += ENEMY_RECOVERY_DELAY + CONTENT.tuning.shieldFillSeconds;
    step(flight);
    expect(boss.enemy!.hp).toBe(full);
    // The next step sees the full hull.
    step(flight);
    setHull(boss, full * 0.6);
    step(flight);
    expect(escortsOf(flight)).toEqual([]);

    // The second wave still comes at its own threshold.
    setHull(boss, full * 0.3);
    step(flight);
    expect(escortsOf(flight)).toHaveLength(next);
  });

  it("launch the first wave while the opening group still flies", () => {
    const { boss, flight, full } = fight(NEEDLE_CADENCE.id);
    const opening = openingEscorts(CONTENT, flight, boss);
    flight.objects.push(...opening);
    setHull(boss, full * 0.6);
    step(flight);
    expect(escortsOf(flight)).toHaveLength(
      opening.length + BOSS_ESCORTS.get(NEEDLE_CADENCE.id)!.waves / 2,
    );
  });

  it.each(WITH_WAVES)(
    "start $id's wave whole at its far edge, clear of rocks",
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
      setHull(boss, full * 0.6);
      for (const rocks of [[], [rock]]) {
        flight.objects = [boss, ...rocks];
        delete boss.enemy!.wavesReleased;
        const at = { ...boss };
        launchBossWave(CONTENT, () => true, flight);
        const ships = escortsOf(flight);
        expect(ships).toHaveLength(Math.floor(waves / 2));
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
        if (!rocks.length) {
          expect(Math.abs(ships[0]!.y - ships[1]!.y)).toBeCloseTo(memberSpacing, 0);
        }
      }
    },
  );

  it("wait while the boss is off screen, turning home or beaten", () => {
    const launched = (away: number, change: (boss: SpaceObject) => void = () => {}) => {
      const { boss, flight, full } = fight(ANDROMEDA_REDACT.id, away);
      setHull(boss, full * 0.6);
      change(boss);
      step(flight);
      return escortsOf(flight).length > 0;
    };
    expect(launched(250)).toBe(true);
    expect(launched(1200)).toBe(false);
    expect(launched(250, ({ enemy }) => Object.assign(enemy!, { returning: true }))).toBe(false);
    expect(launched(250, ({ enemy }) => Object.assign(enemy!, { disabled: true }))).toBe(false);
  });

  it.each(WITH_WAVES)("of $id hold fire for the launch grace, then fire", ({ id }) => {
    const { boss, flight, full } = fight(id);
    setHull(boss, full * 0.6);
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

  it("fight on after losses and use no admission budget", () => {
    const { boss, flight, full } = fight(CARTWHEEL_CLAIM.id);
    setHull(boss, full * 0.6);
    step(flight);
    const last = escortsOf(flight)[2]!;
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
