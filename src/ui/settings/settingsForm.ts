import {
  FORM_ROW_ICON_TEXT_GAP,
  FORM_ROW_SPACING,
  type FormRowLayout,
} from "@andornaut/game-kit/runtime/ui/formRow";

import { CONTROL_ROW } from "../layoutDom/index.ts";

// A switch over its state label is 41 high: this keeps a row at the 48 target, so four rows fit the
// notched phone.
const ROW_PADDING = 3;

export function settingsFormLayout(valueWidth: number): FormRowLayout {
  return {
    columnGap: CONTROL_ROW.gap,
    height: CONTROL_ROW.height,
    icon: { size: CONTROL_ROW.icon, slot: CONTROL_ROW.icon },
    iconTextGap: FORM_ROW_ICON_TEXT_GAP,
    padding: { bottom: ROW_PADDING, left: 0, right: 0, top: ROW_PADDING },
    spacing: FORM_ROW_SPACING,
    switch: CONTROL_ROW.switch,
    value: { track: valueWidth },
  };
}
