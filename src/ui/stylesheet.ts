import actionGroupCss from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup.css?raw";
import closeButtonCss from "@andornaut/game-kit/runtime/web/ui/dom/closeButton.css?raw";
import formRowCss from "@andornaut/game-kit/runtime/web/ui/dom/formRow.css?raw";
import hudDiscCss from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc.css?raw";
import layoutTreeCss from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree.css?raw";
import modalFrameCss from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame.css?raw";
import pagerCss from "@andornaut/game-kit/runtime/web/ui/dom/pager.css?raw";
import uiThemeCss from "@andornaut/game-kit/runtime/web/ui/dom/uiTheme.css?raw";

import { ACHIEVEMENTS_STYLE } from "./achievements/index.ts";
import { BOSS_HUD_STYLE } from "./bossHud.ts";
import { BUTTON_MARK_STYLE } from "./buttonMarks.ts";
import { COMPLETION_INDICATOR_STYLE } from "./completionIndicator.ts";
import { CONTROL_HELP_STYLE } from "./controlHelp/index.ts";
import { CONVERSATION_STYLE } from "./conversation/index.ts";
import { COURSE_CLOCK_STYLE } from "./courseClock.ts";
import { ITEM_NOTICE_STYLE } from "./flightFeedback/index.ts";
import { GALAXY_MAP_STYLE } from "./galaxy/index.ts";
import { UNLISTED_COLOURS } from "./layout/index.ts";
import {
  ACTION_FOOTER_STYLE,
  ADA_CONTROL_PRESENTATION_STYLE,
  ADA_PAGER_STYLE,
  DETAIL_CARD_STYLE,
  NAVIGATION_BUTTON_STYLE,
  QUESTS_SCREEN_STYLE,
  SHIP_CARD_STYLE,
  STATION_STYLE,
} from "./layout/styles/index.ts";
import { LEVEL_PIPS_STYLE } from "./levelPips.ts";
import { LOADING_STYLE } from "./loading/index.ts";
import { MAP_SCREEN_STYLE } from "./map/index.ts";
import { NOTICE_STYLE } from "./notice.ts";
import { PENNY_MARKERS_STYLE } from "./pennyMarkers.ts";
import { REPEATABLE_MARK_STYLE } from "./repeatableMark.ts";
import { RESTART_STYLE } from "./restart/index.ts";
import { SETTINGS_STYLE } from "./settings/index.ts";
import { START_SCREEN_STYLE } from "./start/index.ts";
import { STATUS_PILL_STYLE } from "./statusPill.ts";
import { STORYBOOK_STYLE } from "./story/index.ts";
import { TRACKED_BADGE_STYLE } from "./trackedBadge.ts";
import { WEAPON_STYLE } from "./weapons.ts";

// The page's inherited text colour and its ground under the game.
const PAGE_STYLE = `:root{color:${UNLISTED_COLOURS.pageText};background:${UNLISTED_COLOURS.pageBackground}}`;

// The HTML interface's whole stylesheet, which a generated stylesheet plugin (vite.config.ts)
// serves as a CSS module, so the page links it as a file from its own origin as the CSP's
// style-src 'self' allows. Equal-specificity rules resolve by order: the loading bar and the conversation
// box first, then the controls layer and its shared card styles (SETTINGS_STYLE holds the modal's),
// then the cards that refine them, the storybook after the shared card styles it refines.
export const UI_STYLESHEET = [
  uiThemeCss,
  layoutTreeCss,
  actionGroupCss,
  pagerCss,
  modalFrameCss,
  closeButtonCss,
  hudDiscCss,
  formRowCss,
  ACTION_FOOTER_STYLE,
  ADA_PAGER_STYLE,
  PAGE_STYLE,
  COMPLETION_INDICATOR_STYLE,
  REPEATABLE_MARK_STYLE,
  BUTTON_MARK_STYLE,
  LOADING_STYLE,
  CONVERSATION_STYLE,
  CONTROL_HELP_STYLE,
  SETTINGS_STYLE,
  NAVIGATION_BUTTON_STYLE,
  ADA_CONTROL_PRESENTATION_STYLE,
  NOTICE_STYLE,
  START_SCREEN_STYLE,
  LEVEL_PIPS_STYLE,
  STATION_STYLE,
  WEAPON_STYLE,
  DETAIL_CARD_STYLE,
  STATUS_PILL_STYLE,
  BOSS_HUD_STYLE,
  COURSE_CLOCK_STYLE,
  ITEM_NOTICE_STYLE,
  PENNY_MARKERS_STYLE,
  TRACKED_BADGE_STYLE,
  MAP_SCREEN_STYLE,
  QUESTS_SCREEN_STYLE,
  SHIP_CARD_STYLE,
  ACHIEVEMENTS_STYLE,
  STORYBOOK_STYLE,
  GALAXY_MAP_STYLE,
  RESTART_STYLE,
].join("\n");
