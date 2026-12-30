import { readFileSync } from "node:fs";

import type { EdgeBox, Size } from "@andornaut/game-kit/runtime/rect";
import { hudRect } from "@andornaut/game-kit/runtime/view/playView";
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
  pageVariants,
  prologueScene,
  resolutionScene,
  roomScene,
  type StoryPage,
} from "../../model/storybook.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { NOTCH, NOTCH_VIEW } from "../../testing/deviceViews.ts";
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
import { HUD_AREA, STORY_PANEL_TOP, STORY_ROOM_PANEL_TOP } from "./core/playView.ts";
import { BUTTON_GAP, SPACING, STACK_BUTTON_GAP, TYPE } from "./core/tokens.ts";
import {
  dialogueChoiceWidth,
  STORY_BACKGROUND,
  STORY_PANEL,
  storyBackgroundScale,
  storyCamera,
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
function buttonHeight(label: string, width: number): number {
  const lines = lineCount(
    label,
    TEXT_BUTTON.label.size,
    "bold",
    () => width - 2 * TEXT_BUTTON.inset,
  );
  return TEXT_BUTTON.height + (lines - 1) * TEXT_BUTTON.label.lineHeight;
}

/** A standard action's natural face width for a label: the label and its insets, at least 48. */
function buttonWidth(label: string): number {
  return Math.max(
    TEXT_BUTTON.height,
    Math.ceil(measure(label, TEXT_BUTTON.label.size, "bold") + 2 * TEXT_BUTTON.inset),
  );
}

/** A page's choice labels. */
const choiceLabels = (page: StoryPage): string[] =>
  (page.choices ?? page.questions ?? []).map(({ label }) => label);

/** A page's primary paging action beside Previous: Next or its named action, if shown. */
const primaryAction = (page: StoryPage): string | undefined =>
  choiceLabels(page).length === 0 || page.showActionWithChoices
    ? (page.action ?? labels.next)
    : undefined;

/**
 * The paging row's height in a row `width` wide: Previous and the primary side by side BUTTON_GAP
 * or more apart, or stacked STACK_BUTTON_GAP apart when they do not fit.
 */
function pagingHeight(primary: string | undefined, width: number): number {
  if (
    primary === undefined ||
    buttonWidth(labels.previous) + BUTTON_GAP + buttonWidth(primary) <= width
  ) {
    return TEXT_BUTTON.height;
  }
  return (
    TEXT_BUTTON.height +
    STACK_BUTTON_GAP +
    buttonHeight(primary, Math.min(width, buttonWidth(primary)))
  );
}

/**
 * A fork's choice column width for its columns' room (dialogueChoiceWidth): its widest choice, or
 * Previous and the primary side by side, whichever is wider, within the cap.
 */
function choiceWidth(page: StoryPage, inner: number): number {
  const primary = primaryAction(page);
  const paging =
    buttonWidth(labels.previous) + (primary === undefined ? 0 : BUTTON_GAP + buttonWidth(primary));
  return dialogueChoiceWidth(inner, Math.max(paging, ...choiceLabels(page).map(buttonWidth)));
}

/**
 * The choice column's height: the choices as Kit's content-sized stack, each the widest choice's
 * width within the column, STACK_BUTTON_GAP apart; then, STACK_BUTTON_GAP below, the paging row.
 */
function choiceHeight(page: StoryPage, width: number): number {
  const choices = choiceLabels(page);
  expect(choices.length).toBeLessThanOrEqual(3);
  const stack = Math.min(width, Math.max(0, ...choices.map(buttonWidth)));
  const parts = choices.map((label) => buttonHeight(label, stack));
  parts.push(pagingHeight(primaryAction(page), width));
  return parts.reduce((sum, part) => sum + part, 0) + (parts.length - 1) * STACK_BUTTON_GAP;
}

interface Screen {
  readonly insets: EdgeBox;
  readonly name: string;
  readonly view: Size;
}
const NONE = { bottom: 0, left: 0, right: 0, top: 0 };
// Four screens, as logical views and logical insets (art/layout.md "Storybook page"): the notched
// phone, the 2:1 base view, a wider phone without insets and a 16:9 desktop.
const SCREENS: readonly Screen[] = [
  { insets: NOTCH.insets, name: NOTCH_VIEW.name, view: NOTCH.view },
  { insets: NONE, name: "720x360", view: { height: 360, width: 720 } },
  { insets: NONE, name: "844x390", view: { height: 360, width: (844 * 360) / 390 } },
  { insets: NONE, name: "1280x720", view: { height: 405, width: 720 } },
];

/** The columns' room on a screen in whole units, as the dialogue panel floors it. */
const innerWidth = (screen: Screen): number =>
  Math.floor(storyPanelLayout(screen.insets, screen.view).columns.width + 1e-3);

/**
 * A page's panel on a screen: its content height with the padding, the top that height alone
 * reaches, its top cap, and its drawn top, at least half the view tall and within the cap. A fork
 * sets its text column beside its choice column; a linear page gives the text the columns' room,
 * the paging row SPACING.gap under it.
 */
function panelFor(page: StoryPage, screen: Screen) {
  const layout = storyPanelLayout(screen.insets, screen.view);
  const inner = innerWidth(screen);
  const choice = choiceLabels(page).length === 0 ? 0 : choiceWidth(page, inner);
  const content =
    choice === 0
      ? textHeight(page, inner) + SPACING.gap + pagingHeight(primaryAction(page), inner)
      : Math.max(
          textHeight(page, inner - STORY_PANEL.columnGap - choice),
          choiceHeight(page, choice),
        );
  const height = 2 * STORY_PANEL.padding + content;
  const capTop = page.id === "room" ? STORY_ROOM_PANEL_TOP : STORY_PANEL_TOP;
  return {
    cap: hudRect(HUD_AREA, screen.insets, screen.view).y + capTop,
    height,
    reach: layout.bottom - height,
    top: storyPanelTop(screen.insets, screen.view, height, capTop),
  };
}

const labels = {
  next: CONTENT.labels.next,
  pickUpRock: CONTENT.labels.pickUpRock,
  previous: CONTENT.labels.previous,
};
const galaxies = [1, 2, 3, 4, 5, 6] as const;
// Every page of Gameplay's copy, once, with each line it can recall: each chapter's opening,
// resolution and room, the first
// launch's garden framing, the prologue, Ada's room, boarding and the jump home.
const PAGES: readonly StoryPage[] = [
  ...new Map(
    [
      ...galaxies.flatMap((galaxy) => [
        openingScene(CONTENT, galaxy, galaxy === 1),
        ...(galaxy === 1 ? [openingScene(CONTENT, galaxy)] : []),
        resolutionScene(CONTENT, galaxy),
        roomScene(CONTENT, labels, false, "adaRoom", galaxy),
      ]),
      prologueScene(CONTENT, labels),
      roomScene(CONTENT, labels, false),
      roomScene(CONTENT, labels, true),
      boardingScene(CONTENT, false),
      boardingScene(CONTENT, true),
      jumpHomeScene(CONTENT.labels.jumpHome, CONTENT.labels.morningRecharge),
    ]
      .flatMap(({ pages }) => pages.flatMap(pageVariants))
      .filter(({ sleep, text }) => !sleep && text !== "")
      .map((page) => [`${page.background}|${page.speaker ?? ""}|${page.text}`, page] as const),
  ).values(),
];

describe("story panel layout", () => {
  it("places the bottom spread's panel and its columns as the storybook draws them", () => {
    const rows = SCREENS.map((screen) => {
      const { bottom, columns, panel } = storyPanelLayout(screen.insets, screen.view);
      return [panel.x, panel.width, bottom, columns.x, columns.width];
    });
    // The panel's sides on the gutter or the inset, the copy 16 inside the game area, and the
    // choice column ending as far inside the panel's right edge as the copy starts inside its left
    // (art/layout.md "Storybook page" columns, as the browser lays them out).
    const expected = [
      [55.52, 671.64, 341.19, 71.18, 640.32],
      [0, 720, 360, 16, 688],
      [29.54, 720, 360, 45, 689.08],
      [0, 720, 405, 16, 688],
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

  it("sizes the choice column to its actions, at most half the room past the gap", () => {
    expect(STORY_PANEL.columnGap).toBe(25);
    expect(dialogueChoiceWidth(688, 180)).toBe(180);
    expect(dialogueChoiceWidth(688, 500)).toBe(331);
    expect(dialogueChoiceWidth(640, 500)).toBe(307);
    expect(dialogueChoiceWidth(641, 500)).toBe(308);
  });
});

describe("story text fit", () => {
  it("fits every page under the top cap at every screen", () => {
    // Astra's questions: three choices over Previous and Sit down, side by side in the choice
    // column at every screen.
    const overflows = SCREENS.flatMap((screen) =>
      PAGES.filter((page) => {
        const { cap, reach } = panelFor(page, screen);
        return reach < cap;
      }).map((page) => `${screen.name}: ${page.text}`),
    );
    expect(overflows).toEqual([]);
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
    // The garden opening's two choices hug their column, so its text takes the room beside them.
    expect(heights(opening)).toEqual([198, 192, 192, 192]);
    // Astra's questions: Previous beside Sit down at every screen.
    expect(heights(questions)).toEqual([248, 248, 248, 248]);
    expect(SCREENS.map((screen) => panelFor(questions, screen).top)).toEqual([
      storyPanelLayout(NOTCH.insets, NOTCH.view).bottom - 248,
      112,
      112,
      157,
    ]);
  });
});

// The narrowest choice column cap across the screens, where a long label wraps.
const NARROWEST = Math.min(
  ...SCREENS.map((screen) => dialogueChoiceWidth(innerWidth(screen), Infinity)),
);

describe("Gameplay's limits", () => {
  it("keep every label of a three-choice page on one line at the narrowest choice column", () => {
    const narrowest = NARROWEST;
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
          expect(buttonHeight(label, NARROWEST), label).toBe(TEXT_BUTTON.height);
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
        expect(buttonHeight(label, NARROWEST), label).toBe(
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

  // A run's strips: its highest panel top on each background.
  const tops = (run: readonly StoryPage[], screen: Screen) => {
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
  // The backgrounds whose subject box, the aboard band from aboard.json among them, does not sit
  // in its strip with 2 logical px to spare, as the smoke's strip guard checks in the browser.
  const misfits = (run: readonly StoryPage[], screen: Screen) =>
    (Object.entries(tops(run, screen)) as [Background, number][]).flatMap(([key, strip]) => {
      const box = subject(key);
      const rect = camera(screen, key, strip);
      const scale = storyBackgroundScale(screen.view, CANVASES[key]!);
      const top = rect.y + scale * box.top;
      const bottom = rect.y + scale * box.bottom;
      return top < 2 || bottom > strip - 2 ? [`${screen.name} ${key}: ${strip}`] : [];
    });

  it("anchors the first launch's run on its tallest page on each background", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.start();
    const run = model.storyView!.run.pages;
    // The panel is at least half the view tall: a run's shorter pages hold that floor.
    const floor = (screen: Screen) =>
      storyPanelLayout(screen.insets, screen.view).bottom - screen.view.height / 2;
    // The run tops: Astra's questions page grows past the floor, 248 up from the panel's bottom,
    // and on the notched phone Grandma's garden pages, 202; the park and Ada's room hold it.
    expect(tops(run, SCREENS[0]!)).toEqual({
      aboard: storyPanelLayout(NOTCH.insets, NOTCH.view).bottom - 248,
      adaRoom: floor(SCREENS[0]!),
      grandmaGarden: storyPanelLayout(NOTCH.insets, NOTCH.view).bottom - 202,
      park: floor(SCREENS[0]!),
    });
    expect(tops(run, SCREENS[3]!)).toEqual({
      aboard: 157,
      adaRoom: floor(SCREENS[3]!),
      grandmaGarden: floor(SCREENS[3]!),
      park: floor(SCREENS[3]!),
    });
    expect([SCREENS[0]!, SCREENS[3]!].flatMap((screen) => misfits(run, screen))).toEqual([]);
    expect(subject("aboard")).toEqual({ bottom: 261, top: 172 });
  });

  it("keeps every chapter scene's subject above its tallest panel, whatever it recalls", () => {
    const cramped = galaxies.flatMap((galaxy) =>
      [openingScene(CONTENT, galaxy), resolutionScene(CONTENT, galaxy)].flatMap(({ id, pages }) =>
        SCREENS.flatMap((screen) => misfits(pages.flatMap(pageVariants), screen)).map(
          (misfit) => `${id} ${misfit}`,
        ),
      ),
    );
    expect(cramped).toEqual([]);
  });
});
