import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { readAboardArt } from "../../art/aboardArt.ts";
import { CONTENT } from "../../data/content.ts";
import {
  ABOARD_BACKGROUNDS,
  type ArtBackground,
  type Background,
  BACKGROUND_ART,
} from "../../data/storybook.ts";
import { GameModel } from "../../model/game/gameModel.ts";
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
  aboardPlacement,
  type ArtAsset,
  backgroundOverlays,
  storyBases,
  storyCanvases,
  storySubjects,
} from "../story/storyArt.ts";
import { readStoryCompositionAssets } from "../story/storyCompositions.ts";
import { TEXT_BUTTON } from "./core/controls.ts";
import {
  hudRect,
  type Insets,
  type Size,
  STORY_PANEL_TOP,
  STORY_ROOM_PANEL_TOP,
} from "./core/playView.ts";
import { SMALL_BUTTON_GAP, SPACING, TYPE } from "./core/tokens.ts";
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
  storyPanelTop,
  type SubjectBand,
} from "./storyPage.ts";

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

/** A story button's height for a label in a face width: 48, growing a label line per line. */
function buttonHeight(label: string, width: number, inset: number = TEXT_BUTTON.inset): number {
  const lines = lineCount(label, TEXT_BUTTON.label.size, "bold", () => width - 2 * inset);
  return TEXT_BUTTON.height + (lines - 1) * TEXT_BUTTON.label.lineHeight;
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
    measure(page.action, TEXT_BUTTON.label.size, "bold") + 2 * TEXT_BUTTON.inset > half
  ) {
    parts.push(buttonHeight(page.action, width));
  }
  parts.push(TEXT_BUTTON.height);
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

/**
 * A page's panel on a screen: its content height with the padding, the top that height alone
 * reaches, its top cap, and its drawn top, at least half the view tall and within the cap.
 */
function panelFor(page: StoryPage, screen: Screen) {
  const layout = storyPanelLayout(screen.insets, screen.view);
  const height =
    2 * STORY_PANEL.padding +
    Math.max(textHeight(page, layout.text.width), choiceHeight(page, layout.choice.width));
  const capTop = page.id === "room" ? STORY_ROOM_PANEL_TOP : STORY_PANEL_TOP;
  return {
    cap: hudRect(screen.insets, screen.view).y + capTop,
    height,
    reach: layout.bottom - height,
    top: storyPanelTop(screen.insets, screen.view, height, capTop),
  };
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
  it("places the bottom spread's panel and its columns as the storybook draws them", () => {
    const rows = SCREENS.map((screen) => {
      const { bottom, choice, panel, rule, text } = storyPanelLayout(screen.insets, screen.view);
      return [panel.x, panel.width, bottom, text.x, text.width, rule, choice.x, choice.width];
    });
    // The panel's sides on the gutter or the inset, the copy 16 inside the game area, and the
    // choice column ending on Skip's right edge at the HUD rect's (the smoke's 1280x720 story
    // shows the rule at 441.5).
    const expected = [
      [43, 634, 341, 59, 359, 430, 443, 232],
      [43, 693.08, 341, 58.46, 403.38, 473.84, 486.84, 247.23],
      [29.54, 720, 360, 45, 413.54, 470.54, 483.54, 253.46],
      [0, 720, 405, 16, 413.54, 441.54, 454.54, 253.46],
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
        const { cap, reach } = panelFor(page, screen);
        expect(reach, `${screen.name}: ${page.text}`).toBeGreaterThanOrEqual(cap);
      }
    }
  });

  it("sizes the garden opening and Astra's questions as the browser draws them", () => {
    const opening = PAGES.find(
      ({ id, text }) => id === "opening" && text === CONTENT.chapters[1]!.opening,
    )!;
    // Every page keeps within Gameplay's 220 characters; the garden opening is Art's two-choice row.
    const longest = PAGES.reduce((a, b) => (b.text.length > a.text.length ? b : a));
    expect(longest.text.length).toBeLessThanOrEqual(220);
    const questions = PAGES.find(({ questions }) => questions)!;
    const heights = (page: StoryPage) => SCREENS.map((screen) => panelFor(page, screen).height);
    expect(heights(opening)).toEqual([252, 252, 252, 252]);
    // Astra's questions: the tops the browser measures aboard on the phone and at 1280x720.
    expect(heights(questions)).toEqual([248, 248, 248, 248]);
    expect(SCREENS.map((screen) => panelFor(questions, screen).top)).toEqual([93, 93, 112, 157]);
  });
});

