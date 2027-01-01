import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import {
  ENEMY_FIRE,
  type EnemyDefinition,
  enemyDefinition,
  fightingRange,
  LANCE_TELL,
  PHANTOM_FLAGSHIP_ID,
} from "../data/enemyCatalog.ts";
import { enemySharedMountRate, hostileStationWeapon } from "../data/enemySignatures.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import type { Weapon } from "../data/types.ts";
import { weaponAt } from "../data/weaponCatalog.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { allRound } from "../testing/allRound.ts";
import { heavyRoster } from "../testing/heavyRoster.ts";
import { supportEntropy } from "../testing/launch.ts";
import { createEnemy, type EnemyContext, type EnemyState, stepEnemy } from "./ai/index.ts";
import { GameModel } from "./game/gameModel.ts";

function fixture(archetype: "capital" | "frigate" = "frigate", flagship = false) {
  const galaxy = flagship ? 6 : 1;
  const id = flagship ? PHANTOM_FLAGSHIP_ID : `phase:${archetype}`;
  const definition = allRound(enemyDefinition(galaxy, archetype, id));
  const state = createEnemy(
    definition,
    { archetype, id, packId: null, phase: 0 },
    // Within every mount's reach.
    { x: 150, y: 0 },
  );
  state.engaged = true;
  // Its nose on Ada, so the front Lasers' clocks run with the mounts'.
  state.facing = { x: -1, y: 0 };
  return { definition, state };
}
function context(state: EnemyState, dt = 0.01): EnemyContext {
  return {
    adaWidth: CONTENT.tuning.flight.shipRadius * 2,
    aim: 1,
    dt,
    initialPackSizes: {},
    peers: [state],
    player: { x: 0, y: 0 },
    playerTrend: { x: 0, y: 0 },
    playerVelocity: { x: 0, y: 0 },
    routePosition: 1,
    targetable: true,
    view: { bottom: 180, left: 360, right: 360, top: 180 },
    visibility: "visible",
  };
}
/** The weapons in phase order: the mounts in fill order, then the front Lasers. */
/** Gun j of k in interval group g of G waits (j + g / G) / k of its interval. */
function firstWaits(ordered: ReturnType<typeof mounts>) {
  const key = ({ fire }: (typeof ordered)[number]) => fire.interval.toFixed(6);
  const groups = [...new Set(ordered.map(key))];
  return ordered.map((part) => {
    const guns = ordered.filter((other) => key(other) === key(part));
    const phase = (guns.indexOf(part) + groups.indexOf(key(part)) / groups.length) / guns.length;
    return [part, phase * part.fire.interval] as const;
  });
}
function mounts(definition: EnemyDefinition) {
  return [
    ...definition.mounts!.fill.flatMap((id) => {
      const part = definition.hardpoints.find((part) => part.id === id);
      return part?.kind === "weapon" ? [part] : [];
    }),
    ...definition.hardpoints.flatMap((part) =>
      part.kind === "weapon" && part.fixed ? [part] : [],
    ),
  ];
}

/** Whether `times` holds a shot of the volley that a pellet at `at` belongs to. */
const hasRecent = (at: number, times: ReadonlySet<number>) =>
  [...times].some((time) => at - time < 0.3);

/** Every boss's loadout, and the last galaxy's other ships. */
const SPACED = heavyRoster().filter(
  ({ archetype, galaxy, id }) =>
    galaxy === 6 || (archetype === "capital" && !id.startsWith("capital:")),
);

