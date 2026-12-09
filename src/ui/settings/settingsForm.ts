import {
  FORM_ROW_ICON_TEXT_GAP,
  FORM_ROW_SPACING,
  type FormRowLayout,
} from "@andornaut/game-kit/runtime/ui/formRow";

import { SPACING } from "../layout/index.ts";
import { CONTROL_ROW } from "../layoutDom/index.ts";

export function settingsFormLayout(valueWidth: number): FormRowLayout {
  return {
    columnGap: CONTROL_ROW.gap,
    height: CONTROL_ROW.height,
    icon: { size: CONTROL_ROW.icon, slot: CONTROL_ROW.icon },
    iconTextGap: FORM_ROW_ICON_TEXT_GAP,
    padding: { bottom: SPACING.rowGap, left: 0, right: 0, top: SPACING.rowGap },
    spacing: FORM_ROW_SPACING,
    switch: CONTROL_ROW.switch,
    value: { track: valueWidth },
  };
}
