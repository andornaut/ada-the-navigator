import assert from "node:assert/strict";

import { heldStorySave, STORY_CONTEXT } from "./browser-captures-story.mjs";
import { output, save, toWorld, waitForWarpEnd } from "./browser-support.mjs";

// The idle frames set for tools/browser-captures.mjs (docs/reference/development.md "Art review
// captures"): at 720x360 with the FPS readout on, each screen settles without input, then the set
// counts the page's animation frame callbacks, Phaser's game loop steps among them, over a window.
// Idle screens (the Start screen, a covering Earth page, the galaxy map at Earth, the Paused card
// with its Settings, Local map and Galaxy map, and a docked station) must show the readout's Idle
// text through the window and take at most IDLE_MAX_STEPS. Running screens (flight, an aboard page
// and flight shown again after the page was hidden) must show "<n> FPS" and take at least
// RUNNING_MIN_STEPS. The page hidden during flight (document visibility overridden and
// visibilitychange dispatched, as headless Chromium does not hide a page) must keep the rate the
// readout showed as it hid, through the window, and take at most IDLE_MAX_STEPS. Each screen saves
// idle-frames-<screen>.png; idle-frames.json records each screen's steps and readout text.

const [
  { GameModel },
  { CONTENT },
  { supportEntropy },
  { onFixedLayouts },
  { SAVE_RESTORE, restoreSave },
  { ECONOMY },
  { ensureStation },
  { stationsNear },
  { resolveStoryScene },
  { FPS_IDLE_TEXT },
] = await Promise.all([
  import(new URL("../src/model/game/gameModel.ts", import.meta.url)),
  import(new URL("../src/data/content.ts", import.meta.url)),
  import(new URL("../src/testing/launch.ts", import.meta.url)),
  import(new URL("../src/testing/fixedLayouts.ts", import.meta.url)),
  import(new URL("../src/saving/index.ts", import.meta.url)),
  import(new URL("../src/data/economy.ts", import.meta.url)),
  import(new URL("../src/model/flight/index.ts", import.meta.url)),
  import(new URL("../src/model/stations/index.ts", import.meta.url)),
  import(new URL("../src/model/storyScenes.ts", import.meta.url)),
  import(new URL("../src/ui/fpsCounter.ts", import.meta.url)),
]);

const VIEWPORT = { height: 360, width: 720 };
/** Time each screen takes to settle before its window, in ms. */
const SETTLE_MS = 1500;
/** The counted window, in ms. */
const WINDOW_MS = 2000;
/** Most animation frame callbacks an idle screen may take in the window. */
const IDLE_MAX_STEPS = 3;
/** Fewest animation frame callbacks a running screen may take in the window. */
const RUNNING_MIN_STEPS = 30;
/** The boarding scene's aboard page, Astra welcoming Ada; its next press opens the galaxy map. */
const ABOARD_PAGE = { page: "boarding:1", reference: { id: "boarding" } };
const LESSONS = ["lesson:move", "lesson:aim", "lesson:dock", "lesson:stardust"];
const OPEN = { countFrames: true, fpsCounter: true, viewport: VIEWPORT };

/** Sunflower's flight, enemies cleared and lessons seen, with Map on the Paused card. */
function flightModel() {
  const galaxy = 1;
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.unlocked = [1, 3];
  model.startGalaxy(galaxy);
  const flight = model.state.flight;
  assert.ok(flight, "The fixture requires Sunflower's flight");
  model.state.dialogue = null;
  model.state.seenConversations.push(...LESSONS, `arrival:${galaxy}`);
  // The Paused card offers Map once the prologue and the opening are seen.
  model.state.prologueSeen = true;
  model.state.progress[galaxy].opened = true;
  model.state.progress[galaxy].introduced = true;
  flight.shots = [];
  flight.mines = [];
  flight.velocity = { x: 0, y: 0 };
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
  return model;
}

/** The flight docked at Sunflower's nearest seeded station, Ada beside it. */
function stationModel() {
  const model = flightModel();
  const flight = model.state.flight;
  const [site] = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).sort(
    (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
  );
  assert.ok(site, "Sunflower has a seeded station");
  const station = ensureStation(CONTENT, site.id, flight);
  const offset = toWorld({ x: -120, y: -20 });
  flight.player = { x: station.x - offset.x, y: station.y - offset.y };
  model.state.docked = site.id;
  return model;
}

/** The page's counted frame callbacks and the FPS readout as shown. */
function readFrames() {
  const readout = document.querySelector(".ui-fps-readout");
  return {
    mode: document.querySelector("#game-status")?.dataset.mode ?? null,
    readout: readout && { hidden: readout.hidden, text: readout.textContent },
    steps: window.adaFrameSteps ?? null,
  };
}

/**
 * Hides or shows the page as a hidden tab does: visibilityState and hidden (the capture freeze,
 * which also holds the flight) report it, and visibilitychange fires. Returns the readout as shown.
 */
function setHidden(hidden) {
  if (!Object.hasOwn(document, "visibilityState")) {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => (window.adaCaptureFrozen === true ? "hidden" : "visible"),
    });
  }
  window.adaCaptureFrozen = hidden;
  document.dispatchEvent(new Event("visibilitychange"));
  const readout = document.querySelector(".ui-fps-readout");
  return readout && { hidden: readout.hidden, text: readout.textContent };
}

