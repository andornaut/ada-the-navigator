import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";

import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { ARCHIE_NAMED } from "../../data/conversations.ts";
import { SCREEN } from "../../data/screen.ts";
import { openingScene } from "../../model/storybook.ts";
import { AWAITING_TAB, SPEAKING_FRAME_MS, TAB_COLOURS } from "../dialoguePortraits.ts";
import { TEXT_BUTTON } from "../layout/core/controls.ts";
import { font, fromHudEdge, safeEdge, units } from "../layout/core/css.ts";
import {
  HUD_BUTTON,
  HUD_ROW,
  STORY_PANEL_TOP,
  STORY_ROOM_PANEL_TOP,
  STORY_SKIP,
} from "../layout/core/playView.ts";
import { SMALL_BUTTON_GAP, SPACING, TYPE } from "../layout/core/tokens.ts";
import {
  STORY_CHOICE_GAP,
  STORY_PANEL,
  STORY_TOPIC_PREVIOUS_MIN,
  STORY_TOPIC_PREVIOUS_SHARE,
} from "../layout/storyPage.ts";
import { MODAL_STYLE } from "../modal.ts";
import {
  preloadStoryImages,
  STORY_PORTRAITS,
  STORY_TAB_COLOURS,
  STORYBOOK_STYLE,
  storyControls,
  storyControlsLayout,
  storyPageView,
  storyPortrait,
  storyPortraitFrame,
  storyTabColour,
} from "./storybook.ts";

// One CSS rule's body from the storybook style.
function rule(selector: string): string {
  const start = STORYBOOK_STYLE.indexOf(`${selector}{`);
  expect(start).toBeGreaterThanOrEqual(0);
  return STORYBOOK_STYLE.slice(start, STORYBOOK_STYLE.indexOf("}", start));
}

