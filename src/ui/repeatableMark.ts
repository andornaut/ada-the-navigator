import { uiIconUrl } from "../data/uiIconUrl.ts";
import { font, SPACING, TYPE, units } from "./layout/index.ts";

// The Repeatable mark (art/shop.md "Repeatable mark"): the 12 repeat arrow, SPACING.markGap, then
// the word in TYPE.label, never truncated. Each surface sets the word's colour and the icon's
// (`--ada-repeat-icon`, else the word's); a state that recolours the surface's text recolours both.

/** The mark's icon size. */
export const REPEATABLE_ICON = 12;

export const REPEATABLE_MARK_STYLE = `
.ada-repeatable{
  display:inline-flex;
  align-items:center;
  gap:${units(SPACING.markGap)};
  font:${font(TYPE.label)};
  white-space:nowrap
}
.ada-repeatable::before{
  content:"";
  flex:none;
  width:${units(REPEATABLE_ICON)};
  height:${units(REPEATABLE_ICON)};
  background:var(--ada-repeat-icon,currentColor);
  -webkit-mask:url('${uiIconUrl("icon-repeat-12")}') center / 100% 100% no-repeat;
  mask:url('${uiIconUrl("icon-repeat-12")}') center / 100% 100% no-repeat
}
@media (forced-colors:active){
  .ada-repeatable::before{
    forced-color-adjust:none;
    background:currentColor
  }
}
`;

/** The Repeatable mark with its word, `label`: decorative beside the row's own spoken label. */
export function createRepeatableMark(doc: Pick<Document, "createElement">, label: string) {
  const mark = doc.createElement("span");
  mark.className = "ada-repeatable";
  mark.textContent = label;
  return mark;
}
