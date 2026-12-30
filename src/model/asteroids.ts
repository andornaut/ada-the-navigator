import { modulo } from "@andornaut/game-kit/runtime/numbers";

import {
  ASTEROID_ART,
  type AsteroidArt,
  type AsteroidArtCatalog,
  type AsteroidSize,
  type CrystalFlag,
  type CrystalSelection,
} from "../data/asteroidCatalog.ts";
import { GALAXY_ID } from "../data/galaxies.ts";
import { MOVING_ROCK_TOP_SPEED, MOVING_ROCKS } from "../data/spawnTargets.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { add, dot, fromScreen, hashUnit, scale, subtract, toScreen } from "../lib/index.ts";
import {
  closestOnSegment,
  type Contact,
  grown,
  type Parts,
  partsReach,
  segmentNearParts,
  unionContact,
  worldContact,
  worldParts,
} from "./convex.ts";
import type { SpaceObject } from "./types.ts";
import { type WorldContext, worldPoint } from "./world/index.ts";

export type { Contact } from "./convex.ts";

/**
 * A scenery contact with its world `point`: the point of the body or circle deepest inside the
 * obstacle, where the two overlap.
 */
export interface SceneryContact extends Contact {
  readonly point: Vec;
}

/** A screen contact in world units, its point at screen offset `at` from `object`. */
function screenSceneryContact(object: Vec, at: Vec, screen: Contact): SceneryContact {
  return { ...worldContact(screen), point: add(object, fromScreen(at)) };
}

/** The body's vertex farthest along `direction`. */
function supportPoint(direction: Vec, body: Parts): Vec {
  let best = body[0]![0]!;
  for (const part of body) {
    for (const vertex of part) {
      if (dot(vertex, direction) > dot(best, direction)) {
        best = vertex;
      }
    }
  }
  return best;
}

/**
 * A rock as drawn: one silhouette per frame, convex parts in screen px from the object's
 * projected position (the sprite pivot), with the farthest point over all frames as `reach`.
 */
export interface Silhouette {
  readonly frames: readonly Parts[];
  readonly reach: number;
}
/**
 * An asteroid in world units (art/asteroids.md "Footprint"): one footprint per drawn frame,
 * convex parts as offsets from the object position, with the widest frame's radius for the
 * broad phase and placement, and its drawn silhouette, which shots hit.
 */
export interface AsteroidShape {
  readonly id: string;
  readonly size: AsteroidSize;
  readonly radius: number;
  readonly frames: readonly Parts[];
  readonly silhouette: Silhouette;
  readonly spin: AsteroidArt["spin"];
}
/**
 * A rock's drawn silhouette: each frame's `collision` parts moved from frame px to display px
 * from the pivot, where the sprite's origin sits on the object's projected position.
 */
export function silhouette(art: AsteroidArt): Silhouette {
  const scaleX = art.display.width / art.frame.width;
  const scaleY = art.display.height / art.frame.height;
  const originX = art.pivot.x * art.frame.width;
  const originY = art.pivot.y * art.frame.height;
  const frames = art.frames.map((frame) =>
    frame.collision.map((part) =>
      part.map((at) => ({ x: (at.x - originX) * scaleX, y: (at.y - originY) * scaleY })),
    ),
  );
  return { frames, reach: Math.max(...frames.map(partsReach)) };
}

export function asteroidShape(art: AsteroidArt): AsteroidShape {
  return {
    frames: art.frames.map((frame) => frame.footprint),
    id: art.id,
    radius: art.footprintRadius,
    silhouette: silhouette(art),
    size: art.size,
    spin: art.spin,
  };
}

export function asteroidShapes(catalog: AsteroidArtCatalog): ReadonlyMap<string, AsteroidShape> {
  return new Map(catalog.asteroids.map((art) => [art.id, asteroidShape(art)]));
}

export const ASTEROID_SHAPES = asteroidShapes(ASTEROID_ART);

/** The crystal rocks' silhouettes by variant id: an ore-field rock's crystals stick out of it. */
const CRYSTAL_SILHOUETTES: ReadonlyMap<string, Silhouette> = new Map(
  ASTEROID_ART.crystals.rocks.map((art) => [art.id, silhouette(art)]),
);

/**
 * Clamp magnitude to the rock's size limit while preserving its heading: its size's top launch
 * speed, scaled by `maximum` over the fastest top.
 */
export function cappedAsteroidVelocity(maximum: number, size: AsteroidSize, velocity: Vec): Vec {
  const limit = (maximum * MOVING_ROCKS.speed[size][1]) / MOVING_ROCK_TOP_SPEED;
  const speed = Math.hypot(velocity.x, velocity.y);
  return speed > limit
    ? { x: (velocity.x * limit) / speed, y: (velocity.y * limit) / speed }
    : { ...velocity };
}

