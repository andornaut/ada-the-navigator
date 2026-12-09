import { HUD_BUTTON } from "../../data/layout.ts";
import { PAUSE_BUTTON, UI_SCOPE, units } from "./core/index.ts";

export const NAVIGATION_DISCS = ":is(.ada-pause,.ada-exit-open)";
// The rest pose's ink edge radius about the face's centre, the focus ring's edge (art/controls.md
// "Focus ring").
const NAVIGATION_INK_RADIUS = 16.5;

// Pause, Menu and Exit are Game Kit HUD discs with Art's faces (hudDiscFaces.ts): the 35-unit
// face centred in the disc's press area, drawn with smooth sampling at every scale.
export const NAVIGATION_BUTTON_STYLE = `
${UI_SCOPE} ${NAVIGATION_DISCS} > .ui-hud-disc-face{
  inset:0;
  width:${units(PAUSE_BUTTON.art.width)};
  height:${units(PAUSE_BUTTON.art.height)};
  margin:auto;
  image-rendering:auto
}
${UI_SCOPE} .ada-exit-open{
  box-sizing:border-box;
  width:${units(HUD_BUTTON.target)};
  height:${units(HUD_BUTTON.target)};
  min-width:0;
  min-height:0;
  margin:0;
  padding:0;
  border:0;
  border-radius:0;
  font:inherit;
  color:inherit;
  background:transparent;
  cursor:pointer;
  pointer-events:auto;
  touch-action:manipulation
}
/* The Kit's focus ring circles the rest pose's ink edge inside the press area. */
${UI_SCOPE} .ada-pause{
  --ui-focus-ring-edge:${units(NAVIGATION_INK_RADIUS - PAUSE_BUTTON.hit.width / 2)}
}
${UI_SCOPE} .ada-exit-open{
  --ui-focus-ring-edge:${units(NAVIGATION_INK_RADIUS - HUD_BUTTON.target / 2)}
}
@media (forced-colors: active){
  /* The Kit drops face images for its theme fill and icon; these discs are art alone, so they
     keep Art's faces, a press showing the strip's held frame. */
  ${UI_SCOPE} ${NAVIGATION_DISCS} > .ui-hud-disc-face{
    forced-color-adjust:none;
    background-image:var(--ui-hud-disc-image)
  }
  ${UI_SCOPE} ${NAVIGATION_DISCS}:is(:disabled,[aria-disabled=true]) > .ui-hud-disc-face{
    background-image:var(--ui-hud-disc-disabled-image,var(--ui-hud-disc-image))
  }
  ${UI_SCOPE} ${NAVIGATION_DISCS}[data-ui-pressed]:not(:disabled,[aria-disabled=true]) > .ui-hud-disc-face{
    background-image:var(--ui-hud-disc-pressed-strip);
    background-position:100% center;
    background-size:calc(var(--ui-hud-disc-pressed-frames) * 100%) 100%
  }
}
`;
