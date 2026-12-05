import type { Vec } from "../data/types.ts";

/**
 * Whether object shows on Ada's screen: the view's isometric projection around her, with its hull.
 * The view is the 720x360 play view.
 */
export function onScreen(
  view: { readonly height: number; readonly width: number },
  player: Vec,
  object: Vec & { readonly radius: number },
): boolean {
  const dx = object.x - player.x;
  const dy = object.y - player.y;
  return (
    Math.abs(dx - dy) <= view.width / 2 + object.radius &&
    Math.abs((dx + dy) / 2) <= view.height / 2 + object.radius
  );
}
