import { createCloseButton } from "@andornaut/game-kit/runtime/web/ui/dom/closeButton";

import { HUD_BUTTON, SCROLL } from "../data/layout.ts";
import { ADA_ACTION_HOLD_MS, adaActions } from "./actions/index.ts";
import { CARD_CLOSE, COLOURS, PRESS_CUE, TEXT_TOKENS, units } from "./layout/core/index.ts";
import { readViewUnit } from "./layoutDom/viewScaleBridge.ts";

/**
 * Ada's skin on the Kit close button (createCloseButton, closeButton.css): ui-close.svg as the
 * glyph's mask in the face's ink, cream at rest, white pressed and the Disabled mark disabled. The
 * face is the focus face, a circle in the label colour under the button-label ink; the glyph's
 * slot is the pressed face, the art square with rounded corners in the pressed colour. A Kit card
 * places the face at the close geometry's face rect with its press target outset around it;
 * elsewhere the caller places the button's press box and the face is centred in it.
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
  background-color:var(--ada-close-rest,transparent);
  color:var(--ui-close-ink)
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
${selector}:focus-visible{
  outline:none;
  box-shadow:none
}
${selector}:focus-visible > .ui-close-face{
  background-color:${TEXT_TOKENS.label};
  color:${TEXT_TOKENS.buttonLabel}
}
${pressed} > .ui-close-face{
  color:${COLOURS.white}
}
${pressed} > .ui-close-face > span{
  background:${COLOURS.pressedFace}
}
/* A disabled close draws the X alone in the Disabled mark. */
${selector}:disabled > .ui-close-face{
  background-color:var(--ada-close-rest,transparent);
  color:${COLOURS.disabledLabel}
}
@media (forced-colors:active){
  ${selector}, ${selector} > .ui-close-face{forced-color-adjust:none}
  ${selector}:focus-visible > .ui-close-face{
    background-color:Highlight;
    color:HighlightText
  }
  /* A disabled close draws its X in GrayText (art/controls.md "Disabled states"). */
  ${selector}:disabled > .ui-close-face{
    color:GrayText
  }
}
`;
}

/**
 * Each Map's close X on its Kit frame: the face's resting and focus fills reach past the face rect
 * to the HUD disc's size, under the card close's art.
 */
export function mapCloseStyle(selector: string, restFace = "transparent"): string {
  return `
${selector}{
  --ada-close-rest:${restFace};
  --ada-close-disc:var(--ada-close-rest)
}
${selector} > .ui-close-face{
  box-shadow:0 0 0 ${units((HUD_BUTTON.disc - CARD_CLOSE.art.width) / 2)} var(--ada-close-disc)
}
${selector}:focus-visible{--ada-close-disc:${TEXT_TOKENS.label}}
@media (forced-colors:active){
  ${selector}{--ada-close-rest:ButtonFace}
  ${selector}:focus-visible{--ada-close-disc:Highlight}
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
