import assert from "node:assert/strict";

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
  const image = await page.screenshot(options);
  assert.deepEqual(
    overflow,
    [],
    `Modal title exceeds two lines in ${options.path}: ${JSON.stringify(overflow)}`,
  );
  return image;
}
