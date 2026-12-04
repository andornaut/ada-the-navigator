import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { pauseClock, save } from "./browser-support.mjs";

// The story scene review sets for tools/browser-captures.mjs, each at 844x390 with the phone
// insets (`-phone`), 960x540 (`-desktop-960`), 1280x720 (`-desktop`) and 1920x1080
// (`-desktop-1920`). `story-scenes-<view>` takes every Earth story background on its first page in
// Gameplay's scenes, opened from a held story cursor and continued, so each page draws at the
// story camera's placement for its run; `-a` and `-b` take its first and second half. Each writes
// story-<key>-<view>.png and story-scenes-<view>.json with the shown background, the panel top and
// the canvas rect. `story-glows-<view>` takes each boarding rock glow's steps and the sleep page's
// glow. `story-strips-<view>-<0|1|2>` records a third of the story runs' measured panel tops by
// background in story-strips-<view>-<part>.json.

const [
  { GameModel },
  { CONTENT },
  { supportEntropy },
  { SAVE_RESTORE },
  { BACKGROUND_ART },
  { resolveStoryScene },
  { isStoryRoomBackground },
] = await Promise.all([
  import(new URL("../src/model/game/gameModel.ts", import.meta.url)),
  import(new URL("../src/data/content.ts", import.meta.url)),
  import(new URL("../src/testing/launch.ts", import.meta.url)),
  import(new URL("../src/saving/index.ts", import.meta.url)),
  import(new URL("../src/data/storybook.ts", import.meta.url)),
  import(new URL("../src/model/storyScenes.ts", import.meta.url)),
  import(new URL("../src/model/storyCursor.ts", import.meta.url)),
]);

const GALAXIES = [1, 2, 3, 4, 5, 6];

/** The scene context the review sets resolve Gameplay's scenes in. */
export const STORY_CONTEXT = {
  canReplay: () => false,
  content: CONTENT,
  holodisks: 0,
  labels: {
    next: CONTENT.labels.next ?? "next",
    pickUpRock: CONTENT.labels.pickUpRock ?? "pickUpRock",
  },
};

/** Each background's first page in Gameplay's scenes: its scene reference and page id. */
function storyScenePages() {
  const pages = new Map();
  for (const reference of storyReferences()) {
    for (const page of resolveStoryScene(STORY_CONTEXT, reference)?.pages ?? []) {
      if (!pages.has(page.background)) {
        pages.set(page.background, { page: page.id, reference });
      }
    }
  }
  return pages;
}

/** Every story scene reference the review sets open. */
export function storyReferences() {
  const rooms = Object.keys(BACKGROUND_ART).filter(isStoryRoomBackground);
  return [
    { id: "opening:1", variant: "firstLaunch" },
    { id: "prologue" },
    ...GALAXIES.flatMap((galaxy) => [{ id: `opening:${galaxy}` }, { id: `resolution:${galaxy}` }]),
    { id: "room" },
    { id: "room:empty" },
    ...rooms.map((background) => ({ background, id: "room" })),
    { id: "boarding" },
    { id: "boarding", variant: "announce" },
    ...rooms.map((background) => ({ background, id: "boarding" })),
    { id: "jumpHome" },
  ];
}

/** A started game's save holding the story at `page` of the scene `reference`. */
export function heldStorySave({ page, reference }) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.start();
  const document = model.saveDocument();
  document.pendingStory = {
    cursor: { current: { asked: [], page, scene: reference }, trail: [], version: 1 },
    slept: 0,
  };
  const serialized = JSON.stringify(document);
  const restored = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, JSON.parse(serialized));
  restored.continueGame();
  assert.equal(
    restored.storyView?.page.id,
    page,
    `The held story continues at ${reference.id} ${page}`,
  );
  return serialized;
}

const TRANSITIONS = JSON.parse(
  readFileSync(new URL("../public/art/story-transition.json", import.meta.url), "utf8"),
);

/** Each room background whose boarding press plays a rock glow, with its glow steps. */
function glowRuns() {
  return Object.entries(BACKGROUND_ART).flatMap(([background, art]) => {
    const transition = Object.values(TRANSITIONS).find((entry) => entry?.from === art);
    return transition && isStoryRoomBackground(background)
      ? [{ background, steps: transition.steps }]
      : [];
  });
}

