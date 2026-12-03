import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { type Background, BACKGROUND_ART } from "../../data/storybook.ts";
import { GameModel } from "../../model/game.ts";
import {
  boardingScene,
  jumpHomeScene,
  openingScene,
  prologueScene,
  resolutionScene,
  roomScene,
  type StoryPage,
} from "../../model/storybook.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { supportEntropy } from "../../testing/launchSeeds.ts";
import { lineCount, measure } from "../../testing/textMetrics.ts";
import { isBedroom } from "../story/bedroom.ts";
import {
  type ArtAsset,
  backgroundOverlays,
  storyBases,
  storyCanvases,
  storySubjects,
} from "../story/storyArt.ts";
import { readStoryCompositionAssets } from "../story/storyCompositions.ts";
import { STORY_BUTTON } from "./controls.ts";
import {
  hudRect,
  type Insets,
  type Size,
  STORY_PANEL_TOP,
  STORY_ROOM_PANEL_TOP,
} from "./playView.ts";
import {
  STORY_BACKGROUND,
  STORY_CHOICE_GAP,
  STORY_PANEL,
  STORY_TOPIC_PREVIOUS_MIN,
  STORY_TOPIC_PREVIOUS_SHARE,
  storyBackgroundScale,
  storyCamera,
  storyChoiceWidth,
  storyPanelLayout,
} from "./storyPage.ts";
import { SMALL_BUTTON_GAP, SPACING, TYPE } from "./tokens.ts";

const PORTRAITS = new Set(["Ada", "Astra", "Penny", "Unknown voice", "Admiral Archie"]);
const { frame } = STORY_PANEL.portrait;
// The portrait floats with a row gap below it: the lines beside it are shorter.
const FLOAT_BOTTOM = frame + SPACING.rowGap;

/** The text column's height: the heading, the tab and portrait, then the paragraph. */
function textHeight(page: StoryPage, width: number): number {
  let y = 0;
  if (page.heading) {
    expect(measure(page.heading, TYPE.heading.size, "bold")).toBeLessThanOrEqual(width);
    y += TYPE.heading.lineHeight + SPACING.gap;
  }
  const portrait = page.speaker !== undefined && PORTRAITS.has(page.speaker);
  if (page.speaker) {
    y += 20 + SPACING.gap;
  }
  const top = y;
  const narrow = width - frame - SPACING.gap;
  const lines = lineCount(page.text, TYPE.story.size, "regular", (line) =>
    portrait && top + line * TYPE.story.lineHeight < FLOAT_BOTTOM ? narrow : width,
  );
  const height = y + lines * TYPE.story.lineHeight;
  return portrait ? Math.max(height, FLOAT_BOTTOM) : height;
}

/** A story button's height for a label in a face width: 36, growing a label line per line. */
function buttonHeight(label: string, width: number, inset: number = STORY_BUTTON.inset): number {
  const lines = lineCount(label, TYPE.label.size, "bold", () => width - 2 * inset);
  return STORY_BUTTON.height + (lines - 1) * TYPE.label.lineHeight;
}

/** The choice column's height: choices, a full-row named action, then the page controls. */
function choiceHeight(page: StoryPage, width: number): number {
  const labels = (page.choices ?? page.questions ?? []).map(({ label }) => label);
  expect(labels.length).toBeLessThanOrEqual(3);
  const half = (width - SMALL_BUTTON_GAP) / 2;
  const parts = labels.map((label) => buttonHeight(label, width));
  if (page.questions && page.showActionWithChoices && page.action) {
    const previousWidth = Math.max(STORY_TOPIC_PREVIOUS_MIN, width * STORY_TOPIC_PREVIOUS_SHARE);
    const actionWidth = width - previousWidth - SPACING.gap;
    parts.push(
      Math.max(
        buttonHeight("Previous", previousWidth, SPACING.rowGap),
        buttonHeight(page.action, actionWidth, SPACING.rowGap),
      ),
    );
    return parts.reduce((sum, part) => sum + part, 0) + (parts.length - 1) * SPACING.gap;
  }
  if (
    page.action &&
    measure(page.action, TYPE.label.size, "bold") + 2 * STORY_BUTTON.inset > half
  ) {
    parts.push(buttonHeight(page.action, width));
  }
  parts.push(STORY_BUTTON.height);
  return parts.reduce((sum, part) => sum + part, 0) + (parts.length - 1) * STORY_CHOICE_GAP;
}

