import type { EdgeBox, Size } from "@andornaut/game-kit/runtime/rect";
import { NO_INSETS } from "@andornaut/game-kit/runtime/view/playView";
import { writeLayoutProperties } from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";
import { followFrameInsets } from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";

import { SCREEN } from "../../data/screen.ts";
import {
  type PlayLayout,
  playLayout,
  VIEW_PROPERTIES,
  VIEW_SCALE_EVENT,
  viewProperties,
} from "../layout/core/index.ts";

export { type PlayLayout, VIEW_SCALE_EVENT } from "../layout/core/index.ts";
export { readUnit as readViewUnit } from "@andornaut/game-kit/runtime/web/ui/dom/viewUnits";

// Keeps host's view properties current from the canvas's display size (Phaser's scale manager
// displaySize, its CSS box) and the page frame's safe-area insets. update measures and applies,
// writing only on a change (the kit's writeLayoutProperties, behind a per-frame comparison of the
// values); call it before each frame draws. An inset change applies at once, also while the
// render loop is stopped. update returns the layout in effect.
export function createViewScaleBridge(
  host: HTMLElement,
  displaySize: Size,
): { readonly dispose: () => void; readonly update: () => PlayLayout } {
  host.style.setProperty("--ui-unit", `var(${VIEW_PROPERTIES.unit}, 1)`);
  let applied = "";
  let cssInsets: EdgeBox = NO_INSETS;
  let current: PlayLayout;
  const update = (): PlayLayout => {
    const size = { height: displaySize.height, width: displaySize.width };
    if (!(size.width > 0 && size.height > 0)) {
      return current;
    }
    const next = playLayout(cssInsets, size);
    const properties = viewProperties(next);
    const key = properties.map(([, value]) => value).join();
    current = next;
    if (key !== applied) {
      applied = key;
      if (writeLayoutProperties(Object.fromEntries(properties), host)) {
        window.dispatchEvent(new Event(VIEW_SCALE_EVENT));
      }
    }
    return current;
  };
  // The follower reports the current insets at once, before the first layout exists.
  let following = false;
  const stopInsets = followFrameInsets(host.ownerDocument, (insets) => {
    cssInsets = insets;
    if (following) {
      update();
    }
  });
  following = true;
  current = playLayout(cssInsets, SCREEN);
  return { dispose: stopInsets, update };
}
