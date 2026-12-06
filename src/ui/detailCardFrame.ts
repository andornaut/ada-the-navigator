import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";

import { createItemLevelSubtitle } from "./itemDetailContent.ts";
import { createKitCard, presentedFooterActions } from "./kitCard.ts";
import { CARD_CONTENT } from "./layout/index.ts";
import { setFooterAction } from "./modal.ts";
import { createCardNote } from "./prose.ts";

type DetailContentSchema = {
  field: { props: HTMLElement; slots: never };
};

/**
 * The static layout owns the body structure on a Kit card. Each detail tree mounts its keyed
 * actions in the card's pinned footer.
 */
export function createDetailCardFrame(
  root: HTMLElement,
  close: HTMLButtonElement,
  dialog: "resource" | "weapon-detail",
  footerAction: "back" | "close",
) {
  const modal = document.createElement("div");
  modal.className = "ada-modal";
  modal.hidden = true;
  const card = createKitCard(
    document,
    close,
    { id: `ada-card-${dialog}`, size: "small", title: "" },
    () => presentedFooterActions(card.footer),
  );
  card.card.dataset.dialog = dialog;
  const levelSubtitle = createItemLevelSubtitle();
  const description = createCardNote();
  const quantity = document.createElement("div");
  quantity.hidden = true;
  const content = mountLayout<DetailContentSchema>(
    {
      components: {
        field: {
          create: (element) => ({ dispose() {}, element, slots: {}, update() {} }),
          slots: [],
        },
      },
      host: card.body,
    },
    {
      children: [
        { component: "field", key: "level", kind: "component", props: levelSubtitle },
        { component: "field", key: "description", kind: "component", props: description },
        { component: "field", key: "quantity", kind: "component", props: quantity },
      ],
      gap: CARD_CONTENT.gap,
      key: "detail-content",
      kind: "stack",
      padding: 0,
    },
  );
  card.body.classList.add("ada-detail-body");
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
    modal,
    quantity,
  };
}
