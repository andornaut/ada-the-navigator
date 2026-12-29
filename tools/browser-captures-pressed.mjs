import assert from "node:assert/strict";

import { NOTCH_VIEW } from "../src/testing/deviceViews.ts";
import { output, pauseClock, save } from "./browser-support.mjs";

// The pressed-state sets for tools/browser-captures.mjs: each control whose press feedback the
// action root owns, held pressed on the paused clock so no hold fires, in normal and forced
// colours. `pressed-<view>` (views `720x360` and `874x402-notch`, the notched phone with its
// insets) captures the Status pill's Stardust and Shield, an unselected weapon disc, a Ship card
// row, the Ship card's close X held by pointer and by a held Space key, a Local Map tool disc, and
// a Station Shop, Jobs and Projects row and a held job's row. Each capture saves
// pressed-<control>-<view>-<colours>.png of the whole view and, with the game canvas hidden,
// pressed-<control>-<view>-<colours>-html.png. pressed-<view>.json records each capture's control
// box in CSS px, the device pixel ratio and the control's press marks (data-ui-pressed,
// data-weapon-pressed, :active) as shot, for a paired pixel comparison of two revisions.
// Sunflower's flight and its nearest seeded station use canonical saves. `pressed-crash-<view>`
// holds the crash screen's Reload by pointer and by a held Space key, after an error event the
// page dispatches itself, so no page error is reported, and records pressed-crash-<view>.json.

const [
  { GameModel },
  { CONTENT },
  { ECONOMY },
  { supportEntropy },
  { onFixedLayouts },
  { SAVE_RESTORE, restoreSave },
  { ensureStation },
  { flightStationContext, worldStationsNear },
] = await Promise.all([
  import(new URL("../src/model/game/gameModel.ts", import.meta.url)),
  import(new URL("../src/data/content.ts", import.meta.url)),
  import(new URL("../src/data/economy.ts", import.meta.url)),
  import(new URL("../src/testing/launch.ts", import.meta.url)),
  import(new URL("../src/testing/fixedLayouts.ts", import.meta.url)),
  import(new URL("../src/saving/index.ts", import.meta.url)),
  import(new URL("../src/model/flight/index.ts", import.meta.url)),
  import(new URL("../src/model/stations/index.ts", import.meta.url)),
]);

const GALAXY = 1;
const LESSONS = ["lesson:move", "lesson:aim", "lesson:dock", "lesson:stardust"];
/** World units between Ada and the docked station. */
const DOCK_OFFSET = 150;
/** Stardust that affords every Shop row and project donation shown. */
const STARDUST = 2000;
/** Fake clock time each navigation step runs, in ms. */
const STEP_MS = 500;
/** Real time a held press settles before its shot, in ms (CSS transitions run on real time). */
const SETTLE_MS = 300;
/** CSS px around a control's box in its recorded comparison box. */
const MARGIN = 8;
const COLOURS = ["none", "active"];
const VIEWS = {
  "720x360": { insets: false, viewport: { height: 360, width: 720 } },
  [NOTCH_VIEW.name]: { insets: true, viewport: NOTCH_VIEW.viewport },
};

/** Sunflower's flight with its lessons, prologue and opening seen, no enemies, Scattershot owned. */
function flightModel() {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.unlocked = [1, 3];
  model.startGalaxy(GALAXY);
  const flight = model.state.flight;
  assert.ok(flight, "The fixture requires Sunflower's flight");
  model.state.dialogue = null;
  model.state.seenConversations.push(...LESSONS, `arrival:${GALAXY}`);
  // The Paused card offers Map once the prologue and the opening are seen.
  model.state.prologueSeen = true;
  Object.assign(model.state.progress[GALAXY], { introduced: true, opened: true });
  flight.shots = [];
  flight.mines = [];
  flight.velocity = { x: 0, y: 0 };
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
  flight.ownedWeapons = [...new Set([...flight.ownedWeapons, "scattershot"])];
  flight.ammo.scattershot = 20;
  return model;
}

/**
 * Sunflower resolved and docked at its nearest seeded station, with Stardust for every row; `held`
 * holds a delivery job from it to the next station.
 */
