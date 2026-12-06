import { capTop, TYPE } from "./layout/index.ts";
import { frameBoxIn } from "./layoutDom/frameBox.ts";

/** The first visible group, including any inset from its layout container to its paint. */
export function cardBodyInkTop(unit: number, body: HTMLElement): number | undefined {
  for (const child of body.children as HTMLCollectionOf<HTMLElement>) {
    if (child.getClientRects().length === 0) {
      continue;
    }
    const top = (frameBoxIn(body, child).y + (body.scrollTop || 0)) / unit;
    if (child.dataset.inkTop !== undefined) {
      return top + Number(child.dataset.inkTop);
    }
    if (
      child.hasAttribute("data-card-contents") ||
      ["ui-layout-columns", "ui-layout-row", "ui-layout-stack"].some((name) =>
        child.classList.contains(name),
      )
    ) {
      const inner = cardBodyInkTop(unit, child);
      if (inner !== undefined) {
        return top + inner;
      }
      continue;
    }
    if (child.classList.contains("ada-prose") || child.tagName === "P") {
      return top + capTop(TYPE.body);
    }
    if (child.tagName === "H3") {
      return top + capTop(TYPE.label);
    }
    return top;
  }
  return undefined;
}