/** One galaxy's ordinary crystal rule: the plain shapes it applies to, by id. */
export interface PlacedCrystals {
  readonly salt: string;
  readonly share: number;
  readonly shapes: readonly string[];
  readonly value: CrystalFlag;
}

/**
 * Art's ordinary crystal selection for a galaxy (art/asteroids.md "Crystal rocks"), resolved to
 * the plain shapes of its sizes; undefined in a galaxy it excepts.
 */
export function galaxyCrystals(
  selection: CrystalSelection,
  galaxy: GalaxyNumber,
): PlacedCrystals | undefined {
  const { except, salt, share, sizes, value } = selection.ordinary;
  if (except.includes(GALAXY_ID[galaxy])) {
    return undefined;
  }
  const shapes = [...ASTEROID_SHAPES.values()]
    .filter((shape) => sizes.includes(shape.size))
    .map((shape) => shape.id);
  return { salt, shapes, share, value };
}

/**
 * An ordinary placed rock's crystals flag: the rule's value for a rock of one of its shapes whose
 * unit under the world seed, its placement id and the rule's salt is below its share; otherwise
 * absent. A moving rock passes its placed rock's id, so it keeps that rock's flag.
 */
export function placedRockCrystals(
  rule: PlacedCrystals | undefined,
  seed: number,
  rock: { readonly id: string; readonly shape: string },
): CrystalFlag | undefined {
  return rule && rule.shapes.includes(rock.shape) && hashUnit(seed, rock.id, rule.salt) < rule.share
    ? rule.value
    : undefined;
}

/**
 * The frame a rock shows and collides with at `seconds` of flight (art/asteroids.md
 * "Classes"): one rate per rock within its spin range and one direction, both from the level
 * seed, so frame floor(angle / step) mod count plays ascending or descending. A rock with a
 * start frame begins on it. Still rocks show frame 0; reduced motion holds the start frame, or 0.
 */
export function rockFrame(
  shape: { readonly frames: readonly unknown[]; readonly spin: AsteroidShape["spin"] },
  seed: number,
  reducedMotion: boolean,
  id: string,
  seconds: number,
  start?: number,
): number {
  if (!shape.spin || shape.frames.length < 2) {
    return 0;
  }
  const count = shape.frames.length;
  if (reducedMotion) {
    return start === undefined ? 0 : modulo(count, start);
  }
  const [slow, fast] = shape.spin.degPerSecond;
  const rate = slow + hashUnit(seed, id, "spin-rate") * (fast - slow);
  const direction = hashUnit(seed, id, "spin-direction") < 0.5 ? -1 : 1;
  // A start frame begins the turn mid-frame, so it shows that frame at time 0.
  const phase =
    start === undefined ? hashUnit(seed, id, "spin-phase") * 360 : ((start + 0.5) * 360) / count;
  const angle = phase + direction * rate * seconds;
  const turned = modulo(360, angle);
  return Math.floor(turned / (360 / shape.frames.length)) % shape.frames.length;
}

export function sceneryShape(object: Pick<SpaceObject, "asteroid">): AsteroidShape | null {
  return object.asteroid ? (ASTEROID_SHAPES.get(object.asteroid) ?? null) : null;
}

/** Size class of a rock: its asteroid variant's size; a plain circle rock counts as small. */
export function asteroidSize(object: SpaceObject): AsteroidSize {
  return sceneryShape(object)?.size ?? "small";
}

/**
 * A scenery object's solid silhouette, its asteroid shape's, which ships meet and routes avoid;
 * null for a circle obstacle.
 */
export function scenerySilhouette(object: Pick<SpaceObject, "asteroid">): Silhouette | null {
  return sceneryShape(object)?.silhouette ?? null;
}

/**
 * A scenery object's silhouette as drawn, with the crystals that stick out of an ore-field rock:
 * shots meet it. Ships do not, so crystals never narrow the way between rocks.
 */
export function drawnSilhouette(
  object: Pick<SpaceObject, "asteroid" | "crystals">,
): Silhouette | null {
  const variants = object.asteroid && ASTEROID_ART.crystals.variants[object.asteroid];
  const variant = variants && object.crystals && variants[object.crystals];
  return (variant && CRYSTAL_SILHOUETTES.get(variant)) || scenerySilhouette(object);
}

const WORLD_REACH = new WeakMap<Silhouette, number>();
/**
 * A silhouette's radius on the world plane: the farthest point of any frame's outline from the
 * pivot, as the world offset that projects to it.
 */
export function silhouetteWorldReach(drawn: Silhouette): number {
  let reach = WORLD_REACH.get(drawn);
  if (reach === undefined) {
    reach = Math.max(...drawn.frames.map((parts) => partsReach(worldParts(parts))));
    WORLD_REACH.set(drawn, reach);
  }
  return reach;
}