function stationModel(held) {
  const model = flightModel();
  const flight = model.state.flight;
  // A resolved chapter offers its community projects.
  Object.assign(model.state.progress[GALAXY], {
    holodisk: true,
    questComplete: true,
    resolved: true,
  });
  model.state.seenConversations.push(`projects:welcome:${GALAXY}`);
  const sites = worldStationsNear(flightStationContext(flight), ECONOMY, GALAXY, 40000, {
    x: 0,
    y: 0,
  }).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  const [issuer, target] = sites;
  assert.ok(issuer && target, "Sunflower has two seeded stations");
  const station = ensureStation(CONTENT, issuer.id, flight);
  flight.player = { x: station.x - DOCK_OFFSET, y: station.y };
  model.state.progress[GALAXY].stations = sites.map(({ id }) => id);
  model.state.docked = issuer.id;
  model.state.economy.stardust = STARDUST;
  if (held) {
    model.state.tasks = {
      [GALAXY]: {
        id: "job:pressed-capture",
        item: "a crate of seedling trays",
        kind: "job",
        reward: 20,
        rewardIsFinal: true,
        station: issuer.id,
        target: { id: target.id, x: target.x, y: target.y },
        type: "delivery",
      },
    };
  }
  return model;
}

/** Runs `step` for each item in turn. */
const inTurn = (items, step) =>
  items.reduce((previous, item) => previous.then(() => step(item)), Promise.resolve());

/** In the page: the control's press marks as shot. */
const pressMarks = (control) => ({
  active: control.matches(":active"),
  focusVisible: control.matches(":focus-visible"),
  uiPressed: control.hasAttribute("data-ui-pressed"),
  weaponPressed: control.hasAttribute("data-weapon-pressed"),
});

/**
 * Builds the pressed-state sets over the runner's helpers: awaitGalaxyArt, fixtureFile,
 * openFixture, openHome, page, phoneInsets and release.
 */
