import { lerp } from "@andornaut/game-kit/runtime/numbers";

import type { AsteroidArtCatalog, BackdropSprite } from "../data/asteroidCatalog.ts";
import type { OreFieldDressing } from "../data/oreFieldLayouts.ts";
import { hashUnit } from "../lib/index.ts";
import { type DrawnBox, drawnBox } from "./drawOrder.ts";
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

/** The scenery of one field, back to front, from its id and the world's seed. */
export function dressField(
  { backdrop: { sprites } }: Pick<AsteroidArtCatalog, "backdrop">,
  rules: OreFieldDressing,
  seed: number,
  id: string,
): readonly DressingRock[] {
  // Its rolls are named for the layer behind play, which keeps every rock's place.
  const roll = (salt: string) => hashUnit(seed, id, `dressing-far-${salt}`);
  const [fewest, most] = rules.count;
  const count = fewest + Math.floor(roll("count") * (most - fewest + 1));
  return Array.from({ length: count }, (_, index) => {
    // The square root spreads them evenly by area.
    const radius = rules.radius * Math.sqrt(roll(`${index}-radius`));
    const angle = roll(`${index}-angle`) * Math.PI * 2;
    const at = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
    const sprite = sprites[Math.floor(roll(`${index}-sprite`) * sprites.length)]!;
    const width = lerp(rules.width[0], rules.width[1], roll(`${index}-width`));
    const height = (width * sprite.display.height) / sprite.display.width;
    const [x, y] = [screenX(at), screenY(at)];
    const { x: originX, y: originY } = sprite.pivot;
    const box = drawnBox({ displayHeight: height, displayWidth: width, originX, originY, x, y });
    return { box, height, sprite, width, x, y };
  }).sort((a, b) => a.y - b.y);
}
