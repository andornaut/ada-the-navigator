import { createRequiredLoading } from "@andornaut/game-kit/runtime/load/loadingAttempts";
import { routePageBack } from "@andornaut/game-kit/runtime/web/pwa/dom/pageBackNavigation";
import { UPDATE_OFFER_TEXT } from "@andornaut/game-kit/runtime/web/pwa/updateOfferText";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createUpdateOffer } from "../pwa/updateOffer.ts";
import { noFrameInset } from "../testing/frameInsets.ts";
import { adaActions, createAdaActionRoot } from "./actions/index.ts";
import { createUpdateCard } from "./updateCard.ts";

// The real Game Kit update offer card in Ada's skin, on Ada's action root with the required
// resource fence, following the offer held until required loading finishes, as the game wires it.

function createDocument() {
  return Object.assign(new EventTarget(), {
    activeElement: null as FakeElement | null,
    body: null as FakeElement | null,
    createElement: (tagName: string): FakeElement =>
      Object.assign(new FakeElement(), { tagName: tagName.toUpperCase() }),
    createElementNS: (): FakeElement => new FakeElement(),
    createTextNode: (text: string): FakeElement =>
      Object.assign(new FakeElement(), { nodeType: 3, nodeValue: text }),
    defaultView: Object.assign(new EventTarget(), {
      Element: FakeElement,
      get HTMLElement() {
        return FakeElement;
      },
      get Node() {
        return FakeElement;
      },
      cancelAnimationFrame: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
      clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
      getComputedStyle: () => ({
        borderLeftWidth: "0px",
        borderRightWidth: "0px",
        boxSizing: "border-box",
        getPropertyValue: noFrameInset,
        height: "48px",
        paddingLeft: "0px",
        paddingRight: "0px",
        width: "64px",
      }),
      performance: { now: () => Date.now() },
      reportError: (error: unknown) => reported.push(error),
      requestAnimationFrame: (run: () => void) => setTimeout(run, 0),
      setTimeout: (run: () => void, delay?: number) => setTimeout(run, delay),
    }),
    fonts: Object.assign(new EventTarget(), { status: "loaded" }),
    hidden: false,
  });
}
let PAGE: ReturnType<typeof createDocument>;
const reported: unknown[] = [];

