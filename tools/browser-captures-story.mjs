import assert from "node:assert/strict";

import { pauseClock, save } from "./browser-support.mjs";

// The story scene review sets for tools/browser-captures.mjs: every Earth story background on its
// first page in Gameplay's scenes, opened from a held story cursor and continued, so each page
// draws at the story camera's placement for its run. `story-scenes-phone` takes 844x390 with
// the phone insets and `story-scenes-desktop` 1280x720; each writes story-<key>-<view>.png and
// story-scenes-<view>.json with the shown background, the panel top and the canvas rect.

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

/** Each background's first page in Gameplay's scenes: its scene reference and page id. */
function storyScenePages() {
  const context = {
    canReplay: () => false,
    content: CONTENT,
    holodisks: 0,
    labels: {
      next: CONTENT.labels.next ?? "next",
      pickUpRock: CONTENT.labels.pickUpRock ?? "pickUpRock",
    },
  };
  const rooms = Object.keys(BACKGROUND_ART).filter(isStoryRoomBackground);
  const references = [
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
  const pages = new Map();
  for (const reference of references) {
    for (const page of resolveStoryScene(context, reference)?.pages ?? []) {
      if (!pages.has(page.background)) {
        pages.set(page.background, { page: page.id, reference });
      }
    }
  }
  return pages;
}

/** A started game's save holding the story at `page` of the scene `reference`. */
function heldStorySave({ page, reference }) {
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

export function storyCaptures(ctx) {
  const views = {
    desktop: { insets: false, name: "1280x720", viewport: { height: 720, width: 1280 } },
    phone: { insets: true, name: "844x390-insets", viewport: { height: 390, width: 844 } },
  };
  async function scenes(view) {
    const report = [];
    const pages = [...storyScenePages()];
    // Each scene opens after the last, one renderer at a time.
    await pages.reduce(
      (previous, [key, entry]) =>
        previous.then(async () => {
          const page = await ctx.openHome(heldStorySave(entry), { viewport: view.viewport });
          if (view.insets) {
            await pauseClock(page);
            await ctx.phoneInsets();
            await page.clock.resume();
          }
          await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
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
          await page.waitForTimeout(400);
          const file = `story-${key}-${view.name}.png`;
          await ctx.pageShot(file);
          report.push({
            file,
            key,
            page: entry.page,
            scene: entry.reference,
            ...(await page.evaluate(() => {
              const unit =
                Number(
                  getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit"),
                ) || 1;
              const view = document.querySelector(".ada-story-background").getBoundingClientRect();
              const art = document.querySelector(".ada-story-art").getBoundingClientRect();
              const panel = document.querySelector(
                ".ada-story-panel:not(.ada-dialogue-panel):not([hidden])",
              );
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
              };
            })),
          });
        }),
      Promise.resolve(),
    );
    save(`story-scenes-${view.name}.json`, report);
  }
  return {
    "story-scenes-desktop": () => scenes(views.desktop),
    "story-scenes-phone": () => scenes(views.phone),
  };
}
