import { HUD_BUTTON } from "../../data/layout.ts";
import { COLOURS } from "./colours.ts";
import { units } from "./css.ts";
import { PAUSE_BUTTON } from "./playView.ts";
import { TEXT_TOKENS, UI_SCOPE } from "./tokens.ts";

export const NAVIGATION_DISCS = ":is(.ada-pause,.ada-exit-open)";
// The navigation art's inner face radius at rest (art/controls.md "Pause").
const NAVIGATION_FACE_RADIUS = 13.5;
const FOCUSED_NAVIGATION = `${UI_SCOPE} ${NAVIGATION_DISCS}:focus-visible`;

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
${FOCUSED_NAVIGATION}{
  outline:none;
  box-shadow:none
}
/* Focus tints only the rest face's inner face; a press shows the pressed strip. Lighten keeps
   the lighter glyph intact. */
${FOCUSED_NAVIGATION}:not([data-ui-pressed]) > .ui-hud-disc-face{
  --ada-nav-focus-tone:${COLOURS.cardRim};
  --ada-nav-focus-blend:lighten;
  background-image:radial-gradient(circle,
    var(--ada-nav-focus-tone) ${units(NAVIGATION_FACE_RADIUS)},
    transparent ${units(NAVIGATION_FACE_RADIUS)}),var(--ui-hud-disc-image);
  background-blend-mode:var(--ada-nav-focus-blend),normal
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
  /* Invert the face and glyph for a clear contrast change while keeping the authored edge. */
  ${FOCUSED_NAVIGATION}:not([data-ui-pressed]) > .ui-hud-disc-face{
    forced-color-adjust:none;
    --ada-nav-focus-tone:${TEXT_TOKENS.title};
    --ada-nav-focus-blend:difference
  }
}
`;