const AREA = new WeakMap<Silhouette, number>();
/** The summed area of convex parts, counting the slivers where parts meet at a seam twice. */
export function partsArea(parts: Parts): number {
  let total = 0;
  for (const part of parts) {
    let twice = 0;
    part.forEach((at, index) => {
      const next = part[(index + 1) % part.length]!;
      twice += at.x * next.y - next.x * at.y;
    });
    total += Math.abs(twice) / 2;
  }
  return total;
}

/**
 * A silhouette's drawn area in screen px, averaged over its frames: each frame's convex parts'
 * areas summed, counting the slivers where parts meet at a seam twice.
 */
export function silhouetteArea(drawn: Silhouette): number {
  let area = AREA.get(drawn);
  if (area === undefined) {
    let total = 0;
    for (const parts of drawn.frames) {
      total += partsArea(parts);
    }
    area = total / drawn.frames.length;
    AREA.set(drawn, area);
  }
  return area;
}

/**
 * The radius a clearance stated as radius plus a margin measures (gameplay/rules.md): a drawn
 * rock's silhouette radius on the world plane, over all its frames; else the object's radius.
 */
export function placementRadius(object: Pick<SpaceObject, "asteroid" | "kind" | "radius">): number {
  const drawn = scenerySilhouette(object);
  return drawn ? silhouetteWorldReach(drawn) : object.radius;
}

/**
 * Deepest overlap of a body with a scenery object, or null when they do not touch. A rock is met
 * where it is drawn: the body's offset is projected to the screen and tested against the frame's
 * silhouette grown by `radius` screen px, and the contact comes back in world units. A circle
 * obstacle meets a world circle of `radius`. `drawn` defaults to the object's rock silhouette;
 * a caller passes another drawn object's, such as traveling debris.
 */
export function sceneryContact(
  object: SpaceObject,
  center: Vec,
  radius: number,
  frame = 0,
  drawn = scenerySilhouette(object),
): SceneryContact | null {
  const dx = center.x - object.x;
  const dy = center.y - object.y;
  if (!drawn) {
    const gap = Math.hypot(dx, dy);
    if (gap >= object.radius + radius) {
      return null;
    }
    const normal = gap > 1e-9 ? { x: dx / gap, y: dy / gap } : { x: 1, y: 0 };
    return {
      depth: object.radius + radius - (gap > 1e-9 ? gap : 0),
      normal,
      point: subtract(center, scale(radius, normal)),
    };
  }
  const screen = toScreen({ x: dx, y: dy });
  if (Math.hypot(screen.x, screen.y) >= drawn.reach + radius) {
    return null;
  }
  const contact = unionContact(drawn.frames[frame] ?? drawn.frames[0]!, screen, radius);
  // The circle's point deepest inside the outline, against the normal from its centre.
  return (
    contact &&
    screenSceneryContact(object, subtract(screen, scale(radius, contact.normal)), contact)
  );
}

/**
 * Deepest overlap of a drawn body, its outline in screen px from `center`, with a scenery object,
 * or null when they do not touch. Against a rock the outlines meet on the screen, as the body's
 * position against the rock frame's silhouette grown by the body; against a circle obstacle the
 * body's outline meets the world circle. A `margin` grows the contact, in screen px against a
 * rock and world units against a circle. The contact pushes the body, in world units.
 */
export function sceneryBodyContact(
  object: SpaceObject,
  center: Vec,
  body: Parts,
  frame = 0,
  margin = 0,
  drawn = scenerySilhouette(object),
): SceneryContact | null {
  if (!drawn) {
    const reach = object.radius + margin;
    const contact = unionContact(
      worldParts(body),
      { x: object.x - center.x, y: object.y - center.y },
      reach,
    );
    if (!contact) {
      return null;
    }
    // The normal runs from the body toward the circle's centre, whose nearest body point lies
    // `reach - depth` from it.
    const { depth, normal } = contact;
    return {
      depth,
      normal: { x: -normal.x, y: -normal.y },
      point: subtract(object, scale(reach - depth, normal)),
    };
  }
  const screen = toScreen({ x: center.x - object.x, y: center.y - object.y });
  if (Math.hypot(screen.x, screen.y) >= drawn.reach + partsReach(body) + margin) {
    return null;
  }
  const contact = unionContact(
    grown(drawn.frames[frame] ?? drawn.frames[0]!, body),
    screen,
    margin,
  );
  if (!contact) {
    return null;
  }
  // The body's vertex deepest into the outline, against the escape normal.
  const deepest = supportPoint(scale(-1, contact.normal), body);
  return screenSceneryContact(object, add(screen, deepest), contact);
}

