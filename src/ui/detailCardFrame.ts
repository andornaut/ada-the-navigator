import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";

import { createItemLevelSubtitle } from "./itemDetailContent.ts";
import { createKitCard, presentedFooterActions } from "./kitCard.ts";
import { CARD_CONTENT } from "./layout/index.ts";
import { setFooterAction } from "./modal.ts";
import { createCardNote } from "./prose.ts";

type DetailContentSchema = {
  field: { props: HTMLElement; slots: never };
};

export function mountDetailContent(host: HTMLElement, fields: readonly HTMLElement[]) {
  host.classList.add("ada-detail-body");
  return mountLayout<DetailContentSchema>(
    {
      components: {
        field: {
          create: (element) => ({ dispose() {}, element, slots: {}, update() {} }),
          slots: [],
        },
      },
      host,
    },
    {
      children: fields.map((element, index) => ({
        component: "field",
        key: String(index),
        kind: "component",
        props: element,
      })),
      gap: CARD_CONTENT.gap,
      key: "detail-content",
      kind: "stack",
      padding: 0,
    },
  );
}

/**
 * The static layout owns the body structure on a Kit card. Each detail tree mounts its keyed
 * actions in the card's pinned footer.
 */
export function createDetailCardFrame(
  root: HTMLElement,
  close: HTMLButtonElement,
  dialog: "resource" | "weapon-detail",
  footerAction: "back" | "close",
  id = `ada-card-${dialog}`,
) {
  const modal = document.createElement("div");
  modal.className = "ada-modal";
  modal.hidden = true;
  // A target's actions (Quest, Track or Untrack, Use, Close) take two equal columns when four show
  // or when they do not fit one row (art/layout.md "Target details").
  const card = createKitCard(
    document,
    close,
    {
      ...(dialog === "resource" && { footerGrid: { cellWidth: "fill", columns: 2, from: 4 } }),
      id,
      size: "small",
      title: "",
    },
    () => presentedFooterActions(card.footer),
  );
  card.card.dataset.dialog = dialog;
  const levelSubtitle = createItemLevelSubtitle();
  const description = createCardNote();
  const maxed = createCardNote();
  maxed.classList.add("ada-detail-maxed");
  maxed.hidden = true;
  const quantity = document.createElement("div");
  quantity.hidden = true;
  const content = mountDetailContent(card.body, [
    levelSubtitle,
    description,
    ...(dialog === "weapon-detail" ? [maxed] : []),
    quantity,
  ]);
  const actions = card.footer;
  setFooterAction(footerAction, actions);
  modal.append(card.frame);
  root.append(modal);
  return {
    actions,
    card,
    description,
    dispose() {
      content.dispose();
      card.dispose();
    },
    levelSubtitle,
    maxed,
    modal,
    quantity,
  };
}
