import { contrast } from "@andornaut/art-kit/build/colour";
import type { EdgeBox, Size } from "@andornaut/game-kit/runtime/rect";
import {
  hudRect,
  logicalView,
  NO_INSETS,
  safeInsets,
  viewScale,
} from "@andornaut/game-kit/runtime/view/playView";
import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { COMPACT_LEVEL_PIPS } from "../data/layout.ts";
import { SCREEN } from "../data/screen.ts";
import type { Weapon } from "../data/types.ts";
import { UNLISTED_COLOURS } from "../data/uiColours.ts";
import { NOTCH_VIEW } from "../testing/deviceViews.ts";
import { conversationBoxRect } from "./layout/conversationBox.ts";
import { units } from "./layout/core/css.ts";
import {
  HUD_AMMO_COUNT,
  HUD_AREA,
  HUD_BUTTON,
  HUD_BUTTON_INSET,
  HUD_ROW,
  HUD_WEAPON_LEVEL,
  hudButtonTarget,
} from "./layout/core/playView.ts";
import { CENTRED_PIPS, LEVEL_PIPS, LEVEL_PIPS_STYLE } from "./levelPips.ts";
import { STATUS_COLOURS, STATUS_ICON_OUTLINE } from "./statusPill.ts";
import {
  AMMO_COUNT_TEXT,
  ammoCount,
  HUD_DISC_STATES,
  hudDiscStyle,
  WEAPON_DISABLED_MARK,
  WEAPON_FILLS,
  WEAPON_STYLE,
  weaponButtonLabel,
  weaponButtonState,
} from "./weapons.ts";

