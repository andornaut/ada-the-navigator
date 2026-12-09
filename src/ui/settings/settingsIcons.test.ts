import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { units } from "../layout/core/css.ts";
import { SETTING_ICON_INK_TOP, SETTING_ICONS, showIcon, stepsGlyphIcon } from "./settingsIcons.ts";

describe("install steps glyphs", () => {
  it("draws the kit's glyph for each kind with Ada's icon, none in desktop Firefox", () => {
    expect(stepsGlyphIcon("ios")).toBe("icon-ios-share");
    expect(stepsGlyphIcon("chromiumAndroid")).toBe("icon-browser-menu");
    expect(stepsGlyphIcon("chromiumDesktop")).toBe(SETTING_ICONS.install);
    expect(stepsGlyphIcon("firefoxDesktop")).toBeUndefined();
  });
});

describe("Settings icons", () => {
  it.each([SETTING_ICONS.fpsCounter, stepsGlyphIcon("ios")!])(
    "draws the approved %s vector in the existing 16-pixel frame",
    (key) => {
      const svg = readFileSync(
        new URL(`../../../public${uiIconUrl(key)}`, import.meta.url),
        "utf8",
      );
      expect(svg).toMatch(/<svg\b[^>]*\bwidth="16"[^>]*\bheight="16"/u);
      const icon = { dataset: {}, style: { setProperty: vi.fn() } };
      showIcon(icon as unknown as HTMLElement, key);
      expect(icon).toMatchObject({ dataset: { icon: key }, style: { imageRendering: "auto" } });
      expect(icon.style.setProperty).toHaveBeenCalledWith(
        "--setting-icon",
        `url('${uiIconUrl(key)}')`,
      );
      expect(icon.style.setProperty).toHaveBeenCalledWith(
        "--setting-icon-ink-top",
        units(SETTING_ICON_INK_TOP.get(key) ?? 0),
      );
    },
  );

  it("clears the row's ink offset when the Install slot is reused for a browser glyph", () => {
    const icon = { dataset: {}, style: { setProperty: vi.fn() } };
    showIcon(icon as unknown as HTMLElement, SETTING_ICONS.install);
    showIcon(icon as unknown as HTMLElement, stepsGlyphIcon("ios")!);
    expect(icon).toMatchObject({ dataset: { icon: "icon-ios-share" } });
    expect(icon.style.setProperty).toHaveBeenLastCalledWith(
      "--setting-icon",
      `url('${uiIconUrl("icon-ios-share")}')`,
    );
    expect(icon.style.setProperty).toHaveBeenCalledWith("--setting-icon-ink-top", "0px");
  });
});
