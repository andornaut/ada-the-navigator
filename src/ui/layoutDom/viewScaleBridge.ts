import type { EdgeBox } from "@andornaut/game-kit/runtime/rect";
import { NO_INSETS } from "@andornaut/game-kit/runtime/view/playView";
import { writeLayoutProperties } from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";
import { followFrameInsets } from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";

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

// Follows the page frame's safe-area insets (Game Kit followFrameInsets) in CSS px. A document
// without the turned-frame stylesheet's --inset-* lengths has no insets.
function followInsets(document: Document, listener: (insets: EdgeBox) => void): () => void {
  try {
    return followFrameInsets(document, listener);
  } catch {
    listener(NO_INSETS);
    return () => {};
  }
}

// Keeps host's view properties current from the canvas's display size (Phaser's scale manager
// displaySize, its CSS box) and the page frame's safe-area insets. update measures and applies,
// writing only on a change (the kit's writeLayoutProperties, behind a per-frame comparison of the
// values); call it before each frame draws. It returns the layout in effect.
export function createViewScaleBridge(
  host: HTMLElement,
  displaySize: Size,
): { readonly dispose: () => void; readonly update: () => PlayLayout } {
  host.style.setProperty("--ui-unit", `var(${VIEW_PROPERTIES.unit}, 1)`);
  let applied = "";
  let cssInsets: EdgeBox = NO_INSETS;
  const stopInsets = followInsets(host.ownerDocument, (insets) => {
    cssInsets = insets;
  });
  let current = playLayout(cssInsets, SCREEN);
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
  return { dispose: stopInsets, update };
}
