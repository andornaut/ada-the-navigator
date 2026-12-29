import { uiIconUrl } from "../data/uiIconUrl.ts";
import { SPACING, STORY_CHOICE_QUEST_ICON_SIZE, units } from "./layout/index.ts";

/** Marks a text button that leaves its conversation or station (art/controls.md "Leave mark"). */
export const LEAVE_MARK = "ada-leave";

export const LEAVE_MARK_STYLE = `
.${LEAVE_MARK}::after{
  content:"";
  flex:none;
  width:${units(STORY_CHOICE_QUEST_ICON_SIZE)};
  height:${units(STORY_CHOICE_QUEST_ICON_SIZE)};
  background:currentColor;
  -webkit-mask:url('${uiIconUrl("exit")}') center / 100% 100% no-repeat;
  mask:url('${uiIconUrl("exit")}') center / 100% 100% no-repeat
}
@media (forced-colors:active){
  .${LEAVE_MARK}::after{
    forced-color-adjust:none
  }
}
`;