interface Screen {
  readonly insets: Insets;
  readonly name: string;
  readonly view: Size;
}
const PHONE = { bottom: 19, left: 43, right: 43, top: 0 };
const NONE = { bottom: 0, left: 0, right: 0, top: 0 };
// Art's four screens, as logical views and logical insets (art/layout.md "Storybook page").
const SCREENS: readonly Screen[] = [
  { insets: PHONE, name: "720x360, insets", view: { height: 360, width: 720 } },
  { insets: PHONE, name: "844x390, insets", view: { height: 360, width: (844 * 360) / 390 } },
  { insets: NONE, name: "844x390", view: { height: 360, width: (844 * 360) / 390 } },
  { insets: NONE, name: "1280x720", view: { height: 405, width: 720 } },
];

/** The panel's height and top for a page on a screen, and its top cap there. */
function panelFor(page: StoryPage, screen: Screen) {
  const layout = storyPanelLayout(screen.insets, screen.view);
  const height =
    2 * STORY_PANEL.padding +
    Math.max(textHeight(page, layout.text.width), choiceHeight(page, layout.choice.width));
  const cap =
    hudRect(screen.insets, screen.view).y +
    (page.id === "room" ? STORY_ROOM_PANEL_TOP : STORY_PANEL_TOP);
  return { cap, height, top: layout.bottom - height };
}

const labels = {
  next: CONTENT.labels.next ?? "",
  pickUpRock: CONTENT.labels.pickUpRock ?? "",
};
const galaxies = [1, 2, 3] as const;
// Every page of Gameplay's copy, once: each chapter's opening and resolution, the first
// launch's garden framing, the prologue, Ada's room, boarding and the jump home.
const PAGES: readonly StoryPage[] = [
  ...new Map(
    [
      ...galaxies.flatMap((galaxy) => [
        openingScene(CONTENT, galaxy, galaxy === 1),
        ...(galaxy === 1 ? [openingScene(CONTENT, galaxy)] : []),
        resolutionScene(CONTENT, galaxy),
      ]),
      prologueScene(CONTENT, labels),
      roomScene(CONTENT, labels, false),
      roomScene(CONTENT, labels, true),
      boardingScene(CONTENT, false),
      boardingScene(CONTENT, true),
      jumpHomeScene(CONTENT.labels.jumpHome ?? "", CONTENT.labels.morningRecharge ?? ""),
    ]
      .flatMap(({ pages }) => pages)
      .filter(({ sleep, text }) => !sleep && text !== "")
      .map((page) => [`${page.background}|${page.speaker ?? ""}|${page.text}`, page] as const),
  ).values(),
];

describe("story panel layout", () => {
  it("places the panel and its columns as Art's storybook rects", () => {
    const rows = SCREENS.map((screen) => {
      const { bottom, choice, panel, rule, text } = storyPanelLayout(screen.insets, screen.view);
      return [panel.x, panel.width, bottom, text.x, text.width, rule, choice.x, choice.width];
    });
    const expected = [
      [43, 634, 341, 59, 345, 416, 429, 232],
      [43, 693.08, 341, 59, 394.37, 465.37, 478.37, 241.71],
      [29.54, 720, 344, 45.54, 411.06, 468.6, 481.6, 251.94],
      [16, 688, 389, 32, 391.22, 435.22, 448.22, 239.78],
    ];
    rows.forEach((row, index) => {
      row.forEach((value, column) => {
        expect(value, `${SCREENS[index]!.name} column ${column}`).toBeCloseTo(
          expected[index]![column]!,
          1,
        );
      });
    });
  });

  it("clamps the choice column between 232 and 300", () => {
    expect(storyChoiceWidth(400)).toBe(232);
    expect(storyChoiceWidth(1000)).toBe(300);
    expect(storyChoiceWidth(661.08)).toBeCloseTo(241.71, 2);
  });
});

