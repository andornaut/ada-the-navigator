import { LOADING_LAYER } from "../../data/layout.ts";
import { edgeOffset, pixels, UNLISTED_COLOURS } from "./core/index.ts";

/** Above every game layer, the loading bar included, and outside the game area's bands. */
export const FPS_LAYER = LOADING_LAYER + 10;

/** CSS px in from the edge offsets (Game Kit ui.css --ui-edge-offset-*). */
export const FPS_INSET = 8;

/** The readout's box and monospace type, in device CSS px. */
const FPS_BOX = { lineHeight: 16, padding: { x: 6, y: 2 }, radius: 4, size: 12 } as const;

// The readout is sized in device CSS px, not the game area's logical px: it belongs to the device
// viewport. It keeps clear of the safe-area insets by Game Kit's edge offsets, which follow the
// frame turn.
export const FPS_STYLE = `
.ada-fps{
  position:absolute;
  right:calc(${edgeOffset("right")} + ${pixels(FPS_INSET)});
  bottom:calc(${edgeOffset("bottom")} + ${pixels(FPS_INSET)});
  z-index:${FPS_LAYER};
  padding:${pixels(FPS_BOX.padding.y)} ${pixels(FPS_BOX.padding.x)};
  border-radius:${pixels(FPS_BOX.radius)};
  background:${UNLISTED_COLOURS.fpsPanel};
  color:${UNLISTED_COLOURS.pageText};
  font:${pixels(FPS_BOX.size)}/${pixels(FPS_BOX.lineHeight)} ui-monospace,monospace;
  pointer-events:none
}`;
