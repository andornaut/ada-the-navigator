import assert from "node:assert/strict";

import { heldStorySave, STORY_CONTEXT } from "./browser-captures-story.mjs";
import { output, save, toWorld, waitForWarpEnd } from "./browser-support.mjs";

// The idle frames set for tools/browser-captures.mjs (docs/work/ada-0776.md): at 720x360 with the
// FPS readout on, each screen settles without input, then the set counts the page's animation
// frame callbacks, Phaser's game loop steps among them, over a window. Idle screens (the Start
// screen, a covering Earth page, the Paused card with its Settings, Local map and Galaxy map, and
// a docked station) must show the readout's Idle text through the window and take at most
// IDLE_MAX_STEPS; flight must show "<n> FPS" and take at least FLIGHT_MIN_STEPS. Each screen saves
// idle-frames-<screen>.png; idle-frames.json records each screen's steps and readout text.

const [
  { GameModel },
  { CONTENT },
  { playOpening, supportEntropy },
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
/** Fewest animation frame callbacks flight may take in the window. */
const FLIGHT_MIN_STEPS = 30;
const LESSONS = ["lesson:move", "lesson:aim", "lesson:dock", "lesson:stardust"];
const OPEN = { countFrames: true, fpsCounter: true, viewport: VIEWPORT };

/** Sunflower's flight, enemies cleared and lessons seen, with Map on the Paused card. */
function flightModel() {
  const galaxy = 1;
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [1, 3];
  model.startGalaxy(galaxy);
  playOpening(model);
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
  async function count(screen, idle) {
    const page = ctx.page();
    await page.waitForTimeout(SETTLE_MS);
    const before = await page.evaluate(readFrames);
    await page.waitForTimeout(WINDOW_MS);
    const after = await page.evaluate(readFrames);
    await page.screenshot({ path: `${output}/idle-frames-${screen}.png` });
    report.push({
      idle,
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
      frozen: false,
    });
    const page = ctx.page();
    await page.clock.resume();
    await count("flight", false);
    await visible(page, '[data-ui-navigation="pause"]').click();
    await visible(page, '[data-action="pause-resume"]').waitFor();
    await count("paused", true);
    await visible(page, '[data-action="pause-settings"]').click();
    await visible(page, '[data-action="settings-close"]').waitFor();
    await count("paused-settings", true);
    await visible(page, '[data-action="settings-close"]').click();
    await visible(page, '[data-action="pause-map"]').click();
    await visible(page, '[data-dialog="map"]').waitFor();
    await count("local-map", true);
    await visible(page, '[data-dialog="map"] [data-action="map-galaxies"]').click();
    await visible(page, '[data-dialog="galaxies"]').waitFor();
    await count("galaxy-map", true);
  }
  async function stationScreen() {
    await ctx.openFixture(canonical(stationModel(), "idle-frames-station"), {
      ...OPEN,
      frozen: false,
    });
    await ctx.page().clock.resume();
    await count("station", true);
  }
  async function startScreen() {
    await ctx.openHome(canonical(flightModel(), "idle-frames-start"), OPEN);
    await count("start", true);
  }
  async function earthPage() {
    const reference = { id: "prologue" };
    const [first] = resolveStoryScene(STORY_CONTEXT, reference).pages;
    const page = await ctx.openHome(heldStorySave({ page: first.id, reference }), OPEN);
    await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
    await waitForWarpEnd(page);
    await page.locator(".ada-story-background[data-background]").waitFor({ state: "attached" });
    await count("earth-page", true);
  }

  async function idleFrames() {
    try {
      await startScreen();
      await earthPage();
      await flightScreens();
      await stationScreen();
    } finally {
      save("idle-frames.json", report);
    }
    const shows = (readout, pattern) =>
      readout !== null && !readout.hidden && pattern.test(readout.text);
    const idleText = new RegExp(`^${FPS_IDLE_TEXT}$`, "u");
    assert.deepEqual(
      report
        .filter(({ idle, readout: { after, before }, steps }) =>
          idle
            ? steps === null ||
              steps > IDLE_MAX_STEPS ||
              !shows(before, idleText) ||
              !shows(after, idleText)
            : steps === null || steps < FLIGHT_MIN_STEPS || !shows(after, /^\d+ FPS$/u),
        )
        .map(({ readout, screen, steps }) => ({ readout, screen, steps })),
      [],
      "Idle screens let the game loop sleep with the readout at Idle, and flight keeps running",
    );
  }

  return { "idle-frames": idleFrames };
}
