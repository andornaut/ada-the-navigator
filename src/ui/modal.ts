import { setControlPlacement } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";

import type { ButtonTag } from "./layout/core/index.ts";

// Ada's modal cards and their controls, as art/controls.md sets them (Chibi's control rules in
// the dark lavender palette) and art/layout.md sizes them: Settings, the install steps, the update
// offer, the cheats card, Paused and Travel share these styles and builders. Every size is a
// logical px through src/ui/layout.

export {
  BUTTON_FACE,
  BUTTON_SLICE,
  type ButtonTag,
  TEXT_TOKENS,
  UI_SCOPE,
} from "./layout/core/index.ts";

export type ButtonRole = "primary" | "secondary";

// The sheet tag a button shows.
export function buttonTag(disabled: boolean, pressed: boolean): ButtonTag {
  if (disabled) {
    return "disabled";
  }
  return pressed ? "pressed" : "normal";
}

export {
  CARD_BUTTON_FOCUS,
  FOCUS_STYLE,
  LEGACY_TEXT_BUTTON,
  MODAL_LAYER,
  MODAL_STYLE,
  SETTINGS_INSTALL_BUTTON,
  STANDARD_CARD_TEXT_BUTTON,
} from "./modal/style.ts";

// The ARIA state and tab index a row shows for its setting: the switch draws the ui-switch SVG
// frame they select, and a disabled row keeps its setting on its disabled frame (art/polish-handoff.md)
// and leaves keyboard focus (tab index -1), so Tab and the arrow keys skip it.
export function switchState(
  on: boolean,
  disabled = false,
): {
  readonly ariaChecked: string;
  readonly ariaDisabled: string;
  readonly tabIndex: string;
} {
  return {
    ariaChecked: String(on),
    ariaDisabled: String(disabled),
    tabIndex: disabled ? "-1" : "0",
  };
}

/** Footer intent is explicit and independent of translated labels or entry context. */
export function setFooterAction(action: "back" | "close", footer: HTMLElement): void {
  footer.dataset.footerAction = action;
  setControlPlacement("footer", footer);
}
