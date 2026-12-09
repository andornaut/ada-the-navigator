import type { ButtonAppearance } from "@andornaut/game-kit/runtime/web/ui/dom/button";
import {
  setButtonFrame,
  setButtonRole,
  setButtonSize,
  setControlPlacement,
} from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import {
  createPageDivider,
  setPageDivider,
} from "@andornaut/game-kit/runtime/web/ui/dom/controlPresentation";

import { PAGE_DIVIDER_STYLE } from "./layout/index.ts";
import { BUTTON_METRICS, TEXT_BUTTON } from "./layoutDom/index.ts";
export { PAGE_DIVIDER_STYLE } from "./layout/index.ts";
import type { AdaButtonPresentation, AdaButtonProps } from "./layoutTree.ts";

/** Ada's text button skin on a Kit button; the caller owns its size and placement. */
export const ADA_TEXT_BUTTON = {
  className: "ada-button",
  contentClassName: "ui-control-label",
  layout: "caller",
} as const satisfies ButtonAppearance;

/** Ada's text button skin drawn on a face layer inside the button. */
export const ADA_FACED_TEXT_BUTTON = {
  ...ADA_TEXT_BUTTON,
  face: {},
} as const satisfies ButtonAppearance;

/** Apply once on the shared page/modal root used by production and mocks. */
export function applyAdaControlTheme(root: HTMLElement): void {
  setPageDivider(PAGE_DIVIDER_STYLE, root);
}

/** One shared page/modal separator, with orientation independent of its visual tokens. */
export function createAdaPageDivider(
  document: Document,
  axis: "horizontal" | "vertical" = "vertical",
): HTMLHRElement {
  const divider = createPageDivider(document, { orientation: axis });
  divider.classList.add("ada-page-divider");
  divider.dataset.axis = axis;
  divider.setAttribute("aria-orientation", axis);
  return divider;
}

/** Styles the native button without taking ownership of its content slot. */
export function presentAdaButtonContent<A extends string>(
  button: HTMLButtonElement,
  setLabel: (text: string) => void,
  reason: HTMLElement,
): AdaButtonPresentation<A> {
  const document = button.ownerDocument;
  const element = document.createElement("div");
  element.className = "ada-button-presentation ui-control-row";
  button.classList.add("ui-control-button");
  reason.className = "ada-button-reason";
  element.append(button, reason);
  let disposed = false;
  const update = (props: AdaButtonProps<A>) => {
    if (disposed) {
      return;
    }
    setLabel(props.label);
    button.classList.toggle("ada-primary", props.role === "primary");
    button.classList.toggle("ada-compact", props.size === "compact");
    setButtonRole(props.role, button);
    setButtonSize(BUTTON_METRICS, props.size ?? "ordinary", button);
    setControlPlacement(props.align ?? "top", element);
    setButtonFrame(
      {
        borderWidths: "computed",
        faceInsets: { bottom: TEXT_BUTTON.lipHeight, left: 0, right: 0, top: TEXT_BUTTON.topEdge },
        unreadableBorders: "zero",
      },
      button,
    );
  };
  return {
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      element.remove();
    },
    element,
    update,
  };
}
