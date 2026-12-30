import { lerp } from "@andornaut/game-kit/runtime/numbers";

import type { AsteroidArtCatalog, BackdropSprite } from "../data/asteroidCatalog.ts";
import type { OreFieldDressing } from "../data/oreFieldLayouts.ts";
import type { Vec } from "../data/types.ts";
import { hashUnit } from "../lib/index.ts";
import { drawnRockId, rockArt } from "./asteroidArt.ts";
import { type DrawnBox, drawnBox, overlaps } from "./drawOrder.ts";
import { screenX, screenY } from "./featureMesh.ts";

// The scenery rocks round an ore field (art/cartwheel-props.md "Dressing rocks"): backdrop sprites
// at seeded places that never change, in screen px about the field's centre.

export interface DressingRock {
  /** What it covers, in screen px about the field's centre. */
  readonly box: DrawnBox;
  readonly height: number;
  readonly sprite: BackdropSprite;
  readonly width: number;
  /** Its pivot, in screen px about the field's centre. */
  readonly x: number;
  readonly y: number;
}

export interface FieldDressing {
  /** Back to front. */
  readonly far: readonly DressingRock[];
  readonly near: readonly DressingRock[];
}

/** An ore field as its scenery is placed round it. */
export interface DressedField extends Vec {
  readonly id: string;
  /** A platform may stand here. */
  readonly platformSite: Vec;
  readonly rocks: readonly (Vec & { readonly asteroid: string })[];
}

/** Half the side of the box kept clear for a platform: its drawn half, 49, and its keyline. */
const PLATFORM_HALF = 52;
/** Places tried for a near rock before it is left out. */
const NEAR_TRIES = 12;
/** The part of its share of the ring that a near rock's place varies over, so none meet. */
const NEAR_SPREAD = 0.6;

/** What a play rock covers, in screen px, with its pivot `x` and `y` world units from the origin. */
export function rockBox(
  catalog: Pick<AsteroidArtCatalog, "crystals">,
  rock: Parameters<typeof drawnRockId>[1],
  at: Vec,
): DrawnBox | undefined {
  const art = rockArt(drawnRockId(catalog.crystals, rock));
  return (
    art &&
    drawnBox({
      displayHeight: art.display.height,
      displayWidth: art.display.width,
      originX: art.pivot.x,
      originY: art.pivot.y,
      x: screenX(at),
      y: screenY(at),
    })
  );
}

/**
 * The scenery of one field, from its id and the world's seed. A near rock's drawing keeps clear of
 * the field's rocks, its platform and the other near rocks: a place that is not is drawn again, and
 * the rock is left out when no try is clear.
 */
export function dressField(
  catalog: AsteroidArtCatalog,
  rules: OreFieldDressing,
  seed: number,
  field: DressedField,
): FieldDressing {
  const roll = (salt: string) => hashUnit(seed, field.id, `dressing-${salt}`);
  const { sprites } = catalog.backdrop;
  const between = ([low, high]: readonly [number, number], salt: string) =>
    lerp(low, high, roll(salt));
  const count = ([low, high]: readonly [number, number], salt: string) =>
    low + Math.floor(roll(salt) * (high - low + 1));
  const rock = (name: string, range: readonly [number, number], at: Vec): DressingRock => {
    const sprite = sprites[Math.floor(roll(`${name}-sprite`) * sprites.length)]!;
    const width = between(range, `${name}-width`);
    const height = (width * sprite.display.height) / sprite.display.width;
    const [x, y] = [screenX(at), screenY(at)];
    const { x: originX, y: originY } = sprite.pivot;
    const box = drawnBox({ displayHeight: height, displayWidth: width, originX, originY, x, y });
    return { box, height, sprite, width, x, y };
  };
  const polar = (angle: number, radius: number) => ({
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius,
  });

  const far = Array.from({ length: count(rules.far.count, "far-count") }, (_, index) => {
    const name = `far-${index}`;
    // The square root spreads them evenly by area.
    const radius = rules.radius * Math.sqrt(roll(`${name}-radius`));
    return rock(name, rules.far.width, polar(roll(`${name}-angle`) * Math.PI * 2, radius));
  }).sort((a, b) => a.y - b.y);

  const site = { x: field.platformSite.x - field.x, y: field.platformSite.y - field.y };
  const kept: DrawnBox[] = [
    {
      bottom: screenY(site) + PLATFORM_HALF,
      left: screenX(site) - PLATFORM_HALF,
      right: screenX(site) + PLATFORM_HALF,
      top: screenY(site) - PLATFORM_HALF,
    },
  ];
  const { oreField } = catalog.crystals.selection;
  for (const { asteroid, x, y } of field.rocks) {
    const at = { x: x - field.x, y: y - field.y };
    const box = rockBox(catalog, { asteroid, crystals: oreField }, at);
    if (box) {
      kept.push(box);
    }
  }
  const near: DressingRock[] = [];
  const total = count(rules.near.count, "near-count");
  const first = roll("near-angle");
  for (let index = 0; index < total; index++) {
    for (let attempt = 0; attempt < NEAR_TRIES; attempt++) {
      const name = `near-${index}`;
      const place = `${name}-${attempt}`;
      const share = first + index + roll(`${place}-angle`) * NEAR_SPREAD;
      const at = polar((share / total) * Math.PI * 2, between(rules.near.ring, `${place}-radius`));
      const placed = rock(name, rules.near.width, at);
      if (!kept.some((box) => overlaps(box, placed.box))) {
        kept.push(placed.box);
        near.push(placed);
        break;
      }
    }
  }
  return { far, near };
}
