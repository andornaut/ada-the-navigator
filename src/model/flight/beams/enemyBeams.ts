import { LANCE_TELL } from "../../../data/enemyCatalog.ts";
import type { GameContent, Vec } from "../../../data/types.ts";
import { BEAM, LANCE_HIT_RADIUS } from "../../../data/weaponCatalog.ts";
import { magnitude } from "../../../lib/index.ts";
import { enemyFireLine, type FireIntent } from "../../ai/index.ts";
import { advanceHammerTutorial, authoredLanceAction } from "../../earlyEncounterPatterns.ts";
import { EARLY_LANCE_MOUNT, pendingEarlyLance } from "../../earlyEncounterRuntime.ts";
import { BEAM_TIMING, type EnemyBeam } from "../../enemyBeamState.ts";
import { enemyEquipmentDefinition } from "../../enemyEquipment.ts";
import { shipBody } from "../../shipBody.ts";
import type { FlightState, SpaceObject } from "../../types.ts";
import { flightWorldContext, worldDelta, worldPoint } from "../../world/index.ts";
import { arrivalGraceActive } from "../lifecycle.ts";
import { beamPoint, outlineBeamStrike, sampleBeam } from "./beamContact.ts";

/** A unit world heading's length on screen. */
export function projectedLength(heading: Vec): number {
  return Math.hypot(heading.x - heading.y, (heading.x + heading.y) / 2);
}

export function rememberEarlyLance(
  owner: SpaceObject,
  beam: EnemyBeam,
  kind: "started" | "updated" | "fired" | "cancelled",
): void {
  const enemy = owner.enemy;
  const state = enemy?.earlyEncounter;
  if (!enemy || !state) {
    return;
  }
  if (kind === "fired" || kind === "cancelled") {
    enemy.earlyEncounter = { ...advanceHammerTutorial(state, { kind }).state, kind: "hammer" };
    return;
  }
  beam.authored = true;
  const tell = {
    age: beam.age,
    damage: beam.damage,
    direction: { ...beam.direction },
    muzzle: { ...beam.muzzle },
    offset: { ...beam.offset },
    volley: beam.volley,
  };
  enemy.earlyEncounter = { ...advanceHammerTutorial(state, { kind, tell }).state, kind: "hammer" };
}

export function restoreEarlyLance(flight: FlightState, owner: SpaceObject | undefined): void {
  const tell = pendingEarlyLance(owner?.enemy?.earlyEncounter);
  if (!owner || !tell) {
    return;
  }
  const beams = flight.enemyBeams ?? [];
  if (!beams.some((beam) => beam.ownerId === owner.id && beam.authored && !beam.fired)) {
    beams.push({
      ...tell,
      authored: true,
      drawn: null,
      end: { ...tell.muzzle },
      fired: false,
      hardpointId: EARLY_LANCE_MOUNT,
      kind: "lance",
      ownerId: owner.id,
      range: 0,
      stopped: false,
    });
    flight.enemyBeams = beams;
  }
}

export function activeEnemyBeams(flight: FlightState): readonly EnemyBeam[] {
  return flight.enemyBeams ?? [];
}

interface EnemyBeamContact {
  readonly damage: (amount: number, flight: FlightState) => void;
  readonly obstacleStop: (
    flight: FlightState,
    origin: Vec,
    direction: Vec,
    range: number,
    halfWidth: number,
  ) => number;
  readonly touchesAda: (flight: FlightState, point: Vec, radius: number) => boolean;
}

/**
 * Starts an enemy Phaser's or lance's tell along its aim from the muzzle; its delay counts
 * toward the tell. `ship` is where the ship was when it fired.
 */
export function chargeEnemyBeam(
  flight: FlightState,
  damage: number,
  range: number,
  ship: Vec,
  ownerId: string,
  fire: Pick<FireIntent, "aim" | "delay" | "hardpointId" | "origin" | "volley" | "weapon">,
): EnemyBeam | undefined {
  const span = magnitude(fire.aim);
  const kind = fire.weapon === "chargedLance" ? "lance" : "phaser";
  if (!span || (kind === "phaser" && range <= 0)) {
    return undefined;
  }
  const beams = flight.enemyBeams ?? [];
  const beam: EnemyBeam = {
    age: -fire.delay,
    damage,
    direction: { x: fire.aim.x / span, y: fire.aim.y / span },
    drawn: null,
    end: { ...fire.origin },
    fired: false,
    hardpointId: fire.hardpointId,
    kind,
    muzzle: { ...fire.origin },
    offset: { x: fire.origin.x - ship.x, y: fire.origin.y - ship.y },
    ownerId,
    range,
    stopped: false,
    volley: fire.volley,
  };
  beams.push(beam);
  flight.enemyBeams = beams;
  return beam;
}

/** Where a Phaser's weapon would fire from now, or null once its ship can no longer fire. */
function firingMuzzle(content: GameContent, flight: FlightState, beam: EnemyBeam): Vec | null {
  const owner = flight.objects.find((object) => object.id === beam.ownerId);
  const enemy = owner?.enemy;
  if (!enemy || owner.hp <= 0 || enemy.disabled || enemy.salvaged) {
    return null;
  }
  return (
    enemyFireLine(
      enemyEquipmentDefinition(flight.galaxy, enemy),
      content.tuning.flight.shipRadius * 2,
      beam.hardpointId,
      beam.volley,
      enemy,
    )?.origin ?? null
  );
}

/** The age at which a beam of each kind ends. */
const endsAt = (kind: EnemyBeam["kind"]) => BEAM_TIMING[kind].fires + BEAM_TIMING[kind].shows;

