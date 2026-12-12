import { createRequiredLoading } from "@andornaut/game-kit/runtime/load/loadingAttempts";
import type { UpdateOfferCardContext } from "@andornaut/game-kit/runtime/web/pwa/dom/updateOfferCard";
import { UPDATE_OFFER_TEXT } from "@andornaut/game-kit/runtime/web/pwa/updateOfferText";
import { beforeEach, expect, it, vi } from "vitest";

import { createUpdateOffer } from "../pwa/updateOffer.ts";
import { ADA_TEXT_BUTTON } from "./buttonPresentation.ts";
import { KIT_CARD_CLOSE } from "./kitCard.ts";
import { FONT_ROLES } from "./settings/index.ts";
import { createUpdateCard } from "./updateCard.ts";

interface MountedFrame {
  readonly card: { readonly dataset: DOMStringMap };
  readonly footer: { readonly element: { readonly classList: Set<string> } };
  readonly title: { readonly dataset: DOMStringMap };
}

const kit = vi.hoisted(() => ({
  card: { dispose: vi.fn(), fit: vi.fn() },
  context: undefined as unknown,
  frame: undefined as unknown,
  layer: { dispose: vi.fn() },
  release: vi.fn(),
  share: vi.fn(),
  window: {},
}));

vi.mock("@andornaut/game-kit/runtime/web/pwa/dom/updateOfferCard", () => ({
  mountUpdateOfferCard(context: unknown) {
    kit.context = context;
    kit.frame = {
      card: { dataset: {} },
      footer: { element: { classList: new Set<string>() } },
      title: { dataset: {} },
    };
    return { ...kit.card, frame: kit.frame };
  },
}));
vi.mock("./actions/index.ts", () => ({
  adaActions: () => ({ share: kit.share }),
}));
vi.mock("./modalLayer.ts", () => ({
  createModalLayer: () => kit.layer,
}));

class Element {
  className = "";
  hidden = false;
  parent: Element | undefined;
  readonly children: Element[] = [];
  readonly ownerDocument = { createElement: () => new Element(), defaultView: kit.window };
  append(child: Element) {
    child.parent = this;
    this.children.push(child);
  }
  remove() {
    this.parent?.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = undefined;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  kit.share.mockReturnValue(kit.release);
});

function fixture() {
  const root = new Element();
  const host = new Element();
  const offer = createUpdateOffer();
  const loading = createRequiredLoading();
  const onOpenChange = vi.fn();
  const restore = vi.fn(() => null);
  const save = vi.fn();
  const text = { ...UPDATE_OFFER_TEXT, accept: "Switch now" };
  const card = createUpdateCard(
    root as unknown as HTMLElement,
    host as unknown as HTMLElement,
    { loading, onOpenChange, restore, save, text },
    offer,
  );
  const context = kit.context as UpdateOfferCardContext;
  const modal = root.children[0]!;
  return { card, context, host, loading, modal, offer, onOpenChange, restore, root, save, text };
}

it("mounts the Kit update card in its own hidden modal with Ada's words, skins and placement", () => {
  const f = fixture();
  expect(f.modal.className).toBe("ada-modal ada-update-modal");
  expect(f.modal.hidden).toBe(true);
  expect(f.context.host).toBe(f.modal);
  expect(f.context.layer).toBe(kit.layer);
  // The Kit opens the card pinned on top of the modal stack, and routes the window's Back to it.
  expect(f.context.pinned).toBeUndefined();
  expect(f.context.back).toBe(kit.window);
  expect(f.context.loading).toBe(f.loading);
  expect(f.context.text).toBe(f.text);
  expect(f.context.restore).toBe(f.restore);
  expect(f.context.save).toBe(f.save);
  expect(f.context.id).toBe("ada-card-update");
  expect(f.context.appearance?.button).toBe(ADA_TEXT_BUTTON);
  expect(f.context.appearance?.close?.className).toBe("ada-close");
  expect(f.context.appearance?.frame).toEqual({
    cardClassName: "ada-card",
    skinClassName: "ada-card-skin",
  });
  expect(f.context.card).toMatchObject({ family: "small", frame: { close: KIT_CARD_CLOSE } });
  // A hidden modal has no content rect, so the Kit keeps the card unplaced.
  expect(f.context.card.content()).toBeUndefined();
  // The update card's controls act through the host's action root.
  expect(kit.share).toHaveBeenCalledExactlyOnceWith(f.modal);
});

it("tags the Kit card as Ada's update dialog with its heading font and footer skin, then fits", () => {
  fixture();
  const frame = kit.frame as MountedFrame;
  expect(frame.card.dataset.dialog).toBe("update");
  expect(frame.title.dataset.fontRole).toBe(FONT_ROLES.heading);
  expect([...frame.footer.element.classList]).toEqual(["ada-action-footer"]);
  expect(kit.card.fit).toHaveBeenCalledOnce();
});

it("shows the modal and pauses play while the Kit holds the card open", () => {
  const f = fixture();
  const release = f.context.pause();
  expect(f.modal.hidden).toBe(false);
  expect(f.card.isOpen()).toBe(true);
  expect(f.onOpenChange.mock.calls).toEqual([[true]]);
  release();
  expect(f.modal.hidden).toBe(true);
  expect(f.card.isOpen()).toBe(false);
  expect(f.onOpenChange.mock.calls).toEqual([[true], [false]]);
});

it("disposes the Kit card, layer and action scope", () => {
  const f = fixture();
  f.card.dispose();
  expect(kit.card.dispose).toHaveBeenCalledOnce();
  expect(kit.layer.dispose).toHaveBeenCalledOnce();
  expect(kit.release).toHaveBeenCalledOnce();
  expect(f.root.children).toEqual([]);
});
