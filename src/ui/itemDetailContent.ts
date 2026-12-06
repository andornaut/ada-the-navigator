import { fill } from "../model/index.ts";
import { createCardNote } from "./prose.ts";

export interface ItemDetail {
  readonly name: string;
  readonly level?: number;
  readonly levelSubtitle?: string | undefined;
  readonly quantity?: string;
  readonly description: string | readonly string[];
}

export function renderItemDetailHeader(title: HTMLElement, name: string, icon?: HTMLElement): void {
  const label = document.createElement("span");
  label.textContent = name;
  title.classList.add("ada-detail-header");
  title.replaceChildren(...(icon ? [icon] : []), label);
}

export function renderItemDetailDescription(
  description: HTMLElement,
  text: ItemDetail["description"],
): void {
  description.hidden = text.length === 0;
  if (typeof text === "string") {
    description.textContent = text;
    return;
  }
  description.replaceChildren(
    ...text.map((line) => {
      const paragraph = document.createElement("span");
      paragraph.style.display = "block";
      paragraph.textContent = line;
      return paragraph;
    }),
  );
}

export function itemDetailName(item: ItemDetail): string {
  return item.quantity ? `${item.name} [${item.quantity}]` : item.name;
}

export function itemLevelSubtitle(
  template: string | undefined,
  level: number | undefined,
  max: number,
): string | undefined {
  if (
    !template ||
    level === undefined ||
    !Number.isInteger(level) ||
    max < 2 ||
    level < 1 ||
    level > max
  ) {
    return undefined;
  }
  return fill(template, { level, max });
}

export function createItemLevelSubtitle(text = ""): HTMLParagraphElement {
  const subtitle = createCardNote();
  subtitle.classList.add("ada-detail-level");
  renderItemDetailDescription(subtitle, text);
  return subtitle;
}

export function itemDetailProse(text: ItemDetail["description"]): HTMLParagraphElement {
  const description = createCardNote();
  description.classList.add("ada-shop-item-description");
  renderItemDetailDescription(description, text);
  return description;
}