describe("story text fit", () => {
  it("counts each distinct page once: the scene pages and the overnight recharge's three", () => {
    // A page is its scene slot: a room or boarding page with two texts (the empty visit's
    // room, a new galaxy's welcome) counts each text, and chapter one's opening counts once.
    const distinct = (scenes: readonly { pages: readonly StoryPage[] }[]) =>
      new Set(
        scenes
          .flatMap(({ pages }) => pages)
          .map((page) => `${page.background}|${page.speaker ?? ""}|${page.text}`),
      ).size;
    const chapters = galaxies.flatMap((galaxy) => [
      openingScene(CONTENT, galaxy, galaxy === 1),
      ...(galaxy === 1 ? [openingScene(CONTENT, galaxy)] : []),
      resolutionScene(CONTENT, galaxy),
    ]);
    const counts = {
      boarding: distinct([boardingScene(CONTENT, false), boardingScene(CONTENT, true)]),
      chapters: distinct(chapters),
      overnight: jumpHomeScene("night", "morning").pages.length,
      prologue: distinct([prologueScene(CONTENT, labels)]),
      room: distinct([roomScene(CONTENT, labels, false), roomScene(CONTENT, labels, true)]),
    };
    // Chapters: Grandma's garden framing (4 arrival pages and her farewell) round chapter one's
    // opening, each opening and resolution with its two branches, Cartwheel's dinner with Dad (2)
    // and Mom at the front door (1) where the story rejoins, and each closing. The prologue: 23
    // lines with Archie and Kiwi, and Astra's 3 answers.
    expect(counts).toEqual({ boarding: 3, chapters: 29, overnight: 3, prologue: 26, room: 2 });
    // 60 scene pages and the overnight 3, of which the sleep scene has no text.
    expect(PAGES).toHaveLength(60 + 2);
  });

  it("fits every page under the top cap at every screen, so none scrolls", () => {
    for (const screen of SCREENS) {
      for (const page of PAGES) {
        const { cap, top } = panelFor(page, screen);
        expect(top, `${screen.name}: ${page.text}`).toBeGreaterThanOrEqual(cap);
      }
    }
  });

  it("sizes the pages of Art's card table", () => {
    const opening = PAGES.find(
      ({ id, text }) => id === "opening" && text === CONTENT.chapters[1]!.opening,
    )!;
    // Every page keeps within Gameplay's 220 characters; the garden opening is Art's two-choice row.
    const longest = PAGES.reduce((a, b) => (b.text.length > a.text.length ? b : a));
    expect(longest.text.length).toBeLessThanOrEqual(220);
    const questions = PAGES.find(({ questions }) => questions)!;
    const heights = (page: StoryPage) => SCREENS.map((screen) => panelFor(page, screen).height);
    expect(heights(opening)).toEqual([212, 212, 198, 212]);

    expect(heights(questions)).toEqual([200, 200, 200, 200]);
    expect(SCREENS.map((screen) => panelFor(questions, screen).top)).toEqual([141, 141, 144, 189]);
  });
});