describe("HUD weapon buttons", () => {
  it("shows the selected weapon as selected, an empty one as empty and the rest idle", () => {
    const state = (ammo: number | null, id: Weapon, selected: boolean) =>
      weaponButtonState({ ammo, id, level: 1, selected });
    expect(state(null, "laser", true)).toBe("selected");
    expect(state(0, "rapidMissile", true)).toBe("selected");
    expect(state(12, "rapidMissile", false)).toBe("idle");
    expect(state(null, "laser", false)).toBe("idle");
    expect(state(0, "phaser", false)).toBe("empty");
  });

  it("labels a weapon button with its exact count, en-US grouped, and Laser with its name", () => {
    const labels = {
      ammo: CONTENT.labels.weaponAmmoLabel,
      group: "",
      names: {
        heavyMissile: "Heavy Missile",
        laser: "Laser",
        multiLaser: "Multi-Laser",
        phaser: "Phaser",
        rapidMissile: "Rapid Missile",
        scattershot: "Scattershot",
      },
    };
    expect(CONTENT.labels.weaponAmmoLabel).toBe("{weapon}, {count} left");
    const label = (id: Weapon, ammo: number | null) =>
      weaponButtonLabel(labels, { ammo, id, level: 1, selected: false });
    expect(label("laser", null)).toBe("Laser");
    expect(label("rapidMissile", 1200)).toBe("Rapid Missile, 1,200 left");
    expect(label("phaser", 0)).toBe("Phaser, 0 left");
    expect(label("multiLaser", 9999)).toBe("Multi-Laser, 9,999 left");
    // Exact past the pill's four characters ("2m").
    expect(label("scattershot", 2_500_000)).toBe("Scattershot, 2,500,000 left");
    expect(
      weaponButtonLabel(
        { ...labels, ammo: "{weapon}: {count}/{count} {unknown} {toString}" },
        { ammo: 1200, id: "rapidMissile", level: 1, selected: false },
      ),
    ).toBe(`Rapid Missile: 1,200/1,200 {unknown} ${String(Object.prototype.toString)}`);
  });

  it.each([
    [0, "0"],
    [9999, "9999"],
    [10000, "10k"],
    [10999, "10k"],
    [999999, "999k"],
    [1000000, "1m"],
    [5_000_000_000, "999m"],
  ])("counts %i shots as %s, in at most four characters", (shots, text) => {
    expect(ammoCount(shots)).toBe(text);
    expect(text.length).toBeLessThanOrEqual(4);
  });

  it("keeps a solid cream selected face under a navy glyph", () => {
    expect(HUD_DISC_STATES).toEqual({
      empty: { edge: 1, face: "#262b44", glyph: "#75748c" },
      idle: { edge: 1, face: "#262b44", glyph: "#b8b3c9" },
      selected: { edge: 1, face: "#ead4aa", glyph: "#262b44" },
    });
    const { face, glyph } = HUD_DISC_STATES.selected;
    expect(contrast(glyph.slice(1), face.slice(1))).toBeCloseTo(9.59, 2);
    // A disabled selected disc's glyph in Disc disabled on the cream face.
    expect(contrast(WEAPON_DISABLED_MARK.slice(1), face.slice(1))).toBeCloseTo(3.13, 2);
    // The cream face inside the idle ring's inner ink is 25 across, to r12.5.
    expect(HUD_BUTTON.disc - 2 * HUD_BUTTON.annulus).toBe(25);
    expect(WEAPON_STYLE).not.toMatch(/#f0bd68|pixelated/u);
    const rules = WEAPON_STYLE.split("}");
    const selectedCount = rules.find((part) =>
      part.includes(".ada-controls .ada-weapon[data-state=selected] .ada-ammo{"),
    );
    expect(selectedCount).toContain(`background:${face};`);
    expect(selectedCount).toContain(`color:${glyph}`);
    const gain = rules.find((part) => part.includes(".ada-controls .ada-ammo-gain{"));
    expect(gain).toContain(`color:${AMMO_COUNT_TEXT.normal}`);
  });

  describe("the selected weapon's face", () => {
    const selected = ".ada-controls .ada-weapon[data-state=selected]";
    const blocks = WEAPON_STYLE.split("}");
    // The declarations of each rule for exactly `selector`, in source order.
    const rules = (selector: string) =>
      blocks
        .filter((part) => part.includes(`${selector}{`))
        .map((part) => part.slice(part.indexOf(`${selector}{`) + selector.length + 1));

    it("colors only the selected annulus band lime outside forced colors", () => {
      const selectedBand = `${selected} .ada-disc::after`;
      expect(rules(selectedBand)).toEqual([
        `
    border-color:${UNLISTED_COLOURS.mapSelection}
  `,
      ]);
      expect(WEAPON_STYLE).toContain(`@media (forced-colors:none){
  ${selectedBand}{`);
      expect(WEAPON_STYLE.indexOf(selectedBand)).toBeLessThan(
        WEAPON_STYLE.indexOf(".ada-weapon:disabled .ada-disc::after{"),
      );
      expect(WEAPON_STYLE).not.toMatch(/#65c9bf/iu);
      expect(rules(selected)).toEqual([`\n  color:${HUD_DISC_STATES.selected.glyph}\n`]);
      const [ring] = rules(".ada-controls .ada-weapon .ada-disc::after");
      expect(ring).toContain(`inset:${units(HUD_BUTTON.edge)};`);
      expect(ring).toContain(
        `border:${units(HUD_BUTTON.annulus - 2 * HUD_BUTTON.edge)} solid ${HUD_DISC_STATES.idle.glyph};`,
      );
      expect(HUD_BUTTON.disc).toBe(33);
    });

    it("draws the disabled selected glyph and band in Disc disabled on the cream face", () => {
      expect(rules(".ada-controls .ada-weapon:disabled")[0]).toContain("color:#75748c");
      expect(rules(".ada-controls .ada-weapon:disabled .ada-disc::after")[0]).toContain(
        "border-color:#75748c",
      );
      expect(rules(`${selected} .ada-disc`)).toEqual([
        `\n  background:${HUD_DISC_STATES.selected.face}\n`,
      ]);
    });

    it("fills the selected disc SelectedItem under a SelectedItemText glyph in forced colours", () => {
      const face =
        ".ada-controls .ada-weapon-group > .ada-weapon[data-state=selected]" +
        ":not([data-weapon-pressed],:disabled) .ada-disc";
      expect(rules(face)).toEqual([
        "\n    forced-color-adjust:none;\n    background:SelectedItem;\n    --disc-glyph:SelectedItemText\n  ",
      ]);
    });

    it("fills an unselected pressed disc ButtonText under a ButtonFace glyph in forced colours", () => {
      const pressed = ".ada-controls .ada-weapon[data-weapon-pressed]:not(:disabled) .ada-disc";
      const [face, forced] = rules(pressed);
      expect(face).toContain("background:#3a4466");
      expect(forced).toContain("background:ButtonText");
      expect(forced).toContain("--disc-glyph:ButtonFace");
    });
  });

  it("leaves focus to the Kit ring and keeps the selected cream face", () => {
    expect(WEAPON_STYLE).not.toContain(":focus-visible");
    expect(WEAPON_STYLE).not.toMatch(/outline(?:-[a-z]+)?:/u);
    expect(WEAPON_STYLE).toContain(
      `.ada-controls .ada-weapon[data-state=selected] .ada-disc{\n  background:${HUD_DISC_STATES.selected.face}`,
    );
  });

  it("draws a disabled disc's band and glyph in Disc disabled at full opacity", () => {
    const blocks = WEAPON_STYLE.split("}");
    // Each matching rule's declarations.
    const disabled = (selector: string) =>
      blocks
        .filter((part) => part.includes(`${selector}{`))
        .map((part) => part.slice(part.indexOf(`${selector}{`)));
    const [button, forcedButton] = disabled(".ada-controls .ada-weapon:disabled");
    expect(button).toContain("color:#75748c");
    expect(button).not.toContain("opacity");
    const [band, forcedBand] = disabled(".ada-controls .ada-weapon:disabled .ada-disc::after");
    expect(band).toContain("border-color:#75748c");
    expect(forcedButton).toContain("--disc-glyph:GrayText");
    expect(forcedBand).toContain("border-color:GrayText");
    // After the empty rule, so the disabled band wins on every unselected disc.
    expect(WEAPON_STYLE.indexOf(".ada-weapon[data-state=empty] .ada-disc::after{")).toBeLessThan(
      WEAPON_STYLE.indexOf(".ada-weapon:disabled .ada-disc::after{"),
    );
  });

  it("backs muted light-field glyphs and bands with ink while retaining other states", () => {
    const lightWeapon =
      '.ada-controls .ada-weapon-selector[data-field="light"] .ada-weapon-group > .ada-weapon';
    const inactiveMark =
      ':is([data-state="empty"]:not([data-weapon-pressed]),:disabled:not([data-state="selected"]))';
    const selector = `${lightWeapon}${inactiveMark}`;
    expect(WEAPON_STYLE).toContain(`@media (forced-colors:none){
  ${selector}{
    color:#a6a2b8
  }
  ${selector} .ui-hud-disc-icon{
    filter:${STATUS_ICON_OUTLINE}
  }
  ${selector} .ada-disc::after{
    border-color:#a6a2b8
  }
  ${lightWeapon}[data-state=empty]:not([data-ui-refusal-red]):not([data-weapon-pressed],:disabled){
    --disc-glyph:#b8b3c9
  }
}`);
    expect(contrast("a6a2b8", "181425")).toBeGreaterThan(7);
    expect(contrast("b8b3c9", "181425")).toBeGreaterThan(contrast("a6a2b8", "181425"));
  });

  it("offsets the count pill and its gain below the disc by translation, keeping a half px", () => {
    // A laid-out top at a half px paints at a whole px; the translation keeps the pill 3.5 below
    // the disc at every scale.
    const rule = (selector: string) =>
      WEAPON_STYLE.split("}").find((part) => part.includes(`${selector}{`))!;
    const below = HUD_AMMO_COUNT.top - HUD_ROW.reach;
    expect(below % 1).toBe(0.5);
    const pill = rule(".ada-controls .ada-ammo");
    expect(pill).toContain("top:0;");
    expect(pill).toContain(`transform:translate(-50%,${units(below)});`);
    const gain = rule(".ada-controls .ada-ammo-gain");
    expect(gain).toContain("top:0;");
    expect(gain).toContain(
      `transform:translate(-50%,${units(below + HUD_AMMO_COUNT.height + 4)});`,
    );
  });

  it("shares the status panel fill across inactive discs and counts, with clear pill spacing", () => {
    expect(HUD_AMMO_COUNT).toEqual({ clearance: 5, height: 14, padding: 4, radius: 4, top: 44 });
    expect(AMMO_COUNT_TEXT).toEqual({ inactive: "#b8b8b8", normal: "#ead4aa" });
    const counts = WEAPON_STYLE.split("}").find((part) =>
      part.includes(".ada-controls .ada-ammo{"),
    );
    expect(counts).toContain(`background:${HUD_DISC_STATES.idle.face};`);
    expect(counts).toContain(`color:${AMMO_COUNT_TEXT.inactive}`);
    expect(WEAPON_STYLE).toContain(`@media (forced-colors:none){
  .ada-controls .ada-weapon-group > .ada-weapon{
    --weapon-face:${STATUS_COLOURS.panel}
  }
  .ada-controls .ada-ammo{
    background:${STATUS_COLOURS.panel}
  }
}`);
    expect(WEAPON_STYLE).not.toContain(".ada-controls .ada-weapon[data-state=empty] .ada-ammo{");
    const selected = ".ada-controls .ada-weapon[data-state=selected] .ada-disc";
    expect(WEAPON_STYLE).toContain(`${selected}{\n  background:${HUD_DISC_STATES.selected.face}`);
    // The pill starts 3.5 below the disc's lower edge, 7.5 + 33 = 40.5 below the target's top.
    expect(HUD_AMMO_COUNT.top - (HUD_BUTTON_INSET.disc + HUD_BUTTON.disc)).toBe(3.5);
    // In the view, the conversation box's top sits clearance (5) below the pill.
    const cases: readonly (readonly [Size, EdgeBox])[] = [
      [{ height: 360, width: 720 }, NO_INSETS],
      [NOTCH_VIEW.viewport, NOTCH_VIEW.cssInsets],
      [{ height: 720, width: 1280 }, NO_INSETS],
      [
        { height: 390, width: 844 },
        { bottom: 0, left: 0, right: 0, top: 47 },
      ],
    ];
    for (const [css, cssInsets] of cases) {
      const view = logicalView(SCREEN, css);
      const insets = safeInsets(viewScale(SCREEN, css), cssInsets);
      const pillBottom =
        hudRect(HUD_AREA, insets, view).y +
        hudButtonTarget(0).y +
        HUD_AMMO_COUNT.top +
        HUD_AMMO_COUNT.height;
      expect(conversationBoxRect(insets, view).y - pillBottom).toBeCloseTo(
        HUD_AMMO_COUNT.clearance,
        9,
      );
    }
    expect(WEAPON_STYLE).toContain("background:#181425");
  });

  it("derives the dot row from the lower ring stroke with clearance above ammo", () => {
    expect(HUD_WEAPON_LEVEL.below).toBe((HUD_BUTTON.disc - HUD_BUTTON.annulus) / 2);
    const bottom =
      HUD_BUTTON.target / 2 +
      HUD_WEAPON_LEVEL.below +
      HUD_WEAPON_LEVEL.pip.size / 2 +
      HUD_WEAPON_LEVEL.pip.outline;
    expect(HUD_AMMO_COUNT.top - bottom).toBe(2.5);
  });

  it("clears the ammo count and fits the slot with the final level's star", () => {
    // A star's two lower tips point 36 degrees either side of straight down.
    const below = Math.cos(Math.PI / 5);
    const { ink, rise } = HUD_WEAPON_LEVEL.star;
    const bottom = HUD_BUTTON.target / 2 + HUD_WEAPON_LEVEL.below - rise + ink * below;
    expect(HUD_AMMO_COUNT.top - bottom).toBeGreaterThanOrEqual(1);
    const { slot, star } = COMPACT_LEVEL_PIPS;
    expect(2 * star.ink).toBeLessThan(slot);
  });

  it("lays pips out in whole px and scales the row, so none turns oval", () => {
    const sizes = [
      ...LEVEL_PIPS_STYLE.matchAll(/--ada-level-pip-(?:gap|outline|size):([^;\n]+)/gu),
    ];
    expect(sizes).toHaveLength(6);
    for (const [, size] of sizes) {
      expect(size).toMatch(/^\d+px$/u);
    }
    expect(LEVEL_PIPS_STYLE).toContain("scale(calc(var(--ada-unit) / 8))");
    expect(WEAPON_STYLE).toContain(CENTRED_PIPS);
  });

  it.each(Object.entries(WEAPON_FILLS))(
    "keeps state glyphs and ring bands legible on %s's solid %s face",
    (_weapon, face) => {
      // Weapon Details and the forced-colors row retain these solid faces.
      for (const colour of [
        HUD_DISC_STATES.idle.glyph,
        HUD_DISC_STATES.empty.glyph,
        LEVEL_PIPS[2],
        LEVEL_PIPS[3],
        LEVEL_PIPS[5],
      ]) {
        expect(contrast(colour.slice(1), face.slice(1))).toBeGreaterThanOrEqual(3);
      }
      expect(WEAPON_STYLE).toContain(`--weapon-face:${face}`);
    },
  );

  it("leaves a shared HUD disc's focus to the Kit ring: no face, outline or shadow", () => {
    const shared = hudDiscStyle(".shared-button", ".disc");
    expect(shared).not.toContain(":focus-visible");
    expect(shared).not.toMatch(/outline(?:-[a-z]+)?:/u);
    expect(shared).toContain("background:var(--disc-glyph,ButtonText)");
  });
});
