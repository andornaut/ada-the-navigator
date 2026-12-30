import {
  type InstallStepsGlyph,
  installStepsGlyph,
} from "@andornaut/game-kit/runtime/web/pwa/installSteps";

import { uiIconUrl } from "../../data/uiIconUrl.ts";
import type { InstallStepsKind } from "../../pwa/index.ts";
import { units } from "../layout/index.ts";
import type { SettingsSwitch } from "./settingsTree.ts";

// Art's Settings icons use 16 by 16 frames, drawn at their own size in each row.

export const SETTING_ICONS: Readonly<Record<SettingsSwitch | "difficulty" | "install", string>> = {
  aim: "icon-aim-controls",
  difficulty: "icon-difficulty",
  fpsCounter: "icon-fps-counter",
  install: "icon-install",
  move: "icon-move-controls",
  music: "icon-music",
  reducedMotion: "icon-reduced-motion",
  sound: "icon-sound",
};

// The top of each approved vector's stroke, in its logical 16-pixel frame. The settings
// and FPS rows align this ink edge to their existing label ink position.
export const SETTING_ICON_INK_TOP: ReadonlyMap<string, number> = new Map([
  [SETTING_ICONS.aim, 0.84],
  [SETTING_ICONS.difficulty, 1.64],
  [SETTING_ICONS.install, 0.84],
  [SETTING_ICONS.move, 0.84],
  [SETTING_ICONS.music, 1.8],
  [SETTING_ICONS.reducedMotion, 2.44],
  [SETTING_ICONS.sound, 2.04],
  [SETTING_ICONS.fpsCounter, 1.64],
]);

// Ada's icon for each glyph the kit starts a browser's install steps from (installStepsGlyph).
// The second step shows SETTING_ICONS.install.
const STEPS_GLYPH_ICONS: Readonly<Record<InstallStepsGlyph, string>> = {
  install: SETTING_ICONS.install,
  menu: "icon-browser-menu",
  share: "icon-ios-share",
};

// The icon of the button kind's install steps start from, or undefined for Firefox on a
// computer, whose steps send the player to another browser.
export function stepsGlyphIcon(kind: InstallStepsKind): string | undefined {
  const glyph = installStepsGlyph(kind);
  return glyph === undefined ? undefined : STEPS_GLYPH_ICONS[glyph];
}

// Shows the approved vector in the existing decorative icon element as `--setting-icon`, which
// the row style draws as the icon's image, or as its mask on a disabled switch row.
export function showIcon(icon: HTMLElement, key: string): void {
  icon.dataset.icon = key;
  icon.style.setProperty("--setting-icon-ink-top", units(SETTING_ICON_INK_TOP.get(key) ?? 0));
  icon.style.setProperty("--setting-icon", `url('${uiIconUrl(key)}')`);
  icon.style.imageRendering = "auto";
}

export function settingsIcon(key: string): HTMLSpanElement {
  const icon = document.createElement("span");
  icon.className = "ada-icon";
  icon.setAttribute("aria-hidden", "true");
  showIcon(icon, key);
  return icon;
}
