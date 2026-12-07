import { readdirSync, readFileSync } from "node:fs";

import { type AsepriteSheet, sheetTags } from "@andornaut/game-kit/runtime/art/aseprite";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HUD_BUTTON, LOADING_LAYER } from "../data/layout.ts";
import { ADA_CONTROL_PRESENTATION_STYLE } from "./layout/controlPresentation.ts";
import { CARD_CLOSE } from "./layout/core/cardFrame.ts";
import { CONTROL_ROW, TEXT_BUTTON } from "./layout/core/controls.ts";
import { font, slice, units } from "./layout/core/css.ts";
import { BUTTON_GAP, PRESS_CUE, SPACING, STACK_BUTTON_GAP, TYPE } from "./layout/core/tokens.ts";
import { LOADING_STYLE } from "./loading/loadingBar.ts";
import {
  BUTTON_SLICE,
  buttonTag,
  LEGACY_TEXT_BUTTON,
  MODAL_LAYER,
  MODAL_STYLE,
  reserveScrollbar,
  setFooterAction,
  STANDARD_CARD_TEXT_BUTTON,
  SWITCH_FRAME,
  SWITCH_ROW_PARTS,
  switchState,
  TEXT_TOKENS,
  UI_SCOPE,
} from "./modal.ts";
import { mapCloseStyle } from "./modalClose.ts";
import { SETTINGS_STYLE } from "./settings/index.ts";
import { buttonProperty } from "./uiSkin.ts";