// A stand-in for the DOM members the Kit card, its modal layer and the action root use.
class FakeElement {
  readonly attributes = new Map<string, string>();
  nodeType = 1;
  readonly childNodes: FakeElement[] = [];
  private data = "";
  get children(): FakeElement[] {
    return this.childNodes.filter((node) => node.nodeType === 1);
  }
  get firstChild(): FakeElement | null {
    return this.childNodes[0] ?? null;
  }
  get firstElementChild(): FakeElement | null {
    return this.children[0] ?? null;
  }
  get nodeValue(): string | null {
    return this.nodeType === 3 ? this.data : null;
  }
  set nodeValue(value: string | null) {
    if (this.nodeType === 3) {
      this.data = value ?? "";
    }
  }
  get textContent(): string {
    return this.nodeType === 3
      ? this.data
      : this.childNodes.map((node) => node.textContent).join("");
  }
  set textContent(value: string) {
    if (this.nodeType === 3) {
      this.data = value;
    } else {
      this.replaceChildren(...(value ? [PAGE.createTextNode(value)] : []));
    }
  }
  parentElement: FakeElement | null = null;
  readonly clientWidth = 720;
  readonly clientHeight = 360;
  tabIndex = 0;
  tagName = "DIV";
  type = "";
  get isConnected(): boolean {
    return this === PAGE.body || (this.parentElement?.isConnected ?? false);
  }
  get ownerDocument() {
    return PAGE;
  }
  get parentNode(): FakeElement | null {
    return this.parentElement;
  }
  get nextSibling(): FakeElement | null {
    const siblings = this.parentElement?.childNodes;
    return siblings?.[siblings.indexOf(this) + 1] ?? null;
  }
  get outerHTML(): string {
    return `<${this.tagName.toLowerCase()}>`;
  }
  className = "";
  readonly classList = {
    add: (...names: string[]) => {
      this.className = [...new Set([...this.className.split(" "), ...names])]
        .filter(Boolean)
        .join(" ");
    },
    contains: (name: string) => this.className.split(" ").includes(name),
    remove: (...names: string[]) => {
      this.className = this.className
        .split(" ")
        .filter((value) => !names.includes(value))
        .join(" ");
    },
    toggle: (name: string, on: boolean) => {
      if (on) {
        this.classList.add(name);
      } else {
        this.classList.remove(name);
      }
    },
  };
  readonly dataset: Record<string, string> = {};
  hidden = false;
  inert = false;
  disabled = false;
  readonly listeners = new Map<string, ((event: Event) => void)[]>();
  readonly style: Record<string, unknown> = {
    getPropertyValue: () => "",
    removeProperty: vi.fn(),
    setProperty: vi.fn(),
  };
  addEventListener(type: string, listener: (event: Event) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  removeEventListener(type: string, listener: (event: Event) => void): void {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((item) => item !== listener),
    );
  }
  insertBefore(node: FakeElement, before: FakeElement | null): FakeElement {
    if (node === before) {
      return node;
    }
    node.remove();
    node.parentElement = this;
    this.childNodes.splice(
      before ? this.childNodes.indexOf(before) : this.childNodes.length,
      0,
      node,
    );
    return node;
  }
  append(...nodes: (FakeElement | string)[]): void {
    for (const node of nodes) {
      this.insertBefore(typeof node === "string" ? PAGE.createTextNode(node) : node, null);
    }
  }
  prepend(...nodes: FakeElement[]): void {
    const before = this.firstChild;
    for (const node of nodes) {
      this.insertBefore(node, before);
    }
  }
  closest(selector: string): FakeElement | null {
    if (
      (selector.includes("hidden") && this.hidden) ||
      (selector.includes("inert") && (this.inert || this.attributes.has("inert")))
    ) {
      return this;
    }
    return this.parentElement?.closest(selector) ?? null;
  }
  contains(node: unknown): boolean {
    return this === node || this.childNodes.some((child) => child.contains(node));
  }
  readonly DOCUMENT_POSITION_PRECEDING = 2;
  readonly DOCUMENT_POSITION_FOLLOWING = 4;
  compareDocumentPosition(other: FakeElement): number {
    const path = (node: FakeElement): FakeElement[] =>
      node.parentElement ? [...path(node.parentElement), node] : [node];
    const mine = path(this);
    const theirs = path(other);
    let depth = 0;
    while (mine[depth] !== undefined && mine[depth] === theirs[depth]) {
      depth += 1;
    }
    const parent = mine[depth - 1];
    const follows =
      mine[depth] === undefined ||
      (theirs[depth] !== undefined &&
        parent !== undefined &&
        parent.childNodes.indexOf(theirs[depth]!) > parent.childNodes.indexOf(mine[depth]!));
    return follows ? this.DOCUMENT_POSITION_FOLLOWING : this.DOCUMENT_POSITION_PRECEDING;
  }
  getAttributeNames(): string[] {
    return [...this.attributes.keys()];
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }
  matches(selector = "button"): boolean {
    return selector.split(",").some((part) => {
      const rule = part.trim();
      if (rule === ":disabled") {
        return this.disabled;
      }
      if (rule.startsWith(".")) {
        return this.className.split(" ").includes(rule.slice(1));
      }
      const attribute = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(rule);
      if (attribute) {
        const name = attribute[1]!;
        const value = name.startsWith("data-")
          ? (this.dataset[name.slice(5)] ?? this.getAttribute(name) ?? undefined)
          : this.getAttribute(name);
        return attribute[2] === undefined
          ? value !== undefined && value !== null
          : value === attribute[2];
      }
      const tag = /^(\w+)(?:\[type="([^"]+)"\])?$/.exec(rule);
      return Boolean(
        tag &&
        this.tagName.toLowerCase() === tag[1] &&
        (tag[2] === undefined || this.type === tag[2]),
      );
    });
  }
  focus(): void {
    PAGE.activeElement = this;
  }
  blur(): void {
    if (PAGE.activeElement === this) {
      PAGE.activeElement = null;
    }
  }
  getClientRects() {
    return [this.getBoundingClientRect()];
  }
  getBoundingClientRect() {
    return { height: this.clientHeight, left: 0, top: 0, width: this.clientWidth, x: 0, y: 0 };
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  querySelectorAll(selector?: string): FakeElement[] {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }
  cloneNode(): FakeElement {
    return Object.assign(new FakeElement(), { className: this.className });
  }
  remove(): void {
    if (this.parentElement) {
      const siblings = this.parentElement.childNodes;
      siblings.splice(siblings.indexOf(this), 1);
      this.parentElement = null;
    }
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  replaceChildren(...nodes: (FakeElement | string)[]): void {
    for (const node of [...this.childNodes]) {
      node.remove();
    }
    this.append(...nodes);
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  toggleAttribute(name: string, on: boolean): void {
    if (on) {
      this.attributes.set(name, "");
    } else {
      this.attributes.delete(name);
    }
  }
}

const stops: (() => void)[] = [];

beforeEach(() => {
  PAGE = createDocument();
  PAGE.body = new FakeElement();
  vi.stubGlobal("HTMLElement", FakeElement);
  vi.stubGlobal(
    "MutationObserver",
    class {
      disconnect() {}
      observe() {}
      takeRecords() {
        return [];
      }
    },
  );
  vi.stubGlobal("document", PAGE);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
  vi.stubGlobal("window", PAGE.defaultView);
});

afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) {
    stop();
  }
  await Promise.resolve();
  expect(reported.splice(0)).toEqual([]);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function fixture() {
  // The overlay holds the controls root, whose modal siblings share the Kit modal stack.
  const overlay = new FakeElement();
  PAGE.body!.append(overlay);
  const root = new FakeElement();
  overlay.append(root);
  let ready = false;
  const loading = createRequiredLoading([
    { retry() {}, status: () => (ready ? "ready" : "loading") },
  ]);
  stops.push(() => loading.dispose());
  const actions = createAdaActionRoot(
    {
      required: {
        ready: () => loading.state.kind === "ready",
        subscribe: (listener) => loading.subscribe(listener),
      },
    },
    root as unknown as HTMLElement,
  );
  stops.push(actions.dispose);
  const offer = createUpdateOffer();
  const onOpenChange = vi.fn();
  const save = vi.fn();
  const card = createUpdateCard(
    root as unknown as HTMLElement,
    root as unknown as HTMLElement,
    { loading, onOpenChange, restore: () => null, save, text: UPDATE_OFFER_TEXT },
    offer,
  );
  stops.push(card.dispose);
  const modal = root.children.find((node) => node.classList.contains("ada-update-modal"))!;
  const buttons = () => modal.querySelectorAll("button");
  const named = (label: string) => buttons().find((node) => node.textContent.trim() === label);
  const close = () => buttons().find((node) => node.classList.contains("ada-close"));
  // A press as the action root admits and activates it.
  const press = (element: FakeElement | undefined) => {
    const held = adaActions(root as unknown as HTMLElement).resolveHold(
      element as unknown as HTMLElement,
    );
    if (held?.available()) {
      held.activate();
      return true;
    }
    return false;
  };
  const escape = () => {
    const event = (type: string) =>
      Object.assign(new Event(type, { cancelable: true }), {
        code: "Escape",
        composedPath: () => [PAGE.activeElement, PAGE, PAGE.defaultView],
        key: "Escape",
        repeat: false,
        shiftKey: false,
      });
    PAGE.defaultView.dispatchEvent(event("keydown"));
    PAGE.defaultView.dispatchEvent(event("keyup"));
  };
  // A platform Back as the page's Back owner routes it; the game's own Back would follow.
  const gameBack = vi.fn();
  const back = () => routePageBack(PAGE.defaultView, gameBack);
  let versions = 0;
  const offerNext = () => {
    const next = {
      dismiss: vi.fn(),
      updateNow: vi.fn(() => new Promise<void>(() => {})),
      version: `next-${(versions += 1)}`,
    };
    offer.offer(next);
    return next;
  };
  // The open card's foreground surface joins the router a job later.
  const setReady = async (value: boolean) => {
    ready = value;
    loading.invalidate();
    await Promise.resolve();
  };
  return {
    back,
    card,
    close,
    escape,
    finishLoading: () => setReady(true),
    gameBack,
    named,
    offer,
    offerNext,
    onOpenChange,
    press,
    save,
    startLoading: () => setReady(false),
  };
}

it("holds a staged offer during required loading and opens or reopens when ready", async () => {
  const f = fixture();
  const next = f.offerNext();
  expect(f.offer.current().visible).toBe(true);
  // No card, no pause and no input during loading: Back goes to the game, which ignores it then.
  expect(f.card.isOpen()).toBe(false);
  expect(f.onOpenChange).not.toHaveBeenCalled();
  expect(f.press(f.named(UPDATE_OFFER_TEXT.cancel))).toBe(false);
  f.back();
  expect(f.gameBack).toHaveBeenCalledOnce();
  expect(next.dismiss).not.toHaveBeenCalled();
  await f.finishLoading();
  expect(f.card.isOpen()).toBe(true);
  expect(f.onOpenChange.mock.calls).toEqual([[true]]);
  await f.startLoading();
  expect(f.card.isOpen()).toBe(false);
  expect(f.offer.current().visible).toBe(true);
  f.back();
  expect(f.gameBack).toHaveBeenCalledTimes(2);
  expect(next.dismiss).not.toHaveBeenCalled();
  await f.finishLoading();
  expect(f.card.isOpen()).toBe(true);
  expect(f.onOpenChange.mock.calls).toEqual([[true], [false], [true]]);
});

it.each(["Back", "Escape", "close X", "Cancel"] as const)(
  "cancels the held update offer on %s once the card opens",
  async (way) => {
    const f = fixture();
    const next = f.offerNext();
    await f.finishLoading();
    expect(f.card.isOpen()).toBe(true);
    if (way === "Back") {
      f.back();
    } else if (way === "Escape") {
      f.escape();
    } else {
      const control = way === "Cancel" ? f.named(UPDATE_OFFER_TEXT.cancel) : f.close();
      expect(control).toBeDefined();
      expect(f.press(control)).toBe(true);
    }
    // Cancelled: the staged build waits for the next launch, and no Back reached the game.
    expect(next.dismiss).toHaveBeenCalledOnce();
    expect(next.updateNow).not.toHaveBeenCalled();
    expect(f.offer.current().visible).toBe(false);
    expect(f.card.isOpen()).toBe(false);
    expect(f.onOpenChange.mock.calls).toEqual([[true], [false]]);
    expect(f.gameBack).not.toHaveBeenCalled();
    expect(f.save).not.toHaveBeenCalled();
  },
);

it("closes the card and releases the pause as Update now starts the switch", async () => {
  const f = fixture();
  await f.finishLoading();
  const next = f.offerNext();
  await Promise.resolve();
  expect(f.press(f.named(UPDATE_OFFER_TEXT.accept))).toBe(true);
  expect(next.updateNow).toHaveBeenCalledExactlyOnceWith(f.save);
  // The switch runs with no card: no dim, no pause and no focus on it.
  expect(f.card.isOpen()).toBe(false);
  expect(f.onOpenChange.mock.calls).toEqual([[true], [false]]);
  // Back is swallowed while the switch runs: the offer stays and the game never sees it.
  f.back();
  expect(next.dismiss).not.toHaveBeenCalled();
  expect(f.gameBack).not.toHaveBeenCalled();
});