export function pressedCaptures(ctx) {
  function canonical(model, name) {
    const serialized = model.save();
    assert.deepEqual(restoreSave(serialized), model.state, `Canonical restore accepts ${name}`);
    ctx.fixtureFile(name, "Pressed-state capture fixture", serialized);
    return serialized;
  }

  /** Opens a canonical save held still, then lets it step only on the paused clock. */
  async function open(serialized, { insets, viewport }) {
    await ctx.openFixture(serialized, { viewport });
    await ctx.awaitGalaxyArt();
    await ctx.release();
    if (insets) {
      await ctx.phoneInsets();
    }
    await ctx.page().clock.runFor(STEP_MS);
    return ctx.page();
  }

  /** The first shown control matching `selector`. */
  async function shown(page, selector) {
    const control = page.locator(`${selector} >> visible=true`).first();
    await control.waitFor({ state: "visible" });
    const box = await control.boundingBox();
    assert.ok(box, `${selector} is laid out`);
    return { box, control };
  }

  /** Clicks the first shown `selector` by pointer, then steps the clock. */
  async function press(page, selector) {
    const { box } = await shown(page, selector);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.clock.runFor(STEP_MS);
  }

  /** A set at `viewName` that runs `steps(held, view)` and saves `<set>-<viewName>.json`. */
  function pressedSet(set, viewName, steps) {
    const view = VIEWS[viewName];
    const report = [];
    /**
     * Holds `selector`'s first shown control in each colour mode, by pointer (released away from
     * it, so the press cancels) or by a held Space key on the focused control, and saves the view.
     */
    async function held(page, name, selector, { key = false } = {}) {
      await inTurn(COLOURS, async (colours) => {
        await page.emulateMedia({ forcedColors: colours });
        const { box, control } = await shown(page, selector);
        if (key) {
          await page.keyboard.press("Shift");
          await control.focus();
          await page.keyboard.down("Space");
        } else {
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await page.mouse.down();
        }
        await page.waitForTimeout(SETTLE_MS);
        const marks = await control.evaluate(pressMarks);
        const stem = `pressed-${name}-${viewName}-${colours === "active" ? "forced" : "normal"}`;
        const file = `${stem}.png`;
        await page.screenshot({ path: `${output}/${file}` });
        // The flight behind the HUD is not reproducible between runs, so a paired comparison
        // reads the same view with the canvas hidden.
        const html = `${stem}-html.png`;
        const canvas = (visibility) =>
          page.evaluate((shown) => {
            const element = document.querySelector("#game-canvas > canvas");
            if (element) {
              element.style.visibility = shown;
            }
          }, visibility);
        await canvas("hidden");
        await page.screenshot({ path: `${output}/${html}` });
        await canvas("");
        if (key) {
          await page.evaluate(() => document.activeElement?.blur?.());
          await page.keyboard.up("Space");
        } else {
          await page.mouse.move(1, 1);
          await page.mouse.up();
        }
        // Moving away selects the crash screen's text, which the next shot would show.
        await page.evaluate(() => window.getSelection()?.removeAllRanges());
        await page.clock.runFor(STEP_MS);
        const size = page.viewportSize();
        const x = Math.max(0, Math.floor(box.x - MARGIN));
        const y = Math.max(0, Math.floor(box.y - MARGIN));
        report.push({
          box: {
            height: Math.min(size.height, Math.ceil(box.y + box.height + MARGIN)) - y,
            width: Math.min(size.width, Math.ceil(box.x + box.width + MARGIN)) - x,
            x,
            y,
          },
          colours,
          control: name,
          file,
          html,
          marks,
          selector,
        });
      });
      await page.emulateMedia({ forcedColors: "none" });
    }

    return async () => {
      try {
        await steps(held, view);
      } finally {
        save(`${set}-${viewName}.json`, {
          devicePixelRatio: view.insets ? NOTCH_VIEW.devicePixelRatio : 1,
          report,
          view: viewName,
        });
      }
    };
  }

  const row = ":not(:disabled,[data-state=unaffordable],[data-state=inUse])";
  async function controls(held, view) {
    await flight(held, view);
    await station(held, view);
    await heldJob(held, view);
  }
  async function flight(held, view) {
    const page = await open(canonical(flightModel(), "pressed-flight"), view);
    await held(page, "status-stardust", ".ada-controls .ada-status button.ada-resource");
    await held(page, "status-shield", ".ada-controls button.ada-shield");
    await held(
      page,
      "weapon-disc",
      '.ada-weapon-group > button.ada-weapon:not([data-state="selected"])',
    );
    await press(page, '[data-ui-navigation="pause"]');
    await press(page, '[data-action="pause-ship"]');
    await held(page, "ship-row", '[data-dialog="ship"] .ada-ship-row:not(:disabled)');
    const closeX = '[data-dialog="ship"] [data-action="close-ship"]';
    await held(page, "close-x", closeX);
    await held(page, "close-x-keyboard", closeX, { key: true });
    await press(page, closeX);
    await press(page, '[data-action="pause-map"]');
    await held(
      page,
      "map-tool",
      '[data-dialog="map"] .ada-map-tool-group > .ada-map-tool:not(:disabled)',
    );
  }

  async function station(held, view) {
    const page = await open(canonical(stationModel(false), "pressed-station"), view);
    await press(page, '[data-station] [data-action="open-shop"]');
    // Paint swatches load over the network, in real time.
    await page.waitForTimeout(1000);
    await held(page, "shop-row", `[data-shop-stock] .ada-shop-row${row}`);
    await press(page, '[data-station] [data-action="open-jobs"]');
    await held(page, "jobs-row", `.ada-job-list .ada-job-row${row}`);
    // A narrow view shows Projects beside Jobs, without its own page.
    const projects = '[data-station] [data-action="open-projects"]';
    if (await page.locator(`${projects} >> visible=true`).count()) {
      await press(page, projects);
    }
    await held(page, "projects-row", `.ada-station-projects .ada-shop-row${row}`);
  }

  async function heldJob(held, view) {
    const page = await open(canonical(stationModel(true), "pressed-station-held"), view);
    await press(page, '[data-station] [data-action="open-jobs"]');
    await held(page, "held-job-row", '.ada-job-list .ada-job-row[data-state="inUse"]');
  }

  /** The crash screen over the start screen, its Reload held. */
  async function crash(held, { insets, viewport }) {
    const page = await ctx.openHome(canonical(flightModel(), "pressed-crash"), { viewport });
    await page.locator('[data-action="continue"] >> visible=true').first().waitFor();
    await pauseClock(page);
    if (insets) {
      await ctx.phoneInsets();
    }
    await page.evaluate(() => {
      const error = new Error("Pressed capture crash");
      window.dispatchEvent(new ErrorEvent("error", { error, message: error.message }));
    });
    await page.clock.runFor(STEP_MS);
    const reload = '.crash .crash-button[data-ui-button-role="primary"]';
    await held(page, "crash-reload", reload);
    await held(page, "crash-reload-keyboard", reload, { key: true });
  }

  return Object.fromEntries(
    Object.keys(VIEWS).flatMap((viewName) => [
      [`pressed-${viewName}`, pressedSet("pressed", viewName, controls)],
      [`pressed-crash-${viewName}`, pressedSet("pressed-crash", viewName, crash)],
    ]),
  );
}