describe("Gameplay's limits", () => {
  it("keep every label of a three-choice page on one line at the narrowest choice column", () => {
    const narrowest = STORY_PANEL.choiceColumn.min;
    const three = PAGES.filter((page) => (page.choices ?? page.questions ?? []).length === 3);
    expect(three.length).toBeGreaterThan(0);
    for (const page of three) {
      for (const { label } of page.choices ?? page.questions ?? []) {
        expect(buttonHeight(label, narrowest), label).toBe(TEXT_BUTTON.height);
      }
    }
  });

  it("fit a page at the three-choice limit: 220 characters, the heading and three one-line labels", () => {
    const words = "Ada and Penny take the long way home past the garden gate".split(" ");
    let text = "";
    for (let index = 0; text.length < 220; index++) {
      text = `${text} ${words[index % words.length]}`.trim();
    }
    // Each label on one line at the narrowest choice column.
    const page: StoryPage = {
      background: "grandmaGarden",
      choices: ["Ask what each needs", "Help plant the seeds", "Meet the organizer"].map(
        (label) => {
          expect(buttonHeight(label, STORY_PANEL.choiceColumn.min), label).toBe(TEXT_BUTTON.height);
          return { label, next: "x" };
        },
      ),
      heading: "The Glowing Rock.",
      id: "opening",
      text: text.slice(0, 220),
    };
    for (const screen of SCREENS) {
      const { cap, reach } = panelFor(page, screen);
      expect(reach, screen.name).toBeGreaterThanOrEqual(cap);
    }
  });

  it("fit a chapter page at the limit: 220 characters, the heading and two two-line choices", () => {
    const words = "Ada and Penny take the long way home past the garden gate".split(" ");
    let text = "";
    for (let index = 0; text.length < 220; index++) {
      text = `${text} ${words[index % words.length]}`.trim();
    }
    // Each label wraps to two lines at the narrowest choice column, the most it may.
    const page: StoryPage = {
      background: "grandmaGarden",
      choices: [0, 1].map((index) => {
        const label = `Ask Grandma about the seed packet ${index}`;
        expect(buttonHeight(label, STORY_PANEL.choiceColumn.min), label).toBe(
          TEXT_BUTTON.height + TEXT_BUTTON.label.lineHeight,
        );
        return { label, next: "x" };
      }),
      heading: "The Glowing Rock.",
      id: "opening",
      text: text.slice(0, 220),
    };
    for (const screen of SCREENS) {
      const { cap, reach } = panelFor(page, screen);
      expect(reach, screen.name).toBeGreaterThanOrEqual(cap);
    }
  });
});