/** The page's placement in logical px of the view, and the CSS px scale. */
function placement() {
  const unit =
    Number(getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit")) || 1;
  const view = document.querySelector(".ada-story-background").getBoundingClientRect();
  const art = document.querySelector(".ada-story-art").getBoundingClientRect();
  const panel = document.querySelector(".ada-story-panel:not(.ada-dialogue-panel):not([hidden])");
  const round = (value) => Math.round((value / unit) * 100) / 100;
  return {
    art: {
      height: round(art.height),
      width: round(art.width),
      x: round(art.left - view.left),
      y: round(art.top - view.top),
    },
    panelTop: panel ? round(panel.getBoundingClientRect().top - view.top) : null,
    shown: document.querySelector(".ada-story-background").dataset.background,
    unit,
    view: { height: view.height, left: view.left, top: view.top, width: view.width },
  };
}

export function storyCaptures(ctx) {
  const views = {
    desktop: { insets: false, name: "1280x720", viewport: { height: 720, width: 1280 } },
    "desktop-1920": { insets: false, name: "1920x1080", viewport: { height: 1080, width: 1920 } },
    "desktop-960": { insets: false, name: "960x540", viewport: { height: 540, width: 960 } },
    phone: { insets: true, name: "844x390-insets", viewport: { height: 390, width: 844 } },
  };
  /** Opens the held story at `entry` in `view`, continued, with every drawn image decoded. */
  async function openStory(view, entry, paused = false) {
    const page = await ctx.openHome(heldStorySave(entry), { viewport: view.viewport });
    if (view.insets) {
      await pauseClock(page);
      await ctx.phoneInsets();
      await page.clock.resume();
    }
    await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
    if (paused) {
      await pauseClock(page, 50);
    }
    const background = page.locator(".ada-story-background[data-background]");
    await background.waitFor({ state: "attached" });
    // The art loads after the manifest; every drawn image decodes before the shot.
    // An ordinary aboard page draws the title screen's ship over the galaxy backdrop instead.
    await page.waitForFunction(
      () =>
        document.querySelector(".ada-story-art")?.style.backgroundImage ||
        document.querySelector(".ada-story-ship:not([hidden])")?.childElementCount,
    );
    await page.evaluate(async () => {
      const urls = [...document.querySelectorAll(".ada-story-art, .ada-story-overlay")]
        .map((node) => /url\(["']?([^"')]+)/u.exec(node.style.backgroundImage)?.[1])
        .filter(Boolean);
      await Promise.all(
        urls.map((url) => {
          const image = new Image();
          image.src = url;
          return image.decode().catch(() => undefined);
        }),
      );
    });
    return page;
  }
  async function scenes(view, part) {
    const report = [];
    const all = [...storyScenePages()];
    const half = Math.ceil(all.length / 2);
    const pages = part === "a" ? all.slice(0, half) : part === "b" ? all.slice(half) : all;
    // Each scene opens after the last, one renderer at a time.
    await pages.reduce(
      (previous, [key, entry]) =>
        previous.then(async () => {
          const page = await openStory(view, entry);
          await page.waitForTimeout(400);
          const file = `story-${key}-${view.name}.png`;
          await ctx.pageShot(file);
          report.push({
            file,
            key,
            page: entry.page,
            scene: entry.reference,
            ...(await page.evaluate(placement)),
          });
        }),
      Promise.resolve(),
    );
    save(`story-scenes-${view.name}${part ? `-${part}` : ""}.json`, report);
  }
  // Each boarding glow's steps at the end of their fades, then the sleep page's peak glow, on a
  // paused clock.
  async function glows(view) {
    const report = [];
    const shoot = async (page, key) => {
      const file = `story-${key}-${view.name}.png`;
      await ctx.pageShot(file);
      report.push({ file, key, ...(await page.evaluate(placement)) });
    };
    await glowRuns().reduce(
      (previous, { background, steps }) =>
        previous.then(async () => {
          const reference = { background, id: "boarding" };
          const first = resolveStoryScene(STORY_CONTEXT, reference)?.pages[0]?.id;
          const page = await openStory(view, { page: first, reference }, true);
          await page.clock.runFor(500);
          await shoot(page, `${background}-boarding`);
          await page.locator('[data-action="story-next"]').click();
          await steps
            .filter((step) => step.background !== "aboard")
            .reduce(
              (stepped, step, index) =>
                stepped.then(async () => {
                  await page.clock.runFor(step.fadeMs + 20);
                  await shoot(page, `${background}-glow-${index + 1}`);
                }),
              Promise.resolve(),
            );
        }),
      Promise.resolve(),
    );
    const reference = { id: "jumpHome" };
    const sleep = {
      page: resolveStoryScene(STORY_CONTEXT, reference)?.pages.find(
        (entry) => entry.background === "adaRoomSleep",
      )?.id,
      reference,
    };
    if (sleep.page) {
      const page = await openStory(view, sleep, true);
      await page.clock.runFor(200);
      await shoot(page, "adaRoomSleep-hold");
      await page.clock.runFor(950);
      await shoot(page, "adaRoomSleep-peak");
    }
    save(`story-glows-${view.name}.json`, report);
  }
  // Each story run's measured panel tops: every reference opened at its first page with the
  // panel's client rect logged while the storybook measures the run, each top matched to the
  // page whose text the panel showed.
  async function strips(view, part) {
    const index = [];
    for (const reference of storyReferences()) {
      for (const page of resolveStoryScene(STORY_CONTEXT, reference)?.pages ?? []) {
        index.push({ background: page.background, id: page.id, text: page.text });
      }
    }
    const normal = (text) =>
      String(text ?? "")
        .replace(/\s+/gu, " ")
        .trim();
    const report = [];
    const all = storyReferences();
    const third = Math.ceil(all.length / 3);
    const references = all.slice(part * third, (part + 1) * third);
    await references.reduce(
      (previous, reference) =>
        previous.then(async () => {
          const first = resolveStoryScene(STORY_CONTEXT, reference)?.pages[0];
          if (!first) {
            return;
          }
          const page = await ctx.openHome(heldStorySave({ page: first.id, reference }), {
            viewport: view.viewport,
          });
          if (view.insets) {
            await pauseClock(page);
            await ctx.phoneInsets();
            await page.clock.resume();
          }
          await page.evaluate(() => {
            const records = [];
            window.adaPanelTops = records;
            const measure = Element.prototype.getBoundingClientRect;
            Element.prototype.getBoundingClientRect = function boundingClientRect() {
              const rect = measure.call(this);
              if (this.matches?.(".ada-story-panel:not(.ada-dialogue-panel)")) {
                const unit =
                  Number(
                    getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit"),
                  ) || 1;
                records.push({ text: this.textContent, top: rect.top / unit });
              }
              return rect;
            };
          });
          await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
          await page.locator(".ada-story-background[data-background]").waitFor({
            state: "attached",
          });
          await page.waitForTimeout(300);
          const records = await page.evaluate(() => window.adaPanelTops);
          const tops = {};
          for (const { text, top } of records) {
            const shown = normal(text);
            const match = index.find(
              (entry) => normal(entry.text) && shown.includes(normal(entry.text).slice(0, 60)),
            );
            const key = match?.background ?? "unknown";
            tops[key] = Math.min(tops[key] ?? top, Math.round(top * 100) / 100);
          }
          report.push({ reference, tops });
          save(`story-strips-${view.name}-${part}.json`, report);
        }),
      Promise.resolve(),
    );
  }
  return Object.fromEntries(
    Object.entries(views).flatMap(([key, view]) => [
      [`story-strips-${key}-0`, () => strips(view, 0)],
      [`story-strips-${key}-1`, () => strips(view, 1)],
      [`story-strips-${key}-2`, () => strips(view, 2)],
      [`story-scenes-${key}`, () => scenes(view)],
      [`story-scenes-${key}-a`, () => scenes(view, "a")],
      [`story-scenes-${key}-b`, () => scenes(view, "b")],
      [`story-glows-${key}`, () => glows(view)],
    ]),
  );
}
