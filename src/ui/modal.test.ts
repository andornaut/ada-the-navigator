import { readdirSync, readFileSync } from "node:fs";

import { type AsepriteSheet, sheetTags } from "@andornaut/game-kit/runtime/art/aseprite";
import { buttonSkinProperty } from "@andornaut/game-kit/runtime/web/ui/dom/buttonSkin";
import { MODAL_COVERED_ATTRIBUTE } from "@andornaut/game-kit/runtime/web/ui/dom/modalLayer";
import { describe, expect, it } from "vitest";

import { HUD_BUTTON, LOADING_LAYER } from "../data/layout.ts";
import { TASK_COLORS } from "../data/taskCategories.ts";
import { ADA_CONTROL_PRESENTATION_STYLE } from "./layout/controlPresentation.ts";
import { CARD_CLOSE } from "./layout/core/cardFrame.ts";
import { COLOURS } from "./layout/core/colours.ts";
import { CONTROL_ROW, TEXT_BUTTON } from "./layout/core/controls.ts";
import { font, slice, units } from "./layout/core/css.ts";
import { BUTTON_FACE, BUTTON_GAP, PRESS_CUE, SPACING } from "./layout/core/tokens.ts";
import { LOADING_STYLE } from "./loading/loadingBar.ts";
import {
  BUTTON_SLICE,
  buttonTag,
  MODAL_LAYER,
  MODAL_STYLE,
  setFooterAction,
  TEXT_TOKENS,
  UI_SCOPE,
} from "./modal.ts";
import { closeButtonStyle, mapCloseStyle } from "./modalClose.ts";