const json = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../public/art/ui/${path}`, import.meta.url), "utf8"));
const manifest = json("manifest.json") as {
  sprites: { json: string; key: string; slice?: Record<string, number> }[];
};
const entry = (key: string) => manifest.sprites.find((sprite) => sprite.key === key)!;
// An Aseprite sheet of one row of frames, with its tags.
interface SpriteSheet {
  frames: Record<string, { frame: { x: number } }>;
  meta: { frameTags: { from: number; name: string }[]; size: { h: number; w: number } };
}
// Each tag's frame x in a sheet.
const tagX = (sheet: SpriteSheet): Record<string, number> =>
  Object.fromEntries(
    sheet.meta.frameTags.map(({ from, name }) => [
      name,
      Object.values(sheet.frames)[from]!.frame.x,
    ]),
  );
// The CSS rule for a selector in the modal styles.
const rule = (selector: string) => {
  const start = MODAL_STYLE.indexOf(`${selector}{`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  return MODAL_STYLE.slice(start, MODAL_STYLE.indexOf("}", start));
};

describe("Settings control rows", () => {
  it("hold icon, label and switch, left to right, in one control-row press target", () => {
    expect(SWITCH_ROW_PARTS).toEqual(["icon", "text", "switch"]);
    expect(rule(`${UI_SCOPE} .ada-row`)).toContain(`min-height:${units(CONTROL_ROW.height)}`);
    expect(rule(`${UI_SCOPE} .ada-row`)).toContain("cursor:pointer");
  });

  it.each([
    [true, "on", "true", "0 0"],
    [false, "off", "false", `${units(-CONTROL_ROW.switch.width)} 0`],
  ])("shows a setting %s with the switch's %s frame", (on, tag, ariaChecked, position) => {
    expect(switchState(on)).toEqual({ ariaChecked, ariaDisabled: "false", tabIndex: "0", tag });
    // A disabled row leaves keyboard focus, so Tab and the arrow keys skip it.
    expect(switchState(on, true)).toEqual({
      ariaChecked,
      ariaDisabled: "true",
      tabIndex: "-1",
      tag: `${tag}-disabled`,
    });
    const sheet = json("sprites/ui-switch.json") as {
      frames: Record<string, { frame: { x: number } }>;
      meta: { frameTags: { from: number; name: string }[] };
    };
    const from = sheet.meta.frameTags.find((frameTag) => frameTag.name === tag)!.from;
    const x = Object.values(sheet.frames)[from]!.frame.x;
    expect(position).toBe(x === 0 ? "0 0" : `${units(-x)} 0`);
    if (tag === "off") {
      expect(rule(`${UI_SCOPE} .ada-switch[data-tag=off]`)).toContain(position);
    } else {
      expect(rule(`${UI_SCOPE} .ada-switch`)).toContain(
        `background:url('/art/ui/sprites/ui-switch.png') ${position}`,
      );
    }
  });

  it("sizes the switch to the whole sheet and positions every tag, disabled ones included", () => {
    const sheet = json("sprites/ui-switch.json") as SpriteSheet;
    const { height, width } = CONTROL_ROW.switch;
    expect(sheet.meta.size).toEqual({ h: height, w: 4 * width });
    expect(tagX(sheet)).toEqual(
      Object.fromEntries(Object.entries(SWITCH_FRAME).map(([tag, frame]) => [tag, frame * width])),
    );
    expect(rule(`${UI_SCOPE} .ada-switch`)).toContain(
      `0 0 / ${units(sheet.meta.size.w)} ${units(sheet.meta.size.h)}`,
    );
    for (const [tag, x] of Object.entries(tagX(sheet)).filter(([, left]) => left > 0)) {
      expect(rule(`${UI_SCOPE} .ada-switch[data-tag=${tag}]`)).toContain(
        `background-position:${units(-x)} 0`,
      );
    }
  });
});

describe("modal buttons", () => {
  it("uses the shared text focus face on the compact Settings Install action", () => {
    const install = ".ada-install-row > .ui-standard-button.ada-compact[data-action=install]";
    const focus = `${UI_SCOPE} [data-dialog=settings] ${install}:focus-visible`;
    const enabled = `${focus}:where(
  :not(:disabled,.ada-unavailable,[aria-disabled=true])
)`;
    expect(SETTINGS_STYLE).toContain(
      `${LEGACY_TEXT_BUTTON},${install},${STANDARD_CARD_TEXT_BUTTON}\n))`,
    );
    expect(MODAL_STYLE).toContain(`${focus},`);
    const start = MODAL_STYLE.indexOf(`${enabled},`);
    expect(start).toBeGreaterThanOrEqual(0);
    const cue = MODAL_STYLE.slice(MODAL_STYLE.indexOf("{", start), MODAL_STYLE.indexOf("}", start));
    const { bottom, left, right, top } = BUTTON_SLICE;
    expect(cue).toContain("background-clip:padding-box");
    expect(cue).toContain(`border-image-slice:${top} ${right} ${bottom} ${left}\n`);
    expect(cue).not.toContain("border-image-source");
  });

  it("uses one in-face cue for standard modal controls and preserves the refusal face", () => {
    const focus = `${UI_SCOPE} :is(
  ${STANDARD_CARD_TEXT_BUTTON},
  :is(.ada-map-navigation,.ada-map-place-actions,.ada-ship-back,[data-dialog=conversation])
    .ada-button.ui-standard-button:not(:where(.ada-compact))
):focus-visible`;
    expect(MODAL_STYLE).toContain(`${focus},`);
    expect(MODAL_STYLE).toContain(`${focus} > .ui-button-face{`);
    expect(MODAL_STYLE).toContain(`${focus}[aria-disabled=true],`);
    const enabled = `${focus}:where(
  :not(:disabled,.ada-unavailable,[aria-disabled=true])
)`;
    expect(MODAL_STYLE.split(enabled)).toHaveLength(3);
  });

  it.each([
    [false, false, "normal"],
    [false, true, "pressed"],
    [true, true, "disabled"],
  ] as const)("disabled %s, pressed %s shows %s", (disabled, pressed, tag) => {
    expect(buttonTag(disabled, pressed)).toBe(tag);
  });

  it("cuts the standard button's normal, pressed and disabled frames with its manifest slice", () => {
    const key = "ui-button";
    expect(entry(key).slice).toEqual(BUTTON_SLICE);
    const sheet = json(entry(key).json) as AsepriteSheet & {
      frames: Readonly<Record<string, { frame: { h: number; w: number; x: number; y: number } }>>;
    };
    const frames = Object.fromEntries(
      [...sheetTags(sheet)].map(([tag, frames]) => [tag, sheet.frames[frames[0]!.frame]!.frame]),
    );
    expect(Object.keys(frames).sort()).toEqual(["disabled", "normal", "pressed"]);
    expect(frames.normal).toEqual({ h: 28, w: 16, x: 0, y: 0 });
    expect(frames.pressed?.x).toBe(16);
    expect(frames.disabled?.x).toBe(32);
    expect(MODAL_STYLE).toContain(`var(${buttonProperty(key, "normal")})`);
    expect(MODAL_STYLE).toContain(`var(${buttonProperty(key, "pressed")})`);
    expect(MODAL_STYLE).toContain(`var(${buttonProperty(key, "disabled")})`);
  });

  it("is an action high with its label centred on each frame's face, sinking when pressed", () => {
    const button = rule(`${UI_SCOPE} .ada-button`);
    expect(button).toContain(`min-height:${units(TEXT_BUTTON.height)}`);
    expect(button).toContain(`border-width:${slice(4)} ${slice(2)} ${slice(4)} ${slice(2)}`);
    // The face insets exclude the whole-pixel borders, the 2 top edge and the 2 lip.
    expect(button).toContain(`--ada-button-inset-y:${units(11)}`);
    expect(button).toContain(`font:${font(TEXT_BUTTON.label)}`);
    const inset = "var(--ada-button-inset-y)";
    const side = `calc(${units(16)} - ${slice(2)})`;
    const padding = (above: number, below: number) =>
      `padding:calc(${inset} + ${units(above)} - ${slice(4)}) ${side} calc(${inset} + ${units(below)} - ${slice(4)})`;
    // Normal: the 44 face from 2 to 46, centred at 24 on the 48 action; the label sits 2 + 11
    // from the top and 2 + 11 from the bottom.
    expect(TEXT_BUTTON.height - TEXT_BUTTON.topEdge - TEXT_BUTTON.lipHeight).toBe(44);
    expect(button).toContain(padding(2, 2));
    // Pressed: the face sinks 2 over the lip, from 4 to 48, centred at 26.
    const enabled = `:where(
  :not(:disabled,.ada-unavailable,[aria-disabled=true])
)`;
    expect(PRESS_CUE).toBe(
      ':is([data-ui-pressed],:active:where(:not([data-ui-press-feedback="owned"])))',
    );
    expect(rule(`${UI_SCOPE} .ada-button${PRESS_CUE}${enabled}`)).toContain(padding(4, 0));
    expect(rule(`${UI_SCOPE} .ada-button.ada-primary${PRESS_CUE}${enabled}`)).toContain(
      "border-image-source:var(--ui-button-primary-pressed)",
    );
    // Disabled and unavailable: the flat face over the full 48, centred at 24, as the normal.
    expect(rule(`${UI_SCOPE} .ada-button:disabled`)).toContain(padding(2, 2));
    expect(rule(`${UI_SCOPE} .ada-button[aria-disabled="true"]:active`)).toContain(padding(2, 2));
    expect(rule(`${UI_SCOPE} .ada-button:disabled`)).toContain(TEXT_TOKENS.disabledLabel);
    expect(rule(`${UI_SCOPE} .ada-actions`)).toContain(`gap:${units(BUTTON_GAP)}`);
    expect(rule(`${UI_SCOPE} .ada-actions.ada-stack`)).toContain(`gap:${units(STACK_BUTTON_GAP)}`);
    expect(rule(`${UI_SCOPE} .ada-actions`)).toContain("grid-auto-columns:minmax(0,max-content)");
  });

  it("stacks groups a gap apart in the scrolling body, each at its own width and centred", () => {
    const body = rule(`${UI_SCOPE} .ada-card-body`);
    expect(body).toContain("flex-direction:column");
    expect(body).toContain("align-items:center");
    expect(body).toContain(`gap:${units(SPACING.gap)}`);
    expect(body).toContain("overflow-y:auto");
    expect(rule(`${UI_SCOPE} .ada-card:not(:where(.ui-modal-card))`)).toContain("overflow:hidden");
    expect(rule(`${UI_SCOPE} .ada-actions`)).toContain("width:max-content");
    const rows = rule(`${UI_SCOPE} .ada-rows`);
    expect(rows).toContain("align-self:stretch");
    expect(rows).toContain(`gap:${units(SPACING.rowGap)}`);
  });

  it("reserves the close target's clearance on both sides of the title", () => {
    expect(rule(`${UI_SCOPE} .ada-card header`)).toContain(`padding:0 ${units(34)}`);
  });

  it("keeps top placement by default and explicit centered rows", () => {
    expect(rule(`${UI_SCOPE} .ada-row`)).toContain("align-items:flex-start");
    expect(rule(`${UI_SCOPE} .ada-row[data-ui-placement="center"]`)).toContain(
      "align-items:center",
    );
    expect(rule(`${UI_SCOPE} .ada-button`)).toContain("align-items:center");
    expect(rule(`${UI_SCOPE} .ada-button`)).toContain("justify-content:center");
  });

  it("counts the frame in the end pad of a card with a scroll group, as in every card", () => {
    expect(MODAL_STYLE).not.toContain(`${UI_SCOPE} .ada-card-body.ada-has-scroll::after`);
    expect(rule(`${UI_SCOPE} .ada-card-body::after`)).toContain(
      `height:calc(${units(SPACING.panelPadding - 8)} - ${slice(2)})`,
    );
  });

  it("reserves 14 on a scrolling group's right in every browser, whatever its scrollbar takes", () => {
    const group = (scrollHeight: number, bar: number) => {
      const classes = new Set<string>(["ada-scroll"]);
      const style: { paddingRight: string; removeProperty(name: string): void } = {
        paddingRight: "stale",
        removeProperty(name: string) {
          if (name === "padding-right") {
            style.paddingRight = "";
          }
        },
      };
      return {
        classList: {
          add: (name: string) => classes.add(name),
          remove: (name: string) => classes.delete(name),
        },
        classes,
        clientHeight: 300,
        clientWidth: 368 - bar,
        offsetWidth: 368,
        scrollHeight,
        style,
      };
    };
    // The column's own 4 ring padding, at one CSS px per logical px.
    vi.stubGlobal("getComputedStyle", () => ({
      borderLeftWidth: "0px",
      borderRightWidth: "0px",
      getPropertyValue: () => "1",
      paddingRight: "4px",
    }));
    const hidden = group(500, 0);
    reserveScrollbar(hidden as unknown as HTMLElement);
    expect(hidden.classes.has("ada-scrolls")).toBe(true);
    expect(hidden.style.paddingRight).toBe(units(18));
    const drawn = group(500, 14);
    reserveScrollbar(drawn as unknown as HTMLElement);
    expect(drawn.style.paddingRight).toBe(units(4));
    const thin = group(500, 8);
    reserveScrollbar(thin as unknown as HTMLElement);
    expect(thin.style.paddingRight).toBe(units(10));
    const fits = group(300, 0);
    reserveScrollbar(fits as unknown as HTMLElement);
    expect(fits.classes.has("ada-scrolls")).toBe(false);
    expect(fits.style.paddingRight).toBe("");
    vi.unstubAllGlobals();
  });

  it("bounds the Cheats action stacks while keeping the grant faces independent", () => {
    const columns = `${UI_SCOPE} .ada-cheats-card > .ui-modal-body > .ui-modal-content > .ui-layout-columns`;
    expect(rule(columns)).toContain("grid-template-columns:repeat(2,minmax(0,max-content))");
    expect(rule(`${columns} .ui-layout-stack`)).toContain("min-width:0");
    expect(
      rule(`${columns} .ui-layout-stack > .ui-layout-columns[data-ui-layout-sizing="equal"]`),
    ).toContain("width:max-content");
    expect(
      rule(
        `${columns} :is(.ui-layout-stack,.ui-layout-columns[data-ui-layout-sizing="fill"]) > .ada-button`,
      ),
    ).toContain("width:100%");
  });

  it("keeps the end pad below the last control when a card scrolls to its end", () => {
    // Chibi's 16 padding includes the 2 frame; the trailing spacer follows the last group's gap.
    expect(rule(`${UI_SCOPE} .ada-card:not(:where(.ui-modal-card))`)).toContain(
      `padding:0 calc(${units(16)} - ${slice(2)})`,
    );
    expect(rule(`${UI_SCOPE} .ada-card-body::after`)).toContain(
      `height:calc(${units(8)} - ${slice(2)})`,
    );
  });
});

describe("modal text", () => {
  it("keeps notes at the body size, never widening their rows, and lets rows grow", () => {
    expect(rule(`${UI_SCOPE} .ada-setting-note`)).toContain(`font-size:${units(TYPE.body.size)}`);
    expect(rule(`${UI_SCOPE} .ada-setting-note`)).toContain("contain:inline-size");
    expect(rule(`${UI_SCOPE} .ada-prose`)).toContain("contain:inline-size");
    expect(rule(`${UI_SCOPE} .ada-row`)).toContain(`min-height:${units(CONTROL_ROW.height)}`);
    expect(rule(`${UI_SCOPE} .ada-row`)).not.toMatch(/(^|;)\s*height:/);
  });

  it("keeps a page card's title in the padding, with no close X to clear", () => {
    expect(rule(`${UI_SCOPE} .ada-card.ada-page-card header`)).toContain("padding:0 0px");
    expect(UI_SCOPE).toBe(":is(.ada-controls,.ada-start)");
  });

  it("paints the shared close focus face and glyph without changing the pressed frame", () => {
    const close = `${UI_SCOPE} .ada-close`;
    const focus = rule(`${close}:focus-visible`);
    expect(focus).toContain("outline:none");
    expect(focus).toContain("box-shadow:none");
    expect(focus).toContain(`--ada-close-face:${TEXT_TOKENS.label}`);
    expect(focus).toContain(`--ada-close-ink:${TEXT_TOKENS.buttonLabel}`);
    const face = rule(`${close}::after`);
    expect(face).toContain(`width:var(--ada-close-face-size,${units(CARD_CLOSE.art.width)})`);
    expect(face).toContain(`height:var(--ada-close-face-size,${units(CARD_CLOSE.art.height)})`);
    expect(face).toContain("background:var(--ada-close-face,var(--ada-close-rest,transparent))");
    expect(rule(`${close}:focus-visible:not(${PRESS_CUE})::before`)).toContain(
      "mask:url('/art/ui/sprites/ui-close.png')",
    );
    expect(rule(`${close}${PRESS_CUE}::before`)).toContain(
      `background-position:${units(-CARD_CLOSE.art.width)} 0`,
    );
    expect(MODAL_STYLE).toContain("--ada-close-face:Highlight");
    expect(MODAL_STYLE).toContain("--ada-close-ink:HighlightText");
    expect(mapCloseStyle(".map-close", "#262b44")).toContain("--ada-close-rest:#262b44");
    expect(mapCloseStyle(".map-close")).toContain("--ada-close-rest:transparent");
    expect(mapCloseStyle(".map-close")).toContain(
      `--ada-close-face-size:${units(HUD_BUTTON.disc)}`,
    );
    expect(mapCloseStyle(".map-close")).toContain("--ada-close-rest:ButtonFace");
    expect(mapCloseStyle(".map-close")).toContain("var(--ada-close-ink,ButtonText)");
  });

  it("sizes the close art and its glyph mask to the whole sheet, disabled frame included", () => {
    const sheet = json("sprites/ui-close.json") as SpriteSheet;
    const { height, width } = CARD_CLOSE.art;
    expect(sheet.meta.size).toEqual({ h: height, w: CARD_CLOSE.sheetWidth });
    expect(CARD_CLOSE.sheetWidth).toBe(3 * width);
    expect(tagX(sheet)).toEqual(
      Object.fromEntries(
        Object.entries(CARD_CLOSE.frame).map(([tag, frame]) => [tag, frame * width]),
      ),
    );
    const size = `${units(CARD_CLOSE.sheetWidth)} ${units(height)}`;
    expect(rule(`${UI_SCOPE} .ada-close::before`)).toContain(`0 0 / ${size}`);
    expect(rule(`${UI_SCOPE} .ada-close:focus-visible:not(${PRESS_CUE})::before`)).toContain(
      `${size} no-repeat`,
    );
  });

  it("shows ui-close's disabled frame for a disabled close alone, never by opacity", () => {
    const sheet = json("sprites/ui-close.json") as SpriteSheet;
    const x = tagX(sheet).disabled!;
    expect(x).toBe(2 * CARD_CLOSE.art.width);
    const close = `${UI_SCOPE} .ada-close`;
    expect(rule(`${close}:disabled::before`)).toContain(`background-position:${units(-x)} 0`);
    // Enabled closes rest on the normal frame and press to the pressed frame.
    expect(rule(`${close}::before`)).toContain("url('/art/ui/sprites/ui-close.png') 0 0 /");
    expect(rule(`${close}${PRESS_CUE}::before`)).not.toContain(units(-x));
    expect(MODAL_STYLE).not.toContain(`${close}:disabled{`);
    // The disabled frame follows the pressed rule, so it wins at equal specificity.
    expect(MODAL_STYLE.indexOf(`${close}:disabled::before{`)).toBeGreaterThan(
      MODAL_STYLE.indexOf(`${close}${PRESS_CUE}::before{`),
    );
  });

  it("centres the close sprite in the original 48 px press target", () => {
    const close = rule(`${UI_SCOPE} .ada-close`);
    expect(close).toContain(`top:${units(CARD_CLOSE.hit.y)}`);
    expect(close).toContain(`right:${units(-6)}`);
    expect(close).toContain(`width:${units(48)}`);
    expect(close).toContain("place-items:center");
    const face = rule(`${UI_SCOPE} .ada-close::before`);
    expect(face).toContain(`width:${units(24)}`);
    expect(face).toContain("pointer-events:none");
    expect(MODAL_STYLE).not.toMatch(/\.ada-close::(?:before|after)[^{]*\{[^}]*\btranslate:/u);
    // A Kit card keeps the same close box, its art centred in it rather than its press target.
    expect(rule(`${UI_SCOPE} .ui-modal-card > .ada-close`)).toContain("left:auto");
    expect(rule(`${UI_SCOPE} .ui-modal-card > .ada-close::before`)).toContain("position:static");
  });
});

describe("modal stacking", () => {
  it("keeps retained parent paint below an active modal regardless of sibling order", () => {
    const underlay = rule(`${UI_SCOPE} .ada-modal[data-ada-modal-underlay][hidden]`);
    expect(underlay).toContain(`z-index:${MODAL_LAYER - 1}`);
    expect(underlay).toContain("display:flex!important");
    // The retained parent paints no dim of its own, so only the child's dim covers the view.
    expect(underlay).toContain("background:transparent");
    expect(rule(`${UI_SCOPE} .ada-modal`)).toContain("background:#101926b3");
  });

  it("draws an open modal above every other control in its layer", () => {
    const modal = MODAL_STYLE.slice(MODAL_STYLE.indexOf(`${UI_SCOPE} .ada-modal{`));
    expect(modal.slice(0, modal.indexOf("}"))).toContain(`z-index:${MODAL_LAYER}`);
    // The page's own layers stack the controls layer itself, not the controls inside it. The
    // loading bar is the one layer above open modals.
    const pageLayers = [
      ".ada-controls{",
      ".ada-controls.ada-",
      "#game-status{",
      "#save-status{",
      ".ada-conversation{",
      ".ada-loading{",
    ];
    const ui = new URL("./", import.meta.url);
    const sources = readdirSync(ui)
      .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
      // Interpolations are blanked to the same length, so their braces never read as a rule's.
      .map((name) => {
        const source = readFileSync(new URL(name, ui), "utf8");
        return [name, source.replace(/\$\{[^{}]*\}/gu, (text) => "_".repeat(text.length))] as const;
      });
    let checked = 0;
    for (const [name, source] of sources) {
      for (const match of source.matchAll(/z-index:\s*(\d+)/gu)) {
        const before = source.slice(0, match.index);
        const selector = before.slice(before.lastIndexOf("}") + 1, before.lastIndexOf("{") + 1);
        if (pageLayers.some((layer) => selector.includes(layer))) {
          continue;
        }
        checked++;
        expect(Number(match[1]), `${name}: ${selector.trim()}`).toBeLessThan(MODAL_LAYER);
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("draws the loading bar above every layer, open modals included", () => {
    const ui = new URL("./", import.meta.url);
    const layers = readdirSync(ui)
      .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
      .flatMap((name) => [
        ...readFileSync(new URL(name, ui), "utf8").matchAll(/z-index:\s*(\d+)/gu),
      ])
      .map((match) => Number(match[1]));
    expect(LOADING_STYLE).toContain(`.ada-loading{`);
    expect(LOADING_STYLE).toContain(`z-index:${LOADING_LAYER};`);
    expect(LOADING_LAYER).toBeGreaterThan(Math.max(MODAL_LAYER, ...layers));
  });
});

afterEach(() => vi.unstubAllGlobals());

it("marks a footer's intent and placement for one shared presentation", () => {
  const attributes = new Map<string, string>();
  const footer = {
    dataset: {} as Record<string, string>,
    setAttribute: (key: string, value: string) => attributes.set(key, value),
  } as unknown as HTMLElement;
  setFooterAction("back", footer);
  expect(footer.dataset.footerAction).toBe("back");
  expect(attributes.get("data-ui-placement")).toBe("footer");
  expect(ADA_CONTROL_PRESENTATION_STYLE).not.toContain(".ada-actions[data-footer-action]");
  expect(MODAL_STYLE).not.toContain(".ada-wrap");
  expect(rule(`${UI_SCOPE} .ada-actions.ada-stack`)).toContain(
    "grid-template-columns:minmax(0,1fr)",
  );
});

it("centers one visible native or presented button, leaving a Kit action group its width", () => {
  const button = ":is(button,.ada-button-presentation):not([hidden])";
  const selector = `${UI_SCOPE} :is(.ada-actions,[data-footer-action],.ada-ship-back):not(.ui-action-group):has(
  > ${button}
):not(:has(
  > ${button}
  ~ ${button}
))`;
  expect(rule(selector)).toContain("align-self:center;justify-content:center");
  expect(rule(selector)).toContain("width:max-content;max-width:100%");
  expect(selector).not.toContain("primary");
  expect(selector).not.toContain('footer-action="close"');
});
