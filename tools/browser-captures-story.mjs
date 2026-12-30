import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { BASE_VIEW, NOTCH_VIEW } from "../src/testing/deviceViews.ts";
import { pauseClock, save, waitForWarpEnd } from "./browser-support.mjs";

// The story scene review sets for tools/browser-captures.mjs, each on the notched phone (874x402
// with its safe-area insets, `-phone`), 960x540 (`-desktop-960`), 1280x720 (`-desktop`) and 1920x1080
// (`-desktop-1920`). `story-scenes-<view>` takes every Earth story background on its first page in
// Gameplay's scenes, opened from a held story cursor and continued, so each page draws at the
// story camera's placement for its run; `-a` and `-b` take its first and second half. Each writes
// story-<key>-<view>.png and story-scenes-<view>.json with the shown background, the panel top and
// the canvas rect. `story-glows-<view>` takes each boarding rock glow's steps and the sleep page's
// glow. `story-strips-<view>-<0|1|2>` records a third of the story runs' measured panel tops by
// background in story-strips-<view>-<part>.json.
//
// `aboard-field` takes each aboard page type (an ordinary page, the holodisk moment at its last
// frame and the jump home) on Sunflower and Phantom, on the notched phone and at 1920x1080, for
// Art's pixel check of the zoomed-out field behind the title ship (art/aboard.md):
// aboard-field-<type>-<galaxy>-<view>.png, with aboard-field-<view>.json giving
// each canvas rect and the ship's frame box on the 960x540 aboard canvas.
// `aboard-field-phone` and `aboard-field-desktop-1920` take one view each. `aboard-field-cost`
// measures the main thread over two seconds on an ordinary aboard page and in flight in the same
// galaxy, at both views, in aboard-field-cost.json.
//
// `aboard-warp-close` continues into Astra's questions page at 720x360 and on the notched phone,
// on a paused clock stepped to the switch, and takes three frames of Continue's closing warp
// disc, which converges on the aboard title ship's centre: aboard-warp-close-<1|2|3>-<view>.png,
// with aboard-warp-close.json giving each view's ship frame box and centre, the story panel and
// its text column in logical px of the warp's view, and each frame's time past the switch.
//
// `astra-questions` opens the first launch's questions page at 720x360 and on the notched phone and
// fails unless Previous and the Sit down primary share one row (tops within 1 CSS px) with neither
// face past the panel or the view nor its label cut off. It also opens the Outposts chapter's
// opening question and its first answer. Each page saves astra-questions-<page>-<view>.png;
// astra-questions.json gives each page's Previous and primary face boxes in CSS px, its panel's
// CSS box and its text column, rule and choice column in logical px.
//
// `story-calls-base` and `story-calls-phone` take every page of each story call in flight at
// 720x360 and on the notched phone: story-calls-<call>-<page>-<view>.png.
//
// `earth-previous` takes Previous by the parent rule at 720x360 and on the notched phone: from the
// prologue's first page over the scene boundary to Grandma's farewell and the opening branch Ada
// came through, and from Astra's questions page, returned to after an answer, to the page before
// it. Each page saves earth-previous-<run>-<page>-<view>.png; the set fails on any other page.

const [
  { GameModel },
  { CONTENT },
  { supportEntropy },
  { onFixedLayouts },
  { SAVE_RESTORE },
  { BACKGROUND_ART },
  { resolveStoryScene },
  { isStoryRoomBackground, storyCursor },
  { advance, storyStart },
  { storyCallCopy },
  { storyCallPanel },
] = await Promise.all([
  import(new URL("../src/model/game/gameModel.ts", import.meta.url)),
  import(new URL("../src/data/content.ts", import.meta.url)),
  import(new URL("../src/testing/launch.ts", import.meta.url)),
  import(new URL("../src/testing/fixedLayouts.ts", import.meta.url)),
  import(new URL("../src/saving/index.ts", import.meta.url)),
  import(new URL("../src/data/storybook.ts", import.meta.url)),
  import(new URL("../src/model/storyScenes.ts", import.meta.url)),
  import(new URL("../src/model/storyCursor.ts", import.meta.url)),
  import(new URL("../src/model/storybook.ts", import.meta.url)),
  import(new URL("../src/data/storyCalls.ts", import.meta.url)),
  import(new URL("../src/model/game/storyCalls.ts", import.meta.url)),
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
    ...GALAXIES.map((projects) => ({ id: "boarding", projects })),
    ...rooms.map((background) => ({ background, id: "boarding" })),
    { id: "jumpHome" },
  ];
}