const json = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../public/art/ui/${path}`, import.meta.url), "utf8"));
const manifest = json("manifest.json") as {
  sprites: { json: string; key: string; slice?: Record<string, number> }[];
};
const entry = (key: string) => manifest.sprites.find((sprite) => sprite.key === key)!;
// The CSS rule for a selector in the modal styles.
const rule = (selector: string, skip = 0) => {
  let start = MODAL_STYLE.indexOf(`${selector}{`);
  for (let index = 0; index < skip; index++) {
    start = MODAL_STYLE.indexOf(`${selector}{`, start + 1);
  }
  expect(start, selector).toBeGreaterThanOrEqual(0);
  return MODAL_STYLE.slice(start, MODAL_STYLE.indexOf("}", start));
};

describe("Settings control rows", () => {
  it("keep one control-row press target", () => {
    expect(rule(`${UI_SCOPE} .ada-row`)).toContain(`min-height:${units(CONTROL_ROW.height)}`);
    expect(rule(`${UI_SCOPE} .ada-row`)).toContain("cursor:pointer");
  });

  it("draws the Kit switch from the ui-switch SVG frames, smooth, the disabled pair when disabled", () => {
    const images = (suffix: string) => [
      `--ui-switch-on-image:url('/art/ui/icons/ui-switch-on${suffix}.svg')`,
      `--ui-switch-off-image:url('/art/ui/icons/ui-switch-off${suffix}.svg')`,
    ];
    const toggle = rule(`${UI_SCOPE} .ada-switch`);
    for (const image of images("")) {
      expect(toggle).toContain(image);
    }
    expect(toggle).toContain(`width:${units(CONTROL_ROW.switch.width)}`);
    expect(toggle).toContain(`height:${units(CONTROL_ROW.switch.height)}`);
    expect(toggle).toContain("image-rendering:auto");
    expect(toggle).not.toContain("background");
    const disabled = rule(`${UI_SCOPE} .ada-row[role=switch][aria-disabled=true] .ada-switch`);
    for (const image of images("-disabled")) {
      expect(disabled).toContain(image);
    }
    expect(MODAL_STYLE).not.toContain("data-tag");
    // Each frame is drawn at the switch's size.
    const { height, width } = CONTROL_ROW.switch;
    for (const frame of ["on", "off", "on-disabled", "off-disabled"]) {
      const svg = new URL(`../../public/art/ui/icons/ui-switch-${frame}.svg`, import.meta.url);
      expect(readFileSync(svg, "utf8")).toContain(`width="${width}" height="${height}"`);
    }
  });
});

describe("modal buttons", () => {
  it("leaves keyboard focus to the Kit ring: no Ada outline, fill or focus text", () => {
    expect(MODAL_STYLE).not.toContain(":focus-visible");
    expect(MODAL_STYLE).not.toContain("outline");
    expect(MODAL_STYLE).not.toContain("--ui-button-focus-fill");
    // The sprite is its own face: the Kit ring starts outside each side's slice width, from the
    // button's box, which a face layer inherits by taking no position of its own.
    const button = rule(`${UI_SCOPE} .ada-button`);
    for (const [side, edge] of Object.entries(BUTTON_SLICE)) {
      expect(button).toContain(`--ui-focus-ring-edge-${side}:${slice(edge)};`);
    }
    expect(button).toContain(`border-width:${slice(4)} ${slice(2)} ${slice(4)} ${slice(2)}`);
    expect(rule(`${UI_SCOPE} :where(.ada-button)`)).toContain("position:relative");
    expect(rule(`${UI_SCOPE} .ada-button > .ui-button-face`)).toContain("position:static");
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
    expect(MODAL_STYLE).toContain(`var(${buttonSkinProperty(key, "normal")})`);
    expect(MODAL_STYLE).toContain(`var(${buttonSkinProperty(key, "pressed")})`);
    expect(MODAL_STYLE).toContain(`var(${buttonSkinProperty(key, "disabled")})`);
  });

  it("is an action high with its label centred on each frame's face, sinking when pressed", () => {
    const button = rule(`${UI_SCOPE} .ada-button`);
    expect(button).toContain(`min-height:${units(TEXT_BUTTON.height)}`);
    // The nine-slice draws as the border, transparent beneath, at whole-pixel widths.
    expect(button).toContain("border:solid transparent");
    expect(button).toContain(`border-width:${slice(4)} ${slice(2)} ${slice(4)} ${slice(2)}`);
    expect(button).toContain(`fill / ${slice(4)} ${slice(2)} ${slice(4)} ${slice(2)}`);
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
    expect(PRESS_CUE).toBe("[data-ui-pressed]");
    expect(rule(`${UI_SCOPE} .ada-button${PRESS_CUE}${enabled}`)).toContain(padding(4, 0));
    expect(
      rule(`${UI_SCOPE} .ada-button[data-ui-button-role="primary"]${PRESS_CUE}${enabled}`),
    ).toContain("border-image-source:var(--ui-button-primary-pressed)");
    // A story route choice draws the story sheet over its role, its face its background.
    expect(rule(`${UI_SCOPE} .ada-button.ada-story-route`)).toContain(
      `background:${TASK_COLORS.story}`,
    );
    expect(rule(`${UI_SCOPE} .ada-button.ada-story-route${PRESS_CUE}${enabled}`)).toContain(
      "border-image-source:var(--ui-button-story-pressed)",
    );
    expect(rule(`${UI_SCOPE} .ada-button.ada-story-route:disabled`)).toContain(
      `background:${BUTTON_FACE.disabled}`,
    );
    // The Projects tab draws the project sheet the same way.
    expect(rule(`${UI_SCOPE} .ada-button.ada-project-face`)).toContain("background:#fa90a6");
    expect(rule(`${UI_SCOPE} .ada-button.ada-project-face${PRESS_CUE}${enabled}`)).toContain(
      "border-image-source:var(--ui-button-project-pressed)",
    );
    // Disabled and unavailable: the flat face over the full 48, centred at 24, as the normal.
    expect(rule(`${UI_SCOPE} .ada-button:disabled`)).toContain(padding(2, 2));
    expect(rule(`${UI_SCOPE} .ada-button[aria-disabled="true"]:active`)).toContain(padding(2, 2));
    expect(rule(`${UI_SCOPE} .ada-button:disabled`)).toContain(TEXT_TOKENS.disabledLabel);
    expect(rule(`${UI_SCOPE} .ada-actions`)).toContain(`gap:${units(BUTTON_GAP)}`);
    expect(rule(`${UI_SCOPE} .ada-actions`)).toContain("grid-auto-columns:minmax(0,max-content)");
  });

  it("keeps the custom card frame clipped and action and form rows fitted", () => {
    expect(UI_SCOPE).toBe(":is(.ada-controls,.ada-start)");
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
});

describe("modal text", () => {
  it("keeps notes from widening their rows, and lets rows grow", () => {
    expect(rule(`${UI_SCOPE} .ada-setting-note`)).toContain("contain:inline-size");
    expect(rule(`${UI_SCOPE} .ada-prose`)).toContain("contain:inline-size");
    expect(rule(`${UI_SCOPE} .ada-row`)).toContain(`min-height:${units(CONTROL_ROW.height)}`);
    expect(rule(`${UI_SCOPE} .ada-row`)).not.toMatch(/(^|;)\s*height:/);
  });

  it("skins the Kit close button: the Kit ring and resting disc, the glyph in its state's ink", () => {
    const close = `${UI_SCOPE} .ada-close`;
    const face = rule(`${close}:where(:not(.ui-modal-close)) > .ui-close-face`);
    expect(face).toContain(`width:${units(CARD_CLOSE.art.width)}`);
    expect(face).toContain(`height:${units(CARD_CLOSE.art.height)}`);
    expect(rule(`${close} > .ui-close-face`)).not.toContain("background");
    // Forced colors put a ButtonFace disc behind a card's X, at no specificity so a Map's wins.
    expect(closeButtonStyle(".card-close")).toMatch(
      new RegExp(
        `forced-colors:active\\)\\{\\s*:where\\(\\.card-close\\)\\{\\s*--ui-close-disc:${CARD_CLOSE.art.width}\\s`,
        "u",
      ),
    );
    // Each Map's close: the Kit's resting disc at the HUD disc's size, the ring circling it.
    const map = mapCloseStyle(".map-close", "#262b44");
    expect(map).toContain(`--ui-close-disc:${HUD_BUTTON.disc}`);
    expect(map).toContain("--ui-close-disc-colour:#262b44");
    expect(mapCloseStyle(".map-close")).toContain("--ui-close-disc-colour:transparent");
    expect(map).toContain(
      `--ui-focus-ring-edge:${units((HUD_BUTTON.disc - CARD_CLOSE.art.width) / 2)}`,
    );
    expect(map).not.toMatch(/focus-visible|outline|box-shadow|forced-colors/);
  });

  it("masks ui-close.svg smoothly at the art size and colours the X per state", () => {
    const close = `${UI_SCOPE} .ada-close`;
    const { height, width } = CARD_CLOSE.art;
    const glyph = rule(`${close} .ada-close-glyph`);
    expect(glyph).toContain(
      `mask:url('/art/ui/icons/ui-close.svg') center / ${units(width)} ${units(height)} no-repeat`,
    );
    expect(glyph).toContain("background:currentColor");
    expect(glyph).not.toContain("pixelated");
    expect(rule(close)).toContain(`--ui-close-ink:${COLOURS.cream}`);
    // The theme slots colour the pressed and disabled X (uiTheme.ts).
    expect(rule(`${close}${PRESS_CUE}:not(:disabled) > .ui-close-face > span`)).toContain(
      "background:var(--ui-colour-button-pressed-face)",
    );
    expect(MODAL_STYLE).not.toContain(`${close}:disabled > .ui-close-face`);
  });

  it("draws the pressed face under the X, never on a disabled close, never by opacity", () => {
    const close = `${UI_SCOPE} .ada-close`;
    const slot = rule(`${close} > .ui-close-face > span`);
    expect(slot).toContain(`width:${units(CARD_CLOSE.art.width)}`);
    expect(slot).toContain(`border-radius:${units(CARD_CLOSE.pressedRadius)}`);
    expect(rule(`${close}${PRESS_CUE}:not(:disabled) > .ui-close-face > span`)).toContain(
      "background:var(--ui-colour-button-pressed-face)",
    );
    expect(MODAL_STYLE).not.toMatch(/\.ada-close[^{]*\{[^}]*\bopacity:/u);
  });

  it("centres the close face in the original 48 px press target outside a Kit card", () => {
    const close = rule(`${UI_SCOPE} .ada-close:where(:not(.ui-modal-close))`);
    expect(close).toContain(`top:${units(CARD_CLOSE.hit.y)}`);
    expect(close).toContain(`right:${units(-6)}`);
    expect(close).toContain(`width:${units(48)}`);
    expect(rule(`${UI_SCOPE} .ada-close:where(:not(.ui-modal-close))`, 1)).toContain(
      "place-items:center",
    );
    expect(MODAL_STYLE).not.toMatch(/\.ada-close[^{]*\{[^}]*\btranslate:/u);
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

  it("paints one dim, under the top card: a covered modal drops its own", () => {
    expect(rule(`${UI_SCOPE} .ada-modal[${MODAL_COVERED_ATTRIBUTE}]`)).toContain(
      "background:transparent",
    );
    expect(MODAL_STYLE).not.toContain(":has(~ .ada-modal");
  });

  it("dims the update card through its Kit frame's backdrop in its modal's place", () => {
    const update = rule(`${UI_SCOPE} .ada-modal.ada-update-modal`);
    expect(update).toContain(`--ui-modal-backdrop:${COLOURS.modalDim}`);
    expect(update).toContain("background:none");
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
  expect(MODAL_STYLE).not.toContain(".ada-stack");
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
});