describe("storybook page", () => {
  it("anchors the spread to the page safe rect's bottom, only as tall as its page", () => {
    const panel = rule(".ada-controls .ada-story-panel");
    expect(panel).toContain(`bottom:${safeEdge("bottom", SPACING.pageInset)};`);
    expect(panel).not.toMatch(/(^|[\s;{])(top|height):/u);
    expect(panel).not.toContain("translateY");
    expect(panel).toContain(`width:min(`);
    expect(panel).toContain(`${units(STORY_PANEL.maxWidth)})`);
    expect(STORY_PANEL.maxWidth).toBe(760);
    expect(panel).toContain("flex-direction:row");
    expect(panel).toContain(`gap:${units(STORY_PANEL.columnGap)}`);
  });

  it("caps the panel's top a gap below the HUD row, lower on Ada's room page", () => {
    expect(STORY_PANEL_TOP).toBe(56);
    expect(STORY_PANEL_TOP).toBe(STORY_SKIP.top + TEXT_BUTTON.height + SPACING.gap);
    // The room has its separate pause press-area clearance.
    expect(STORY_ROOM_PANEL_TOP).toBe(50.75);
    const height = (top: number) =>
      `max-height:calc(100% - ${fromHudEdge("top", top)} - ${safeEdge("bottom", SPACING.pageInset)})`;
    expect(rule(".ada-controls .ada-story-panel")).toContain(height(STORY_PANEL_TOP));
    expect(rule(".ada-controls .ada-story-panel.ada-story-room")).toContain(
      height(STORY_ROOM_PANEL_TOP),
    );
  });

  it("maps all four Storybook safe insets into the turned frame", () => {
    const sides = ["top", "right", "bottom", "left"];
    for (const [turn, physicalSides] of [
      ["", sides],
      [':root[data-frame-turn="90"] ', ["right", "bottom", "left", "top"]],
      [':root[data-frame-turn="-90"] ', ["left", "top", "right", "bottom"]],
    ] as const) {
      const spread = rule(`${turn}.ada-controls .ada-story-half`);
      sides.forEach((side, index) => {
        expect(spread).toContain(
          `--ada-story-inset-${side}:env(safe-area-inset-${physicalSides[index]},0px)`,
        );
      });
    }
  });

  it("gives the choice column its share of the inner width within 232 and 300", () => {
    const column = rule(".ada-controls .ada-story-choice-column");
    expect(STORY_PANEL.choiceColumn).toEqual({ max: 300, min: 232, share: 0.38 });
    expect(column).toContain(
      `flex:0 0 clamp(${units(232)}, calc((100% - ${units(25)}) * 0.38), ${units(300)})`,
    );
    // The rule: 1 in the card rim, 12 from each column.
    const line = rule(".ada-controls .ada-story-choice-column::before");
    expect(line).toContain(`left:${units(-13)}`);
    expect(line).toContain(`width:${units(1)}`);
    expect(line).toContain("background:#6b6685");
  });

  it("scrolls only the text column, with the choices and page controls fixed", () => {
    const copy = rule(".ada-controls .ada-story-copy");
    expect(copy).toContain("overflow-y:auto");
    expect(copy).toContain("min-height:0");
    expect(rule(".ada-controls .ada-story-copy.ada-story-scrolls")).toContain(
      `padding-right:${units(14)}`,
    );
    expect(rule(".ada-controls .ada-story-choice-column")).not.toContain("overflow");
    expect(rule(".ada-controls .ada-story-controls")).toContain("margin-top:auto");
  });

  it("hides Next while optional questions are offered without treating them as material decisions", () => {
    const page = {
      background: "aboard" as const,
      id: "questions",
      next: "done",
      questions: [{ label: "Ask", next: "answer" }],
      text: "",
    };
    expect(storyPageView(page, page.questions, false, true)).toMatchObject({
      canSkip: false,
      next: false,
    });
    expect(storyPageView(page, [], true, true)).toMatchObject({ canSkip: false, next: true });
    const decision = {
      background: "aboard" as const,
      choices: [
        { label: "First", next: "one" },
        { label: "Second", next: "two" },
      ],
      id: "choice",
      text: "",
    };
    expect(storyPageView(decision, decision.choices, false, true)).toMatchObject({
      canSkip: false,
      next: false,
    });
  });

  it("keeps a lone action's measured face when Previous is unavailable", () => {
    const heightAt = () => 99;
    const lone = storyControls(
      { linear: false, topic: false },
      232,
      [
        { height: 40, width: 100 },
        { height: 40, width: 152 },
      ],
      [false, true],
      heightAt,
    );
    expect(lone.axis).toBeUndefined();
    expect(lone.sizes).toEqual([
      { height: 40, width: 100 },
      { height: 40, width: 152 },
    ]);
  });

  it("sets the story text 18 on 26 and the heading as the card title", () => {
    expect(TYPE.story).toEqual({ lineHeight: 26, size: 18, weight: 400 });
    expect(rule(".ada-controls .ada-story-panel .ada-story-paragraph")).toContain(
      `font:${font(TYPE.story)}`,
    );
    const heading = rule(".ada-controls .ada-story-panel .ada-story-heading");
    expect(heading).toContain("#ffffff");
    expect(heading).toContain("text-align:left");
    expect(heading).toContain(`margin:0 0 ${units(SPACING.gap)}`);
  });

  it("scrolls the choices of a page past the limits, with the page controls fixed", () => {
    expect(rule(".ada-controls .ada-story-choice-column")).toContain("min-height:0");
    // Only an overflowing page's choices scroll; others keep their press areas unclipped.
    expect(rule(".ada-controls .ada-story-choices")).not.toContain("overflow");
    const choices = rule(".ada-controls .ada-story-choices.ada-story-scrolls");
    expect(choices).toContain("overflow-y:auto");
    expect(choices).toContain("min-height:0");
    expect(choices).toContain("flex:0 1 auto");
    expect(choices).toContain(`padding-right:${units(14)}`);
    // The choices keep their faces; the page controls never shrink or scroll.
    expect(rule(".ada-controls .ada-story-choices > .ada-button")).toContain("flex:none");
    expect(STORYBOOK_STYLE).not.toContain("grid-template-areas");
    const controls = rule(".ada-controls .ada-story-controls");
    expect(controls).toContain("flex:none");
    expect(controls).not.toContain("overflow");
  });

  it("sets a named action beside Previous whenever both fit at their own widths", () => {
    // Previous's own width (art/layout.md "Page controls"), in the 232 floor and 262.23 column.
    const previous = 99.59;
    const floor = STORY_PANEL.choiceColumn.min;
    // Next (66.68) and Continue (101.32) fit their 104 half.
    expect(storyControlsLayout(floor, previous, 66.68)).toBe("halves");
    expect(storyControlsLayout(floor, previous, 101.32)).toBe("halves");
    // Ask more (104.98) and Continue (101.32) sit side by side in the floor: 230.30.
    expect(storyControlsLayout(floor, 104.98, 101.32)).toBe("beside");
    // A synthetic action past its 104 half that fits Art's sum: 99.59 + 24 + 106 = 229.59.
    expect(storyControlsLayout(floor, previous, 106)).toBe("beside");
    // Past the column at its own width: Art's named actions go below Previous at every column.
    expect(storyControlsLayout(floor, previous, 110)).toBe("below");
    expect(storyControlsLayout(220, 120, 70)).toBe("beside");
    expect(storyControlsLayout(180, 105, 70)).toBe("below");
    for (const action of [151.98, 160.04, 216.26]) {
      expect(storyControlsLayout(262.23, previous, action)).toBe("below");
    }
  });

  it("keeps the 24-unit horizontal gap and uses a 16-unit stacked story gap", () => {
    expect(SMALL_BUTTON_GAP).toBe(24);
    for (const selector of [
      ".ada-controls .ada-story-choice-column",
      ".ada-controls .ada-story-choices",
    ]) {
      expect(rule(selector), selector).toContain(`gap:${units(SMALL_BUTTON_GAP)}`);
    }
    expect(STORY_CHOICE_GAP).toBe(16);
    expect(
      rule(".ada-controls .ada-story :is(.ada-story-choice-column,.ada-story-choices)"),
    ).toContain(`row-gap:${units(STORY_CHOICE_GAP)}`);
    const heights: [number, number][] = [];
    const heightAt = (index: number, width: number) => {
      heights.push([index, width]);
      return 66;
    };
    const page = { linear: false, topic: false };
    const previous = { height: 40, width: 100 };
    // Halves and beside are one row, the faces at their edges and the row's height shared.
    for (const [primary, layout] of [
      [{ height: 42, width: 67 }, "halves"],
      [{ height: 40, width: 106 }, "beside"],
    ] as const) {
      const row = storyControls(page, 232, [previous, primary], [true, true], heightAt);
      expect(row.layout).toBe(layout);
      expect(row.axis).toBeUndefined();
      const height = Math.max(previous.height, primary.height);
      expect(row.sizes).toEqual([
        { height, width: previous.width },
        { height, width: primary.width },
      ]);
      expect(row.gap).toMatchObject({ row: 0, stack: STORY_CHOICE_GAP });
    }
    // A named action too wide to sit beside Previous stacks below it, STORY_CHOICE_GAP apart.
    const below = storyControls(
      page,
      232,
      [previous, { height: 40, width: 152 }],
      [true, true],
      heightAt,
    );
    expect(below).toMatchObject({ axis: "stack", layout: "below" });
    expect(below.gap?.stack).toBe(STORY_CHOICE_GAP);
    expect(below.sizes).toBeUndefined();
    expect(heights).toEqual([]);
  });

  it("uses ordinary-sized story buttons with the approved enlarged press area", () => {
    expect(MODAL_STYLE).toContain(`min-height:${units(TEXT_BUTTON.height)}`);
    const press = MODAL_STYLE.slice(MODAL_STYLE.indexOf(".ada-button.ada-story-button::after{"));
    expect(press.slice(0, press.indexOf("}"))).toContain(`inset:${units(-9)}`);
  });

  it("sets Skip apart at the top right, SMALL_BUTTON_GAP left of the settings disc", () => {
    expect(STORY_PANEL.pageControls).not.toContain("skip");
    const skip = rule(".ada-controls .ada-story-skip");
    expect(skip).toContain(`top:${fromHudEdge("top", STORY_SKIP.top)};`);
    expect(skip).toContain(`right:${fromHudEdge("right", STORY_SKIP.right.besideSettings)}`);
    // Skip and the settings disc are small buttons: Skip ends SMALL_BUTTON_GAP left of the disc,
    // whose drawn right edge is on the corner.
    expect(STORY_SKIP.right.besideSettings).toBe(HUD_BUTTON.disc + SMALL_BUTTON_GAP);
    expect(STORY_SKIP.right.besideSettings).toBe(57);
  });

  it("puts Skip on the HUD rect's top-right corner while the settings button is hidden", () => {
    const alone = rule(".ada-controls.ada-no-settings-button .ada-story-skip");
    expect(STORY_SKIP.right.corner).toBe(0);
    expect(alone).toContain(`right:${fromHudEdge("right")}`);
    // Only the side moves: Skip stays centred on the HUD row's targets.
    expect(alone).not.toContain("top:");
  });

  it("keeps the standard-height Skip within the HUD and above the panel", () => {
    expect(STORY_SKIP.top).toBe(Math.max(0, HUD_ROW.centre - TEXT_BUTTON.height / 2));
  });

  it("fills the speaker's tab with their conversation colour, or the neutral one", () => {
    expect(storyTabColour("Astra")).toBe(TAB_COLOURS.astra);
    expect(storyTabColour("Ada")).toBe(TAB_COLOURS.ada);
    expect(storyTabColour(ARCHIE_NAMED.name)).toBe(TAB_COLOURS.archieNamed);
    expect(storyTabColour("Elder Loom")).toBe("#e9e3da");
    expect(storyTabColour("No portrait")).toBe(AWAITING_TAB);
    // Mom's and Dad's tabs, which only story pages show, as Art's table sets them.
    const table = readFileSync(new URL("../../../art/controls.md", import.meta.url), "utf8");
    for (const name of ["Mom", "Dad"]) {
      const fill = new RegExp(`^\\| ${name} tab +\\| \`(#[0-9a-f]{6})\``, "mu").exec(table)?.[1];
      expect(fill, name).toBeDefined();
      expect(storyTabColour(name), name).toBe(fill);
    }
    expect(STORY_TAB_COLOURS).toEqual({ Dad: "#c4a6ec", Mom: "#9fd98a" });
  });
});

describe("the overnight recharge's overlays", () => {
  it("draws each overlay over the canvas at its box, nearest neighbour, taking no presses", () => {
    const overlay = rule(".ada-controls .ada-story-overlay");
    expect(overlay).toContain("position:absolute");
    expect(overlay).toContain("background:0 0 / 100% 100% no-repeat");
    expect(overlay).toContain("image-rendering:pixelated");
    expect(overlay).toContain("pointer-events:none");
  });
});

const MANIFEST = JSON.parse(
  readFileSync(new URL("../../../public/art/manifest.json", import.meta.url), "utf8"),
) as {
  assets: {
    frameWidth?: number;
    frames?: Record<string, number>;
    id: string;
    loops?: Record<string, { frame: number; ms: number; name: string }[]>;
    path: string;
    width: number;
  }[];
};
const asset = (id: string) => MANIFEST.assets.find((entry) => entry.id === id);

describe("story page portraits", () => {
  const astra = storyPortrait("Astra")!;

  it("resolve Astra's 32 sheet, drawn at 2x in the 68 frame", () => {
    expect(astra).toEqual({ named: false, side: "right", speaker: "astra" });
    const sheet = asset("astra-portrait")!;
    expect(STORY_PORTRAITS.astra!.url).toBe(sheet.path);
    expect(sheet.width / sheet.frameWidth!).toBe(STORY_PORTRAITS.astra!.frames);
    expect(STORY_PANEL.portrait).toEqual({ frame: 68, image: 64, inset: 2 });
    expect(rule('.ada-controls .ada-story-portrait[data-speaker="astra"]')).toContain(
      `background:url('${sheet.path}') 0 0 / ${units(5 * 64)} ${units(64)} no-repeat`,
    );
    const frame = rule(".ada-controls .ada-story-frame");
    expect(frame).toContain(`width:${units(68)};`);
    expect(frame).toContain(`border:${units(2)} solid #181425;`);
    expect(rule(".ada-controls .ada-story-portrait")).toContain("image-rendering:pixelated");
  });

  it("give every drawn speaker a 32 sheet with its compact sheet's frames", () => {
    const ids = { ada: "ada", archie: "archie", astra: "astra", penny: "penny" } as const;
    for (const [speaker, id] of Object.entries(ids)) {
      const sheet = asset(`${id}-portrait`)!;
      expect(STORY_PORTRAITS[speaker as keyof typeof ids]!.url).toBe(sheet.path);
      expect(sheet.width / sheet.frameWidth!).toBe(
        STORY_PORTRAITS[speaker as keyof typeof ids]!.frames,
      );
      expect(sheet.frames).toEqual(asset(`${id}-portrait-compact`)!.frames);
    }
  });

  it("show Grandma's portrait in her neutral frame, at the right, on her own tab", () => {
    const sheet = asset("grandma-portrait")!;
    const portrait = storyPortrait("Grandma")!;
    expect(portrait).toEqual({ named: false, side: "right", speaker: "grandma" });
    expect(STORY_PORTRAITS.grandma).toEqual({ frames: 1, url: sheet.path });
    expect(storyPortraitFrame(false, portrait, 0.25)).toBe(sheet.frames!.neutral);
    expect(storyTabColour("Grandma")).toBe("#f0b4d0");
    expect(rule('.ada-controls .ada-story-portrait[data-speaker="grandma"]')).toContain(
      `background:url('${sheet.path}') 0 0 / ${units(64)} ${units(64)} no-repeat`,
    );
  });

  it("scales the extracted full Phantom crops in the existing square slot", () => {
    for (const [name, key] of [
      ["Blurbs", "blurb-settler"],
      ["Dollop", "dollop"],
    ] as const) {
      const portrait = storyPortrait(name)!;
      expect(portrait.speaker).toBe(key);
      expect(storyPortraitFrame(false, portrait, 1)).toBe(0);
      expect(rule(`.ada-controls .ada-story-portrait[data-speaker="${key}"]`)).toContain(
        `background:var(--ada-portrait-crop-image, none) 0 0 / ${units(64)} ${units(64)} no-repeat`,
      );
    }
  });

  it("put Ada at the left and every other speaker at the right, never mirrored", () => {
    expect(storyPortrait("Ada")?.side).toBe("left");
    for (const name of ["Astra", "Penny", "Unknown voice", ARCHIE_NAMED.name]) {
      expect(storyPortrait(name)?.side, name).toBe("right");
    }
    expect(storyPortrait(ARCHIE_NAMED.name)?.named).toBe(true);
    expect(rule(".ada-controls .ada-story-frame")).toContain("float:right");
    expect(rule('.ada-controls .ada-story-text[data-side="left"] .ada-story-frame')).toContain(
      "float:left",
    );
    expect(STORYBOOK_STYLE).not.toMatch(/scaleX|scale\(-/u);
  });

  it("show no portrait for narration or a speaker Art has not drawn", () => {
    expect(storyPortrait(undefined)).toBeNull();
    expect(storyPortrait("Mom")?.speaker).toBe("mom");
    expect(storyPortrait("Dad")?.speaker).toBe("dad");
    expect(storyPortrait("Workshop")).toBeNull();
  });

  it("loop Astra's speaking frames at 120 ms while her page shows, held on speaking-1", () => {
    const { frames, loops } = asset("astra-portrait")!;
    expect(loops!.speaking!.map(({ ms }) => ms)).toEqual([120, 120, 120, 120]);
    expect(SPEAKING_FRAME_MS).toBe(120);
    const speaking = loops!.speaking!.map(({ frame }) => frame);
    expect([0, 0.12, 0.24, 0.36, 0.48].map((at) => storyPortraitFrame(false, astra, at))).toEqual([
      ...speaking,
      speaking[0],
    ]);
    for (const at of [0, 0.12, 0.36, 3]) {
      expect(storyPortraitFrame(true, astra, at)).toBe(frames!["speaking-1"]);
    }
  });

  it("show Ada's neutral face without a loop", () => {
    const ada = storyPortrait("Ada")!;
    for (const at of [0, 0.12, 3]) {
      expect(storyPortraitFrame(false, ada, at)).toBe(asset("ada-portrait")!.frames!.neutral);
    }
  });
});

it("centres the half spread within the game and safe edges over full-view art", () => {
  const panel = rule(".ada-controls .ada-story.ada-story-half .ada-story-panel");
  const gutter = `calc((100% - ${units(SCREEN.width)}) / 2)`;
  for (const side of ["left", "right"] as const) {
    expect(panel).toContain(
      `${side}:max(${gutter}, ${safeEdge(side, 0)}, var(--ada-story-inset-${side}));`,
    );
  }
  expect(panel).toContain("transform:none;");
  expect(panel).toContain("width:auto;");
  expect(panel).toContain(`var(--ada-area-left) - ${gutter}`);
  expect(rule(".ada-controls .ada-story-half .ada-story-art-window")).toContain("overflow:visible");
});

it("aligns the half spread's Next with the right edge of Skip in both HUD states", () => {
  const panel = rule(".ada-controls .ada-story.ada-story-half .ada-story-panel");
  expect(panel).toContain("padding-right:calc(var(--ada-story-action-right)");
  expect(rule(".ada-controls .ada-story-half > .ada-story-skip")).toContain(
    "right:var(--ada-story-action-right)",
  );
  expect(rule(".ada-controls .ada-story-half")).toContain(
    `--ada-story-action-right:max(${fromHudEdge("right", STORY_SKIP.right.besideSettings)},`,
  );
  expect(rule(".ada-controls.ada-no-settings-button .ada-story-half")).toContain(
    `--ada-story-action-right:max(${fromHudEdge("right", STORY_SKIP.right.corner)},`,
  );
});

it("grows the half spread past the lower half up to the safe-area and HUD cap", () => {
  const selector = ".ada-controls .ada-story.ada-story-half .ada-story-panel";
  const half = rule(selector);
  const bottom = `max(${safeEdge("bottom", 0)}, var(--ada-story-inset-bottom))`;
  expect(half).toContain(`bottom:${bottom};`);
  for (const [spread, top] of [
    [half, STORY_PANEL_TOP],
    [rule(`${selector}.ada-story-room`), STORY_ROOM_PANEL_TOP],
  ] as const) {
    const height = `calc(100% - max(${fromHudEdge("top", top)}, var(--ada-story-inset-top)) - ${bottom})`;
    expect(spread).toContain(`min-height:min(50%, ${height});`);
    expect(spread).toContain(`max-height:${height}`);
  }
  expect(half).not.toMatch(/(^|[\s;{])(top|height):/u);
  // Astra's three questions and Previous all keep their full standard-height faces.
  const panel = 4 * TEXT_BUTTON.height + 3 * STORY_CHOICE_GAP + 2 * STORY_PANEL.padding;
  expect(panel).toBe(272);
  expect(panel).toBeGreaterThan(405 / 2);
  expect(panel).toBeLessThanOrEqual(360 - (12 + STORY_PANEL_TOP) - SPACING.pageInset);
});

it("keeps Previous in the bottom row and linear page controls at the edges", () => {
  const page = openingScene(CONTENT, 1, true).pages.find(({ id }) => id === "opening")!;
  const view = storyPageView(page, page.choices!, true, false);
  expect(view.choices?.[1]?.label).toBe("I'd like to meet the organizer.");
  expect(view).toMatchObject({ canGoBack: true, canSkip: false, next: false });
  // art/layout.md "Modals" footer rule: Previous at the left and Next at the right, whether one
  // or both show (the footer's pinned edges), STORY_CHOICE_GAP apart at least, at one height.
  const linear = storyControls(
    { linear: true, topic: false },
    232,
    [
      { height: 40, width: 100 },
      { height: 41, width: 67 },
    ],
    [true, true],
    () => 0,
  );
  expect(linear.gap).toMatchObject({ row: STORY_CHOICE_GAP, stack: STORY_CHOICE_GAP });
  expect(linear.sizes).toEqual([
    { height: 41, width: 100 },
    { height: 41, width: 67 },
  ]);
  expect(STORY_CHOICE_GAP).toBe(16);
});

it("fills a topic list's tracks: Previous its share, the named action the rest past the gap", () => {
  const measuredAt: [number, number][] = [];
  const heightAt = (index: number, width: number) => {
    measuredAt.push([index, width]);
    return index === 0 ? 40 : 66;
  };
  const sizes = [
    { height: 40, width: 100 },
    { height: 40, width: 90 },
  ] as const;
  for (const room of [232, 300]) {
    measuredAt.length = 0;
    const left = Math.round(Math.max(STORY_TOPIC_PREVIOUS_MIN, STORY_TOPIC_PREVIOUS_SHARE * room));
    const topic = storyControls(
      { linear: false, topic: true },
      room,
      sizes,
      [true, true],
      heightAt,
    );
    expect(topic.gap).toMatchObject({ row: SPACING.gap });
    expect(topic.sizes).toEqual([
      { height: 66, width: left },
      { height: 66, width: room - left - SPACING.gap },
    ]);
    expect(measuredAt).toEqual([
      [0, left],
      [1, room - left - SPACING.gap],
    ]);
  }
  expect(Math.round(Math.max(STORY_TOPIC_PREVIOUS_MIN, STORY_TOPIC_PREVIOUS_SHARE * 232))).toBe(96);
  // A lone named action fills the column.
  const lone = storyControls({ linear: false, topic: true }, 232, sizes, [false, true], heightAt);
  expect(lone.sizes).toEqual([sizes[0], { height: 66, width: 232 }]);
  expect(
    rule(
      [
        ".ada-controls .ada-story-panel[data-topic-page] .ada-story-choices > .ada-button",
        ".ada-controls .ada-story-panel[data-topic-page] .ada-story-controls > .ada-footer-face > .ada-button",
      ].join(",\n"),
    ),
  ).toContain(`padding-inline:${units(SPACING.rowGap)}`);
});

it.each([true, false])(
  "preserves refit focus for Previous without stealing unrelated focus: %s",
  (focusPrevious) => {
    class FocusNode {
      hidden = false;
      dataset = {};
      closest() {
        return null;
      }
    }
    const previous = new FocusNode();
    const outside = new FocusNode();
    const body = new FocusNode();
    const document = { activeElement: focusPrevious ? previous : outside };
    const restored: FocusNode[] = [];
    const bindings = {
      HTMLElement: FocusNode,
      auditNavigation() {},
      backdropShown: null,
      base: {},
      disposed: false,
      document,
      fill: () => [],
      focusTarget: (node: FocusNode) => {
        restored.push(node);
        document.activeElement = node;
      },
      measureRun: () => {
        if (document.activeElement === previous) {
          document.activeElement = body;
        }
      },
      measuredRun: "run",
      navigationButtons: [],
      next: new FocusNode(),
      panel: { hidden: false },
      place() {},
      placePanelContent() {},
      previous,
      rendered: { background: "grandmaGarden", sleep: false },
    };
    const source = readFileSync(new URL("./storybook.ts", import.meta.url), "utf8");
    const start = source.indexOf("  const relayout = () => {");
    const end = source.indexOf("  window.addEventListener(VIEW_SCALE_EVENT, relayout)", start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const relayout = compileFunction(
      `${source.slice(start, end)} return relayout;`,
      Object.keys(bindings),
    )(...Object.values(bindings)) as () => void;
    relayout();
    expect(restored).toEqual(focusPrevious ? [previous] : []);
    expect(document.activeElement).toBe(focusPrevious ? previous : outside);
  },
);

describe("holodisk frame preload", () => {
  // An Image stand-in whose decode settles when the test says.
  function fakeImages() {
    const made: { decode: () => Promise<void>; settle: (ok: boolean) => void; src: string }[] = [];
    const create = () => {
      let settle!: (ok: boolean) => void;
      const decoded = new Promise<void>((resolve, reject) => {
        settle = (ok) => (ok ? resolve() : reject(new Error("decode failed")));
      });
      const image = { decode: () => decoded, settle, src: "" };
      made.push(image);
      return image as unknown as HTMLImageElement;
    };
    return { create, made };
  }
  const frames = ["/art/aboard-holodisk-0.svg", "/art/aboard-holodisk-1.svg"];

  it("fetches and decodes each frame once and holds its Image", () => {
    const { create, made } = fakeImages();
    const preload = preloadStoryImages([...frames, frames[0]!], create);
    expect(made.map((image) => image.src)).toEqual(frames);
    expect(preload.images).toEqual(made);
  });

  it("is ready only once every listed frame has decoded, a failed decode included", async () => {
    const { create, made } = fakeImages();
    const preload = preloadStoryImages(frames, create);
    let ready = false;
    void preload.ready(frames).then(() => {
      ready = true;
    });
    made[0]!.settle(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(ready).toBe(false);
    made[1]!.settle(false);
    await preload.ready(frames);
    expect(ready).toBe(true);
  });

  it("treats a URL it never preloaded as ready", async () => {
    const preload = preloadStoryImages([], fakeImages().create);
    await expect(preload.ready(["/art/other.svg"])).resolves.toBeUndefined();
  });
});