/** Builds the idle frames set over the runner's helpers: openFixture, openHome, fixtureFile and page. */
export function idleFrameCaptures(ctx) {
  const visible = (page, selector) => page.locator(`${selector} >> visible=true`);
  const report = [];
  function canonical(model, name) {
    const serialized = model.save();
    assert.deepEqual(restoreSave(serialized), model.state, `Canonical restore accepts ${name}`);
    ctx.fixtureFile(name, "Idle frames fixture", serialized);
    return serialized;
  }
  /** Settles the open page, counts its frame callbacks over the window and saves its shot. */
  async function count(screen, expect, extra = {}) {
    const page = ctx.page();
    await page.waitForTimeout(SETTLE_MS);
    const before = await page.evaluate(readFrames);
    await page.waitForTimeout(WINDOW_MS);
    const after = await page.evaluate(readFrames);
    await page.screenshot({ path: `${output}/idle-frames-${screen}.png` });
    report.push({
      ...extra,
      expect,
      mode: after.mode,
      readout: { after: after.readout, before: before.readout },
      screen,
      steps: after.steps - before.steps,
      windowMs: WINDOW_MS,
    });
  }
  async function flightScreens() {
    await ctx.openFixture(canonical(flightModel(), "idle-frames-flight"), {
      ...OPEN,
      live: true,
    });
    const page = ctx.page();
    await page.clock.resume();
    await count("flight", "running");
    const atHide = await page.evaluate(setHidden, true);
    await count("hidden", "hidden", { atHide });
    await page.evaluate(setHidden, false);
    await count("shown", "running");
    await visible(page, '[data-ui-navigation="pause"]').click();
    await visible(page, '[data-action="pause-resume"]').waitFor();
    await count("paused", "idle");
    await visible(page, '[data-action="pause-settings"]').click();
    await visible(page, '[data-action="settings-close"]').waitFor();
    await count("paused-settings", "idle");
    await visible(page, '[data-action="settings-close"]').click();
    await visible(page, '[data-action="pause-map"]').click();
    await visible(page, '[data-dialog="map"]').waitFor();
    await count("local-map", "idle");
    await visible(page, '[data-dialog="map"] [data-action="map-galaxies"]').click();
    await visible(page, '[data-dialog="galaxies"]').waitFor();
    await count("galaxy-map", "idle");
  }
  async function stationScreen() {
    await ctx.openFixture(canonical(stationModel(), "idle-frames-station"), {
      ...OPEN,
      live: true,
    });
    await ctx.page().clock.resume();
    await count("station", "idle");
  }
  async function startScreen() {
    await ctx.openHome(canonical(flightModel(), "idle-frames-start"), OPEN);
    await count("start", "idle");
  }
  async function earthPage() {
    const reference = { id: "prologue" };
    const [first] = resolveStoryScene(STORY_CONTEXT, reference).pages;
    const page = await ctx.openHome(heldStorySave({ page: first.id, reference }), OPEN);
    await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
    await waitForWarpEnd(page);
    await page.locator(".ada-story-background[data-background]").waitFor({ state: "attached" });
    await count("earth-page", "idle");
  }
  /** The boarding scene's aboard page, then the galaxy map at Earth its next press opens. */
  async function aboardAndEarthGalaxyMap() {
    const page = await ctx.openHome(heldStorySave(ABOARD_PAGE), OPEN);
    await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
    await waitForWarpEnd(page);
    await page
      .locator('.ada-story-background[data-background="aboard"]')
      .waitFor({ state: "attached" });
    await count("aboard", "running");
    await visible(page, '.ada-story-panel [data-action="story-next"]').click();
    await waitForWarpEnd(page);
    await visible(page, '[data-dialog="galaxies"]').waitFor();
    await count("earth-galaxy-map", "idle");
  }

  async function idleFrames() {
    try {
      await startScreen();
      await earthPage();
      await aboardAndEarthGalaxyMap();
      await flightScreens();
      await stationScreen();
    } finally {
      save("idle-frames.json", report);
    }
    const shows = (readout, pattern) =>
      readout !== null && !readout.hidden && pattern.test(readout.text);
    const idleText = new RegExp(`^${FPS_IDLE_TEXT}$`, "u");
    const rate = /^\d+ FPS$/u;
    const meets = {
      hidden: ({ atHide, readout: { after, before }, steps }) =>
        steps !== null &&
        steps <= IDLE_MAX_STEPS &&
        shows(atHide, rate) &&
        before?.text === atHide.text &&
        after?.text === atHide.text,
      idle: ({ readout: { after, before }, steps }) =>
        steps !== null &&
        steps <= IDLE_MAX_STEPS &&
        shows(before, idleText) &&
        shows(after, idleText),
      running: ({ readout: { after }, steps }) =>
        steps !== null && steps >= RUNNING_MIN_STEPS && shows(after, rate),
    };
    assert.deepEqual(
      report
        .filter((entry) => !meets[entry.expect](entry))
        .map(({ atHide, expect, readout, screen, steps }) => ({
          atHide,
          expect,
          readout,
          screen,
          steps,
        })),
      [],
      "Idle screens let the game loop sleep with the readout at Idle, running screens keep " +
        "running with a rate, and a hidden page keeps its last rate",
    );
  }

  return { "idle-frames": idleFrames };
}
