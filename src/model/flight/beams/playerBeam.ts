import { ROUTE_POSITION } from "../../../data/galaxies.ts";
import type { GameContent, Vec } from "../../../data/types.ts";
import { BEAM, type WeaponDefinition } from "../../../data/weaponCatalog.ts";
import { magnitude } from "../../../lib/index.ts";
import { cloaked } from "../../ai/index.ts";
import { type Parts, rayCircle } from "../../convex.ts";
import { ENEMY_DRAWN_REACH, enemyHull, enemyPartOutline } from "../../enemyBody.ts";
import { MINE_PARTS } from "../../mineShape.ts";
import { direction } from "../../shipPhysics.ts";
import type { FlightEvent, FlightState, SpaceObject } from "../../types.ts";
import { flightWorldContext, worldPoint } from "../../world/index.ts";
import { isExplorationWreck } from "../destruction.ts";
import { liveParts, partReach } from "../enemyHitGeometry.ts";
import { flightAudio, minePopCue } from "../flightAudio.ts";
import {
  activeBeamFlashes,
  type BeamFlash,
  drawnBeamFlash,
  recordBeamFlash,
} from "../impactFeedback.ts";
import { armed } from "../mines.ts";
import { projectileContact } from "../projectileContact.ts";
import { farScenery, type SceneryResolution } from "../sceneryResolution.ts";
import { beamPoint, outlineBeamStrike, sceneryEntry } from "./beamContact.ts";

interface PlayerBeamContact {
  readonly hit: (
    content: GameContent,
    amount: number,
    part: string | null,
    object: SpaceObject,
    flight: FlightState,
    events: FlightEvent[],
  ) => void;
  readonly scenery: SceneryResolution;
}

/** Fires Ada's beam from `origin`, which hits at once and for as long as it shows. */
export function fireBeam(
  contact: PlayerBeamContact,
  content: GameContent,
  flight: FlightState,
  events: FlightEvent[],
  definition: WeaponDefinition,
  aim: Vec,
  origin: Vec,
): void {
  const span = magnitude(aim);
  // The beam reaches the Phaser's fixed reach from Ada's nose.
  const range = definition.beamRange ?? 0;
  if (!span || range <= 0) {
    return;
  }
  flightAudio(flight).playerRelease = "phaser";
  const flash: BeamFlash = {
    age: 0,
    damage: content.tuning.flight.playerShotDamage * definition.damageRatio,
    from: origin,
    impacts: [],
    to: beamPoint(origin, { x: aim.x / span, y: aim.y / span }, range),
  };
  recordBeamFlash(flight, flash);
  strikeAlong(contact, content, flight, events, flash, flash);
}

/** Hits what has come onto each of Ada's beams, along the line it draws this step. */
export function stepPlayerBeams(
  contact: PlayerBeamContact,
  content: GameContent,
  flight: FlightState,
  events: FlightEvent[],
): void {
  for (const flash of activeBeamFlashes(flight)) {
    if (flash.age < BEAM.flashSeconds) {
      strikeAlong(contact, content, flight, events, flash, drawnBeamFlash(flight, flash));
    }
  }
}

/** Hits each target on the line that the beam has not hit yet, nearest first. */
function strikeAlong(
  { hit, scenery: projectileScenery }: PlayerBeamContact,
  content: GameContent,
  flight: FlightState,
  events: FlightEvent[],
  flash: BeamFlash,
  { from: origin, to }: { readonly from: Vec; readonly to: Vec },
): void {
  const { drawnOf, frameOf, kinds: SCENERY } = projectileScenery;
  const along = { x: to.x - origin.x, y: to.y - origin.y };
  const range = magnitude(along);
  if (!range) {
    return;
  }
  const heading = { x: along.x / range, y: along.y / range };
  const middle = beamPoint(origin, heading, range / 2);
  const world = flightWorldContext(flight);
  const halfWidth = BEAM.halfWidth;
  type Contact = { at: number; part: string | null; point: Vec };
  const line = { halfWidth, heading, origin, range };
  const outlineStrike = (center: Vec, outline: Parts) =>
    outlineBeamStrike(line, worldPoint(world, origin, center), outline);
  const circleStrike = (center: Vec, radius: number) => {
    const image = worldPoint(world, origin, center);
    const at = rayCircle(origin, heading, range, image, radius + halfWidth);
    if (at === null) {
      return null;
    }
    const point = beamPoint(origin, heading, at);
    const normal = { x: point.x - image.x, y: point.y - image.y };
    return { at, point: beamPoint(image, magnitude(normal) ? direction(normal) : heading, radius) };
  };
  const struck = (id: string) => flash.impacts.some(({ targetId }) => targetId === id);
  const strikes: (Contact & { object: SpaceObject })[] = [];
  for (const object of flight.objects) {
    if (object.hp <= 0) {
      continue;
    }
    if (SCENERY.includes(object.kind)) {
      if (farScenery(world, range / 2 + halfWidth, middle, object) || struck(object.id)) {
        continue;
      }
      const at = sceneryEntry(
        flight,
        origin,
        heading,
        range,
        frameOf(flight, object),
        drawnOf(flight, object),
        halfWidth,
        object,
      );
      if (at !== null) {
        const sample = beamPoint(origin, heading, at);
        const point = projectileContact(projectileScenery, flight, object, sample, halfWidth);
        strikes.push({ at, object, part: null, point });
      }
    } else if (
      object.kind === "enemy" &&
      object.enemy &&
      !object.enemy.salvaged &&
      !cloaked(object.enemy) &&
      !isExplorationWreck(flight, object) &&
      !struck(object.id)
    ) {
      const reach = Math.max(ENEMY_DRAWN_REACH, object.radius) * Math.SQRT2 + halfWidth;
      if (rayCircle(origin, heading, range, worldPoint(world, origin, object), reach) === null) {
        continue;
      }
      const position = ROUTE_POSITION[flight.galaxy];
      const hull = enemyHull(object.enemy, position);
      const body = hull ? outlineStrike(object, hull) : circleStrike(object, object.radius);
      let first: Contact | null = body && { ...body, part: null };
      for (const part of liveParts(content, flight.galaxy, object)) {
        const outline = enemyPartOutline(position, object.enemy, part.id);
        const strike = outline
          ? outlineStrike(object, outline)
          : circleStrike(part, partReach(content));
        // A live hardpoint wins a tie with its hull, as for the original beam.
        if (
          strike &&
          (!first || strike.at < first.at || (strike.at === first.at && first.part === null))
        ) {
          first = { ...strike, part: part.id };
        }
      }
      if (first) {
        strikes.push({ ...first, object });
      }
    }
  }
  const land = (point: Vec, targetId: string) =>
    flash.impacts.push({ age: 0, direction: heading, targetId, x: point.x, y: point.y });
  for (const mine of flight.mines) {
    const strike = armed(mine) && outlineStrike(mine, MINE_PARTS);
    if (strike) {
      mine.end = { age: 0, kind: "pop" };
      minePopCue(flight, mine);
      land(strike.point, mine.id);
    }
  }
  for (const strike of strikes.sort((a, b) => a.at - b.at)) {
    land(strike.point, strike.object.id);
    hit(content, flash.damage, strike.part, strike.object, flight, events);
  }
}