/**
 * World units from a scenery object's position beyond which a body of `radius` cannot touch it:
 * a screen offset of length r comes from a world offset of at most r * sqrt(2).
 */
export function sceneryBound(
  object: SpaceObject,
  radius: number,
  drawn = scenerySilhouette(object),
): number {
  return drawn ? (drawn.reach + radius) * Math.SQRT2 : object.radius + radius;
}

/**
 * Whether a segment passes within `inflate` of a scenery object where it is drawn: the projected
 * segment against the frame's silhouette in screen px, or a world circle for a circle obstacle.
 */
export function sceneryBlocksSegment(
  object: SpaceObject,
  start: Vec,
  end: Vec,
  inflate: number,
  frame = 0,
  drawn = scenerySilhouette(object),
): boolean {
  const nearest = closestOnSegment(object, start, end);
  if (
    Math.hypot(nearest.x - object.x, nearest.y - object.y) >= sceneryBound(object, inflate, drawn)
  ) {
    return false;
  }
  if (!drawn) {
    return true;
  }
  const a = toScreen({ x: start.x - object.x, y: start.y - object.y });
  const b = toScreen({ x: end.x - object.x, y: end.y - object.y });
  return segmentNearParts(drawn.frames[frame] ?? drawn.frames[0]!, a, b, inflate);
}

/**
 * Translate only the obstacle anchor; authored parts and entity identity remain unchanged. An
 * image at the object's own coordinates (the same values, signed zeros included) is the object.
 */
function sceneryImage(context: WorldContext, reference: Vec, object: SpaceObject): SpaceObject {
  if (context.worldSide === undefined) {
    return object;
  }
  const image = worldPoint(context, reference, object);
  return Object.is(image.x, object.x) && Object.is(image.y, object.y)
    ? object
    : { ...object, ...image };
}

export function worldSceneryContact(
  context: WorldContext,
  object: SpaceObject,
  center: Vec,
  radius: number,
  frame = 0,
  drawn = scenerySilhouette(object),
): SceneryContact | null {
  return sceneryContact(sceneryImage(context, center, object), center, radius, frame, drawn);
}

export function worldSceneryBodyContact(
  context: WorldContext,
  object: SpaceObject,
  center: Vec,
  body: Parts,
  frame = 0,
  margin = 0,
  drawn = scenerySilhouette(object),
): SceneryContact | null {
  return sceneryBodyContact(
    sceneryImage(context, center, object),
    center,
    body,
    frame,
    margin,
    drawn,
  );
}

/** The caller supplies one continuous local sweep; its endpoints and outline vertices are not wrapped. */
export function worldSceneryBlocksSegment(
  context: WorldContext,
  object: SpaceObject,
  start: Vec,
  end: Vec,
  inflate: number,
  frame = 0,
  drawn = scenerySilhouette(object),
): boolean {
  const midpoint = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  return sceneryBlocksSegment(
    sceneryImage(context, midpoint, object),
    start,
    end,
    inflate,
    frame,
    drawn,
  );
}

/**
 * Reflect a velocity off a surface moving with `surface`: the approaching normal component
 * of the relative velocity reverses at `restitution`, at least `recoil`, and the tangential
 * component is kept, so a mover never stops against scenery.
 */
export function bounce(
  restitution: number,
  recoil: number,
  normal: Vec,
  surface: Vec,
  velocity: Vec,
): Vec {
  const relative = { x: velocity.x - surface.x, y: velocity.y - surface.y };
  const approach = relative.x * normal.x + relative.y * normal.y;
  if (approach >= 0) {
    return velocity;
  }
  const away = Math.max(-approach * restitution, recoil);
  return {
    x: surface.x + relative.x - approach * normal.x + away * normal.x,
    y: surface.y + relative.y - approach * normal.y + away * normal.y,
  };
}

/** Position and velocity on a drift path at flight time `time`. */
export function orbitMotion(
  time: number,
  orbit: NonNullable<SpaceObject["orbit"]>,
): { position: Vec; velocity: Vec } {
  const angle = orbit.phase + orbit.rate * time;
  const speed = orbit.radius * orbit.rate;
  return {
    position: {
      x: orbit.x + Math.cos(angle) * orbit.radius,
      y: orbit.y + Math.sin(angle) * orbit.radius,
    },
    velocity: { x: -Math.sin(angle) * speed, y: Math.cos(angle) * speed },
  };
}

/** Reflect a direction about a surface it points into; directions already leaving are kept. */
export function reflectDirection(normal: Vec, direction: Vec): Vec {
  const into = direction.x * normal.x + direction.y * normal.y;
  if (into >= 0) {
    return direction;
  }
  const x = direction.x - 2 * into * normal.x;
  const y = direction.y - 2 * into * normal.y;
  const scale = Math.hypot(x, y) || 1;
  return { x: x / scale, y: y / scale };
}
