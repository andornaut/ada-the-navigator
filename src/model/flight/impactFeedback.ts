import type { Vec } from "../../data/types.ts";
import { BEAM } from "../../data/weaponCatalog.ts";
import { nosePoint } from "../nose.ts";
import type { FlightState } from "../types.ts";
import type { ImpactFamily, WeaponImpact } from "../weaponImpacts.ts";
import { flightWorldContext, worldPoint } from "../world/index.ts";

/** Where Ada's beam met one target, the beam's direction then and the seconds since. */
export interface BeamImpact extends Vec {
  readonly targetId: string;
  readonly direction: Vec;
  age: number;
}

/**
 * One of Ada's fired beams, never saved: `from` and `to` are the fire-time full line. It hits
 * while it shows, and each target in `impacts` has taken its one hit.
 */
export interface BeamFlash {
  readonly damage: number;
  readonly from: Vec;
  readonly to: Vec;
  readonly impacts: BeamImpact[];
  age: number;
}

/**
 * The line a shown Phaser beam draws and hits along, Ada's or an enemy's: from the gun's current
 * muzzle to its fire-time endpoint, which stays fixed in the world.
 */
export function shownBeam(flight: FlightState, muzzle: Vec, end: Vec): { from: Vec; to: Vec } {
  return { from: muzzle, to: worldPoint(flightWorldContext(flight), muzzle, end) };
}

/** The line a beam draws and hits along: Ada's current nose to its fire-time endpoint. */
export function drawnBeamFlash(flight: FlightState, flash: BeamFlash): { from: Vec; to: Vec } {
  return shownBeam(flight, nosePoint(flight.facing, flight.player), flash.to);
}
const beamFlashes = new WeakMap<FlightState, BeamFlash[]>();

/** A missile blast's visible flash at its impact, view-only and never saved. */
export interface BlastFlash extends Vec {
  radius: number;
  age: number;
}
export interface ProjectileImpact extends Vec {
  readonly family?: ImpactFamily;
  readonly direction?: Vec;
  readonly id: string;
  readonly targetId: string;
  age: number;
}
export interface ProvocationPulse extends Vec {
  age: number;
  kind: "provocation";
}
const provocationPulses = new WeakMap<FlightState, ProvocationPulse[]>();

export function activeProvocationPulses(flight: FlightState): readonly ProvocationPulse[] {
  return provocationPulses.get(flight) ?? [];
}

export function recordProvocationPulse(flight: FlightState, { x, y }: Vec): void {
  const pulses = provocationPulses.get(flight) ?? [];
  pulses.push({ age: 0, kind: "provocation", x, y });
  provocationPulses.set(flight, pulses);
}

const projectileImpacts = new WeakMap<FlightState, ProjectileImpact[]>();
/** Short-lived contact records survive consumed shots so feedback retains the actual hit point. */
export function activeProjectileImpacts(flight: FlightState): readonly ProjectileImpact[] {
  return projectileImpacts.get(flight) ?? [];
}
const blastFlashes = new WeakMap<FlightState, BlastFlash[]>();
/** How long a blast shows: the longest blast effect, the Heavy Missile's 340 ms. */
export const BLAST_FLASH_SECONDS = 0.34;

/** The flight's beams still showing, and ended ones whose last spark still plays. */
export function activeBeamFlashes(flight: FlightState): readonly BeamFlash[] {
  return beamFlashes.get(flight) ?? [];
}

const impactViewIds = new WeakMap<object, string>();
let nextImpactViewId = 0;
function impactViewId(entry: object): string {
  let id = impactViewIds.get(entry);
  if (id === undefined) {
    id = `impact:${nextImpactViewId++}`;
    impactViewIds.set(entry, id);
  }
  return id;
}

/** Explicit family snapshots for the existing contact renderer and Art's procedural fixture. */
export function activeWeaponImpacts(flight: FlightState): readonly WeaponImpact[] {
  return [
    ...activeProjectileImpacts(flight).flatMap((impact): WeaponImpact[] =>
      impact.family && impact.family !== "missile" ? [{ ...impact, family: impact.family }] : [],
    ),
    ...activeBlastFlashes(flight).map((flash): WeaponImpact => ({
      ...flash,
      blastRadius: flash.radius,
      family: "missile",
      id: impactViewId(flash),
    })),
    ...activeBeamFlashes(flight).flatMap((flash) =>
      flash.impacts.filter(sparking).map((impact): WeaponImpact => ({
        ...worldPoint(flightWorldContext(flight), flight.player, impact),
        age: impact.age,
        direction: impact.direction,
        family: "phaserRings",
        id: impactViewId(impact),
        targetId: impact.targetId,
      })),
    ),
  ];
}

const sparking = (impact: BeamImpact) => impact.age < BEAM.sparkSeconds;

/** The flight's blast flashes still showing. */
export function activeBlastFlashes(flight: FlightState): readonly BlastFlash[] {
  return blastFlashes.get(flight) ?? [];
}

export function ageFlashes(dt: number, flight: FlightState): void {
  const provocation = provocationPulses.get(flight);
  if (provocation) {
    for (const pulse of provocation) {
      pulse.age += dt;
    }
    provocationPulses.set(
      flight,
      provocation.filter((pulse) => pulse.age < 0.65),
    );
  }
  const impacts = projectileImpacts.get(flight) ?? [];
  for (const impact of impacts) {
    impact.age += dt;
  }
  projectileImpacts.set(
    flight,
    impacts.filter((impact) => impact.age < 0.65),
  );
  const beams = beamFlashes.get(flight);
  if (beams) {
    for (const flash of beams) {
      flash.age += dt;
      for (const impact of flash.impacts) {
        impact.age += dt;
      }
    }
    beamFlashes.set(
      flight,
      beams.filter((flash) => flash.age < BEAM.flashSeconds || flash.impacts.some(sparking)),
    );
  }
  const blasts = blastFlashes.get(flight);
  if (blasts) {
    blasts.forEach((flash) => (flash.age += dt));
    blastFlashes.set(
      flight,
      blasts.filter((flash) => flash.age < BLAST_FLASH_SECONDS),
    );
  }
}

export function recordProjectileImpact(flight: FlightState, impact: ProjectileImpact): void {
  const impacts = projectileImpacts.get(flight) ?? [];
  impacts.push(impact);
  projectileImpacts.set(flight, impacts);
}

export function recordBlastFlash(flight: FlightState, flash: BlastFlash): void {
  const blasts = blastFlashes.get(flight) ?? [];
  blasts.push(flash);
  blastFlashes.set(flight, blasts);
}

/** Ends Ada's beams, whose endpoints stay behind when she travels. */
export function clearBeamFlashes(flight: FlightState): void {
  beamFlashes.delete(flight);
}

export function recordBeamFlash(flight: FlightState, flash: BeamFlash): void {
  const flashes = beamFlashes.get(flight) ?? [];
  flashes.push(flash);
  beamFlashes.set(flight, flashes);
}
