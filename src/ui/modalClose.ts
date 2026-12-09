import { colourProperty } from "@andornaut/game-kit/runtime/ui/uiTheme";
import { createCloseButton } from "@andornaut/game-kit/runtime/web/ui/dom/closeButton";

import { HUD_BUTTON, SCROLL } from "../data/layout.ts";
import { ADA_ACTION_HOLD_MS, adaActions } from "./actions/index.ts";
import {
  CARD_CLOSE,
  COLOURS,
  FOCUS_RING,
  FOCUS_STYLE,
  PRESS_CUE,
  units,
} from "./layout/core/index.ts";
import { readViewUnit } from "./layoutDom/viewScaleBridge.ts";

/**
 * Ada's skin on the Kit close button (createCloseButton, closeButton.css): ui-close.svg as the
 * glyph's mask in the face's ink, cream at rest. The Kit theme's slots colour the other states:
 * white pressed and the Disabled mark disabled. The pressed face is the art square with rounded
 * corners in the pressed slot, behind the glyph. Keyboard focus is the focus ring around the face
 * box, the X keeping its state's ink. A Kit card places the face at the close geometry's face rect
 * with its press target outset around it; elsewhere the caller places the button's press box and
 * the face is centred in it.
 */
export function closeButtonStyle(selector: string): string {
  const pressed = `${selector}${PRESS_CUE}:not(:disabled)`;
  return `
${selector}{
  --ui-close-ink:${COLOURS.cream};
  isolation:isolate
}
${selector}:where(:not(.ui-modal-close)){
  display:grid;
  place-items:center
}
${selector}:where(:not(.ui-modal-close)) > .ui-close-face{
  width:${units(CARD_CLOSE.art.width)};
  height:${units(CARD_CLOSE.art.height)}
}
${selector} > .ui-close-face{
  border-radius:${units(CARD_CLOSE.pressedRadius)};
  background-color:var(--ada-close-rest,transparent)
}
${selector} > .ui-close-face > span{
  flex:none;
  width:${units(CARD_CLOSE.art.width)};
  height:${units(CARD_CLOSE.art.height)};
  border-radius:${units(CARD_CLOSE.pressedRadius)}
}
${selector} .ada-close-glyph{
  display:block;
  width:100%;
  height:100%;
  background:currentColor;
  mask:url('${CARD_CLOSE.glyph}') center / ${units(CARD_CLOSE.art.width)} ${units(
    CARD_CLOSE.art.height,
  )} no-repeat;
  pointer-events:none
}
${selector}:focus-visible > .ui-close-face{${FOCUS_STYLE}
}
${selector}:focus-visible:not(${PRESS_CUE}) > .ui-close-face{
  color:inherit
}
${pressed} > .ui-close-face > span{
  background:var(${colourProperty("buttonPressedFace")})
}
@media (forced-colors:active){
  ${selector}:focus-visible > .ui-close-face{
    outline-color:Highlight;
    box-shadow:none
  }
}
`;
}

/**
 * Each Map's close X on its Kit frame: the face's resting fill reaches past the face rect to the
 * HUD disc's size, under the card close's art, and the focus ring circles that disc.
 */
export function mapCloseStyle(selector: string, restFace = "transparent"): string {
  const disc = (HUD_BUTTON.disc - CARD_CLOSE.art.width) / 2;
  return `
${selector}{
  --ada-close-rest:${restFace}
}
${selector} > .ui-close-face{
  border-radius:50%;
  box-shadow:0 0 0 ${units(disc)} var(--ada-close-rest)
}
${selector}:focus-visible > .ui-close-face{
  outline-offset:${units(disc + FOCUS_RING.fringe)};
  box-shadow:0 0 0 ${units(disc)} var(--ada-close-rest),
    0 0 0 ${units(disc + FOCUS_RING.fringe)} ${COLOURS.ink},
    0 0 0 ${units(disc + FOCUS_RING.outset)} ${COLOURS.ink}
}
@media (forced-colors:active){
  ${selector}{--ada-close-rest:ButtonFace}
  ${selector}:focus-visible > .ui-close-face{
    box-shadow:0 0 0 ${units(disc)} var(--ada-close-rest)
  }
  ${selector}:not(${PRESS_CUE}):not(:focus-visible):not(:disabled) > .ui-close-face{
    color:ButtonText
  }
}
`;
}

interface StandardCloseActionOptions {
  readonly current: (button: HTMLButtonElement) => boolean;
  readonly run: () => void;
}

/**
 * The Kit close button with Ada's glyph, registered on the action root that owns root: the same
 * action for click and hold.
 */
export function createStandardCloseAction(
  root: HTMLElement,
  action: string,
  label: string,
  options: StandardCloseActionOptions,
) {
  const actions = adaActions(root);
  const document = root.ownerDocument;
  const availability = (button: HTMLButtonElement) => {
    if (button.matches(":disabled")) {
      return { kind: "disabled" } as const;
    }
    return button.hidden ? ({ kind: "omitted" } as const) : ({ kind: "available" } as const);
  };
  const glyph = document.createElement("span");
  glyph.className = "ada-close-glyph";
  // Filled once the view exists: construction reads neither.
  const mounted: { element?: HTMLElement; live: boolean } = { live: true };
  const view = createCloseButton(document, {
    className: "ada-close",
    getAction: (button) =>
      mounted.live && options.current(button) ? { activate: options.run } : null,
    getState: (button) => ({ availability: availability(button) }),
    glyph,
    name: label,
    rule: {
      holdMs: ADA_ACTION_HOLD_MS,
      get slopPx() {
        return mounted.element === undefined
          ? 0
          : SCROLL.dragThreshold * readViewUnit(mounted.element);
      },
    },
  });
  const unbind = actions.bindView(view);
  const button = view.element;
  mounted.element = button;
  button.dataset.action = action;
  return {
    dispose() {
      mounted.live = false;
      unbind();
      view.dispose();
    },
    element: button,
  };
}
