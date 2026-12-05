import { existsSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import type { Weapon } from "../data/types.ts";
import { uiIconUrl } from "../data/uiIconUrl.ts";
import { weaponGlyphPath } from "../data/weaponGlyphs.ts";
import { conversationBoxRect } from "./layout/conversationBox.ts";
import { units } from "./layout/core/css.ts";
import {
  EQUIPPED_WEAPON_INNER_INK_WIDTH,
  EQUIPPED_WEAPON_OUTLINE_WIDTH,
  EQUIPPED_WEAPON_RING_OUTSET,
  EQUIPPED_WEAPON_RING_WIDTH,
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
import {
  AMMO_COUNT_TEXT,
  ammoCount,
  HUD_DISC_STATES,
  hudDiscStyle,
  LEVEL_PIPS,
  SELECTED_WEAPON_FOCUS,
  WEAPON_DISABLED_MARK,
  WEAPON_FILLS,
  WEAPON_FOCUS_FACE,
  WEAPON_STYLE,
  weaponButtonLabel,
  weaponButtonState,
} from "./weapons.ts";

// WCAG contrast between two #rrggbb colours.
const luminance = (hex: string) => {
  const rgb = [1, 3, 5]
    .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return rgb[0]! * 0.2126 + rgb[1]! * 0.7152 + rgb[2]! * 0.0722;
};
const contrast = (a: string, b: string) =>
  (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

describe("HUD weapon levels", () => {
  const rule = (selector: string) =>
    WEAPON_STYLE.split("}").find((part) => part.includes(`${selector}{`));

  it("pips a level in lavender at 1, then its upgrade tier's orange and purple", () => {
    expect(LEVEL_PIPS).toEqual({ 1: "#b8b3c9", 2: "#ff8f1f", 3: "#a66bff", 4: "#a66bff" });
    for (const level of [1, 2, 3, 4] as const) {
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

  it("keeps a solid cream selected face under a navy glyph", () => {
    expect(HUD_DISC_STATES).toEqual({
      empty: { edge: 1, face: "#262b44", glyph: "#75748c" },
      idle: { edge: 1, face: "#262b44", glyph: "#b8b3c9" },
      selected: { edge: 4, face: "#ead4aa", glyph: "#262b44" },
    });
    const { face, glyph } = HUD_DISC_STATES.selected;
    expect(contrast(glyph, face)).toBeCloseTo(9.59, 2);
    // A disabled selected disc's glyph in Disc disabled on the cream face.
    expect(contrast(WEAPON_DISABLED_MARK, face)).toBeCloseTo(3.13, 2);
    // The cream face inside the selected ring's inner ink is 25 across, to r12.5.
    expect(
      HUD_BUTTON.disc +
        2 * EQUIPPED_WEAPON_RING_OUTSET -
        2 * EQUIPPED_WEAPON_RING_WIDTH -
        2 * EQUIPPED_WEAPON_INNER_INK_WIDTH,
    ).toBe(25);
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
    expect(WEAPON_STYLE).not.toContain("[data-state=selected] .ada-disc::after{\n  border-color:");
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

  describe("the selected weapon's solid teal ring", () => {
    const selected = ".ada-controls .ada-weapon[data-state=selected]";
    const blocks = WEAPON_STYLE.split("}");
    // The declarations of each rule for exactly `selector`, in source order.
    const rules = (selector: string) =>
      blocks
        .filter((part) => part.includes(`${selector}{`))
        .map((part) => part.slice(part.indexOf(`${selector}{`) + selector.length + 1));

    it("draws ink from r12.5, a 3 wide ring from r13.5 to 16.5 and ink to r17.5", () => {
      expect(EQUIPPED_WEAPON_RING_WIDTH).toBe(3);
      expect(EQUIPPED_WEAPON_RING_OUTSET).toBe(0);
      expect(EQUIPPED_WEAPON_INNER_INK_WIDTH).toBe(1);
      expect(EQUIPPED_WEAPON_OUTLINE_WIDTH).toBe(1);
      const ringOuter = HUD_BUTTON.disc / 2 + EQUIPPED_WEAPON_RING_OUTSET;
      const ringInner = ringOuter - EQUIPPED_WEAPON_RING_WIDTH;
      const outer = ringOuter + EQUIPPED_WEAPON_OUTLINE_WIDTH;
      expect([ringInner - EQUIPPED_WEAPON_INNER_INK_WIDTH, ringInner, ringOuter, outer]).toEqual([
        12.5, 13.5, 16.5, 17.5,
      ]);
      expect(2 * outer).toBe(35);
      // The outline spans target 6.5 to 41.5, 1 beyond the disc on every side.
      const reach = EQUIPPED_WEAPON_RING_OUTSET + EQUIPPED_WEAPON_OUTLINE_WIDTH;
      expect(HUD_BUTTON_INSET.disc - reach).toBe(6.5);
      expect(HUD_BUTTON_INSET.disc + HUD_BUTTON.disc + reach).toBe(41.5);
      const [ring] = rules(`${selected} .ada-disc::after`);
      expect(ring).toBe(
        `\n  inset:${units(0)};\n  border:${units(3)} solid #65c9bf;\n` +
          `  box-shadow:0 0 0 ${units(1)} #181425,\n    inset 0 0 0 ${units(1)} #181425\n`,
      );
      // Ink on both sides of the teal: the inner ring against the cream face, the outline against
      // the field.
      expect(contrast("#65c9bf", "#181425")).toBeCloseTo(9.15, 2);
      expect(contrast("#181425", HUD_DISC_STATES.selected.face)).toBeCloseTo(12.44, 2);
      // After the disabled band, so a disabled selected disc keeps its teal ring.
      expect(WEAPON_STYLE.indexOf(`${selected} .ada-disc::after{`)).toBeGreaterThan(
        WEAPON_STYLE.lastIndexOf(".ada-controls .ada-weapon:disabled .ada-disc::after{"),
      );
    });

    it("adds no outline, and no outer shadow but the selected ring's ink outline", () => {
      expect(WEAPON_STYLE).not.toMatch(/0 0 0 [^;]*#65c9bf/u);
      expect(WEAPON_STYLE).not.toMatch(/(?:^|[;{\s])outline(?:-[a-z]+)?:(?!none)/u);
      expect(rules(".ada-controls .ada-weapon .ada-disc").at(-1)).toContain("box-shadow:none");
      expect(hudDiscStyle(".shared-button", ".disc")).not.toContain("#65c9bf");
      // Besides the idle annulus's ink fringes, the selected ring is the only disc rule with an
      // outer ink shadow; no focus, press or refusal rule draws one.
      const selectorOf = (part: string) =>
        part.slice(0, part.indexOf("{")).split("\n").at(-1)!.trim();
      const outlined = blocks
        .filter((part) => /box-shadow:0 0 0 [^,;]*#181425(?:,\s*inset [^,;]*)?\s*$/u.test(part))
        .map(selectorOf)
        .filter((selector) => selector.includes(".ada-disc"));
      expect(outlined).toEqual([`${selected} .ada-disc::after`]);
    });

    it("keeps the disabled selected ring teal and draws the glyph in Disc disabled", () => {
      expect(WEAPON_STYLE).not.toMatch(/:disabled[^{]*\.ada-disc::after\{[^}]*#65c9bf/u);
      expect(rules(".ada-controls .ada-weapon:disabled")[0]).toContain("color:#75748c");
    });

    it("draws the ring in Highlight in forced colours and GrayText disabled, with no outline", () => {
      const [, forced] = rules(`${selected} .ada-disc::after`);
      expect(forced).toContain("forced-color-adjust:none");
      expect(forced).toContain("border-color:Highlight");
      expect(forced).toContain("box-shadow:none");
      expect(rules(`${selected}:disabled .ada-disc::after`)).toEqual([
        "\n    border-color:GrayText\n  ",
      ]);
      // The disabled colour follows the forced ring, so it overrides it at equal specificity.
      const at = (selector: string) => WEAPON_STYLE.indexOf(`${selector}{\n    `);
      expect(at(`${selected} .ada-disc::after`)).toBeLessThan(
        at(`${selected}:disabled .ada-disc::after`),
      );
    });

    it("fills a focused or pressed selected disc Highlight under a HighlightText glyph and ring", () => {
      const active =
        ".ada-controls .ada-weapon-group > .ada-weapon[data-state=selected]" +
        ":is(:focus-visible,:active,[data-weapon-pressed]):not(:disabled) .ada-disc";
      expect(rules(active)).toEqual([
        "\n    forced-color-adjust:none;\n    background:Highlight;\n    --disc-focus-glyph:HighlightText\n  ",
      ]);
      expect(rules(`${active}::after`)).toEqual(["\n    border-color:HighlightText\n  "]);
      // Both follow the forced selected ring, the idle press and the idle focus they override.
      const after = WEAPON_STYLE.indexOf(`${active}{`);
      for (const earlier of [
        `${selected} .ada-disc::after{\n    `,
        ".ada-controls .ada-weapon:is(:active,[data-weapon-pressed]):not(:disabled) .ada-disc{\n    ",
        ".ada-controls .ada-weapon-group > .ada-weapon:focus-visible:not(:active,[data-weapon-pressed]) .ada-disc{",
      ]) {
        expect(WEAPON_STYLE.indexOf(earlier)).toBeGreaterThan(-1);
        expect(WEAPON_STYLE.indexOf(earlier)).toBeLessThan(after);
      }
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
      expect(contrast(SELECTED_WEAPON_FOCUS.glyph, SELECTED_WEAPON_FOCUS.face)).toBeCloseTo(
        9.59,
        2,
      );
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

    it("keeps the cream focus face for Local Map tools and Weapon Details", () => {
      const shared = hudDiscStyle(".shared-button", ".disc");
      expect(shared).toContain(":focus-visible .disc{\n  background:#ead4aa");
      expect(shared).not.toContain("#b8b3c9;\n  --disc-focus-glyph");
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
    // After the empty rule, so the disabled band wins on every unselected disc.
    expect(WEAPON_STYLE.indexOf(".ada-weapon[data-state=empty] .ada-disc::after{")).toBeLessThan(
      WEAPON_STYLE.indexOf(".ada-weapon:disabled .ada-disc::after{"),
    );
  });

  it("offsets the count pill and its gain below the disc by translation, keeping a half px", () => {
    // A laid-out top at a half px paints at a whole px; the translation keeps the pill 1.5 below
    // the selected ring's outline at every scale.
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
    // The pill starts 2.5 below the disc's lower edge, 7.5 + 33 = 40.5 below the target's top,
    // and 1.5 below the selected ring's ink outline at 41.5.
    expect(HUD_AMMO_COUNT.top - (HUD_BUTTON_INSET.disc + HUD_BUTTON.disc)).toBe(2.5);
    expect(
      HUD_AMMO_COUNT.top -
        (HUD_BUTTON_INSET.disc +
          HUD_BUTTON.disc +
          EQUIPPED_WEAPON_RING_OUTSET +
          EQUIPPED_WEAPON_OUTLINE_WIDTH),
    ).toBe(1.5);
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
      // Unselected states draw on the weapon's face; the selected disc draws on cream.
      for (const colour of [
        HUD_DISC_STATES.idle.glyph,
        HUD_DISC_STATES.empty.glyph,
        LEVEL_PIPS[2],
        LEVEL_PIPS[3],
      ]) {
        expect(contrast(colour, face)).toBeGreaterThanOrEqual(3);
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
