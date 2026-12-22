import type { ButtonView } from "@andornaut/game-kit/runtime/web/ui/dom/button";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";
import { REFUSAL_ATTRIBUTES } from "@andornaut/game-kit/runtime/web/ui/dom/refusalCue";

import { CHEAT_COPY } from "../../data/cheatCopy.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { createFooterFace } from "../actionFooter.ts";
import { adaActions, inCurrentView } from "../actions/index.ts";
import { ADA_TEXT_BUTTON } from "../buttonPresentation.ts";
import { type CheatAction, runCheatAction } from "../cheatActions.ts";
import { createKitCard, presentedFooterActions } from "../kitCard.ts";
import { setFooterAction } from "../modal.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createModalLayer } from "../modalLayer.ts";
import { refuse } from "../refusal.ts";
import { type CheatRowData, type CheatsSchema, cheatsTree } from "./cheatsTree.ts";

export interface CheatLabels {
  readonly back: string;
  readonly close: string;
  readonly title: string;
}

interface CheatOptions {
  readonly rows: readonly CheatAction[];
  readonly labels: CheatLabels;
  readonly onOpenChange: (open: boolean) => void;
  readonly reducedMotion: () => boolean;
}

/** The Cheats card owns its actions. Navigation owns the entry and return focus. */
export function createCheats(parent: HTMLElement, options: CheatOptions) {
  const modal = document.createElement("div");
  modal.className = "ada-modal";
  modal.hidden = true;
  const dismissAction = () => setOpen(false);
  const current = (element: HTMLElement) => !disposed && open && inCurrentView(parent, element);
  const closeBinding = createStandardCloseAction(parent, "close-cheats", options.labels.close, {
    current,
    run: dismissAction,
  });
  const close = closeBinding.element;
  const parts = createKitCard(
    document,
    close,
    { id: "ada-card-cheats", size: "large", title: options.labels.title },
    () => presentedFooterActions(parts.footer),
  );
  const { body, card, fit, footer, frame } = parts;
  card.classList.add("ada-cheats-card");
  const dismissButton = adaActions(parent).button({
    appearance: ADA_TEXT_BUTTON,
    content: { kind: "text", label: options.labels.back },
    getAction: (button) => (current(button) ? { activate: dismissAction } : null),
  });
  const dismiss = dismissButton.element;
  setButtonRole("primary", dismiss);
  dismiss.dataset.action = "dismiss-cheats";
  const dismissFace = createFooterFace(dismiss);
  setFooterAction("back", footer);
  const closeBindings = [closeBinding, dismissButton];
  const rows = new Map(options.rows.map((row) => [row.id, row]));
  const actions = new Set<ButtonView>();
  const mounted = mountLayout<CheatsSchema>(
    {
      components: {
        action: {
          create(data) {
            const action = rows.get(data.id) as CheatAction;
            const resource =
              action.id === "addStardust" ? "stardust" : action.id === "addOre" ? "ore" : null;
            let stopRefusal: (() => void) | undefined;
            const run = () => {
              if (open && !button.disabled) {
                runCheatAction(action);
                refreshActions();
              }
            };
            const textAction = adaActions(parent).button({
              appearance: ADA_TEXT_BUTTON,
              content: { kind: "text", label: resource ? CHEAT_COPY.amount : data.label },
              getAction: (element) => (current(element) ? { activate: run } : null),
              getState: () => {
                if (action.available()) {
                  return { availability: { kind: "available" } };
                }
                const reason = action.refusalReason?.();
                return {
                  availability: reason ? { kind: "unavailable", reason } : { kind: "disabled" },
                };
              },
              ...(action.refusalReason
                ? {
                    onUnavailable: () => {
                      if (
                        !button.hasAttribute(REFUSAL_ATTRIBUTES.red) &&
                        !button.hasAttribute(REFUSAL_ATTRIBUTES.shake)
                      ) {
                        stopRefusal = refuse(button, options.reducedMotion());
                      }
                    },
                  }
                : {}),
            });
            const button: HTMLButtonElement = textAction.element;
            setButtonRole("secondary", button);
            button.dataset.cheat = data.id;
            const update = (next: CheatsSchema["action"]["props"]) => {
              if (resource) {
                button.setAttribute("aria-label", next.label);
              } else {
                textAction.setContent({ kind: "text", label: next.label });
              }
            };
            if (resource) {
              // Keep the art decorative without dimming it as an icon-only button on focus.
              const decoration = document.createElement("span");
              decoration.style.display = "flex";
              const icon = document.createElement("span");
              icon.className = "ada-cheat-resource-icon";
              icon.setAttribute("aria-hidden", "true");
              icon.style.backgroundImage = `url('${uiIconUrl(`icon-${resource}-20`)}')`;
              decoration.append(icon);
              button.append(decoration);
            }
            update(data);
            actions.add(textAction);
            return {
              dispose() {
                textAction.dispose();
                stopRefusal?.();
                actions.delete(textAction);
              },
              element: button,
              slots: {},
              update,
            };
          },
          slots: [],
        },
        footer: {
          create(data) {
            const update = (next: CheatsSchema["footer"]["props"]) => {
              dismissButton.setContent({ kind: "text", label: next.label });
              fit();
            };
            update(data);
            return { dispose() {}, element: dismissFace, slots: {}, update };
          },
          slots: [],
        },
        layout: {
          create() {
            // The columns flow in the Kit card's body; Back is the pinned footer's sole action.
            return {
              dispose() {},
              element: card,
              slots: { columns: body, footer },
              update() {},
            };
          },
          slots: ["columns", "footer"],
        },
      },
      host: frame,
    },
    cheatsTree(
      options.labels.back,
      options.rows.map((row): CheatRowData => ({
        id: row.id,
        label: row.label,
      })),
    ),
  );
  modal.append(frame);
  let layer: ReturnType<typeof createModalLayer> | undefined;
  let leaveLayer: (() => void) | undefined;
  let open = false;
  let disposed = false;
  const audit = () => {
    adaActions(parent).assertBound(modal);
  };
  const setOpen = (value: boolean): void => {
    if (disposed || value === open) {
      return;
    }
    if (value) {
      audit();
      refreshActions();
    }
    open = value;
    modal.hidden = !value;
    if (value) {
      fit();
    }
    if (!value) {
      leaveLayer?.();
      leaveLayer = undefined;
      layer?.dispose();
      layer = undefined;
    }
    options.onOpenChange(value);
    if (value) {
      layer = createModalLayer(modal);
      leaveLayer = layer.open({ close: dismissAction, focus: close, live: [close] }, card);
    }
  };
  function refreshActions(): void {
    for (const action of actions) {
      action.refresh();
    }
  }
  try {
    audit();
    parent.append(modal);
    audit();
  } catch (error) {
    disposed = true;
    for (const binding of closeBindings) {
      binding.dispose();
    }
    mounted.dispose();
    parts.dispose();
    modal.remove();
    throw error;
  }
  modal.addEventListener("pointerdown", (event) => {
    event.stopPropagation();
    if (event.target === modal) {
      event.preventDefault();
      focusTarget(close);
    }
  });
  refreshActions();
  return {
    close: dismissAction,
    dispose(): void {
      if (disposed) {
        return;
      }
      setOpen(false);
      disposed = true;
      layer?.dispose();
      for (const binding of closeBindings) {
        binding.dispose();
      }
      mounted.dispose();
      parts.dispose();
      modal.remove();
    },
    isOpen: () => open,
    open: () => setOpen(true),
    /** Reads each action's availability again while the card shows; opening reads it first. */
    refresh(): void {
      if (open) {
        refreshActions();
      }
    },
  };
}
