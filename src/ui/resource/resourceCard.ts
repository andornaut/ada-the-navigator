import type { ControlAvailability } from "@andornaut/game-kit/runtime/ui/controlPresentation";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";

import {
  assertAdaActionBindings,
  assertAdaActionMetadata,
  inCurrentView,
} from "../actions/index.ts";
import { createDetailCardFrame } from "../detailCardFrame.ts";
import { detailCount, renderDetailQuantity } from "../detailQuantity.ts";
import { renderItemDetailDescription, renderItemDetailHeader } from "../itemDetailContent.ts";
import { SCROLL } from "../layout/index.ts";
import { readViewUnit } from "../layoutDom/index.ts";
import { createAdaLayoutPorts } from "../layoutTree.ts";
import { withIconLevel } from "../levelPips.ts";
import type { MarkerDetailUse } from "../markerDetailUse.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createModalLayer } from "../modalLayer.ts";
import { createCardNote } from "../prose.ts";
import {
  type ResourceAction,
  type ResourceLayoutData,
  type ResourceLayoutSchema,
  resourceTree,
} from "./resourceTree.ts";

export interface ResourceDetails {
  readonly icon?: HTMLElement;
  readonly level?: number | undefined;
  readonly count?: number;
  readonly quantity?: string;
  readonly levelSubtitle?: string | undefined;
  readonly quests?: { readonly label: string; readonly onOpen: () => void };
  readonly tracking?: { readonly label: () => string | null; readonly toggle: () => boolean };
  readonly use?: MarkerDetailUse;
}

let nextResourceCardId = 0;