const publicJson = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../public${path}`, import.meta.url), "utf8"));
const MANIFEST = publicJson("/art/manifest.json") as {
  aboard: string;
  assets: ArtAsset[];
  storyCompositions?: string;
  titleScreen: string;
};
// The aboard pages' one canvas and subject band, from Art's aboard data.
const ABOARD = readAboardArt(
  (publicJson(MANIFEST.titleScreen) as { ship: { frame: number } }).ship.frame,
  publicJson(MANIFEST.aboard),
);
// The rows as the storybook reads them, through the composition document when one is linked.
const RESOLVED = MANIFEST.storyCompositions
  ? readStoryCompositionAssets(MANIFEST.assets, publicJson(MANIFEST.storyCompositions))!
  : MANIFEST.assets;
const BASES = storyBases(MANIFEST.assets);
const SUBJECTS: Partial<Record<Background, SubjectBand>> = {
  ...storySubjects(RESOLVED),
  ...aboardPlacement(ABOARD, "subject"),
};
const CANVASES = { ...storyCanvases(RESOLVED), ...aboardPlacement(ABOARD, "canvas") };
// A key's own subject box, or its base's without one, as the storybook frames it.
const subject = (key: Background) => (SUBJECTS[key] ?? SUBJECTS[BASES[key] ?? key])!;
const camera = (screen: Screen, key: Background, strip: number | null) =>
  storyCamera(screen.view, strip, { canvas: CANVASES[key]!, subject: subject(key) });

describe("story environment aliases", () => {
  it("draws every manifest alias on its base environment's canvas", () => {
    expect(BASES).toEqual({
      adaRoomMorningCats: "adaRoomMorning",
      adaRoomPartyAda: "adaRoomParty",
      adaRoomRecorderDad: "adaRoomRecorder",
      adaRoomSleep: "adaRoomNight",
      adaRoomUnpolishedCats: "adaRoomUnpolished",
      frontDoorMom: "frontDoor",
    });
    for (const [alias, base] of Object.entries(BASES)) {
      const key = alias as ArtBackground;
      expect(backgroundOverlays(MANIFEST.assets, BACKGROUND_ART[key])).toEqual([]);
      expect(CANVASES[key], alias).toEqual(CANVASES[base]);
      // An alias framing its base's box keeps its base's camera.
      if (JSON.stringify(subject(key)) === JSON.stringify(subject(base))) {
        for (const screen of SCREENS) {
          for (const strip of [null, 113, 229, 257, 305]) {
            expect(camera(screen, key, strip)).toEqual(camera(screen, base, strip));
          }
        }
      }
    }
  });
});

describe("story background placement", () => {
  it("centres the aboard subject in the strip above the panel, and a bare backdrop", () => {
    const [phone, , , desktop] = SCREENS;
    const top = (screen: Screen, key: Background, strip: number | null) =>
      camera(screen, key, strip).y;
    // aboard.json's canvas and subject band 172..261, about row 216.5: boarding, and the
    // emergency jump home.
    expect(top(phone!, "aboard", 237)).toBe(237 / 2 - 216.5);
    expect(top(desktop!, "aboard", 285)).toBe(285 / 2 - 216.5);
    expect(top(phone!, "aboardEmergency", 257)).toBe(257 / 2 - 216.5);
    expect(top(desktop!, "aboardEmergency", 305)).toBe(305 / 2 - 216.5);
    // Without a panel the subject centres in the whole view.
    expect(top(phone!, "aboard", null)).toBe(180 - 216.5);
    // A backdrop without a subject centres.
    expect(storyCamera(phone!.view, null, { canvas: STORY_BACKGROUND, subject: null }).y).toBe(-90);
  });

  it("frames every scene in the current manifest at every screen, with and without a panel", () => {
    for (const key of [...(Object.keys(BACKGROUND_ART) as Background[]), ...ABOARD_BACKGROUNDS]) {
      const box = subject(key);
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
    // The panel is at least half the view tall: a run's shorter pages hold that floor.
    const floor = (screen: Screen) =>
      storyPanelLayout(screen.insets, screen.view).bottom - screen.view.height / 2;
    // The browser's measured run tops (the smoke's story-strips-proof.json): Astra's questions
    // and Grandma's garden pages grow past the floor; the park and Ada's room hold it.
    expect(tops(SCREENS[0]!)).toEqual({
      aboard: 93,
      adaRoom: floor(SCREENS[0]!),
      grandmaGarden: 89,
      park: floor(SCREENS[0]!),
    });
    expect(tops(SCREENS[3]!)).toEqual({
      aboard: 157,
      adaRoom: floor(SCREENS[3]!),
      grandmaGarden: 153,
      park: floor(SCREENS[3]!),
    });
    // Every background's subject box, the aboard band from aboard.json among them, sits in its
    // strip with 2 logical px to spare, as the smoke's strip guard checks in the browser.
    for (const screen of [SCREENS[0]!, SCREENS[3]!]) {
      for (const [key, strip] of Object.entries(tops(screen)) as [Background, number][]) {
        const box = subject(key);
        const rect = camera(screen, key, strip);
        const scale = storyBackgroundScale(screen.view, CANVASES[key]!);
        expect(rect.y + scale * box.top, `${key} ${screen.name}`).toBeGreaterThanOrEqual(2);
        expect(rect.y + scale * box.bottom, `${key} ${screen.name}`).toBeLessThanOrEqual(strip - 2);
      }
    }
    expect(subject("aboard")).toEqual({ bottom: 261, top: 172 });
  });
});
