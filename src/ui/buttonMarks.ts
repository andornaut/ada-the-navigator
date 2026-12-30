import { uiIconUrl } from "../data/uiIconUrl.ts";
import { STORY_CHOICE_QUEST_ICON_SIZE, units } from "./layout/index.ts";

/** Marks a text button that leaves its conversation or station (art/controls.md "Leave mark"). */
export const LEAVE_MARK = "ada-leave";
/** Leads the Projects tab and Donate with a heart (art/controls.md "Heart icon"). */
export const HEART_MARK = "ada-heart";

const mark = (element: string, icon: string) => `
${element}{
  content:"";
  flex:none;
  width:${units(STORY_CHOICE_QUEST_ICON_SIZE)};
  height:${units(STORY_CHOICE_QUEST_ICON_SIZE)};
  background:currentColor;
  -webkit-mask:url('${uiIconUrl(icon)}') center / 100% 100% no-repeat;
  mask:url('${uiIconUrl(icon)}') center / 100% 100% no-repeat
}
@media (forced-colors:active){
  ${element}{
    forced-color-adjust:none
  }
}
`;

export const BUTTON_MARK_STYLE = [
  mark(`.${LEAVE_MARK}::after`, "exit"),
  mark(`.${HEART_MARK}::before`, "icon-heart"),
].join("");