/**
 * A started game's save holding the story at `page` of the scene `reference`, reached by the
 * scene's default path after the run's `earlier` cursor scenes, its document first changed by
 * `edit`.
 */
export function heldStorySave({ earlier = [], page, reference }, edit = () => {}) {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.start();
  const document = model.saveDocument();
  edit(document);
  const holodisks = Object.values(document.progress).filter(({ holodisk }) => holodisk).length;
  let position = storyStart(resolveStoryScene({ ...STORY_CONTEXT, holodisks }, reference));
  for (let left = position.scene.pages.length; position.page !== page && left > 0; left--) {
    position = advance(position) ?? position;
  }
  assert.equal(position.page, page, `${reference.id} reaches ${page} by its default path`);
  const { current } = storyCursor({ reference: () => reference }, position);
  document.pendingStory = { cursor: { current, earlier, version: 1 }, slept: 0 };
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

/** A save of Sunflower's flight as its holodisk goes in, held on the moment's first page. */
export function holodiskMomentSave() {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  Object.assign(model.state, { prologueSeen: true, started: true });
  model.state.progress[1].opened = true;
  model.startGalaxy(1);
  model.recoverHolodisk();
  assert.equal(model.storyView?.page.id, "holodisk:0", "The holodisk goes in");
  return model.save();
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

// The aboard page types the aboard field review takes: the first launch's questions page, the
// tightest aboard strip; the holodisk insertion with Sunflower's holodisk held; and the jump home.
const ABOARD_PAGES = {
  ordinary: { page: "prologue:19", reference: { id: "prologue" } },
  holodisk: {
    edit: (document) => {
      document.progress[1].holodisk = true;
    },
    page: "holodisk:0",
    reference: { id: "holodisk" },
  },
  "jump-home": { page: "jumpHome", reference: { id: "jumpHome" } },
};
// The galaxies the review shows: one light field and one dark.
const ABOARD_GALAXIES = { phantom: 6, sunflower: 1 };
// The holodisk sequence's length, aboard.json's durationMs, and a margin past it.
const HOLODISK_SETTLE_MS = 1650 + 550;
// The warp close's frame step, and its shots past the switch: its disc starts closing 530 ms
// after it and closes over 833 ms (src/ui/cinematicWarp.ts).
const WARP_FRAME_MS = 16;
const WARP_CLOSE_MS = [870, 1030, 1200];
// How long the cost set measures each page.
const COST_MS = 2000;

/** A started save with every galaxy unlocked and `galaxy` the selected one, as edit. */
const selecting =
  (galaxy, edit = () => {}) =>
  (document) => {
    document.unlocked = [...GALAXIES];
    document.selectedGalaxy = galaxy;
    edit(document);
  };

/** The aboard canvas rect and the ship's frame box on the 960x540 aboard canvas. */
function aboardPlacement() {
  const art = document.querySelector(".ada-story-art").getBoundingClientRect();
  const ship = document.querySelector(".ada-story-ship:not([hidden])")?.getBoundingClientRect();
  const scale = 960 / art.width;
  const round = (value) => Math.round(value * 100) / 100;
  return {
    plates: Number(document.querySelector("#game-status")?.dataset.plates ?? 0),
    ship: ship && {
      height: round(ship.height * scale),
      width: round(ship.width * scale),
      x: round((ship.left - art.left) * scale),
      y: round((ship.top - art.top) * scale),
    },
  };
}

export function storyCaptures(ctx) {
  const views = {
    base: { insets: false, name: BASE_VIEW.name, viewport: BASE_VIEW.viewport },
    desktop: { insets: false, name: "1280x720", viewport: { height: 720, width: 1280 } },
    "desktop-1920": { insets: false, name: "1920x1080", viewport: { height: 1080, width: 1920 } },
    "desktop-960": { insets: false, name: "960x540", viewport: { height: 540, width: 960 } },
    phone: { insets: true, name: NOTCH_VIEW.name, viewport: NOTCH_VIEW.viewport },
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
    await waitForWarpEnd(page);
    if (paused) {
      await pauseClock(page, 50);
    }
    const background = page.locator(".ada-story-background[data-background]");
    await background.waitFor({ state: "attached" });
    // The art loads after the manifest; every drawn image decodes before the shot.
    // An aboard page draws the title ship over the galaxy's zoomed-out field instead.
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
  // Waits for Continue's warp to end, its closing disc being drawn over the page about the aboard
  // ship's centre, then for the scene to draw the galaxy's field (its plates) and for its art to load.
  async function fieldDrawn(page) {
    await waitForWarpEnd(page);
    await page.waitForFunction(
      () => Number(document.querySelector("#game-status")?.dataset.plates) > 0,
    );
    await page
      .locator('.ada-loading [role="progressbar"]:not([data-state="determinate"])')
      .waitFor({ state: "attached" });
    await page.waitForTimeout(600);
  }
  // Each item in turn, one renderer at a time.
  const inTurn = (items, run) =>
    items.reduce((previous, item) => previous.then(() => run(item)), Promise.resolve());
  // Every galaxy and aboard page type the review takes.
  const aboardCases = Object.entries(ABOARD_GALAXIES).flatMap(([galaxyName, galaxy]) =>
    Object.entries(ABOARD_PAGES).map(([type, entry]) => ({ entry, galaxy, galaxyName, type })),
  );
  async function aboardField(fieldViews) {
    await inTurn(fieldViews, async (view) => {
      const report = [];
      const ordinaryFields = new Map();
      await inTurn(
        aboardCases,
        async ({ entry: { edit, page: id, reference }, galaxy, galaxyName, type }) => {
          const page = await ctx.openHome(
            heldStorySave({ page: id, reference }, selecting(galaxy, edit)),
            { viewport: view.viewport },
          );
          if (view.insets) {
            await pauseClock(page);
            await ctx.phoneInsets();
            await page.clock.resume();
          }
          await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
          await page.locator(".ada-story-ship:not([hidden])").waitFor({ state: "attached" });
          await fieldDrawn(page);
          if (type === "holodisk") {
            await page.waitForTimeout(HOLODISK_SETTLE_MS);
          }
          if (type === "ordinary" || type === "jump-home") {
            const field = await page.screenshot({
              clip: {
                x: Math.floor(view.viewport.width * 0.15),
                y: Math.floor(view.viewport.height * 0.15),
                width: 16,
                height: 8,
              },
            });
            if (type === "ordinary") {
              ordinaryFields.set(galaxy, field);
            } else {
              assert.deepEqual(field, ordinaryFields.get(galaxy), `${galaxyName} jump-home field`);
            }
          }
          const file = `aboard-field-${type}-${galaxyName}-${view.name}.png`;
          await ctx.pageShot(file);
          report.push({
            file,
            galaxy,
            type,
            ...(await page.evaluate(placement)),
            ...(await page.evaluate(aboardPlacement)),
          });
        },
      );
      save(`aboard-field-${view.name}.json`, report);
    });
  }
  // The memory celebration on the phone: the glow on each Astra page, then the burst at set times
  // from leaving the last, as memory-celebration-<step>.png.
  async function memoryCelebration() {
    const page = await ctx.openHome(holodiskMomentSave(), { viewport: views.phone.viewport });
    await pauseClock(page);
    await ctx.phoneInsets();
    await page.clock.resume();
    await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
    await page.locator(".ada-story-ship:not([hidden])").waitFor({ state: "attached" });
    await fieldDrawn(page);
    await page.waitForTimeout(HOLODISK_SETTLE_MS + 900);
    // The shaking page never holds still for a pointer, so its button is clicked directly.
    const next = () =>
      page.locator('[data-action="story-next"]').evaluate((button) => button.click());
    await inTurn(["insert", "restored", "growth", "memory"], async (step) => {
      await page.waitForTimeout(1200);
      await ctx.pageShot(`memory-celebration-${step}.png`);
      const outside = await page.evaluate(() =>
        [".ada-story-panel:not(.ada-dialogue-panel)", ".ada-memory-glow"].filter((selector) => {
          const box = document.querySelector(selector)?.getBoundingClientRect();
          // The shake moves either by under 1% of the view.
          return !box?.height || box.top < -0.02 * innerHeight || box.bottom > 1.02 * innerHeight;
        }),
      );
      assert.deepEqual(outside, [], `The words and glow stay in view on ${step}`);
      if (step !== "memory") {
        await next();
      }
    });
    await pauseClock(page);
    await next();
    await inTurn([300, 550, 700, 880, 1150, 1350, 1550, 2100], async (at) => {
      const from = await page.evaluate(() => Number(document.body.dataset.at ?? 0));
      await page.clock.runFor(at - from);
      await page.evaluate((shown) => {
        document.body.dataset.at = String(shown);
      }, at);
      await ctx.pageShot(`memory-celebration-burst-${at}.png`);
    });
    assert.equal(await page.locator(".ada-memory-glow").count(), 0, "The burst clears");
  }
  // The main thread's task and script time and the frames drawn over COST_MS on an ordinary
  // aboard page and in flight in the same galaxy, from Chromium's performance metrics.
  async function aboardFieldCost() {
    const report = [];
    const measure = async (page) => {
      const session = await page.context().newCDPSession(page);
      await session.send("Performance.enable");
      const metrics = async () =>
        Object.fromEntries(
          (await session.send("Performance.getMetrics")).metrics.map(({ name, value }) => [
            name,
            value,
          ]),
        );
      const before = await metrics();
      const frames = await page.evaluate(
        (ms) =>
          new Promise((resolve) => {
            let count = 0;
            const start = performance.now();
            const tick = () => {
              count += 1;
              if (performance.now() - start < ms) {
                requestAnimationFrame(tick);
              } else {
                resolve(count);
              }
            };
            requestAnimationFrame(tick);
          }),
        COST_MS,
      );
      const after = await metrics();
      const per = (name) => Math.round(((after[name] - before[name]) * 1e6) / frames) / 1000;
      return {
        frames,
        scriptMsPerFrame: per("ScriptDuration"),
        taskMsPerFrame: per("TaskDuration"),
      };
    };
    const costCases = [views.phone, views["desktop-1920"]].flatMap((view) =>
      Object.entries(ABOARD_GALAXIES).map(([galaxyName, galaxy]) => ({ galaxy, galaxyName, view })),
    );
    await inTurn(costCases, async ({ galaxy, galaxyName, view }) => {
      const aboard = await ctx.openHome(heldStorySave(ABOARD_PAGES.ordinary, selecting(galaxy)), {
        viewport: view.viewport,
      });
      await aboard.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
      await aboard.locator(".ada-story-ship:not([hidden])").waitFor({ state: "attached" });
      await fieldDrawn(aboard);
      report.push({
        galaxy: galaxyName,
        page: "aboard",
        view: view.name,
        ...(await measure(aboard)),
      });
      // The galaxy's flight after its opening, as the smoke launches one.
      const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
      model.state.unlocked = [...GALAXIES];
      model.startGalaxy(galaxy);
      const flight = await ctx.openHome(model.save(), { viewport: view.viewport });
      await flight.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
      await flight.locator('#game-status[data-mode="space"]').waitFor({ state: "attached" });
      await fieldDrawn(flight);
      report.push({
        galaxy: galaxyName,
        page: "flight",
        view: view.name,
        ...(await measure(flight)),
      });
    });
    save("aboard-field-cost.json", report);
  }
  // The faces of Previous and the page's primary, their boxes in CSS px, and whether either is
  // cut off: past the panel or the view, or its label wider than its button.
  function questionsFaces() {
    const panel = document
      .querySelector(".ada-story-panel:not(.ada-dialogue-panel):not([hidden])")
      .getBoundingClientRect();
    const round = (value) => Math.round(value * 100) / 100;
    const face = (action) => {
      const button = document.querySelector(`[data-action="${action}"]`);
      const box = button.parentElement.getBoundingClientRect();
      const clipped =
        box.left < panel.left - 0.5 ||
        box.right > panel.right + 0.5 ||
        box.top < panel.top - 0.5 ||
        box.bottom > panel.bottom + 0.5 ||
        box.left < -0.5 ||
        box.right > innerWidth + 0.5 ||
        box.top < -0.5 ||
        box.bottom > innerHeight + 0.5 ||
        button.scrollWidth > button.clientWidth + 1 ||
        button.scrollHeight > button.clientHeight + 1;
      return {
        box: {
          height: round(box.height),
          width: round(box.width),
          x: round(box.left),
          y: round(box.top),
        },
        clipped,
        hidden: button.hidden,
        label: button.textContent.trim(),
      };
    };
    return { previous: face("story-previous"), primary: face("story-next") };
  }
  // The story panel's CSS box and its columns in logical px of the view (CSS over --ada-unit):
  // the text column, the rule between the columns and the choice column.
  function storyColumns() {
    const unit =
      Number(getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit")) || 1;
    const panelNode = document.querySelector(
      ".ada-story-panel:not(.ada-dialogue-panel):not([hidden])",
    );
    const panel = panelNode.getBoundingClientRect();
    // The choice column is the dialogue panel grid's second track, none wide on a page without
    // choices, and the rule is the panel body's ::before.
    const grid = panelNode.querySelector(".ui-dialogue-panel");
    const gridBox = grid.getBoundingClientRect();
    const gridStyle = getComputedStyle(grid);
    const [lead, width] = gridStyle.gridTemplateColumns.split(" ").map(Number.parseFloat);
    const columnBox = { left: gridBox.left + lead + Number.parseFloat(gridStyle.columnGap), width };
    const body = panelNode.querySelector(".ada-dialogue-body");
    const rule = getComputedStyle(body, "::before");
    const round = (value) => Math.round(value * 100) / 100;
    const logical = (box) => ({ width: round(box.width / unit), x: round(box.left / unit) });
    return {
      choice: logical(columnBox),
      panel: {
        ...logical(panel),
        css: {
          x: [round(panel.left), round(panel.right)],
          y: [round(panel.top), round(panel.bottom)],
        },
        top: round(panel.top / unit),
      },
      rule: {
        width: round(Number.parseFloat(rule.width) / unit),
        x: round((body.getBoundingClientRect().left + Number.parseFloat(rule.left)) / unit),
      },
      text: logical(panelNode.querySelector(".ada-story-copy").getBoundingClientRect()),
      unit: round(unit),
    };
  }
  // The pages the set opens: Astra's questions, reached from the page before it so Previous
  // shows, then the Outposts chapter's opening question and its first answer, reached from it.
  const QUESTIONS_PAGES = {
    astra: ABOARD_PAGES.ordinary,
    "outposts-opening": { page: "opening", reference: { id: "opening:1" } },
    "outposts-answer": { page: "opening:branch:0", reference: { id: "opening:1" } },
  };
  async function astraQuestions() {
    const questionsViews = [
      { insets: false, name: BASE_VIEW.name, viewport: BASE_VIEW.viewport },
      views.phone,
    ];
    const report = [];
    await inTurn(questionsViews, async (view) => {
      const measured = { view: view.name };
      report.push(measured);
      await inTurn(Object.entries(QUESTIONS_PAGES), async ([name, entry]) => {
        const page = await ctx.openHome(heldStorySave(entry), { viewport: view.viewport });
        if (view.insets) {
          await pauseClock(page);
          await ctx.phoneInsets();
          await page.clock.resume();
        }
        await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
        if (name === "astra") {
          await page.locator(".ada-story-ship:not([hidden])").waitFor({ state: "attached" });
          await fieldDrawn(page);
        } else {
          await waitForWarpEnd(page);
          await page
            .locator(".ada-story-background[data-background]")
            .waitFor({ state: "attached" });
          await page.waitForFunction(
            () => document.querySelector(".ada-story-art")?.style.backgroundImage,
          );
          await page.waitForTimeout(600);
        }
        const file = `astra-questions-${name}-${view.name}.png`;
        await ctx.pageShot(file);
        const faces = await page.evaluate(questionsFaces);
        measured[name] = {
          file,
          oneRow: Math.abs(faces.previous.box.y - faces.primary.box.y) <= 1,
          ...faces,
          ...(await page.evaluate(storyColumns)),
        };
        save("astra-questions.json", report);
      });
      const { oneRow, previous, primary } = measured.astra;
      assert.equal(primary.label, "Sit down", `${view.name} primary`);
      assert.ok(!previous.hidden, `${view.name} shows Previous`);
      assert.ok(oneRow, `${view.name} Previous and Sit down share one row`);
      assert.ok(!previous.clipped && !primary.clipped, `${view.name} faces unclipped`);
    });
  }
  // Previous by the parent rule (gameplay/rules.md "Dialogue navigation") in an Earth run, at
  // 720x360 and on the notched phone: from the prologue's first page back over the scene boundary
  // to Grandma's farewell and the second opening branch Ada came through to it, then from Astra's
  // questions page, returned to after its first answer, to the page before it, never the answer.
  async function earthPrevious() {
    const firstLaunch = { id: "opening:1", variant: "firstLaunch" };
    const prologue = { id: "prologue" };
    const text = (reference, id) =>
      resolveStoryScene(STORY_CONTEXT, reference).pages.find((page) => page.id === id).text;
    const runs = [
      {
        entry: {
          earlier: [
            {
              asked: [],
              branches: ["opening:branch:1"],
              page: "opening:farewell",
              scene: firstLaunch,
            },
          ],
          page: "prologue:0",
          reference: prologue,
        },
        name: "boundary",
        steps: [
          ["farewell", "story-previous", text(firstLaunch, "opening:farewell")],
          ["branch", "story-previous", text(firstLaunch, "opening:branch:1")],
        ],
      },
      {
        entry: ABOARD_PAGES.ordinary,
        name: "returned",
        steps: [
          ["answer", "story-choice", text(prologue, "prologue:19:answer:0")],
          ["list", "story-next", text(prologue, "prologue:19")],
          ["parent", "story-previous", text(prologue, "prologue:18")],
        ],
      },
    ];
    const panel = ".ada-story-panel:not(.ada-dialogue-panel):not([hidden])";
    const shows = (page, shown) =>
      page.waitForFunction(
        ([selector, start]) =>
          [...document.querySelectorAll(`${selector} .ada-story-paragraph`)].some((node) =>
            node.textContent.includes(start),
          ),
        [panel, shown.slice(0, 24)],
        { timeout: 8000 },
      );
    await inTurn(
      [{ insets: false, name: BASE_VIEW.name, viewport: BASE_VIEW.viewport }, views.phone],
      (view) =>
        inTurn(runs, async ({ entry, name, steps }) => {
          const page = await ctx.openHome(heldStorySave(entry), { viewport: view.viewport });
          if (view.insets) {
            await pauseClock(page);
            await ctx.phoneInsets();
            await page.clock.resume();
          }
          await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
          await waitForWarpEnd(page);
          await shows(page, text(entry.reference, entry.page));
          await page.waitForTimeout(600);
          await ctx.pageShot(`earth-previous-${name}-start-${view.name}.png`);
          await inTurn(steps, async ([step, action, shown]) => {
            await page
              .locator(`${panel} [data-action="${action}"] >> visible=true`)
              .first()
              .click();
            await shows(page, shown);
            await page.mouse.move(0, 0);
            await page.waitForTimeout(600);
            await ctx.pageShot(`earth-previous-${name}-${step}-${view.name}.png`);
          });
        }),
    );
  }
  // The warp's geometry in logical px of its view (the jump canvas): the aboard ship's frame box
  // and centre, the story panel and its text column.
  function warpCloseGeometry() {
    const unit =
      Number(getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit")) || 1;
    const view = document.querySelector("canvas.ada-jump").getBoundingClientRect();
    const round = (value) => Math.round(value * 100) / 100;
    const logical = (selector) => {
      const box = document.querySelector(selector).getBoundingClientRect();
      return {
        height: round(box.height / unit),
        width: round(box.width / unit),
        x: round((box.left - view.left) / unit),
        y: round((box.top - view.top) / unit),
      };
    };
    const ship = logical(".ada-story-ship:not([hidden])");
    return {
      centre: { x: round(ship.x + ship.width / 2), y: round(ship.y + ship.height / 2) },
      panel: logical(".ada-story-panel:not(.ada-dialogue-panel):not([hidden])"),
      ship,
      text: logical(".ada-story-copy"),
      unit: round(unit),
      view: { height: round(view.height / unit), width: round(view.width / unit) },
    };
  }
  // Continue into Astra's questions page on a paused clock, stepped a frame at a time to the
  // switch, then to each WARP_CLOSE_MS past it while the closing disc shrinks onto the ship.
  async function aboardWarpClose() {
    const closeViews = [
      { insets: false, name: BASE_VIEW.name, viewport: BASE_VIEW.viewport },
      views.phone,
    ];
    const report = [];
    await inTurn(closeViews, async (view) => {
      const page = await ctx.openHome(heldStorySave(QUESTIONS_PAGES.astra), {
        viewport: view.viewport,
      });
      await pauseClock(page);
      if (view.insets) {
        await ctx.phoneInsets();
      }
      await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
      const ship = page.locator(".ada-story-ship:not([hidden])");
      const stepToSwitch = async (elapsed) => {
        if ((await ship.count()) > 0) {
          return;
        }
        assert.ok(elapsed < 4000, `${view.name} Continue did not switch within 4000 ms`);
        await page.clock.runFor(WARP_FRAME_MS);
        await stepToSwitch(elapsed + WARP_FRAME_MS);
      };
      await stepToSwitch(0);
      const measured = { frames: [], view: view.name, ...(await page.evaluate(warpCloseGeometry)) };
      report.push(measured);
      await WARP_CLOSE_MS.reduce(
        (previous, ms, index) =>
          previous.then(async () => {
            await page.clock.runFor(ms - (WARP_CLOSE_MS[index - 1] ?? 0));
            const file = `aboard-warp-close-${index + 1}-${view.name}.png`;
            await ctx.pageShot(file);
            measured.frames.push({ file, ms });
          }),
        Promise.resolve(),
      );
      save("aboard-warp-close.json", report);
      const { centre, text } = measured;
      assert.ok(centre.y < text.y, `${view.name} ship centre above the panel text`);
    });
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
  // The dialogue choice column's storybook pages at 720x360 and on the notched phone
  // (`story-pages-<page>-<view>.png`): Whirlpool's and Cartwheel's two-choice openings, in the
  // front hall and the hallway, and Ada's room on its scene's first page with text.
  async function storyPages() {
    const room = { id: "room" };
    const pages = {
      "whirlpool-opening": { page: "opening", reference: { id: "opening:3" } },
      "cartwheel-hallway": { page: "opening", reference: { id: "opening:2" } },
      "ada-room": {
        page: resolveStoryScene(STORY_CONTEXT, room).pages.find(({ sleep, text }) => !sleep && text)
          .id,
        reference: room,
      },
    };
    await inTurn([views.base, views.phone], async (view) => {
      await inTurn(Object.entries(pages), async ([name, entry]) => {
        const page = await openStory(view, entry);
        await page.mouse.move(0, 0);
        await page.waitForTimeout(400);
        await ctx.pageShot(`story-pages-${name}-${view.name}.png`);
      });
    });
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
  // Every page of each story call in flight, opened on its first page as Continue shows it.
  async function storyCalls(view) {
    const calls = {
      "allies-arrive": { call: "call:battleAllies", galaxy: 6 },
      "archie-calls": { call: "call:flagshipAttack", galaxy: 6 },
      "archie-surrenders": { call: "call:flagshipSurrender", galaxy: 6 },
      "claim-farewell": { call: "call:claimFarewell:pip", galaxy: 2 },
      "rivet-call": { call: "call:rivet:multiLaser:growers", galaxy: 1 },
    };
    await inTurn(Object.entries(calls), async ([name, { call, galaxy }]) => {
      const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
      Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXIES] });
      model.state.progress[galaxy].opened = true;
      model.startGalaxy(galaxy);
      model.state.dialogue = storyCallPanel(call);
      const page = await ctx.openHome(model.save(), { viewport: view.viewport });
      if (view.insets) {
        await pauseClock(page);
        await ctx.phoneInsets();
        await page.clock.resume();
      }
      await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
      await fieldDrawn(page);
      const modal = page.locator(".ada-interaction-modal:not([hidden])");
      const { lines } = storyCallCopy(call);
      await inTurn([...lines.keys()], async (index) => {
        await modal.getByText(lines[index].text, { exact: true }).waitFor();
        await page.waitForTimeout(300);
        await ctx.pageShot(`story-calls-${name}-${index + 1}-${view.name}.png`);
        if (index < lines.length - 1) {
          await modal.getByRole("button", { exact: true, name: "Next" }).click();
        }
      });
    });
  }
  return Object.fromEntries([
    ["story-calls-base", () => storyCalls(views.base)],
    ["story-calls-phone", () => storyCalls(views.phone)],
    ["aboard-field", () => aboardField([views.phone, views["desktop-1920"]])],
    ["memory-celebration", () => memoryCelebration()],
    ["aboard-field-phone", () => aboardField([views.phone])],
    ["aboard-field-desktop-1920", () => aboardField([views["desktop-1920"]])],
    ["aboard-field-cost", aboardFieldCost],
    ["aboard-warp-close", aboardWarpClose],
    ["astra-questions", astraQuestions],
    ["earth-previous", earthPrevious],
    ["story-pages", storyPages],
    ...Object.entries(views).flatMap(([key, view]) => [
      [`story-strips-${key}-0`, () => strips(view, 0)],
      [`story-strips-${key}-1`, () => strips(view, 1)],
      [`story-strips-${key}-2`, () => strips(view, 2)],
      [`story-scenes-${key}`, () => scenes(view)],
      [`story-scenes-${key}-a`, () => scenes(view, "a")],
      [`story-scenes-${key}-b`, () => scenes(view, "b")],
      [`story-glows-${key}`, () => glows(view)],
    ]),
  ]);
}
