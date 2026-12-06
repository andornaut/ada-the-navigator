import { capTop, TYPE } from "./layout/index.ts";

/** The first visible group, and the inset from its box to the ink the heading faces. */
export function cardBodyInkTop(body: HTMLElement): number | undefined {
  const first = Array.from(body.children).find((child) => child.getClientRects().length > 0) as
    HTMLElement | undefined;
  if (first?.classList.contains("ui-layout-stack")) {
    return cardBodyInkTop(first);
  }
  if (first?.classList.contains("ada-prose")) {
    return capTop(TYPE.body);
  }
  return first ? Number(first.dataset.inkTop ?? 0) : undefined;
}
