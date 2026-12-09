import { COLOURS, UNLISTED_COLOURS } from "./core/index.ts";

// Substituted into the render-blocking splash stylesheet by the build.
export const BOOT_SPLASH_COLOURS = {
  background: UNLISTED_COLOURS.pageBackground,
  field: COLOURS.baseField,
  rule: COLOURS.ink,
} as const;