describe("Gameplay's limits", () => {
  it("keep every label of a three-choice page on one line at the narrowest choice column", () => {
    const narrowest = STORY_PANEL.choiceColumn.min;
    const three = PAGES.filter((page) => (page.choices ?? page.questions ?? []).length === 3);
    expect(three.length).toBeGreaterThan(0);
    for (const page of three) {
      for (const { label } of page.choices ?? page.questions ?? []) {
        expect(buttonHeight(label, narrowest), label).toBe(STORY_BUTTON.height);
      }
    }
  });

  it("fit a page at the three-choice limit: 220 characters, the heading and three 23s", () => {
    const words = "Ada and Penny take the long way home past the garden gate".split(" ");
    let text = "";
    for (let index = 0; text.length < 220; index++) {
      text = `${text} ${words[index % words.length]}`.trim();
    }
    const page: StoryPage = {
      background: "grandmaGarden",
      choices: ["Ask what each one needs", "Help Grandma plant seed", "Meet the new organizer"].map(
        (label) => {
          expect(label.length).toBeLessThanOrEqual(23);
          return { label, next: "x" };
        },
      ),
      heading: "The Glowing Rock.",
      id: "opening",
      text: text.slice(0, 220),
    };
    for (const screen of SCREENS) {
      const { cap, top } = panelFor(page, screen);
      expect(top, screen.name).toBeGreaterThanOrEqual(cap);
    }
  });

  it("fit a chapter page at the limit: 220 characters, the heading and two 36 choices", () => {
    const words = "Ada and Penny take the long way home past the garden gate".split(" ");
    let text = "";
    for (let index = 0; text.length < 220; index++) {
      text = `${text} ${words[index % words.length]}`.trim();
    }
    const page: StoryPage = {
      background: "grandmaGarden",
      choices: [0, 1].map((index) => ({
        label: `Ask Grandma about the seed packet ${index}`.slice(0, 36),
        next: "x",
      })),
      heading: "The Glowing Rock.",
      id: "opening",
      text: text.slice(0, 220),
    };
    for (const screen of SCREENS) {
      const { cap, top } = panelFor(page, screen);
      expect(top, screen.name).toBeGreaterThanOrEqual(cap);
    }
  });
});

