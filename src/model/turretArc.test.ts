import { describe, expect, it } from "vitest";

import { ANDROMEDA_REDACT, CARTWHEEL_CLAIM, NEEDLE_CADENCE } from "../data/capitalBosses.ts";
import { type EnemyDefinition, enemyDefinition } from "../data/enemyCatalog.ts";
import type { Vec } from "../data/types.ts";
import { createEnemy, type EnemyState, stepEnemy } from "./ai/index.ts";
import { inTurretArc, waitingAim } from "./turretArc.ts";

const UP = { x: 0, y: -1 };
const bearing = (degrees: number, distance = 1): Vec => ({
  x: Math.sin((degrees * Math.PI) / 180) * distance,
  y: -Math.cos((degrees * Math.PI) / 180) * distance,
});

/** The guns that fire at a still Ada `degrees` clockwise of a still hull's nose, and its state. */
function fight(definition: EnemyDefinition, id: string, degrees: number, seconds = 12) {
  const player = bearing(degrees, 200);
  let state: EnemyState = {
    ...createEnemy(
      definition,
      { archetype: "capital", id, packId: null, phase: 0 },
      { x: 0, y: 0 },
    ),
    engaged: true,
    facing: UP,
    heading: UP,
  };
  const shots = new Map<string, number>();
  for (let frame = 0; frame < seconds * 60; frame++) {
    const step = stepEnemy(
      { ...definition, physics: { ...definition.physics, maxSpeed: 0, turnSeconds: 1e9 } },
      {
        adaWidth: 20,
        aim: 1,
        dt: 1 / 60,
        initialPackSizes: {},
        peers: [state],
        player,
        playerTrend: { x: 0, y: 0 },
        playerVelocity: { x: 0, y: 0 },
        routePosition: 4,
        targetable: true,
        view: { bottom: 180, left: 360, right: 360, top: 180 },
        visibility: "visible",
      },
      state,
    );
    for (const id of new Set(step.fire.map((shot) => shot.hardpointId!))) {
      shots.set(id, (shots.get(id) ?? 0) + 1);
    }
    state = { ...step.state, facing: UP, heading: UP, position: { x: 0, y: 0 } };
  }
  return { shots, state };
}

const turrets = (shots: ReadonlyMap<string, number>) =>
  [...shots.keys()].filter((id) => !id.startsWith("prow")).sort();

describe("turret arcs", () => {
  it("cover the left half, the right half and the back half of the hull", () => {
    const covered = (degrees: number) =>
      (["left", "right", "rear"] as const).filter((arc) => inTurretArc(arc, UP, bearing(degrees)));
    expect(covered(-45)).toEqual(["left"]);
    expect(covered(45)).toEqual(["right"]);
    expect(covered(-135)).toEqual(["left", "rear"]);
    expect(covered(135)).toEqual(["right", "rear"]);
    expect(covered(90)).toEqual(["right", "rear"]);
    expect(inTurretArc(undefined, UP, bearing(20))).toBe(true);
  });

  it("hold a waiting turret at the edge nearest Ada, reached without crossing the hull", () => {
    expect(waitingAim("left", UP, bearing(30), bearing(-20)).y).toBeCloseTo(-1);
    expect(waitingAim("left", UP, bearing(150), bearing(-160)).y).toBeCloseTo(1);
    expect(waitingAim("rear", UP, bearing(30), null).x).toBeCloseTo(1);
    // From the bow edge to the stern edge it turns over its own side.
    expect(waitingAim("left", UP, bearing(150), bearing(0)).x).toBeCloseTo(-1);
  });

  it("limit a boss to the guns of Ada's side, with ring bursts and mines all round", () => {
    const broad = enemyDefinition(5, "capital", ANDROMEDA_REDACT.id);
    const rings = ["weapon-rear-left", "weapon-rear-right"];
    expect(turrets(fight(broad, ANDROMEDA_REDACT.id, -45).shots)).toEqual([
      "claw-left",
      "weapon-left",
      ...rings,
    ]);
    expect(turrets(fight(broad, ANDROMEDA_REDACT.id, 45).shots)).toEqual([
      "claw-right",
      ...rings,
      "weapon-right",
    ]);
    const crossbow = enemyDefinition(4, "capital", NEEDLE_CADENCE.id);
    expect(turrets(fight(crossbow, NEEDLE_CADENCE.id, 45).shots)).toEqual(["weapon-right"]);
    expect(turrets(fight(crossbow, NEEDLE_CADENCE.id, 135).shots)).toEqual([
      "weapon-rear-left",
      "weapon-rear-right",
      "weapon-right",
    ]);
    const mines = enemyDefinition(2, "capital", CARTWHEEL_CLAIM.id).hardpoints.filter(
      (part) => part.kind === "weapon" && part.fire.weapon === "mineLayer",
    );
    expect(mines.map((part) => part.kind === "weapon" && part.arc)).toEqual([undefined, undefined]);
  });

  it("skip a turret's turns without another gun firing faster", () => {
    const definition = enemyDefinition(5, "capital", ANDROMEDA_REDACT.id);
    const left = fight(definition, ANDROMEDA_REDACT.id, -45, 24).shots.get("claw-left")!;
    const part = definition.hardpoints.find(({ id }) => id === "claw-left")!;
    const interval = part.kind === "weapon" ? part.fire.interval : 0;
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(Math.ceil(24 / interval));
  });

  it("leave frigates, platforms and hostile stations firing all round", () => {
    for (const archetype of ["frigate", "platform", "hostileStation"] as const) {
      for (const part of enemyDefinition(6, archetype, "one").hardpoints) {
        expect(part).not.toHaveProperty("arc");
      }
    }
  });
});
