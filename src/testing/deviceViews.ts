import {
  type Insets,
  logicalView,
  NO_INSETS,
  safeInsets,
  type Size,
  viewScale,
} from "../ui/layout/core/index.ts";

// The two layout verification views. Logical layout depends only on the aspect
// (s = min(cssW / 720, cssH / 360)), so a 2:1 screen gives the smallest logical view any screen
// gets; the notched phone is the narrowest usable notched iPhone in landscape, with its real
// safe-area insets. Runtime code reads env(safe-area-inset-*) and never these values.

/** A verification view: its CSS viewport and the device's safe-area insets in CSS px. */
export interface DeviceView {
  readonly cssInsets: Insets;
  readonly name: string;
  readonly viewport: Size;
}

export const BASE_VIEW: DeviceView = {
  cssInsets: NO_INSETS,
  name: "720x360",
  viewport: { height: 360, width: 720 },
};

export const NOTCH_VIEW: DeviceView = {
  cssInsets: { bottom: 21, left: 62, right: 62, top: 0 },
  name: "874x402-notch",
  viewport: { height: 402, width: 874 },
};

/** A device view's scale, logical view and safe-area insets in logical px. */
export function deviceLayout(device: DeviceView): {
  readonly insets: Insets;
  readonly s: number;
  readonly view: Size;
} {
  const s = viewScale(device.viewport);
  return { insets: safeInsets(device.cssInsets, s), s, view: logicalView(device.viewport) };
}

/** The notched phone's logical view and insets: about 782.69x360, 55.52/55.52/0/18.81. */
export const NOTCH = deviceLayout(NOTCH_VIEW);
