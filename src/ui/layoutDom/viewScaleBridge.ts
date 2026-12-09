import { writeLayoutProperties } from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";

import { SCREEN } from "../../data/screen.ts";
import {
  type PlayLayout,
  playLayout,
  type Size,
  VIEW_PROPERTIES,
  VIEW_SCALE_EVENT,
  viewProperties,
} from "../layout/core/index.ts";

export { type PlayLayout, VIEW_SCALE_EVENT } from "../layout/core/index.ts";
export { readUnit as readViewUnit } from "@andornaut/game-kit/runtime/web/ui/dom/viewUnits";

// Keeps host's view properties current from the canvas's display size (Phaser's scale manager
// displaySize, its CSS box). update measures and applies, writing only on a change (the kit's
// writeLayoutProperties, behind a per-frame comparison of the values); call it before each frame
// draws. It returns the layout in effect.
export function createViewScaleBridge(
  host: HTMLElement,
  displaySize: Size,
): { readonly dispose: () => void; readonly update: () => PlayLayout } {
  host.style.setProperty("--ui-unit", `var(${VIEW_PROPERTIES.unit}, 1)`);
  let applied = "";
  let current = playLayout(SCREEN);
  const update = (): PlayLayout => {
    const size = { height: displaySize.height, width: displaySize.width };
    if (!(size.width > 0 && size.height > 0)) {
      return current;
    }
    const next = playLayout(size);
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
  return { dispose: () => {}, update };
}
