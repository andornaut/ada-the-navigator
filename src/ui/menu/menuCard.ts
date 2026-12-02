import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";

import { assertAdaActionBindings, assertAdaActionMetadata } from "../actions/index.ts";
import { createKitCard } from "../kitCard.ts";
import { SCROLL, SPACING, STACK_BUTTON_GAP, units } from "../layout/index.ts";
import { readViewUnit, VIEW_SCALE_EVENT } from "../layoutDom/index.ts";
import { createAdaLayoutPorts } from "../layoutTree.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createModalLayer } from "../modalLayer.ts";
import { retainModalUnderlay } from "../modalUnderlay.ts";
import {
  type MenuAction,
  type MenuContext,
  type MenuControlAction,
  type MenuLayoutSchema,
  menuTree,
} from "./menuTree.ts";

export { type MenuAction, menuActions, type MenuContext } from "./menuTree.ts";

export interface MenuOptions {
  readonly closeLabel: string;
  readonly labels: Readonly<Record<MenuAction, string>>;
  readonly onAction: (action: MenuAction, returnToMenu: () => void) => void;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
}

/** Navigation only. No story, flight or save action is invoked to open, close or return. */
export function createMenuCard(root: HTMLElement, options: MenuOptions) {
  const modal = document.createElement("div");
  modal.className = "ada-modal";
  modal.hidden = true;
  const treeData = (context: MenuContext) => ({
    ...options,
    context,
  });
  const initialTree = menuTree(treeData("nonplay"));
  let disposed = false;
  const { closeAction, closeLabel, size, title } = initialTree.props;
  const headerClose = createStandardCloseAction(root, closeAction, closeLabel, {
    current: () => !disposed,
    run: () => close(),
    slopPx: (button) => SCROLL.dragThreshold * readViewUnit(button),
    slopThreshold: SCROLL.dragThreshold,
  });
  // The Menu's actions fill the Kit card's body; it has no footer.
  const card = createKitCard(
    root.ownerDocument,
    headerClose.element,
    { id: "ada-card-menu", size, title },
    () => [],
  );
  card.card.dataset.dialog = "menu";
  modal.append(card.frame);
  const view = root.ownerDocument.defaultView;
  const fitActionStack = () => {
    if (modal.hidden) {
      return;
    }
    const actions = card.body.querySelector<HTMLElement>(".ui-layout-stack");
    if (actions) {
      actions.style.rowGap = "";
    }
    card.fit();
    // The Kit card's scroll body, which holds the content box, overflows once the card meets
    // the modal's room.
    const scroll = card.body.parentElement!;
    const overflow = scroll.scrollHeight - scroll.clientHeight;
    const gaps = (actions?.childElementCount ?? 0) - 1;
    if (!actions || overflow <= 0 || gaps <= 0) {
      return;
    }
    // Fit complete native faces with compact gaps, then lay the card out at the shorter stack.
    const shortage = Math.ceil(overflow / readViewUnit(actions));
    const savedPerGap = Math.min(STACK_BUTTON_GAP - SPACING.rowGap, Math.ceil(shortage / gaps));
    actions.style.rowGap = units(STACK_BUTTON_GAP - savedPerGap);
    card.fit();
  };
  const audit = () => {
    assertAdaActionMetadata(modal);
    if (modal.isConnected) {
      assertAdaActionBindings(modal);
    }
  };
  let context: MenuContext = "nonplay";
  let origin: HTMLElement | undefined;
  let returnAction: MenuAction | undefined;
  let releaseUnderlay: (() => void) | undefined;
  let layout: ReturnType<typeof mountLayout<MenuLayoutSchema>> | undefined;
  let leave: (() => void) | undefined;
  let layer: ReturnType<typeof createModalLayer> | undefined;
  const hide = (notify = true) => {
    if (modal.hidden) {
      return;
    }
    leave?.();
    leave = undefined;
    layer?.dispose();
    layer = undefined;
    modal.hidden = true;
    if (notify) {
      options.onOpenChange(false);
    }
  };
  const close = () => {
    releaseUnderlay?.();
    releaseUnderlay = undefined;
    if (modal.hidden) {
      return;
    }
    hide();
    if (origin) {
      focusTarget(origin);
    }
  };
  const open = (opener?: HTMLElement) => {
    if (disposed || !modal.hidden) {
      return;
    }
    releaseUnderlay?.();
    releaseUnderlay = undefined;
    if (opener) {
      origin = opener;
    }
    root.append(modal);
    modal.hidden = false;
    layout?.dispose();
    layout = mountLayout<MenuLayoutSchema>(
      {
        components: {
          ...ports.components,
          menu: {
            create() {
              return {
                dispose() {},
                element: card.frame,
                slots: { actions: card.body },
                update() {},
              };
            },
            slots: ["actions"],
          },
        },
        host: modal,
      },
      menuTree(treeData(context)),
    );
    try {
      audit();
    } catch (error) {
      modal.hidden = true;
      layout.dispose();
      layout = undefined;
      throw error;
    }
    const focus =
      card.body.querySelector<HTMLButtonElement>(
        `[data-action="menu-${returnAction ?? "close"}"]`,
      ) ?? card.body.querySelector<HTMLButtonElement>('[data-action="menu-close"]')!;
    fitActionStack();
    layer = createModalLayer(modal);
    leave = layer.open({ close, focus }, card.card);
    options.onOpenChange(true);
  };
  const choose = (action: MenuAction) => {
    if (disposed || modal.hidden) {
      return;
    }
    returnAction = action;
    if (action !== "backToTitle") {
      releaseUnderlay?.();
      releaseUnderlay = retainModalUnderlay(modal);
    }
    hide(false);
    try {
      options.onAction(action, () => open());
    } finally {
      options.onOpenChange(false);
    }
  };
  const ports = createAdaLayoutPorts<MenuControlAction>({
    actionRoot: root,
    actions: new Map<MenuControlAction, () => void>([
      ["close-menu", close],
      ["menu-close", close],
      ["menu-achievements", () => choose("achievements")],
      ["menu-settings", () => choose("settings")],
      ["menu-backToTitle", () => choose("backToTitle")],
      ["menu-cheats", () => choose("cheats")],
    ]),
    availability: () => (disposed || modal.hidden ? { kind: "omitted" } : { kind: "available" }),
  });
  try {
    assertAdaActionMetadata(modal);
    root.append(modal);
    if (modal.isConnected) {
      assertAdaActionBindings(modal);
    }
  } catch (error) {
    headerClose.dispose();
    card.dispose();
    modal.remove();
    throw error;
  }
  view?.addEventListener("resize", fitActionStack);
  view?.addEventListener(VIEW_SCALE_EVENT, fitActionStack);
  return {
    close,
    dispose() {
      releaseUnderlay?.();
      releaseUnderlay = undefined;
      hide();
      disposed = true;
      view?.removeEventListener("resize", fitActionStack);
      view?.removeEventListener(VIEW_SCALE_EVENT, fitActionStack);
      layout?.dispose();
      headerClose.dispose();
      card.dispose();
      modal.remove();
    },
    isOpen: () => !modal.hidden,
    open,
    setContext(next: MenuContext) {
      context = next;
      card.card.dataset.menuContext = next;
    },
  };
}
