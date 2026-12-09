import { createButton } from "@andornaut/game-kit/runtime/web/ui/dom/button";

import { HUD_BUTTON } from "../data/layout.ts";
import { ADA_ACTION_HOLD_MS, bindAdaAction, resolveAdaHoldAction } from "./actions/index.ts";
import { CARD_CLOSE, COLOURS, PRESS_CUE, units } from "./layout/core/index.ts";

/** ui-close.svg as the close X's mask, smooth at the art square's size. */
export const CLOSE_GLYPH_MASK = `mask:url('${CARD_CLOSE.glyph}') center / ${units(
  CARD_CLOSE.art.width,
)} ${units(CARD_CLOSE.art.height)} no-repeat`;

/** Give close buttons a filled focus cue, the glyph in the focus ink. */
export function modalCloseStyle(
  selector: string,
  paint: { readonly face: string; readonly ink: string },
): string {
  const focus = `${selector}:focus-visible`;
  return `
${selector}::after{
  content:"";
  position:absolute;
  inset:0;
  width:var(--ada-close-face-size,${units(CARD_CLOSE.art.width)});
  height:var(--ada-close-face-size,${units(CARD_CLOSE.art.height)});
  margin:auto;
  border-radius:50%;
  background:var(--ada-close-face,var(--ada-close-rest,transparent));
  pointer-events:none;
  z-index:-1
}
${focus}{
  outline:none;
  box-shadow:none;
  --ada-close-face:${paint.face};
  --ada-close-ink:${paint.ink}
}
${focus}:not(${PRESS_CUE})::before{
  background:var(--ada-close-ink)
}
@media (forced-colors:active){
  ${selector}{forced-color-adjust:none}
  ${focus}{
    --ada-close-face:Highlight;
    --ada-close-ink:HighlightText
  }
  /* A disabled close draws its X in GrayText (art/controls.md "Disabled states"). */
  ${selector}:disabled::before{
    background:GrayText
  }
}
`;
}

/** Keep each Map's resting face while sharing the dialog close's focus and pressed art. */
export function mapCloseStyle(selector: string, restFace = "transparent"): string {
  return `
${selector}{
  --ada-close-rest:${restFace};
  --ada-close-face-size:${units(HUD_BUTTON.disc)}
}
@media (forced-colors:active){
  ${selector}{--ada-close-rest:ButtonFace}
  ${selector}:not(${PRESS_CUE})::before{
    background:var(--ada-close-ink,ButtonText)
  }
  /* A disabled Map close draws its X in GrayText (art/controls.md "Disabled states"). */
  ${selector}:disabled::before{
    background:GrayText
  }
}
`;
}

/** Keep the close's own faces under Kit defaults at each caller's existing specificity. The
 * Kit's icon slot is the pressed face, under the X and over the focus face, at full opacity. */
export function standardCloseActionStyle(selector: string): string {
  return `
${selector} > .ada-close-content{
  grid-area:1/1;
  width:${units(CARD_CLOSE.art.width)};
  height:${units(CARD_CLOSE.art.height)};
  border-radius:${units(CARD_CLOSE.pressedRadius)};
  background:var(--ada-close-backing,transparent);
  pointer-events:none
}
${selector}${PRESS_CUE}:not(:disabled){--ada-close-backing:${COLOURS.closePressedFace}}
${selector}:focus-visible > .ada-close-content{opacity:1}
${selector}.ui-standard-button:focus-visible{background-color:transparent}
`;
}

interface StandardCloseActionOptions {
  readonly current: (button: HTMLButtonElement) => boolean;
  readonly run: () => void;
  readonly slopPx: (button: HTMLButtonElement) => number;
  readonly slopThreshold: number;
}

/** Kit owns native click. The existing action root guards the same action for click and hold. */
export function createStandardCloseAction(
  root: HTMLElement,
  action: string,
  label: string,
  options: StandardCloseActionOptions,
) {
  const availability = (button: HTMLButtonElement) => {
    if (button.matches(":disabled")) {
      return { kind: "disabled" } as const;
    }
    return button.hidden ? ({ kind: "omitted" } as const) : ({ kind: "available" } as const);
  };
  const kit = createButton(root.ownerDocument, {
    appearance: {
      className: "ada-close",
      contentClassName: "ada-close-content",
      layout: "caller",
    },
    content: { kind: "icon", name: label },
    getAction: (button) => {
      const owned = resolveAdaHoldAction(root, button);
      return owned?.available() ? owned : null;
    },
    getState: (button) => ({ availability: availability(button) }),
    pressFeedback: "owned",
    rule: { holdMs: ADA_ACTION_HOLD_MS, slopPx: options.slopThreshold },
  });
  const button = kit.element;
  button.dataset.action = action;
  const binding = bindAdaAction(
    {
      click: {
        availability: () =>
          availability(button).kind === "available" ? { kind: "available" } : { kind: "omitted" },
        run: options.run,
      },
      current: () => options.current(button),
      nativeClickOwner: "factory",
      pressFeedback: () => kit,
      slopPx: () => options.slopPx(button),
    },
    button,
  );
  return {
    dispose() {
      binding.dispose();
      kit.dispose();
    },
    element: button,
  };
}