/**
 * Carries a Phaser's aim line, then its beam, on its weapon's current muzzle at the locked
 * heading. The beam hits Ada once, when she first touches the line while it shows. A ship that can
 * no longer fire ends either.
 */
function stepEnemyPhaser(
  contact: EnemyBeamContact,
  content: GameContent,
  flight: FlightState,
  beam: EnemyBeam,
  onRelease: (ownerId: string) => void,
): void {
  const muzzle =
    beam.fired && beam.age >= endsAt("phaser") ? null : firingMuzzle(content, flight, beam);
  if (!muzzle) {
    beam.age = Math.max(beam.age, endsAt("phaser"));
    beam.drawn = null;
    return;
  }
  beam.muzzle = muzzle;
  beam.end = beamPoint(muzzle, beam.direction, beam.range);
  if (beam.age < BEAM_TIMING.phaser.fires) {
    return;
  }
  if (!beam.fired) {
    beam.fired = true;
    onRelease(beam.ownerId);
  }
  beam.drawn = { from: beam.muzzle, to: beam.end };
  if (beam.spent) {
    return;
  }
  const strike = outlineBeamStrike(
    { halfWidth: BEAM.halfWidth, heading: beam.direction, origin: muzzle, range: beam.range },
    worldPoint(flightWorldContext(flight), muzzle, flight.player),
    shipBody(flight.facing),
  );
  if (!strike) {
    return;
  }
  beam.spent = true;
  if (!arrivalGraceActive(flight)) {
    beam.impact = strike.point;
    beam.impactAge = 0;
    contact.damage(beam.damage, flight);
  }
}

/** Whether a lance's ship and mount can still fire it: alive, armed and powered. */
function lanceHolds(flight: FlightState, beam: EnemyBeam): SpaceObject | undefined {
  const owner = flight.objects.find((object) => object.id === beam.ownerId);
  const enemy = owner?.enemy;
  return owner &&
    owner.hp > 0 &&
    enemy &&
    !enemy.disabled &&
    !enemy.salvaged &&
    enemy.hardpoints.some((part) => part.id === beam.hardpointId)
    ? owner
    : undefined;
}

/**
 * Ages each enemy Phaser and lance shot. A lance's line follows its ship and aims at Ada while
 * it tracks, then holds still, and runs as far as the game area is wide on screen; it goes out
 * if its ship or mount can no longer fire. Only the lance stops at an obstacle, and it checks Ada
 * once, when the tell ends. A Phaser's beam checks her for as long as it shows.
 */
export function stepEnemyBeams(
  contact: EnemyBeamContact,
  content: GameContent,
  flight: FlightState,
  dt: number,
  viewportWidth: number,
  onRelease: (ownerId: string) => void,
): void {
  const beams = flight.enemyBeams;
  if (!beams) {
    return;
  }
  const out = new Set<EnemyBeam>();
  for (const beam of beams) {
    beam.age += dt;
    if (beam.impactAge !== undefined) {
      beam.impactAge += dt;
    }
    if (beam.kind === "phaser") {
      stepEnemyPhaser(contact, content, flight, beam, onRelease);
      continue;
    }
    if (beam.fired) {
      continue;
    }
    const owner = lanceHolds(flight, beam);
    if (!owner) {
      const retained = beam.authored
        ? (flight.objects.find(({ id }) => id === beam.ownerId) ??
          flight.world.notables[beam.ownerId])
        : undefined;
      if (retained) {
        rememberEarlyLance(retained, beam, "cancelled");
      }
      out.add(beam);
      continue;
    }
    if (beam.age < LANCE_TELL.trackSeconds) {
      beam.muzzle = { x: owner.x + beam.offset.x, y: owner.y + beam.offset.y };
      const toward = worldDelta(flightWorldContext(flight), beam.muzzle, flight.player);
      const span = magnitude(toward);
      if (span) {
        beam.direction = { x: toward.x / span, y: toward.y / span };
      }
    }
    beam.range = viewportWidth / projectedLength(beam.direction);
    if (beam.authored) {
      const enemy = owner.enemy!;
      const action = authoredLanceAction({
        age: beam.age,
        owner: {
          disabled: enemy.disabled,
          hp: owner.hp,
          mountHp: enemy.hardpoints.some(({ id }) => id === beam.hardpointId) ? 1 : null,
          salvaged: enemy.salvaged,
        },
      });
      if (action === "cancel") {
        rememberEarlyLance(owner, beam, "cancelled");
        out.add(beam);
        continue;
      }
      rememberEarlyLance(owner, beam, action === "fire" ? "fired" : "updated");
    }
    const stop = contact.obstacleStop(
      flight,
      beam.muzzle,
      beam.direction,
      beam.range,
      LANCE_HIT_RADIUS,
    );
    let reach = stop;
    if (beam.age >= BEAM_TIMING.lance.fires) {
      beam.fired = true;
      onRelease(beam.ownerId);
      const strike = sampleBeam(beam.muzzle, beam.direction, 0, stop, (point) =>
        contact.touchesAda(flight, point, LANCE_HIT_RADIUS) ? true : null,
      );
      if (strike) {
        reach = strike.at;
        contact.damage(beam.damage, flight);
      }
    }
    beam.stopped = reach < beam.range;
    beam.end = beamPoint(beam.muzzle, beam.direction, reach);
  }
  const remaining = beams.filter(
    (beam) =>
      !out.has(beam) &&
      (beam.age < endsAt(beam.kind) || (beam.impactAge ?? Infinity) < BEAM.sparkSeconds),
  );
  if (remaining.length) {
    flight.enemyBeams = remaining;
  } else {
    delete flight.enemyBeams;
  }
}