const publicJson = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../public${path}`, import.meta.url), "utf8"));
const MANIFEST = publicJson("/art/manifest.json") as {
  assets: ArtAsset[];
  storyCompositions?: string;
};
// The rows as the storybook reads them, through the composition document when one is linked.
const RESOLVED = MANIFEST.storyCompositions
  ? readStoryCompositionAssets(MANIFEST.assets, publicJson(MANIFEST.storyCompositions))!
  : MANIFEST.assets;
const BASES = storyBases(MANIFEST.assets);
const SUBJECTS = storySubjects(RESOLVED);
const CANVASES = storyCanvases(RESOLVED);
const subject = (key: Background) => SUBJECTS[key]!;
// A page's camera on a background, placed as its base's subject like the storybook.
const camera = (screen: Screen, key: Background, strip: number | null) =>
  storyCamera(screen.view, strip, {
    canvas: CANVASES[key]!,
    subject: subject(BASES[key] ?? key),
  });

describe("story environment aliases", () => {
  it("keeps every manifest alias at its base environment's placement", () => {
    expect(BASES).toEqual({
      adaRoomMorningCats: "adaRoomMorning",
      adaRoomPartyAda: "adaRoomParty",
      adaRoomRecorderDad: "adaRoomRecorder",
      adaRoomSleep: "adaRoomNight",
      adaRoomUnpolishedCats: "adaRoomUnpolished",
      frontDoorMom: "frontDoor",
      schoolyardFriends: "schoolyard",
    });
    for (const [alias, base] of Object.entries(BASES)) {
      expect(backgroundOverlays(MANIFEST.assets, BACKGROUND_ART[alias as Background])).toEqual([]);
      expect(subject(alias as Background)).toEqual(subject(base));
      for (const screen of SCREENS) {
        for (const strip of [null, 113, 229, 257, 305]) {
          expect(camera(screen, alias as Background, strip)).toEqual(camera(screen, base, strip));
        }
      }
    }
  });
});

describe("story background placement", () => {
  it("centres each background's subject in the strip above the panel, clamped to cover", () => {
    const [phone, , , desktop] = SCREENS;
    const top = (screen: Screen, key: Background, strip: number | null) =>
      camera(screen, key, strip).y;
    expect(top(phone!, "grandmaGarden", 113)).toBe(-180);
    expect(top(desktop!, "grandmaGarden", 161)).toBe(-135);
    expect(top(phone!, "park", 229)).toBe(-138);
    expect(top(SCREENS[1]!, "park", 237)).toBe(-134);
    expect(top(desktop!, "park", 285)).toBe(-110);
    // Art's aboard rows: boarding, and the emergency jump home.
    expect(top(phone!, "aboard", 237)).toBe(-95.5);
    expect(top(desktop!, "aboard", 285)).toBe(-71.5);
    expect(top(phone!, "aboardEmergency", 257)).toBe(-85.5);
    expect(top(desktop!, "aboardEmergency", 305)).toBe(-61.5);
    // Ada's room centres its subject like any scene, in place of the old bottom anchor.
    expect(top(phone!, "adaRoomNight", 221)).toBe(-164.5);
    expect(top(desktop!, "adaRoomNight", 269)).toBe(-135);
    expect(top(phone!, "adaRoom", 221)).toBe(-167);
    // Without a panel, as on the sleep page, the subject centres in the whole view.
    expect(top(phone!, "adaRoomSleep", null)).toBe(-95);
    expect(top(desktop!, "adaRoomMorningCats", null)).toBe(-99);
    // A backdrop without a subject centres.
    expect(storyCamera(phone!.view, null, { canvas: STORY_BACKGROUND, subject: null }).y).toBe(-90);
  });

  it("frames every scene in the current manifest at every screen, with and without a panel", () => {
    for (const key of Object.keys(BACKGROUND_ART) as Background[]) {
      const box = subject(BASES[key] ?? key);
      const canvas = CANVASES[key]!;
      expect(box, key).toBeDefined();
      expect(canvas.height, key).toBe(STORY_BACKGROUND.height);
      expect(canvas.width, key).toBeGreaterThanOrEqual(STORY_BACKGROUND.width);
      // A row without columns centres across; one with them centres its box.
      const across =
        box.left === undefined || box.right === undefined
          ? canvas.width / 2
          : (box.left + box.right) / 2;
      for (const screen of SCREENS) {
        const { view } = screen;
        const scale = storyBackgroundScale(view, canvas);
        for (const strip of [null, view.height / 2, 113]) {
          const name = `${key} ${screen.name} ${strip}`;
          const rect = camera(screen, key, strip);
          expect(rect.width, name).toBe(canvas.width * scale);
          expect(rect.x, name).toBeLessThanOrEqual(0);
          expect(rect.x + rect.width, name).toBeGreaterThanOrEqual(view.width - 1e-9);
          expect(rect.y, name).toBeLessThanOrEqual(0);
          expect(rect.y + rect.height, name).toBeGreaterThanOrEqual(view.height - 1e-9);
          // Each axis centres unless the canvas's edge meets the view's on that side.
          const pinnedX = rect.x === 0 || Math.abs(rect.x + rect.width - view.width) < 1e-9;
          if (!pinnedX) {
            expect(rect.x + scale * across, name).toBeCloseTo(view.width / 2, 9);
          }
          const pinnedY = rect.y === 0 || Math.abs(rect.y + rect.height - view.height) < 1e-9;
          if (!pinnedY) {
            expect(rect.y + (scale * (box.top + box.bottom)) / 2, name).toBeCloseTo(
              (strip ?? view.height) / 2,
              9,
            );
          }
        }
      }
    }
  });

  it("anchors the first launch's run on its tallest page on each background", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.start();
    const run = model.storyView!.run.pages;
    const tops = (screen: Screen) => {
      const highest = new Map<Background, number>();
      for (const page of run.filter(({ sleep }) => !sleep)) {
        const { top } = panelFor(page, screen);
        // An alias's pages count as pages on its base; every room variant shares one strip.
        const anchor = isBedroom(page.background)
          ? "adaRoom"
          : (BASES[page.background] ?? page.background);
        highest.set(anchor, Math.min(highest.get(anchor) ?? top, top));
      }
      return Object.fromEntries(highest);
    };
    // Run tops at the two viewport sizes after applying the stacked spacing.
    expect(tops(SCREENS[0]!)).toEqual({
      aboard: 141,
      adaRoom: 221,
      grandmaGarden: 129,
      park: 229,
    });
    expect(tops(SCREENS[3]!)).toEqual({
      aboard: 189,
      adaRoom: 269,
      grandmaGarden: 177,
      park: 285,
    });
  });
});
