import assert from "node:assert/strict";

import { NOTCH_VIEW } from "../src/testing/deviceViews.ts";
import { output, save } from "./browser-support.mjs";

// The Settings card for tools/browser-captures.mjs (art/layout.md "Settings card"): the `settings`
// set shows it at 720x360 and on the notched phone, with Install offered and without. It saves
// settings-<view>-<install or plain>.png and settings.json, and fails when the body or the rows
// scroll, a footer part comes within 8 of a button, or a choice does not show its note.

const VIEWS = [
  { insets: true, name: NOTCH_VIEW.name, viewport: NOTCH_VIEW.viewport },
  { insets: false, name: "720x360", viewport: { height: 360, width: 720 } },
];
/** The least space between the footer's text and a button, in base px. */
const FOOTER_GAP = 8;

/** The open card's boxes, in base px from its top left. */
function geometry(card) {
  const unit = Number(getComputedStyle(card).getPropertyValue("--ada-unit"));
  const origin = card.getBoundingClientRect();
  const box = (element) => {
    const { height, width, x, y } = element.getBoundingClientRect();
    return {
      height: height / unit,
      width: width / unit,
      x: (x - origin.x) / unit,
      y: (y - origin.y) / unit,
    };
  };
  const overflow = (selector) => {
    const element = card.querySelector(selector);
    return element.scrollHeight - element.clientHeight;
  };
  return {
    buttons: [...card.querySelectorAll(".ada-action-footer button")].map(box),
    body: { style: card.style.cssText },
    card: box(card),
    end: box(card.querySelector(".ada-build-end")),
    overflow: { body: overflow(".ui-modal-body"), rows: overflow(".ada-settings-rows") },
    rows: [...card.querySelectorAll("[data-setting]")].map((row) => ({
      setting: row.dataset.setting,
      ...box(row),
    })),
    start: box(card.querySelector(".ada-build-start")),
    track: box(card.querySelector(".ada-choice")),
  };
}

/** Builds the set over the runner's fixture helpers (tools/browser-captures.mjs). */
export function settingsCaptures({ openHome, page: currentPage, phoneInsets }) {
  async function capture(view, install) {
    await openHome(null, { viewport: view.viewport });
    const page = currentPage();
    if (view.insets) {
      await phoneInsets();
    }
    await page.clock.resume();
    if (!install) {
      // An installed game offers no Install.
      await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
    }
    await page.locator('[data-ui-navigation="menu"]').click();
    await page.locator('[data-action="pause-settings"]').click();
    const card = page.locator('[data-dialog="settings"]');
    await card.waitFor({ state: "visible" });
    const choose = async (difficulty) => {
      await card.locator(`[data-difficulty="${difficulty}"]`).click();
      return card.locator(".ada-difficulty > .ada-setting-note").textContent();
    };
    const notes = [await choose("hard"), await choose("easy")];
    await page.waitForTimeout(300);
    const name = `settings-${view.name}-${install ? "install" : "plain"}`;
    await page.screenshot({ path: `${output}/${name}.png` });
    return { install, name, notes, ...(await card.evaluate(geometry)) };
  }

  return {
    async settings() {
      const report = [];
      try {
        // One renderer at a time.
        await VIEWS.flatMap((view) => [true, false].map((install) => [view, install])).reduce(
          async (previous, [view, install]) => {
            await previous;
            report.push(await capture(view, install));
          },
          Promise.resolve(),
        );
      } finally {
        save("settings.json", report);
      }
      assert.deepEqual(
        report.filter(
          ({ buttons, end, install, notes, overflow, start }) =>
            buttons.length !== (install ? 2 : 1) ||
            overflow.body !== 0 ||
            overflow.rows !== 0 ||
            notes[0] === notes[1] ||
            Math.min(...buttons.map(({ x }) => x)) - (start.x + start.width) < FOOTER_GAP - 0.1 ||
            end.x - Math.max(...buttons.map(({ width, x }) => x + width)) < FOOTER_GAP - 0.1,
        ),
        [],
        "Settings fits both views without scrolling, its footer text clear of the buttons",
      );
    },
  };
}
