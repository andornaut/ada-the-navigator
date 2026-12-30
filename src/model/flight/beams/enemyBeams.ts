import { LANCE_TELL, type TurretArc } from "../../../data/enemyCatalog.ts";
import type { GameContent, Vec } from "../../../data/types.ts";
import { BEAM, LANCE_HIT_RADIUS } from "../../../data/weaponCatalog.ts";
import { magnitude } from "../../../lib/index.ts";
import { enemyFireLine, type FireIntent } from "../../ai/index.ts";
import { BEAM_TIMING, type EnemyBeam } from "../../enemyBeamState.ts";
import { enemyEquipmentDefinition } from "../../enemyEquipment.ts";
import { shipBody } from "../../shipBody.ts";
import { inTurretArc } from "../../turretArc.ts";
import type { FlightState, SpaceObject } from "../../types.ts";
import { flightWorldContext, worldDelta, worldPoint } from "../../world/index.ts";
import { shownBeam } from "../impactFeedback.ts";
import { arrivalGraceActive } from "../lifecycle.ts";
import { beamPoint, outlineBeamStrike, sampleBeam } from "./beamContact.ts";

/** A unit world heading's length on screen. */
export function projectedLength(heading: Vec): number {
  return Math.hypot(heading.x - heading.y, (heading.x + heading.y) / 2);
}

export function activeEnemyBeams(flight: FlightState): readonly EnemyBeam[] {
  return flight.enemyBeams ?? [];
}

interface EnemyBeamContact {
  readonly damage: (content: GameContent, amount: number, flight: FlightState) => void;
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
 * Carries a Phaser's aim line on its weapon's current muzzle at the locked heading. Its beam then
 * runs from the current muzzle to its fire-time endpoint, and hits Ada once, when she first touches
 * the line while it shows. A ship that can no longer fire ends either.
 */
function stepEnemyPhaser(
  contact: EnemyBeamContact,
  content: GameContent,
  flight: FlightState,
  beam: EnemyBeam,
  onRelease: (ownerId: string, kind: EnemyBeam["kind"]) => void,
): void {
  const muzzle =
    beam.fired && beam.age >= endsAt("phaser") ? null : firingMuzzle(content, flight, beam);
  if (!muzzle) {
    beam.age = Math.max(beam.age, endsAt("phaser"));
    beam.drawn = null;
    return;
  }
  beam.muzzle = muzzle;
  if (!beam.fired) {
    beam.end = beamPoint(muzzle, beam.direction, beam.range);
  }
  if (beam.age < BEAM_TIMING.phaser.fires) {
    return;
  }
  if (!beam.fired) {
    beam.fired = true;
    onRelease(beam.ownerId, beam.kind);
  }
  beam.drawn = shownBeam(flight, muzzle, beam.end);
  beam.end = beam.drawn.to;
  if (beam.spent) {
    return;
  }
  const along = { x: beam.end.x - muzzle.x, y: beam.end.y - muzzle.y };
  const range = magnitude(along);
  if (!range) {
    return;
  }
  const heading = { x: along.x / range, y: along.y / range };
  const strike = outlineBeamStrike(
    { halfWidth: BEAM.halfWidth, heading, origin: muzzle, range },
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
    contact.damage(content, beam.damage, flight);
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

/** The arc of the turret a lance's line comes from. */
function lanceArc(flight: FlightState, owner: SpaceObject, beam: EnemyBeam): TurretArc | undefined {
  const part = enemyEquipmentDefinition(flight.galaxy, owner.enemy!).hardpoints.find(
    ({ id }) => id === beam.hardpointId,
  );
  return part?.kind === "weapon" ? part.arc : undefined;
}

/**
 * Ages each enemy Phaser and lance shot. A lance's line follows its ship and, while it tracks, aims
 * at Ada when she is in its turret's arc, then holds still, and runs as far as the game area is wide
 * on screen; it goes out if its ship or mount can no longer fire. Only the lance stops at an
 * obstacle, and it checks Ada once, when the tell ends. A Phaser's beam checks her for as long as it
 * shows.
 */
export function stepEnemyBeams(
  contact: EnemyBeamContact,
  content: GameContent,
  flight: FlightState,
  dt: number,
  viewportWidth: number,
  onRelease: (ownerId: string, kind: EnemyBeam["kind"]) => void,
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
      out.add(beam);
      continue;
    }
    if (beam.age < LANCE_TELL.trackSeconds) {
      beam.muzzle = { x: owner.x + beam.offset.x, y: owner.y + beam.offset.y };
      const world = flightWorldContext(flight);
      const toward = worldDelta(world, beam.muzzle, flight.player);
      const span = magnitude(toward);
      // Outside its turret's arc the line stays where she left it.
      const covered = inTurretArc(
        lanceArc(flight, owner, beam),
        owner.enemy!.facing,
        worldDelta(world, owner, flight.player),
      );
      if (span && covered) {
        beam.direction = { x: toward.x / span, y: toward.y / span };
      }
    }
    beam.range = viewportWidth / projectedLength(beam.direction);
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
      onRelease(beam.ownerId, beam.kind);
      const strike = sampleBeam(beam.muzzle, beam.direction, 0, stop, (point) =>
        contact.touchesAda(flight, point, LANCE_HIT_RADIUS) ? true : null,
      );
      if (strike) {
        reach = strike.at;
        contact.damage(content, beam.damage, flight);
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
