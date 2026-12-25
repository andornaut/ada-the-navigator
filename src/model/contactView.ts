import { CONTACT_VIEW_MARGIN, WIDEST_VIEW } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { onScreen } from "./viewport.ts";
import { type WorldContext, worldDelta } from "./world/index.ts";

/**
 * Whether an outline of `reach` screen px around `object` comes within `margin` of the widest view
 * around Ada. Moving objects meet one another only inside CONTACT_VIEW_MARGIN and pass through
 * everything outside it (gameplay/rules.md). It follows from positions alone, so it is the same
 * on every device and after Continue.
 */
export function nearView(
  world: WorldContext,
  player: Vec,
  reach: number,
  object: Vec,
  margin: number = CONTACT_VIEW_MARGIN,
): boolean {
  return onScreen(
    WIDEST_VIEW,
    { x: 0, y: 0 },
    { ...worldDelta(world, player, object), radius: reach + margin },
  );
}
