import { createButton } from "@andornaut/game-kit/runtime/web/ui/dom/button";
import { setControlPlacement } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { SWITCH_CLASS } from "@andornaut/game-kit/runtime/web/ui/dom/formRow";
import { readUnit as readViewUnit } from "@andornaut/game-kit/runtime/web/ui/dom/viewUnits";

import { ADA_ACTION_HOLD_MS, bindAdaAction } from "./actions/index.ts";
import { type ButtonTag, SCROLL } from "./layout/core/index.ts";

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

// A control row's parts, left to right, as in Chibi: icon, label (with any note) and switch.
export const SWITCH_ROW_PARTS = ["icon", "text", "switch"] as const;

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

// A control row: one switch button at least a control row high holding icon, label, optional note and switch, so the
// whole row is the press target. show sets its state. While `disabled` holds, keyboard focus skips
// the row, it never toggles, and it shows its setting on the disabled frame in the disabled colour.
export function createSwitchRow(options: {
  readonly align?: "top" | "center";
  readonly current: () => boolean;
  readonly disabled?: () => boolean;
  readonly icon: HTMLElement;
  readonly id: string;
  readonly label: string;
  readonly note?: string | undefined;
  readonly run: () => void;
}) {
  const kit = createButton(document, {
    appearance: { layout: "caller" },
    content: { kind: "icon", name: options.label },
    getAction: () => action,
    rule: { holdMs: ADA_ACTION_HOLD_MS, slopPx: SCROLL.dragThreshold },
  });
  const row = kit.element;
  const action = bindAdaAction(
    {
      click: {
        availability: () =>
          options.disabled?.()
            ? { kind: "unavailable", reason: "Setting unavailable." }
            : { kind: "available" },
        run: () => options.run(),
      },
      current: () => options.current(),
      nativeClickOwner: "factory",
      slopPx: () => SCROLL.dragThreshold * readViewUnit(row),
    },
    row,
  );
  // The switch row owns its face and focus cue.
  row.className = "ada-row";
  setControlPlacement(options.align ?? "top", row);
  row.setAttribute("role", "switch");
  const text = document.createElement("span");
  text.className = "ada-setting-text";
  const caption = document.createElement("span");
  caption.textContent = options.label;
  text.append(caption);
  if (options.note) {
    const note = document.createElement("span");
    note.className = "ada-setting-note";
    note.id = `ada-note-${options.id}`;
    note.textContent = options.note;
    text.append(note);
    row.setAttribute("aria-describedby", note.id);
  }
  const toggle = document.createElement("span");
  toggle.className = `ada-switch ${SWITCH_CLASS}`;
  toggle.setAttribute("aria-hidden", "true");
  const parts = { icon: options.icon, switch: toggle, text };
  row.replaceChildren(...SWITCH_ROW_PARTS.map((part) => parts[part]));
  return {
    dispose() {
      action.dispose();
      kit.dispose();
    },
    row,
    show(on: boolean) {
      const state = switchState(on, options.disabled?.() ?? false);
      row.setAttribute("aria-checked", state.ariaChecked);
      row.setAttribute("aria-disabled", state.ariaDisabled);
      row.setAttribute("tabindex", state.tabIndex);
    },
  };
}

/** Footer intent is explicit and independent of translated labels or entry context. */
export function setFooterAction(action: "back" | "close", footer: HTMLElement): void {
  footer.dataset.footerAction = action;
  setControlPlacement("footer", footer);
}
