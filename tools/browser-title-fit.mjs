import assert from "node:assert/strict";

import { measureJobCopy } from "./browser-job-copy.mjs";

/** Qualify visible modal headings and retain their screenshot if a title needs shorter copy. */
export async function capturePage(page, options) {
  const overflow = await page
    .getByRole("dialog")
    .getByRole("heading")
    .and(page.locator("[data-title-overflow]:visible"))
    .evaluateAll((headings) =>
      headings.map((heading) => ({
        id: heading.id,
        lines: heading.dataset.titleOverflow,
        text: heading.textContent.trim(),
      })),
    );
  const copyErrors = (await measureJobCopy(page)).filter((item) => item.lines > 2 || item.clipped);
  const image = await page.screenshot(options);
  assert.deepEqual(
    overflow,
    [],
    `Modal title exceeds two lines in ${options.path}: ${JSON.stringify(overflow)}`,
  );
  assert.deepEqual(
    copyErrors,
    [],
    `Job copy does not fit in ${options.path}: ${JSON.stringify(copyErrors)}`,
  );
  return image;
}
