import type { ControlAvailability } from "@andornaut/game-kit/runtime/ui/controlPresentation";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";

import { adaActions, inCurrentView } from "../actions/index.ts";
import { createDetailCardFrame } from "../detailCardFrame.ts";
import { createAdaLayoutPorts } from "../layoutTree.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createModalLayer } from "../modalLayer.ts";
import {
  renderUpgradeableItemDetail,
  type UpgradeableItemDetail,
} from "../upgradeableItemDetail.ts";
import {
  type WeaponDetailAction,
  type WeaponDetailData,
  type WeaponDetailSchema,
  weaponDetailTree,
} from "./weaponDetailTree.ts";

/** Owns the modal lifecycle for upgradeable weapons and equipment. */
export function createWeaponDetailCard(
  root: HTMLElement,
  options: {
    readonly backLabel?: string;
    readonly closeLabel: string;
    readonly onOpenChange: (open: boolean) => void;
  },
) {
  let disposed = false;
  const dismissLabel = options.backLabel ?? options.closeLabel;
  const headerBinding = createStandardCloseAction(root, "close-weapon-detail", options.closeLabel, {
    current: (button) =>
      !disposed &&
      !modal.hidden &&
      inCurrentView(root, button) &&
      availability().kind === "available",
    run: () => close(),
  });
  const frame = createDetailCardFrame(
    root,
    headerBinding.element,
    "weapon-detail",
    options.backLabel === undefined ? "close" : "back",
    options.backLabel === undefined ? undefined : "ada-card-ship-item-detail",
  );
  const { actions, card, description, maxed, modal, quantity } = frame;
  let visible = false;
  const layer = createModalLayer(modal);
  let leaveView: (() => void) | undefined;
  let returnFocus: HTMLElement | null = null;
  const close = () => {
    if (modal.hidden) {
      return;
    }
    visible = false;
    modal.hidden = true;
    leaveView?.();
    leaveView = undefined;
    options.onOpenChange(false);
    if (returnFocus && document.activeElement !== returnFocus) {
      focusTarget(returnFocus);
    }
    returnFocus = null;
  };
  const availability = (): ControlAvailability =>
    disposed || !visible || !inCurrentView(root, card.card)
      ? { kind: "omitted" }
      : { kind: "available" };
  const ports = createAdaLayoutPorts<WeaponDetailAction>({
    actionRoot: root,
    actions: new Map([
      ["close-weapon-detail", close],
      ["dismiss-weapon-detail", close],
    ]),
    availability,
  });
  const renderContent = (data: WeaponDetailData) => {
    if (data.detail) {
      renderUpgradeableItemDetail({ description, maxed, quantity, title: card.title }, data.detail);
    }
  };
  const mounted = mountLayout<WeaponDetailSchema>(
    {
      components: {
        ...ports.components,
        weaponDetail: {
          create(data) {
            renderContent(data);
            return {
              dispose: frame.dispose,
              element: card.frame,
              slots: { footer: actions },
              update: renderContent,
            };
          },
          slots: ["footer"],
        },
      },
      host: modal,
    },
    weaponDetailTree({ closeLabel: dismissLabel }),
  );
  adaActions(root).assertBound(modal);
  const dismiss = actions.querySelector<HTMLButtonElement>(
    '[data-action="dismiss-weapon-detail"]',
  )!;
  return {
    close,
    dispose() {
      disposed = true;
      layer.dispose();
      leaveView = undefined;
      headerBinding.dispose();
      mounted.dispose();
      modal.remove();
      returnFocus = null;
    },
    isOpen: () => !modal.hidden,
    open(detail: UpgradeableItemDetail, origin: HTMLElement) {
      returnFocus = origin;
      visible = true;
      mounted.update(weaponDetailTree({ closeLabel: dismissLabel, detail }));
      adaActions(root).assertBound(modal);
      modal.hidden = false;
      card.fit();
      leaveView ??= layer.open(
        {
          backdrop: modal,
          close,
          focus: dismiss,
          isolation: "dialog",
          restore: () => returnFocus,
        },
        card.card,
      );
      options.onOpenChange(true);
    },
  };
}
