/**
 * Inspect each fitted item in its actual text column. Scrolling the card does not hide an item.
 * The page-level query lets a selector name the dialog itself, as the Station confirmation's does.
 */
export function measureJobCopy(page) {
  return page
    .locator(
      [
        ".ada-job-row .ada-shop-level",
        "[data-dialog=confirm][data-job] .ada-confirm-about",
        "[data-job-quest] .ada-quest-description",
        "[data-job-quest] .ada-quest-requirement",
      ].join(","),
    )
    .filter({ visible: true })
    .evaluateAll((items) => {
      const turned = ["90", "-90"].includes(document.documentElement.dataset.frameTurn);
      return items
        .filter(
          (item) =>
            !item.closest("[inert],[aria-hidden=true]") &&
            item.closest("[role=dialog]")?.getAttribute("aria-modal") === "true",
        )
        .map((item) => {
          // Count the label's lines after its siblings (icon, Repeatable badge or count) take space.
          const label =
            item.querySelector(".ada-job-goal") ??
            item.querySelector(":scope > span:not(.ada-completion)") ??
            item;
          const textBox = item.matches(".ada-quest-requirement,.ada-job-detail") ? label : item;
          const style = getComputedStyle(textBox);
          const lineHeight = parseFloat(style.lineHeight);
          const range = document.createRange();
          const walker = document.createTreeWalker(textBox, NodeFilter.SHOW_TEXT);
          const centres = [];
          let widestFragment = 0;
          while (walker.nextNode()) {
            if (!walker.currentNode.textContent.trim()) {
              continue;
            }
            range.selectNodeContents(walker.currentNode);
            for (const box of range.getClientRects()) {
              if (box.width && box.height) {
                widestFragment = Math.max(widestFragment, turned ? box.height : box.width);
                centres.push(turned ? (box.left + box.right) / 2 : (box.top + box.bottom) / 2);
              }
            }
          }
          const lines = [];
          for (const centre of centres.sort((a, b) => a - b)) {
            if (!lines.length || centre - lines.at(-1) > lineHeight / 2) {
              lines.push(centre);
            }
          }
          const clipped = [item, ...item.querySelectorAll("*")].some((node) => {
            const { overflowX, overflowY } = getComputedStyle(node);
            if (["hidden", "clip"].includes(overflowX) && node.scrollWidth > node.clientWidth + 1) {
              return true;
            }
            if (!["hidden", "clip"].includes(overflowY) || !node.contains(textBox)) {
              return false;
            }
            // Font ink can extend beyond a single line box. Detect a hidden line by its centre.
            const rect = node.getBoundingClientRect();
            return lines.some((centre) =>
              turned
                ? centre < rect.left || centre > rect.right
                : centre < rect.top || centre > rect.bottom,
            );
          });
          const owner = item.closest("[data-job],[data-job-quest]");
          return {
            clipped,
            id: owner.dataset.job ?? owner.dataset.jobQuest,
            widestFragment,
            lines: lines.length,
            surface: item.className,
            text: item.innerText.trim(),
            width: textBox.clientWidth,
          };
        });
    });
}