describe("heavy fire clocks", () => {
  it("leaves a full warning between a ship's Charged Lances", () => {
    const warning = LANCE_TELL.trackSeconds + LANCE_TELL.lockSeconds;
    const lanced = heavyRoster().flatMap(({ definition, name }) => {
      const lances = definition.hardpoints.flatMap((part) =>
        part.kind === "weapon" && part.fire.weapon === "chargedLance" ? [part.fire.interval] : [],
      );
      return lances.length ? [{ apart: lances[0]! / lances.length, name }] : [];
    });
    expect(lanced.length).toBeGreaterThan(0);
    for (const { apart, name } of lanced) {
      expect(apart, name).toBeGreaterThanOrEqual(warning);
    }
  });

  it.each(["frigate", "capital", "flagship"] as const)(
    "starts %s phases at first eligibility using each mount's own interval",
    (kind) => {
      const { definition, state } = fixture(
        kind === "frigate" ? "frigate" : "capital",
        kind === "flagship",
      );
      const held = stepEnemy(definition, { ...context(state, 0.2), visibility: "occluded" }, state);
      expect(held.state.firePhasesInitialized).toBeUndefined();
      expect(held.state.hardpoints.map((part) => part.cooldown)).toEqual(
        state.hardpoints.map((part) => part.cooldown),
      );
      const first = stepEnemy(definition, context(held.state), held.state);
      expect(first.state.firePhasesInitialized).toBe(true);
      const ordered = mounts(definition);
      expect(new Set(first.fire.map((shot) => shot.hardpointId))).toEqual(
        new Set([ordered[0]!.id]),
      );
      for (const [part, wait] of firstWaits(ordered)) {
        // A front gun alone on its clock may wait for its nose arc.
        if (part.fixed) {
          continue;
        }
        const remaining = first.state.hardpoints.find((value) => value.id === part.id)!.cooldown;
        expect(remaining, part.id).toBeCloseTo((wait || part.fire.interval) - 0.01, 9);
      }
      expect(state.firePhasesInitialized).toBeUndefined();
    },
  );

  it("phases and pauses all eight station mounts in galaxy 6", () => {
    const galaxy = 6;
    const share = enemySharedMountRate(ROUTE_POSITION[galaxy]);
    const count = 8;
    const definition = enemyDefinition(galaxy, "hostileStation", "phased-station", 3);
    const state = createEnemy(
      definition,
      {
        archetype: "hostileStation",
        id: "phased-station",
        packId: null,
        phase: 0,
        weaponLevel: 3,
      },
      // Within every mount's reach.
      { x: 200, y: 0 },
    );
    state.engaged = true;
    const ineligible = { ...context(state, 0.2), targetable: false };
    const before = stepEnemy(definition, ineligible, state);
    expect(before.state.firePhasesInitialized).toBeUndefined();
    expect(before.fire).toEqual([]);
    const first = stepEnemy(definition, context(before.state), before.state);
    expect(first.state.firePhasesInitialized).toBe(true);
    expect(first.fire.map(({ hardpointId }) => hardpointId)).toEqual(["weapon-0"]);
    expect(first.state.hardpoints).toHaveLength(count);
    const parts = definition.hardpoints.flatMap((part) => (part.kind === "weapon" ? [part] : []));
    for (const [index, [part, wait]] of firstWaits(parts).entries()) {
      const mount = first.state.hardpoints[index]!;
      expect(mount.id).toBe(`weapon-${index}`);
      const weapon = hostileStationWeapon(mount.id);
      expect(part.fire.interval).toBeCloseTo(
        weapon === "ringBurst"
          ? ENEMY_FIRE.ringBurst.interval
          : weaponAt(weapon as Weapon, 3).intervalSeconds / share,
        9,
      );
      expect(mount.cooldown).toBeCloseTo((wait || part.fire.interval) - 0.01, 9);
    }
    first.state.hardpoints[0]!.hp = 0;
    const paused = stepEnemy(
      definition,
      { ...context(first.state, 0.3), visibility: "occluded" },
      first.state,
    );
    expect(paused.fire).toEqual([]);
    expect(paused.state.hardpoints.map(({ cooldown }) => cooldown)).toEqual(
      first.state.hardpoints.map(({ cooldown }) => cooldown),
    );
    const ringWait = paused.state.hardpoints[5]!.cooldown;
    const resumed = stepEnemy(definition, context(paused.state, ringWait + 0.001), paused.state);
    const ring = resumed.fire.filter(({ hardpointId }) => hardpointId === "weapon-5");
    expect(ring).toHaveLength(8);
    expect(ring.map(({ delay, hardpointId }) => ({ delay, hardpointId }))).toEqual(
      Array.from({ length: 8 }, () => ({ delay: ringWait, hardpointId: "weapon-5" })),
    );
  });

  it.each(["occluded", "unknown", "untargetable", "out-of-range", "summoned"] as const)(
    "suspends initialized clocks while %s",
    (reason) => {
      const { definition, state } = fixture();
      const first = stepEnemy(definition, context(state), state).state;
      const observation = context(first, 0.25);
      if (reason === "occluded" || reason === "unknown") {
        observation.visibility = reason;
      }
      if (reason === "untargetable") {
        observation.targetable = false;
      }
      if (reason === "out-of-range") {
        observation.player = { x: -fightingRange(definition) - 1000, y: 0 };
      }
      if (reason === "summoned") {
        observation.summoned = true;
      }
      const held = stepEnemy(definition, observation, first);
      expect(held.fire).toEqual([]);
      expect(held.state.hardpoints.map(({ burst, cooldown }) => ({ burst, cooldown }))).toEqual(
        first.hardpoints.map(({ burst, cooldown }) => ({ burst, cooldown })),
      );
      expect(held.state.firePhasesInitialized).toBe(true);
    },
  );

  it("does not reindex or reseed surviving mounts after a weapon is disabled", () => {
    const { definition, state } = fixture();
    const ordered = mounts(definition);
    const first = stepEnemy(definition, context(state), state).state;
    first.hardpoints.find((part) => part.id === ordered[0]!.id)!.hp = 0;
    const survivor = first.hardpoints.find((part) => part.id === ordered[1]!.id)!;
    const wait = survivor.cooldown;
    const next = stepEnemy(definition, context(first, wait + 0.001), first);
    expect(next.fire).toHaveLength(ordered[1]!.fire.angles.length);
    expect(next.fire.every((shot) => shot.hardpointId === survivor.id)).toBe(true);
    expect(next.fire[0]!.delay).toBeCloseTo(wait, 9);
  });

  it("allows later mixed-period coincidences without a global volley lock", () => {
    const { definition, state } = fixture();
    state.firePhasesInitialized = true;
    const first = stepEnemy(definition, context(state), state);
    expect(new Set(first.fire.map((shot) => shot.hardpointId))).toEqual(
      new Set(mounts(definition).map((part) => part.id)),
    );
    expect(first.fire.every((shot) => shot.delay === 0)).toBe(true);
  });

  it("preserves legacy active clocks without introducing a new phase on resume", () => {
    const { definition, state } = fixture();
    for (const part of state.hardpoints) {
      part.cooldown = 0.37;
    }
    const resumed = stepEnemy(definition, context(state), state);
    expect(resumed.state.firePhasesInitialized).toBe(true);
    expect(resumed.fire).toEqual([]);
    for (const part of mounts(definition)) {
      expect(resumed.state.hardpoints.find((value) => value.id === part.id)!.cooldown).toBeCloseTo(
        0.36,
      );
    }
  });

  it("keeps scheduled firing times independent of frame partition", () => {
    const { definition } = fixture();
    const run = (dt: number) => {
      let state = fixture().state;
      const fired: { mount: string | null; time: number }[] = [];
      for (let elapsed = 0; elapsed < 3.4 - 1e-9; elapsed += dt) {
        const result = stepEnemy(definition, context(state, dt), state);
        fired.push(
          ...result.fire.map((shot) => ({
            mount: shot.hardpointId,
            time: Number((elapsed + shot.delay).toFixed(8)),
          })),
        );
        state = result.state;
      }
      return fired.sort(
        (a, b) => a.time - b.time || String(a.mount).localeCompare(String(b.mount)),
      );
    };
    expect(run(0.2)).toEqual(run(0.01));
  });

  it("preserves a partial burst across ineligible time and a validated save", () => {
    const { definition: original, state } = fixture();
    const firstMount = mounts(original)[0]!;
    // The existing burst API is exercised without changing any production profile.
    const definition: EnemyDefinition = {
      ...original,
      hardpoints: original.hardpoints.map((part) =>
        part.kind === "weapon" && part.id === firstMount.id
          ? { ...part, fire: { ...part.fire, burst: { count: 3, gap: 0.05 } } }
          : part,
      ),
    };
    const first = stepEnemy(definition, context(state), state).state;
    const held = stepEnemy(definition, { ...context(first, 0.2), targetable: false }, first).state;
    expect(held.hardpoints.find((part) => part.id === firstMount.id)).toMatchObject({
      burst: 1,
      cooldown: 0.04,
    });
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    model.state.flight!.objects = [
      {
        ...held.position,
        enemy: held,
        hp: held.hp,
        id: held.id,
        kind: "enemy",
        radius: original.sizeRatio * CONTENT.tuning.flight.shipRadius,
      },
    ];
    const saved = JSON.parse(model.save());
    const restored = restoreSave(saved)!;
    expect(restored).not.toBeNull();
    const enemy = restored.flight!.objects[0]!.enemy!;
    expect(enemy.firePhasesInitialized).toBe(true);
    expect(enemy.hardpoints).toEqual(held.hardpoints);
    expect(stepEnemy(definition, context(enemy, 0.05), enemy)).toEqual(
      stepEnemy(definition, context(held, 0.05), held),
    );
    for (const invalid of [false, 1, "initialized"]) {
      const bad = structuredClone(saved);
      bad.flight.objects[0].enemy.firePhasesInitialized = invalid;
      expect(restoreSave(bad)).toBeNull();
    }
    delete saved.flight.objects[0].enemy.firePhasesInitialized;
    expect(restoreSave(saved)).not.toBeNull();
  });

  it.each(SPACED)(
    "spaces the guns of $name evenly, also after some could not fire",
    ({ archetype, definition: armed, id }) => {
      const definition = allRound(armed);
      let state = createEnemy(
        definition,
        { archetype, id, packId: null, phase: 0 },
        { x: 0, y: 0 },
      );
      state.engaged = true;
      const guns = definition.hardpoints.flatMap((part) => (part.kind === "weapon" ? [part] : []));
      const longest = Math.max(...guns.map(({ fire }) => fire.interval));
      const dt = 1 / 60;
      let time = 0;
      /** Fights Ada at `distance`, the hull facing her or away, and returns each gun's shots. */
      const fight = (seconds: number, distance: number, facing: 1 | -1) => {
        const shots = new Map<string, Set<number>>(guns.map((gun) => [gun.id, new Set()]));
        for (const end = time + seconds; time < end; time += dt) {
          state = {
            ...state,
            facing: { x: facing, y: 0 },
            // It keeps its nose on her while the guns take their turns.
            manoeuvre: { at: state.age, draws: 1, kind: "face", until: Infinity },
            position: { x: 0, y: 0 },
            velocity: { x: 0, y: 0 },
          };
          const player = { x: distance, y: 0 };
          const result = stepEnemy(definition, { ...context(state, dt), player }, state);
          for (const { delay, hardpointId, weapon } of result.fire) {
            // A Scattershot's later pellet rows belong to its volley.
            if (weapon !== "scattershot" || !hasRecent(time + delay, shots.get(hardpointId!)!)) {
              shots.get(hardpointId!)!.add(time + delay);
            }
          }
          state = result.state;
        }
        return shots;
      };
      const near = 122;
      fight(longest, near, 1);
      // Front guns point away and short reaches fall short, in turn and together.
      fight(1.3, near, -1);
      fight(2.9, 260, 1);
      fight(0.7, 320, -1);
      fight(1.9, 2000, 1);
      const shots = fight(3 * longest, near, 1);
      for (const [gun, times] of shots) {
        // Beside so near an Ada, one front gun's arc can miss her.
        if (!gun.startsWith("prow")) {
          expect(times.size, gun).toBeGreaterThan(0);
        }
      }
      // Equal intervals reached by different divisions differ in their last digits.
      const rounded = ({ fire }: (typeof guns)[number]) => Number(fire.interval.toFixed(6));
      for (const interval of new Set(guns.map(rounded))) {
        const group = guns.filter((gun) => rounded(gun) === interval);
        // A front gun alone on its clock pauses while its nose is off her.
        if (group.every(({ fixed }) => fixed)) {
          continue;
        }
        const times = group.flatMap((gun) => [...shots.get(gun.id)!]).sort((a, b) => a - b);
        for (const [index, at] of times.slice(1).entries()) {
          // A front gun whose aim point leaves the nose arc skips its turn.
          const turns = ((at - times[index]!) / interval) * group.length;
          expect(Math.round(turns), `${interval}`).toBeGreaterThan(0);
          expect(turns, `${interval}`).toBeCloseTo(Math.round(turns), 6);
        }
      }
    },
  );
});
