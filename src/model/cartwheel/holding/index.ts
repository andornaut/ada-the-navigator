import { randomPick } from "@andornaut/game-kit/runtime/random";

import { HOLDING_LAYOUTS } from "../../../data/oreFieldLayouts.ts";
import { CARTWHEEL_STORY_SHIPS } from "../../../data/storyShips.ts";
import type { Vec } from "../../../data/types.ts";
import { hashUnit } from "../../../lib/index.ts";
import type { OreField } from "../../oreFields.ts";
import type { CartwheelRequiredSite } from "../sites/index.ts";

/**
 * The ore rocks round a holding point (gameplay/rules.md "Ore at the holding points"), in the shape
 * of an ore field so that they are mined and drawn as one. Its id is not an ore field's, so nothing
 * labels it, guards it or gathers there.
 */
export function holdingField(seed: number, { id, x, y }: CartwheelRequiredSite & Vec): OreField {
  const name = `holding:${id}`;
  // The layout's open lane, toward -X, turns to the hub.
  const out = CARTWHEEL_STORY_SHIPS.destinations[id];
  const turn = Math.atan2(out.y, out.x);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const layout = randomPick(() => hashUnit(seed, name, "layout"), HOLDING_LAYOUTS);
  return {
    id: name,
    platformSite: { x, y },
    rocks: layout.map(({ asteroid, frame, position }) => ({
      asteroid,
      spinStart: frame,
      x: x + position.x * cos - position.y * sin,
      y: y + position.x * sin + position.y * cos,
    })),
    turn,
    variantId: "holding",
    x,
    y,
  };
}
