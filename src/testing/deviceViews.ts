import type { EdgeBox } from "@andornaut/game-kit/runtime/rect";
import { logicalView, safeInsets, viewScale } from "@andornaut/game-kit/runtime/view/playView";
import { type LayoutView, layoutViews } from "@andornaut/game-kit/test/layoutViews";

import { SCREEN } from "../data/screen.ts";
import type { Size } from "../ui/layout/core/index.ts";

// The two layout verification views, Game Kit's layoutViews for a landscape game on the 720x360
// base. Logical layout depends only on the aspect (s = min(cssW / 720, cssH / 360)), so a 2:1
// screen gives the smallest logical view any screen gets; the notched phone is the narrowest
// usable notched iPhone in landscape, with its real safe-area insets. Runtime code reads the page
// frame's insets and never these values.

/** A verification view: its CSS viewport, device pixel ratio and safe-area insets in CSS px. */
export interface DeviceView {
  readonly cssInsets: EdgeBox;
  readonly devicePixelRatio: number;
  readonly name: string;
  readonly viewport: Size;
}

const deviceView = (name: string, view: LayoutView): DeviceView => ({
  cssInsets: view.insets,
  devicePixelRatio: view.devicePixelRatio,
  name,
  viewport: view.css,
});

const [base, notched] = layoutViews("landscape", SCREEN);

export const BASE_VIEW = deviceView("720x360", base);

export const NOTCH_VIEW = deviceView("874x402-notch", notched);

/** A device view's scale, logical view and safe-area insets in logical px. */
export function deviceLayout(device: DeviceView): {
  readonly insets: EdgeBox;
  readonly s: number;
  readonly view: Size;
} {
  const s = viewScale(SCREEN, device.viewport);
  return {
    insets: safeInsets(s, device.cssInsets),
    s,
    view: logicalView(SCREEN, device.viewport),
  };
}

/** The notched phone's logical view and insets: about 782.69x360, 55.52/55.52/0/18.81. */
export const NOTCH = deviceLayout(NOTCH_VIEW);
