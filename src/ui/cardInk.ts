import { capTop } from "@andornaut/game-kit/runtime/text/fontFace";
import type { FrameAxes } from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";

import { TYPE, UI_FONT_FACE } from "./layout/index.ts";
import { frameBoxIn } from "./layoutDom/frameBox.ts";

/** The first visible group, including any inset from its layout container to its paint. */
export function cardBodyInkTop(
  axes: FrameAxes,
  unit: number,
  body: HTMLElement,
): number | undefined {
  const parallel =
    body.dataset.cardContents === "row" ||
    body.classList.contains("ui-layout-row") ||
    body.classList.contains("ui-layout-columns");
  let first: number | undefined;
  for (const child of body.children as HTMLCollectionOf<HTMLElement>) {
    if (child.hasAttribute("data-card-ink-skip") || child.getClientRects().length === 0) {
      continue;
    }
    const top = (frameBoxIn(axes, body, child).y + (body.scrollTop || 0)) / unit;
    let inset = 0;
    if (child.dataset.inkTop !== undefined) {
      inset = Number(child.dataset.inkTop);
    } else if (
      child.hasAttribute("data-card-contents") ||
      ["ui-layout-columns", "ui-layout-row", "ui-layout-stack"].some((name) =>
        child.classList.contains(name),
      )
    ) {
      const inner = cardBodyInkTop(axes, unit, child);
      if (inner === undefined) {
        continue;
      }
      inset = inner;
    } else if (child.classList.contains("ada-prose") || child.tagName === "P") {
      inset = capTop(UI_FONT_FACE, TYPE.body);
    } else if (child.tagName === "H3") {
      inset = capTop(UI_FONT_FACE, TYPE.label);
    }
    const inkTop = top + inset;
    if (!parallel) {
      return inkTop;
    }
    first = Math.min(first ?? inkTop, inkTop);
  }
  return first;
}
