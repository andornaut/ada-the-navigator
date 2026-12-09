import { contrast } from "@andornaut/art-kit/build/colour";
import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import type { Weapon } from "../data/types.ts";
import { NOTCH_VIEW } from "../testing/deviceViews.ts";
import { conversationBoxRect } from "./layout/conversationBox.ts";
import { units } from "./layout/core/css.ts";
import {
  HUD_AMMO_COUNT,
  HUD_BUTTON,
  HUD_BUTTON_INSET,
  HUD_ROW,
  HUD_WEAPON_LEVEL,
  hudButtonTarget,
  hudRect,
  type Insets,
  logicalView,
  NO_INSETS,
  safeInsets,
  type Size,
  viewScale,
} from "./layout/core/playView.ts";
import { LEVEL_PIPS } from "./levelPips.ts";
import {
  AMMO_COUNT_TEXT,
  ammoCount,
  HUD_DISC_STATES,
  hudDiscStyle,
  SELECTED_WEAPON_FOCUS,
  WEAPON_DISABLED_MARK,
  WEAPON_FILLS,
  WEAPON_FOCUS_FACE,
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
      ammo: CONTENT.labels.weaponAmmoLabel!,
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
    // Active counts and refill labels use cream; inactive counts use grey.
    expect(WEAPON_STYLE).not.toMatch(/#f0bd68|pixelated/u);
    for (const selector of [
      ".ada-controls .ada-weapon[data-state=selected] .ada-ammo",
      ".ada-controls .ada-ammo-gain",
    ]) {
      const rule = WEAPON_STYLE.split("}").find((part) => part.includes(`${selector}{`));
      expect(rule).toContain(`color:${AMMO_COUNT_TEXT.normal}`);
    }
  });

  describe("the selected weapon's face", () => {
    const selected = ".ada-controls .ada-weapon[data-state=selected]";
    const blocks = WEAPON_STYLE.split("}");
    // The declarations of each rule for exactly `selector`, in source order.
    const rules = (selector: string) =>
      blocks
        .filter((part) => part.includes(`${selector}{`))
        .map((part) => part.slice(part.indexOf(`${selector}{`) + selector.length + 1));

    it("keeps the idle ring: 33 across, its band and both ink fringes", () => {
      // No selected ring, outset or outline: the one annulus rule draws every state's ring.
      expect(WEAPON_STYLE).not.toContain(`${selected} .ada-disc::after`);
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
      expect(rules(`${selected}:not(:focus-visible) .ada-disc`)).toEqual([
        `\n  background:${HUD_DISC_STATES.selected.face}\n`,
      ]);
    });

    it("fills the selected disc SelectedItem under a SelectedItemText glyph in forced colours", () => {
      const face =
        ".ada-controls .ada-weapon-group > .ada-weapon[data-state=selected]" +
        ":not(:focus-visible,:active,[data-weapon-pressed],:disabled) .ada-disc";
      expect(rules(face)).toEqual([
        "\n    forced-color-adjust:none;\n    background:SelectedItem;\n    --disc-focus-glyph:SelectedItemText\n  ",
      ]);
      // Focus keeps Highlight under HighlightText and a press its own face.
      expect(
        rules(
          ".ada-controls .ada-weapon-group > .ada-weapon:focus-visible:not(:active,[data-weapon-pressed]) .ada-disc",
        ),
      ).toEqual([
        "\n    forced-color-adjust:none;\n    background:Highlight;\n    --disc-focus-glyph:HighlightText\n  ",
      ]);
    });

    it("fills an unselected pressed disc ButtonText under a ButtonFace glyph in forced colours", () => {
      const pressed =
        ".ada-controls .ada-weapon:is(:active,[data-weapon-pressed]):not(:disabled) .ada-disc";
      const [face, forced] = rules(pressed);
      expect(face).toContain("background:#3a4466");
      expect(forced).toContain("background:ButtonText");
      expect(forced).toContain("--disc-focus-glyph:ButtonFace");
    });
  });

  describe("weapon group focus", () => {
    it("fills a focused weapon disc grey under an ink glyph, under a press", () => {
      expect(WEAPON_FOCUS_FACE).toBe("#b8b3c9");
      const focus = ".ada-controls .ada-weapon-group > .ada-weapon:focus-visible .ada-disc";
      const rule = WEAPON_STYLE.split("}").find((part) => part.includes(`${focus}{`));
      expect(rule).toContain("background:#b8b3c9");
      expect(rule).toContain("--disc-focus-glyph:#181425");
      // The selected face rule excludes focus; the pressed face follows, so a press fills over it.
      expect(WEAPON_STYLE).toContain(
        ".ada-controls .ada-weapon[data-state=selected]:not(:focus-visible) .ada-disc{",
      );
      expect(WEAPON_STYLE.indexOf(`${focus}{`)).toBeLessThan(
        WEAPON_STYLE.indexOf(".ada-controls .ada-weapon:is(:active,[data-weapon-pressed])"),
      );
    });

    it("keeps a focused disc, its pips and its count opaque over Kit's focus fade", () => {
      const opaque = WEAPON_STYLE.split("}").find((part) =>
        part.includes(
          '.ada-controls .ada-weapon-group > .ada-weapon:focus-visible > [aria-hidden="true"]{',
        ),
      );
      expect(opaque).toContain("opacity:1");
    });

    it("fills the focused selected disc navy under a cream glyph, under a press and refusal", () => {
      expect(SELECTED_WEAPON_FOCUS).toEqual({ face: "#262b44", glyph: "#ead4aa" });
      expect(
        contrast(SELECTED_WEAPON_FOCUS.glyph.slice(1), SELECTED_WEAPON_FOCUS.face.slice(1)),
      ).toBeCloseTo(9.59, 2);
      const focus =
        ".ada-controls .ada-weapon-group > .ada-weapon:focus-visible:where([data-state=selected]) .ada-disc";
      const rule = WEAPON_STYLE.split("}").find((part) => part.includes(`${focus}{`));
      expect(rule).toContain("background:#262b44");
      expect(rule).toContain("--disc-focus-glyph:#ead4aa");
      // :where keeps it at the idle focus rule's specificity: after that rule, before the press
      // and the focused refusal glyph.
      const at = WEAPON_STYLE.indexOf(`${focus}{`);
      expect(
        WEAPON_STYLE.indexOf(
          ".ada-controls .ada-weapon-group > .ada-weapon:focus-visible .ada-disc{",
        ),
      ).toBeLessThan(at);
      for (const later of [
        ".ada-controls .ada-weapon:is(:active,[data-weapon-pressed]):not(:disabled) .ada-disc{",
        ".ada-controls .ada-weapon-group > .ada-weapon[data-ui-refusal-red]:focus-visible .ada-disc{",
      ]) {
        expect(WEAPON_STYLE.indexOf(later)).toBeGreaterThan(at);
      }
    });

    it("keeps Highlight and HighlightText on the focused face in forced colours", () => {
      const forced = WEAPON_STYLE.split("}").find((part) =>
        part.includes(
          ".ada-controls .ada-weapon-group > .ada-weapon:focus-visible:not(:active,[data-weapon-pressed]) .ada-disc{",
        ),
      );
      expect(forced).toContain("background:Highlight");
      expect(forced).toContain("--disc-focus-glyph:HighlightText");
    });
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
    expect(forcedButton).toContain("--disc-focus-glyph:GrayText");
    expect(forcedBand).toContain("border-color:GrayText");
    // After the empty rule, so the disabled band wins on every unselected disc.
    expect(WEAPON_STYLE.indexOf(".ada-weapon[data-state=empty] .ada-disc::after{")).toBeLessThan(
      WEAPON_STYLE.indexOf(".ada-weapon:disabled .ada-disc::after{"),
    );
  });

  it("offsets the count pill and its gain below the disc by translation, keeping a half px", () => {
    // A laid-out top at a half px paints at a whole px; the translation keeps the pill 2.5 below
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

  it("draws each count in a navy pill below the disc, clear of the name tab", () => {
    expect(HUD_AMMO_COUNT).toEqual({ clearance: 5, height: 14, padding: 4, radius: 4, top: 43 });
    expect(AMMO_COUNT_TEXT).toEqual({ inactive: "#b8b8b8", normal: "#ead4aa" });
    const counts = WEAPON_STYLE.split("}").find((part) =>
      part.includes(".ada-controls .ada-ammo{"),
    );
    expect(counts).toContain(`color:${AMMO_COUNT_TEXT.inactive}`);
    expect(WEAPON_STYLE).not.toContain(".ada-controls .ada-weapon[data-state=empty] .ada-ammo{");
    const selected = ".ada-controls .ada-weapon[data-state=selected]:not(:focus-visible) .ada-disc";
    expect(WEAPON_STYLE).toContain(`${selected}{\n  background:${HUD_DISC_STATES.selected.face}`);
    // The pill starts 2.5 below the disc's lower edge, 7.5 + 33 = 40.5 below the target's top.
    expect(HUD_AMMO_COUNT.top - (HUD_BUTTON_INSET.disc + HUD_BUTTON.disc)).toBe(2.5);
    // In the view, the conversation box's top sits clearance (5) below the pill.
    const cases: readonly (readonly [Size, Insets])[] = [
      [{ height: 360, width: 720 }, NO_INSETS],
      [NOTCH_VIEW.viewport, NOTCH_VIEW.cssInsets],
      [{ height: 720, width: 1280 }, NO_INSETS],
      [
        { height: 390, width: 844 },
        { bottom: 0, left: 0, right: 0, top: 47 },
      ],
    ];
    for (const [css, cssInsets] of cases) {
      const view = logicalView(css);
      const insets = safeInsets(cssInsets, viewScale(css));
      const pillBottom =
        hudRect(insets, view).y + hudButtonTarget(0).y + HUD_AMMO_COUNT.top + HUD_AMMO_COUNT.height;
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
    expect(HUD_AMMO_COUNT.top - bottom).toBe(1.5);
  });

  it.each(Object.entries(WEAPON_FILLS))(
    "keeps state glyphs and ring bands legible on %s's solid %s face",
    (_weapon, face) => {
      // Unselected states draw on the weapon's face; the selected disc draws on cream.
      for (const colour of [
        HUD_DISC_STATES.idle.glyph,
        HUD_DISC_STATES.empty.glyph,
        LEVEL_PIPS[2],
        LEVEL_PIPS[3],
      ]) {
        expect(contrast(colour.slice(1), face.slice(1))).toBeGreaterThanOrEqual(3);
      }
      expect(WEAPON_STYLE).toContain(`--weapon-face:${face}`);
    },
  );

  it("shows focus on the disc face without adding an outline or shadow", () => {
    const shared = hudDiscStyle(".shared-button", ".disc");
    const focus = shared.split("}").filter((rule) => rule.includes(":focus-visible .disc{"));
    expect(focus).toHaveLength(2);
    expect(focus[0]).toContain("background:#ead4aa");
    expect(focus[0]).toContain("--disc-focus-glyph:#181425");
    expect(focus[1]).toContain("background:Highlight");
    expect(focus[1]).toContain("--disc-focus-glyph:HighlightText");
    expect(shared).toContain("background:var(--disc-focus-glyph,ButtonText)");
    expect(focus.join("")).not.toMatch(/outline|box-shadow/u);
  });
});