/** Resource descriptions share the standard modal frame and pause lifecycle. */
export function createResourceCard(
  root: HTMLElement,
  options: {
    readonly backLabel?: string;
    readonly closeLabel: string;
    readonly onOpenChange: (open: boolean) => void;
  },
) {
  let disposed = false;
  const dismissLabel = options.backLabel ?? options.closeLabel;
  const headerBinding = createStandardCloseAction(root, "close-resource", options.closeLabel, {
    current: (button) =>
      !disposed &&
      !modal.hidden &&
      inCurrentView(root, button) &&
      availability("close-resource").kind === "available",
    run: () => close(),
    slopPx: (button) => SCROLL.dragThreshold * readViewUnit(button),
    slopThreshold: SCROLL.dragThreshold,
  });
  const frame = createDetailCardFrame(
    root,
    headerBinding.element,
    "resource",
    options.backLabel === undefined ? "close" : "back",
  );
  const { actions, card, description, levelSubtitle, modal, quantity } = frame;
  let visible = false;
  const layer = createModalLayer(modal);
  let leaveView: (() => void) | undefined;
  let headerIcon: HTMLElement | undefined;
  let quantityIcon: HTMLElement | undefined;
  let returnFocus: HTMLElement | null = null;
  let openQuests: (() => void) | undefined;
  let tracking: ResourceDetails["tracking"];
  let trackingLabel: string | null = null;
  let use: MarkerDetailUse | undefined;
  let useLabel: string | null = null;
  const useReason = createCardNote();
  useReason.id = `ada-resource-use-reason-${nextResourceCardId++}`;
  useReason.hidden = true;
  card.body.append(useReason);
  let data: ResourceLayoutData = { closeLabel: dismissLabel, description: "", title: "" };
  const close = () => {
    if (modal.hidden) {
      return;
    }
    visible = false;
    tracking = undefined;
    modal.hidden = true;
    use = undefined;
    if (useLabel !== null) {
      useLabel = null;
      mounted.update(resourceTree(data, trackingLabel));
    }
    leaveView?.();
    leaveView = undefined;
    options.onOpenChange(false);
    if (returnFocus && document.activeElement !== returnFocus) {
      focusTarget(returnFocus);
    }
    returnFocus = null;
  };
  const availability = (action: ResourceAction): ControlAvailability | { kind: "disabled" } =>
    disposed ||
    !visible ||
    (action === "resource-quests" && !openQuests) ||
    (action === "resource-track" && trackingLabel === null)
      ? { kind: "omitted" }
      : action === "resource-use" && use?.reason?.()
        ? { kind: "disabled" }
        : { kind: "available" };
  const showQuests = () => {
    if (!openQuests || modal.hidden) {
      return;
    }
    openQuests();
    returnFocus = null;
    close();
  };
  const toggleTracking = () => {
    const port = tracking;
    const current = data;
    if (!port) {
      return;
    }
    // A marker may disappear after its action has been presented.
    const label = port.label();
    if (label !== null) {
      port.toggle();
    }
    if (disposed || !visible || tracking !== port || data !== current) {
      return;
    }
    const next = label === null ? null : port.label();
    if (next !== trackingLabel) {
      trackingLabel = next;
      mounted.update(resourceTree(data, trackingLabel, useLabel));
      card.fit();
    }
  };
  const updateUse = (label: string | null) => {
    const reason = (label && use?.reason?.()) || "";
    if (label === useLabel && reason === useReason.textContent) {
      return;
    }
    const button = actions.querySelector('[data-action="resource-use"]');
    const focused = button !== null && document.activeElement === button;
    useLabel = label;
    useReason.textContent = reason;
    useReason.hidden = !reason;
    mounted.update(resourceTree(data, trackingLabel, useLabel));
    const next = actions.querySelector('[data-action="resource-use"]');
    if (reason) {
      next?.setAttribute("aria-describedby", useReason.id);
    } else {
      next?.removeAttribute("aria-describedby");
    }
    card.fit();
    if (focused) {
      focusTarget(dismiss);
    }
  };
  const refreshUse = () => {
    if (use) {
      updateUse(use.label());
    }
  };
  const runUse = () => {
    const port = use;
    if (!port || useLabel === null || modal.hidden) {
      return;
    }
    const label = port.label();
    if (port !== use || modal.hidden) {
      return;
    }
    if (label !== useLabel || port.reason?.()) {
      updateUse(label);
      return;
    }
    close();
    port.run();
  };
  const ports = createAdaLayoutPorts<ResourceAction>({
    actionRoot: root,
    actions: new Map([
      ["close-resource", close],
      ["dismiss-resource", close],
      ["resource-quests", showQuests],
      ["resource-track", toggleTracking],
      ["resource-use", runUse],
    ]),
    availability,
  });
  let rendered: ResourceLayoutData | undefined;
  const renderContent = (data: ResourceLayoutData) => {
    if (rendered === data) {
      return;
    }
    rendered = data;
    renderItemDetailHeader(card.title, data.title, headerIcon);
    renderItemDetailDescription(levelSubtitle, data.levelSubtitle ?? "");
    renderItemDetailDescription(description, data.description);
    renderDetailQuantity(quantity, quantityIcon, data.quantity, data.title);
  };
  const mounted = mountLayout<ResourceLayoutSchema>(
    {
      components: {
        ...ports.components,
        resource: {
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
    resourceTree(data),
  );
  assertAdaActionMetadata(modal);
  const dismiss = actions.querySelector<HTMLButtonElement>('[data-action="dismiss-resource"]')!;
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
      openQuests = undefined;
      tracking = undefined;
      use = undefined;
    },
    isOpen: () => !modal.hidden,
    open(title: string, text: string, origin: HTMLElement, details: ResourceDetails = {}) {
      returnFocus = origin;
      headerIcon = details.icon && withIconLevel(document, details.level, details.icon);
      quantityIcon =
        details.quantity === undefined
          ? (details.icon?.cloneNode(true) as HTMLElement | undefined)
          : undefined;
      const amount =
        details.quantity ?? (details.count === undefined ? undefined : detailCount(details.count));
      openQuests = details.quests?.onOpen;
      tracking = details.tracking;
      trackingLabel = tracking?.label() ?? null;
      use = details.use;
      useLabel = use?.label() ?? null;
      useReason.textContent = "";
      useReason.hidden = true;
      visible = true;
      data = {
        closeLabel: dismissLabel,
        description: text,
        levelSubtitle: details.levelSubtitle,
        title,
        ...(amount === undefined ? {} : { quantity: amount }),
        ...(details.quests ? { questsLabel: details.quests.label } : {}),
      };
      mounted.update(resourceTree(data, trackingLabel, useLabel));
      refreshUse();
      assertAdaActionMetadata(modal);
      assertAdaActionBindings(modal);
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
      if (document.activeElement !== dismiss) {
        focusTarget(dismiss);
      }
      options.onOpenChange(true);
    },
    refreshUse,
  };
}
