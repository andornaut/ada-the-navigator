import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NOTCH } from "../../testing/deviceViews.ts";
import { fixtureActionRoot } from "../actions/actionRoot.fixture.ts";
import { adaActions } from "../actions/index.ts";
import { type AchievementEntry, createAchievementsCard } from "./achievementsCard.ts";

const corruption = vi.hoisted(() => ({ factory: false, row: false }));
let active: Element | null = null;
const mountedRoots = new Set<Element>();
class Element {
  readonly tagName: string;
  type = "";
  disabled = false;
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    if (tag === "button") {
      this.type = "button";
    }
  }
  readonly attributes = new Map<string, string>();
  readonly children: Element[] = [];
  className = "";
  readonly classList = {
    add: (...names: string[]) => {
      this.className = [...new Set([...this.className.split(" "), ...names])]
        .filter(Boolean)
        .join(" ");
    },
    remove: (name: string) => this.classList.toggle(name, false),
    toggle: (name: string, enabled: boolean) => {
      if (enabled) {
        this.classList.add(name);
      } else {
        this.className = this.className
          .split(" ")
          .filter((value) => value !== name)
          .join(" ");
      }
    },
  };
  clientHeight = 360;
  clientWidth = 720;
  readonly dataset: Record<string, string> = {};
  hidden = false;
  readonly listeners = new Map<string, ((event: Event) => void)[]>();
  parent: Element | undefined;
  readonly style = { getPropertyValue: () => "", removeProperty: vi.fn(), setProperty: vi.fn() };
  // Unlaid-out: Kit groups measure nothing and leave their arrangement to the browser checks.
  getClientRects() {
    return [];
  }
  private text = "";
  get textContent(): string {
    return this.text + this.children.map((child) => child.textContent).join("");
  }
  set textContent(value: string) {
    this.text = value;
  }
  addEventListener(type: string, callback: (event: Event) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), callback]);
  }
  removeEventListener(type: string, callback: (event: Event) => void) {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((item) => item !== callback),
    );
  }
  get ownerDocument() {
    return document;
  }
  get outerHTML(): string {
    return `<${this.tagName.toLowerCase()} class="${this.className}">`;
  }
  get parentElement(): Element | null {
    return this.parent ?? null;
  }
  get isConnected(): boolean {
    return this.parent?.isConnected ?? mountedRoots.has(this);
  }
  get parentNode(): Element | null {
    return this.parent ?? null;
  }
  get nextSibling(): Element | null {
    return this.parent?.children[this.parent.children.indexOf(this) + 1] ?? null;
  }
  contains(node: unknown): boolean {
    return node === this || this.children.some((child) => child.contains(node));
  }
  insertBefore(node: Element, before: Element | null): Element {
    if (node === before) {
      return node;
    }
    node.remove();
    node.parent = this;
    this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, node);
    return node;
  }
  append(...nodes: Element[]) {
    for (const node of nodes) {
      this.insertBefore(node, null);
    }
  }
  click() {
    const event = new Event("click", { cancelable: true });
    this.listeners.get("click")?.forEach((callback) => callback(event));
  }
  closest(selector: string): Element | null {
    return this.matches(selector) ? this : (this.parent?.closest(selector) ?? null);
  }
  remove() {
    this.parent?.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = undefined;
  }
  replaceChildren(...nodes: Element[]) {
    for (const child of [...this.children]) {
      child.remove();
    }
    this.append(...nodes);
    if (this.getAttribute("role") === "listitem" && corruption.row) {
      const unbound = new Element("button");
      unbound.hidden = true;
      unbound.disabled = true;
      this.append(unbound);
    }
  }
  matches(selector: string): boolean {
    return selector.split(",").some((part) => {
      const value = part.trim();
      if (value === "[hidden]") {
        return this.hidden;
      }
      if (value === "[inert]") {
        return this.attributes.has("inert");
      }
      if (value === '[aria-disabled="true" i]') {
        return this.getAttribute("aria-disabled") === "true";
      }
      if (value === ":disabled") {
        return this.disabled;
      }
      if (value === "button" || value === "img") {
        return this.tagName === value.toUpperCase();
      }
      if (value.startsWith(".")) {
        return this.className.split(" ").includes(value.slice(1));
      }
      if (value === "[data-action]") {
        return this.dataset.action !== undefined || this.getAttribute("data-action") !== null;
      }
      const input = /^input\[type=["'](button|submit|reset)["']\]$/.exec(value);
      if (input) {
        return this.tagName === "INPUT" && (this.getAttribute("type") ?? this.type) === input[1];
      }
      const role = /^\[role=["']([^"']+)["']\]$/.exec(value);
      if (role) {
        return this.getAttribute("role") === role[1];
      }
      const action = /^\[data-action=["']([^"']+)["']\]$/.exec(value);
      return (
        action !== null && (this.dataset.action ?? this.getAttribute("data-action")) === action[1]
      );
    });
  }
  querySelector(selector: string): Element | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  querySelectorAll(selector: string): Element[] {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }
  getAttribute(key: string) {
    return this.attributes.get(key) ?? null;
  }
  removeAttribute(key: string) {
    this.attributes.delete(key);
  }
  toggleAttribute(key: string, enabled: boolean) {
    if (enabled) {
      this.setAttribute(key, "");
    } else {
      this.removeAttribute(key);
    }
  }
  setAttribute(key: string, value: string) {
    this.attributes.set(key, value);
  }
}

vi.mock("@andornaut/game-kit/runtime/web/ui/dom/focusModality", async (original) => ({
  ...(await original<typeof import("@andornaut/game-kit/runtime/web/ui/dom/focusModality")>()),
  focusDefault: (node: Element) => {
    active = node;
    return true;
  },
  focusTarget: (node: Element) => {
    active = node;
  },
}));
// The controls overlay's modal stack: the open card takes its focus control.
vi.mock("../modalLayer.ts", () => ({
  createModalLayer: () => ({
    back: () => false,
    dispose() {},
    open(options: { readonly focus?: Element }) {
      active = options.focus ?? null;
      return () => {};
    },
  }),
}));
vi.mock("../layoutDom/viewScaleBridge.ts", () => ({
  VIEW_SCALE_EVENT: "scale",
  readViewUnit: () => 1,
}));
// The Kit card: its options and footer actions, and its frame, card, body, footer and X.
const kit = vi.hoisted(() => ({
  actions: undefined as (() => readonly { button: unknown; role: string }[]) | undefined,
  // The body room each layout leaves: undefined before the first, then `laidOut` after it.
  laidOut: undefined as number | undefined,
  options: undefined as
    { readonly middle?: () => { element: unknown; size: unknown } | undefined } | undefined,
  room: undefined as number | undefined,
}));
vi.mock("../kitCard.ts", async (original) => ({
  ...(await original<typeof import("../kitCard.ts")>()),
  createKitCard: (
    _document: unknown,
    close: Element,
    options: NonNullable<typeof kit.options>,
    actions: NonNullable<typeof kit.actions>,
  ) => {
    const frame = new Element();
    const card = new Element();
    const body = new Element();
    const footer = new Element();
    footer.className = "ui-action-group ada-action-footer";
    card.append(body, footer, close);
    frame.append(card);
    if (corruption.factory) {
      const unbound = new Element("button");
      unbound.hidden = true;
      unbound.disabled = true;
      frame.append(unbound);
    }
    kit.actions = actions;
    kit.options = options;
    const fit = vi.fn(() => {
      kit.room = kit.laidOut;
    });
    return { body, bodyRoom: () => kit.room, card, dispose: vi.fn(), fit, footer, frame };
  },
}));

beforeEach(() => {
  active = null;
  kit.laidOut = undefined;
  kit.room = undefined;
  corruption.factory = false;
  corruption.row = false;
  const view = Object.assign(new EventTarget(), {
    HTMLElement: Element,
    Node: Element,
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    performance: { now: () => Date.now() },
    setTimeout: (fn: () => void, delay: number) => setTimeout(fn, delay),
  });
  const page = Object.assign(new EventTarget(), {
    createElement: (tag: string) => new Element(tag),
    defaultView: view,
  });
  Object.defineProperty(page, "activeElement", { get: () => active });
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal("getComputedStyle", () => ({
    paddingBottom: "16",
    paddingLeft: "16",
    paddingRight: "16",
    paddingTop: "16",
  }));
});
afterEach(() => {
  mountedRoots.clear();
  vi.unstubAllGlobals();
});

const entries = (count: number): AchievementEntry[] =>
  Array.from({ length: count }, (_, index) => ({
    condition: `condition:${index}`,
    id: `entry:${index}`,
    name: `entry:${index}`,
    unlocked: false,
  }));
function setup(onPublish?: (modal: Element) => void) {
  const root = fixtureActionRoot(new Element());
  mountedRoots.add(root);
  if (onPublish) {
    const append = root.append.bind(root);
    vi.spyOn(root, "append").mockImplementation((modal) => {
      append(modal);
      onPublish(modal);
    });
  }
  const onOpenChange = vi.fn();
  const card = createAchievementsCard(root as unknown as HTMLElement, {
    labels: {
      close: "Close",
      mapped: "{percent}% mapped",
      next: "Next",
      page: "{page}/{pages}",
      previous: "Previous",
      progress: "{have} of {need}",
      summary: "{percent}% unlocked",
      title: "Achievements",
    },
    onOpenChange,
  });
  card.setEntries(entries(7), 0);
  card.open();
  const modal = root.children[0]!;
  const frame = modal.children[0]!;
  const [body, footer, close] = frame.children[0]!.children;
  const pager = footer!.children[1]!;
  const [previous, count, next] = pager.children;
  return {
    body: body!,
    card,
    close: close!,
    count: count!,
    dismiss: footer!.children[2]!.children[0]!,
    footer: footer!,
    next: next!,
    onOpenChange,
    pager,
    previous: previous!,
    root,
  };
}

describe("Achievements rows", () => {
  it("fits the rows to the body the Kit card leaves at the phone-inset height", () => {
    // The footer summary leaves roughly 197 logical pixels for the three 60 px rows and gaps.
    kit.laidOut = NOTCH.view.height - 16 - NOTCH.insets.bottom - 60 - 8 - 48 - 12;
    const f = setup();
    f.card.setEntries(entries(9), 0);
    expect(f.count.textContent).toBe("1/2");
    expect(f.body.querySelectorAll(".ada-achievement")).toHaveLength(6);
  });

  it("keeps two rows when the available body cannot fit the third", () => {
    kit.laidOut = 195;
    const f = setup();
    f.card.setEntries(entries(9), 0);
    expect(f.count.textContent).toBe("1/3");
    expect(f.body.querySelectorAll(".ada-achievement")).toHaveLength(4);
  });
});

describe("Achievements page actions", () => {
  it("publishes the complete action bindings on the original four buttons", () => {
    const published = vi.fn((modal: Element) => {
      const subtree = modal as unknown as HTMLElement;
      adaActions(subtree).assertBound(subtree);
      expect(modal.hidden).toBe(true);
      return modal.querySelectorAll("button");
    });
    const { card, close, dismiss, next, previous } = setup(published);
    expect(published).toHaveBeenCalledTimes(1);
    const controls = published.mock.results[0]!.value;
    expect(controls.map((button: Element) => button.dataset.action).sort()).toEqual([
      "achievements-close-footer",
      "achievements-next",
      "achievements-previous",
      "close-achievements",
    ]);
    for (const button of [previous, next, close, dismiss]) {
      expect(controls.some((item: Element) => item === button)).toBe(true);
    }
    card.dispose();
  });

  it("disables Next in place at the end and moves focus to the other step", () => {
    const { card, count, next, previous } = setup();
    active = next;
    next.click();
    expect(count.textContent).toBe("2/2");
    expect([previous.hidden, next.hidden]).toEqual([false, false]);
    expect([previous.disabled, next.disabled]).toEqual([false, true]);
    expect(active).toBe(previous);
    next.click();
    expect(count.textContent).toBe("2/2");
    previous.click();
    expect(count.textContent).toBe("1/2");
    expect([previous.disabled, next.disabled]).toEqual([true, false]);
    expect(active).toBe(next);
    card.dispose();
  });

  it("pages once per hold through the shared registry and not at either end", () => {
    const { card, count, next, previous, root } = setup();
    const resolve = (button: Element) =>
      adaActions(root as unknown as HTMLElement).resolveHold(button as unknown as HTMLElement);
    expect(resolve(previous)?.available() ?? false).toBe(false);
    resolve(next)?.activate();
    expect(count.textContent).toBe("2/2");
    expect(resolve(next)?.available() ?? false).toBe(false);
    resolve(previous)?.activate();
    expect(count.textContent).toBe("1/2");
    card.dispose();
  });

  it("keeps Close available when entries shrink to one page and resets on reopening", () => {
    const { card, close, count, next, onOpenChange, pager, previous } = setup();
    active = next;
    next.click();
    card.setEntries(entries(1), 0);
    expect(count.textContent).toBe("1/1");
    expect(pager.hidden).toBe(true);
    expect([previous.disabled, next.disabled]).toEqual([true, true]);
    expect(active).toBe(close);
    close.click();
    expect(card.isOpen()).toBe(false);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    card.setEntries(entries(7), 0);
    card.open();
    expect(count.textContent).toBe("1/2");
    expect(pager.hidden).toBe(false);
    expect([previous.disabled, next.disabled]).toEqual([true, false]);
    expect(active).toBe(close);
    card.dispose();
    for (const control of [previous, next, close]) {
      expect(control.listeners.get("click")).toEqual([]);
    }
  });
  it("labels an actual parent return Back while root opening remains Close and X stays equivalent", () => {
    const { card, close, dismiss, onOpenChange } = setup();
    expect(dismiss.textContent).toBe("Close");
    card.close();
    card.open({ intent: "back", label: "Back" });
    expect(dismiss.textContent).toBe("Back");
    expect(dismiss.parent!.parent!.dataset.footerAction).toBe("back");
    card.open();
    expect(dismiss.textContent).toBe("Back");
    dismiss.click();
    expect(card.isOpen()).toBe(false);
    card.open({ intent: "back", label: "Back" });
    close.click();
    expect(card.isOpen()).toBe(false);
    expect(onOpenChange.mock.calls).toEqual([[true], [false], [true], [false], [true], [false]]);
    card.open();
    expect(dismiss.textContent).toBe("Close");
    expect(dismiss.parent!.parent!.dataset.footerAction).toBe("close");
    card.dispose();
  });
});

const auditLabels = {
  close: "Close",
  mapped: "{percent}% mapped",
  next: "Next",
  page: "{page}/{pages}",
  previous: "Previous",
  progress: "{have} of {need}",
  summary: "{percent}% unlocked",
  title: "Achievements",
};
const auditReleases: (() => void)[] = [];
afterEach(() => {
  for (const release of auditReleases.splice(0)) {
    release();
  }
});

it("rejects unregistered hidden disabled controls in completed Achievements factories", () => {
  corruption.factory = true;
  const root = fixtureActionRoot(new Element());
  mountedRoots.add(root);
  const changed = vi.fn();
  const create = () =>
    createAchievementsCard(root as unknown as HTMLElement, {
      labels: auditLabels,
      onOpenChange: changed,
    });
  expect(create).toThrow("has no action binding");
  expect(root.children).toEqual([]);
  expect(active).toBeNull();
  expect(changed).not.toHaveBeenCalled();
});

it("builds no Achievements card without a live action root", () => {
  const root = new Element();
  mountedRoots.add(root);
  const append = vi.spyOn(root, "append");
  expect(() =>
    createAchievementsCard(root as unknown as HTMLElement, {
      labels: auditLabels,
      onOpenChange: vi.fn(),
    }),
  ).toThrow("No live action root");
  expect(append).not.toHaveBeenCalled();
  expect(root.children).toEqual([]);
});

it("audits completed Achievements entry reconciliation before refitting or moving focus", () => {
  const f = setup();
  const focused = active;
  corruption.row = true;
  expect(() => f.card.setEntries(entries(8), 0)).toThrow("has no action binding");
  expect(f.card.isOpen()).toBe(false);
  expect(active).toBe(focused);
  expect(f.onOpenChange.mock.calls).toEqual([[true]]);
  corruption.row = false;
  f.card.dispose();
});

it("keeps one catalog summary across pages and uses only the applicable locked progress format", () => {
  const { body, card, footer, next, previous } = setup();
  const formatted = entries(7);
  formatted[0] = { ...formatted[0]!, id: "fullCircle", progress: { have: 83, need: 100 } };
  formatted[1] = { ...formatted[1]!, id: "reliableHand", progress: { have: 3, need: 10 } };
  formatted[2] = { ...formatted[2]!, progress: { have: 5, need: 5 }, unlocked: true };
  card.setEntries(formatted, 14);
  const summary = footer.querySelectorAll(".ada-achievement-summary")[0]!;
  expect(body.querySelectorAll(".ada-achievement-summary")).toHaveLength(0);
  expect(summary.textContent).toBe("14% unlocked");
  expect(
    body.querySelectorAll(".ada-achievement-progress").map((node) => node.textContent),
  ).toEqual(["83% mapped", "3 of 10", "", "", "", ""]);
  next.click();
  expect(footer.querySelectorAll(".ada-achievement-summary")[0]).toBe(summary);
  expect(summary.textContent).toBe("14% unlocked");
  previous.click();
  expect(summary.textContent).toBe("14% unlocked");
  card.setEntries([], 0);
  expect(summary.textContent).toBe("0% unlocked");
  card.dispose();
});
