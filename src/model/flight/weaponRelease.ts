import type { GameContent, Vec } from "../../data/types.ts";
import { weaponAt, type WeaponDefinition } from "../../data/weaponCatalog.ts";
import { noteAdaFired } from "../andromeda/lamps/index.ts";
import { nosePoint } from "../nose.ts";
import { pelletVariation, planPlayerVolley, type PlayerVolley } from "../playerProjectiles.ts";
import type { FlightEvent, FlightState, Shot } from "../types.ts";
import { type ImpactFamily, impactFamily } from "../weaponImpacts.ts";
import { AMMO_PER_ATTACK, ensureOwnedWeapons, spendAmmo } from "../weapons.ts";
import { flightEncounterSeed } from "../world/index.ts";
import { flightAudio } from "./flightAudio.ts";

type Strike = (
  content: GameContent,
  shot: Shot,
  flight: FlightState,
  events: FlightEvent[],
) => void;

interface WeaponReleaseContact {
  readonly fireBeam: (
    content: GameContent,
    flight: FlightState,
    events: FlightEvent[],
    definition: WeaponDefinition,
    aim: Vec,
    origin: Vec,
  ) => void;
  readonly strike: Strike;
}

export function firePlayerWeapon(
  contact: WeaponReleaseContact,
  content: GameContent,
  viewportWidth: number,
  aim: Vec,
  flight: FlightState,
  events: FlightEvent[],
): void {
  ensureOwnedWeapons(flight);
  noteAdaFired(flight);
  const weapon = flight.weapon;
  const definition = weaponAt(weapon, flight.levels.weapons[weapon]);
  const family = impactFamily(weapon);
  if ((weapon === "multiLaser" || weapon === "scattershot") && flight.ammo[weapon] === 0) {
    spendAmmo(flight, 0);
    events.push({ type: "outOfAmmo", weapon });
    return;
  }
  if (weapon !== "laser" && weapon !== "multiLaser" && spendAmmo(flight, AMMO_PER_ATTACK)) {
    events.push({ type: "outOfAmmo", weapon });
  }
  // Every shot and beam leaves the ship's nose for its heading; ranges run from there.
  const origin = nosePoint(flight.facing, flight.player);
  if (definition.projectileKind === "beam") {
    contact.fireBeam(content, flight, events, definition, aim, origin);
    flight.fireCooldown += definition.intervalSeconds;
    return;
  }
  const volley = releaseFriendlyVolley(
    contact.strike,
    flight.velocity,
    family,
    content,
    definition,
    origin,
    aim,
    viewportWidth,
    flight,
    events,
  );
  if (volley.projectiles.length) {
    flightAudio(flight).playerRelease = weapon;
  }
  flight.fireCooldown += volley.interval;
  // Release the full fan before spending its unit and potentially switching to Laser.
  if (weapon === "multiLaser" && spendAmmo(flight, AMMO_PER_ATTACK)) {
    events.push({ type: "outOfAmmo", weapon });
  }
}

/** The player's and an ally's shots share canonical damage, range and collision handling. */
export function releaseFriendlyVolley(
  strike: Strike,
  inheritedVelocity: Vec,
  family: ImpactFamily,
  content: GameContent,
  definition: WeaponDefinition,
  origin: Vec,
  aim: Vec,
  viewportWidth: number,
  flight: FlightState,
  events: FlightEvent[],
  shooter: "ada" | "ally" = "ada",
): PlayerVolley {
  const seed = flightEncounterSeed(flight);
  const firstId = flight.nextId;
  const volley = planPlayerVolley(definition, {
    aim,
    baseDamage: content.tuning.flight.playerShotDamage,
    baseLifetime: content.tuning.flight.projectileLifetime,
    baseSpeed: content.tuning.flight.projectileSpeed,
    inheritedVelocity,
    origin,
    pelletVariation: (index) => pelletVariation(seed, `shot:${firstId + index}`),
    viewportWidth,
  });
  for (const { delay, ...projectile } of volley.projectiles) {
    const shot: Shot = {
      ...projectile,
      ...(shooter === "ally" ? { ally: true } : {}),
      effectFamily: family,
      enemy: false,
      hitIds: [],
      id: `shot:${flight.nextId++}`,
      piercing: false,
    };
    if (delay) {
      (flight.pendingPellets ??= []).push({ delay, shot });
    } else {
      flight.shots.push(shot);
      // A shot that starts inside an obstacle Ada is touching strikes it at once.
      strike(content, shot, flight, events);
    }
  }
  return volley;
}

/** Release committed Scattershot rows on the flight clock, with the rest of their slice to fly. */
export function releasePendingPellets(
  strike: Strike,
  content: GameContent,
  dt: number,
  flight: FlightState,
  events: FlightEvent[],
  shotDelays: Map<string, number>,
): void {
  if (!flight.pendingPellets) {
    return;
  }
  const waiting = [];
  for (const { delay, shot } of flight.pendingPellets) {
    if (delay - dt > 1e-9) {
      waiting.push({ delay: delay - dt, shot });
      continue;
    }
    flight.shots.push(shot);
    shotDelays.set(shot.id, Math.min(delay, dt));
    if (!shot.enemy) {
      strike(content, shot, flight, events);
    }
  }
  if (waiting.length) {
    flight.pendingPellets = waiting;
  } else {
    delete flight.pendingPellets;
  }
}
