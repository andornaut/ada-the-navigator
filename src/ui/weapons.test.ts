import { existsSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import type { Weapon } from "../data/types.ts";
import { uiIconUrl } from "../data/uiIconUrl.ts";
import { weaponGlyphPath } from "../data/weaponGlyphs.ts";
import { conversationBoxRect } from "./layout/conversationBox.ts";
import { units } from "./layout/css.ts";
import {
  EQUIPPED_WEAPON_RING_WIDTH,
  HUD_AMMO_COUNT,
  HUD_BUTTON,
  HUD_BUTTON_INSET,
  HUD_WEAPON_LEVEL,
  hudButtonTarget,
  hudRect,
  type Insets,
  logicalView,
  NO_INSETS,
  safeInsets,
  type Size,
  viewScale,
} from "./layout/playView.ts";
import {
  AMMO_COUNT_TEXT,
  ammoCount,
  HUD_DISC_STATES,
  hudDiscStyle,
  LEVEL_PIPS,
  WEAPON_FILLS,
  WEAPON_STYLE,
  weaponButtonLabel,
  weaponButtonState,
} from "./weapons.ts";

describe("HUD weapon levels", () => {
  const rule = (selector: string) =>
    WEAPON_STYLE.split("}").find((part) => part.includes(`${selector}{`));

  it("pips a level in lavender at 1, then its upgrade tier's orange and purple", () => {
    expect(LEVEL_PIPS).toEqual({ 1: "#b8b3c9", 2: "#ff8f1f", 3: "#a66bff" });
    for (const level of [1, 2, 3] as const) {
      expect(rule(`.ada-weapon[data-level="${level}"] .ada-pips > span`)).toContain(
        `background:${LEVEL_PIPS[level]}`,
      );
    }
    expect(HUD_WEAPON_LEVEL).toEqual({
      below: 14.5,
      halo: { blur: 2, spread: 1 },
      outline: 1,
      pip: { outline: 1, pitch: 7, size: 4 },
    });
    expect(rule(".ada-controls .ada-pips > span")).toContain(
      `width:${units(HUD_WEAPON_LEVEL.pip.size)}`,
    );
    expect(rule(".ada-controls .ada-pips")).toContain(
      `gap:${units(HUD_WEAPON_LEVEL.pip.pitch - HUD_WEAPON_LEVEL.pip.size)}`,
    );
  });

  it("keeps tier colour on the pips across all weapon levels", () => {
    for (const level of [1, 2, 3] as const) {
      expect(rule(`.ada-weapon[data-level="${level}"] .ada-disc`)).toBeUndefined();
    }
    expect(WEAPON_STYLE).not.toMatch(/--weapon-ring|--level-(?:edge|halo|outline):/u);
  });
});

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
  });

  it.each([
    [0, "0"],
    [7, "7"],
    [9999, "9999"],
    [10000, "10k"],
    [10999, "10k"],
    [999999, "999k"],
    [1000000, "1m"],
    [42_500_000, "42m"],
    [999_999_999, "999m"],
    [5_000_000_000, "999m"],
  ])("counts %i shots as %s, in at most four characters", (shots, text) => {
    expect(ammoCount(shots)).toBe(text);
    expect(text.length).toBeLessThanOrEqual(4);
  });

  it("keeps a solid dark selected face and a distinct cream ring", () => {
    expect(HUD_DISC_STATES).toEqual({
      empty: { edge: 1, face: "#262b44", glyph: "#75748c" },
      idle: { edge: 1, face: "#262b44", glyph: "#b8b3c9" },
      selected: { edge: 4, face: "#262b44", glyph: "#ead4aa" },
    });
    // The face inside the unchanged 4 annulus remains 25 across.
    expect(HUD_BUTTON.disc - 2 * HUD_DISC_STATES.selected.edge).toBe(25);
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

  it("matches the weapon ring to the glyph state without changing shared HUD disc styling", () => {
    const rule = (selector: string) =>
      WEAPON_STYLE.split("}")
        .filter((part) => part.includes(`${selector}{`))
        .at(-1);
    expect(rule(".ada-controls .ada-weapon .ada-disc")).toContain(
      "background:var(--weapon-face, #262b44)",
    );
    const ring = rule(".ada-controls .ada-weapon .ada-disc::after");
    expect(ring).toContain("position:absolute");
    expect(ring).toContain(`inset:${units(HUD_BUTTON.edge)}`);
    expect(ring).toContain(
      `border:${units(HUD_BUTTON.annulus - 2 * HUD_BUTTON.edge)} solid #b8b3c9`,
    );
    expect(ring).toContain(
      `box-shadow:0 0 0 ${units(HUD_BUTTON.edge)} #181425,\n    inset 0 0 0 ${units(HUD_BUTTON.edge)} #181425`,
    );
    expect(rule(".ada-controls .ada-weapon .ada-disc")).toContain("box-shadow:none");
    expect(rule(".ada-controls .ada-weapon[data-state=empty] .ada-disc::after")).toContain(
      "border-color:#75748c",
    );
    expect(rule(".ada-controls .ada-weapon[data-state=selected] .ada-disc::after")).toContain(
      "border-color:#ead4aa",
    );
    expect(ring).toContain("background:transparent");
    expect(ring).toContain("pointer-events:none");
    expect(ring).not.toMatch(/width:|height:|transform:/u);
    const shared = hudDiscStyle(".shared-button", ".disc");
    expect(shared).toContain("background:#262b44");
    expect(shared).toContain("color:#b8b3c9");
    expect(shared).not.toMatch(/ada-weapon|::after|opacity:0\./u);
    expect(
      rule(".ada-controls .ada-weapon-selector[data-field=light] .ada-weapon"),
    ).toBeUndefined();
  });

  it("adds the semantic outer ring only to the equipped weapon HUD disc", () => {
    const equipped = ".ada-controls .ada-weapon-group > button.ada-weapon[data-state=selected]";
    const ringRules = WEAPON_STYLE.split("}").filter((rule) => rule.includes("box-shadow:"));
    expect(ringRules.filter((rule) => rule.includes("#65c9bf"))).toEqual([
      `\n${equipped} .ada-disc{\n  box-shadow:0 0 0 ${units(2)} #65c9bf\n`,
    ]);
    expect(WEAPON_STYLE).toContain(
      `${equipped} .ada-disc{\n    box-shadow:none;\n    outline:${units(2)} solid ButtonText`,
    );
    expect(hudDiscStyle(".shared-button", ".disc")).not.toContain("#65c9bf");
  });

  it("draws the equipped ring 2 wide about the 33 disc, a 37 visible disc inside the 48 target", () => {
    expect(EQUIPPED_WEAPON_RING_WIDTH).toBe(2);
    // An outset ring on every side keeps the glyph on the disc centre.
    expect(HUD_BUTTON.disc + 2 * EQUIPPED_WEAPON_RING_WIDTH).toBe(37);
    expect(HUD_BUTTON_INSET.disc - EQUIPPED_WEAPON_RING_WIDTH).toBe(5.5);
  });

  it("keeps muted inactive glyph colours opaque for contrast on solid faces", () => {
    const icon = WEAPON_STYLE.split("}").find((part) =>
      part.includes(".ada-controls .ada-weapon-group > button.ada-weapon .ui-hud-disc-icon{"),
    );
    expect(icon).toContain("opacity:1");
    expect(icon).toContain("color:var(--disc-focus-glyph,currentColor)");
    const pill = WEAPON_STYLE.split("}").find((part) => part.includes(".ada-controls .ada-ammo{"));
    const pips = WEAPON_STYLE.split("}").find((part) =>
      part.includes(".ada-controls .ada-pips > span{"),
    );
    expect(pill).not.toContain("opacity:");
    expect(pips).not.toContain("opacity:");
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
    // After the selected and empty rules, so the disabled colours win at every selection.
    for (const state of ["selected", "empty"]) {
      expect(
        WEAPON_STYLE.indexOf(`.ada-weapon[data-state=${state}] .ada-disc::after{`),
      ).toBeLessThan(WEAPON_STYLE.indexOf(".ada-weapon:disabled .ada-disc::after{"));
    }
  });

  it("keeps a disabled selected weapon's equipped ring, in GrayText in forced colors", () => {
    const equipped = ".ada-controls .ada-weapon-group > button.ada-weapon[data-state=selected]";
    // The teal ring stays in normal colours: no disabled rule removes or recolours it.
    expect(WEAPON_STYLE).toContain(
      `${equipped} .ada-disc{\n  box-shadow:0 0 0 ${units(EQUIPPED_WEAPON_RING_WIDTH)} #65c9bf`,
    );
    expect(WEAPON_STYLE).not.toMatch(/:disabled[^{]*\.ada-disc\{[^}]*box-shadow/u);
    // In forced colours the ring is the ButtonText outline, which a disabled one draws in GrayText.
    const disabled = `${equipped}:disabled .ada-disc{`;
    const start = WEAPON_STYLE.indexOf(disabled);
    expect(start).toBeGreaterThan(
      WEAPON_STYLE.indexOf(`${equipped} .ada-disc{\n    box-shadow:none`),
    );
    expect(WEAPON_STYLE.slice(start, WEAPON_STYLE.indexOf("}", start))).toContain(
      "outline-color:GrayText",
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
    // The pill starts 2.5 below the disc's lower edge, 7.5 + 33 = 40.5 below the target's top,
    // and 0.5 below the equipped ring's outer edge at 42.5.
    expect(HUD_AMMO_COUNT.top - (HUD_BUTTON_INSET.disc + HUD_BUTTON.disc)).toBe(2.5);
    expect(
      HUD_AMMO_COUNT.top - (HUD_BUTTON_INSET.disc + HUD_BUTTON.disc + EQUIPPED_WEAPON_RING_WIDTH),
    ).toBe(0.5);
    // In the view, the conversation box's top sits clearance (5) below the pill.
    const cases: readonly (readonly [Size, Insets])[] = [
      [{ height: 360, width: 720 }, NO_INSETS],
      [
        { height: 390, width: 844 },
        { bottom: 21, left: 47, right: 47, top: 0 },
      ],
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
      const luminance = (hex: string) => {
        const rgb = [1, 3, 5]
          .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
          .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return rgb[0]! * 0.2126 + rgb[1]! * 0.7152 + rgb[2]! * 0.0722;
      };
      const contrast = (colour: string) =>
        (Math.max(luminance(colour), luminance(face)) + 0.05) /
        (Math.min(luminance(colour), luminance(face)) + 0.05);
      for (const colour of [
        HUD_DISC_STATES.idle.glyph,
        HUD_DISC_STATES.empty.glyph,
        HUD_DISC_STATES.selected.glyph,
        LEVEL_PIPS[2],
        LEVEL_PIPS[3],
      ]) {
        expect(contrast(colour)).toBeGreaterThanOrEqual(3);
      }
      expect(WEAPON_STYLE).toContain(`--weapon-face:${face}`);
    },
  );

  it("backs finite ammo with the canonical navy pill and an inset ink rim", () => {
    const ammo = WEAPON_STYLE.split("}").find((part) => part.includes(".ada-controls .ada-ammo{"));
    expect(ammo).toContain(`background:${HUD_DISC_STATES.idle.face}`);
    expect(ammo).toContain(`box-shadow:inset 0 0 0 ${units(HUD_BUTTON.edge)} #181425`);
    expect(ammo).toContain(`height:${units(HUD_AMMO_COUNT.height)}`);
    expect(ammo).toContain(`padding:0 ${units(HUD_AMMO_COUNT.padding)}`);
    expect(ammo).toContain(`border-radius:${units(HUD_AMMO_COUNT.radius)}`);
  });

  it("keeps the flight glyph in the Kit icon slot and out of Local Map styling", () => {
    const glyph = WEAPON_STYLE.split("}").find((part) =>
      part.includes(".ada-controls .ada-weapon-glyph{"),
    );
    expect(glyph).toContain("mask:var(--glyph) center / 100% 100% no-repeat");
    expect(hudDiscStyle(".shared-button", ".disc")).not.toContain("ada-weapon-glyph");
  });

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

  it.each([
    "laser",
    "rapidMissile",
    "multiLaser",
    "heavyMissile",
    "scattershot",
    "phaser",
  ] as const)("draws %s's own single-colour 20px glyph as a mask on its disc", (weapon) => {
    expect(weaponGlyphPath(weapon)).toBe(uiIconUrl(`weapon-${weapon}`));
    const file = new URL(`../../public${weaponGlyphPath(weapon)}`, import.meta.url);
    expect(existsSync(file)).toBe(true);
  });
});
