import { actionRootOf } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { createAdaActionRoot } from "../actions/index.ts";
import { enterPressView, rootPressGuard } from "../actions/pressScope.ts";
import { holdModalStack } from "../modalLayer.ts";
import { createRestartCard } from "./restartCard.ts";

const resolveHold = (root: HTMLElement, target: EventTarget | null) =>
  actionRootOf(root)?.resolveHold(target) ?? null;

let doc: EventTarget & {
  hitTarget: Element | null;
  elementFromPoint: () => Element | null;
  activeElement: Element | null;
  createElement: (tag: string) => Element;
  defaultView: EventTarget & {
    HTMLElement: typeof Element;
    Node: typeof Element;
    clearTimeout: typeof clearTimeout;
    setTimeout: typeof setTimeout;
    getComputedStyle: () => object;
    performance: typeof performance;
  };
  fonts: { ready: Promise<void> };
};
class Element extends EventTarget {
  readonly tagName: string;
  type = "";
  constructor(tag = "div") {
    super();
    this.tagName = tag.toUpperCase();
    if (tag === "button") {
      this.type = "button";
    }
  }
  nodeType = 1;
  parentElement: Element | null = null;
  children: Element[] = [];
  className = "";
  dataset: Record<string, string> = {};
  hidden = false;
  disabled = false;
  isConnected = true;
  firstChild = { nodeType: 3, nodeValue: "" };
  style = {
    alignSelf: "",
    getPropertyValue: () => "",
    minWidth: "",
    setProperty() {},
  };
  attributes = new Map<string, string>();
  textContent = "";
  get ownerDocument() {
    return doc;
  }
  get parentNode() {
    return this.parentElement;
  }
  get nextSibling(): Element | null {
    return this.parentElement?.children[this.parentElement.children.indexOf(this) + 1] ?? null;
  }
  classList = {
    add: (...names: string[]) => names.forEach((name) => this.classList.toggle(name, true)),
    contains: (name: string) => this.className.split(" ").includes(name),
    remove: (name: string) => this.classList.toggle(name, false),
    toggle: (name: string, force?: boolean) => {
      const classes = new Set(this.className.split(" ").filter(Boolean));
      const on = force ?? !classes.has(name);
      if (on) {
        classes.add(name);
      } else {
        classes.delete(name);
      }
      this.className = [...classes].join(" ");
      return on;
    },
  };
  append(...nodes: Element[]) {
    for (const node of nodes) {
      this.insertBefore(node, null);
    }
  }
  insertBefore(node: Element, before: Element | null) {
    node.remove();
    node.parentElement = this;
    node.isConnected = this.isConnected;
    const index = before === null ? this.children.length : this.children.indexOf(before);
    this.children.splice(index, 0, node);
  }
  replaceChildren(...nodes: Element[]) {
    for (const child of [...this.children]) {
      child.remove();
    }
    this.append(...nodes);
  }
  remove() {
    if (this.parentElement) {
      this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1);
    }
    this.parentElement = null;
    this.isConnected = false;
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  contains(node: unknown): boolean {
    return node === this || this.children.some((child) => child.contains(node));
  }
  closest(): Element | null {
    return this.hidden ? this : (this.parentElement?.closest() ?? null);
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  toggleAttribute(name: string, force = !this.attributes.has(name)) {
    if (force) {
      this.setAttribute(name, "");
    } else {
      this.removeAttribute(name);
    }
    return force;
  }
  querySelector(selector: string): Element | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  matches(selector: string): boolean {
    return selector.split(",").some((part) => {
      const value = part.trim();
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
        return this.dataset.action !== undefined || this.attributes.has("data-action");
      }
      const input = /^input\[type=["'](button|submit|reset)["']\]$/.exec(value);
      if (input) {
        return this.tagName === "INPUT" && (this.attributes.get("type") ?? this.type) === input[1];
      }
      const role = /^\[role=["']([^"']+)["']\]$/.exec(value);
      if (role) {
        return this.attributes.get("role") === role[1];
      }
      const action = /^\[data-action=["']([^"']+)["']\]$/.exec(value);
      return (
        action !== null && (this.dataset.action ?? this.attributes.get("data-action")) === action[1]
      );
    });
  }
  querySelectorAll(selector: string): Element[] {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }
  click() {
    this.dispatchEvent(new Event("click", { cancelable: true }));
  }
  focus() {
    doc.activeElement = this;
  }
}

const native = vi.hoisted(() => ({
  dispose: vi.fn(),
  fit: vi.fn(),
  present: vi.fn(),
}));
vi.mock("../kitCard.ts", () => ({
  createKitCard: (_document: unknown, close: Element, options: { readonly title: string }) => {
    const frame = new Element(),
      card = new Element(),
      body = new Element(),
      footer = new Element(),
      header = new Element(),
      title = new Element();
    card.setAttribute("role", "dialog");
    card.className = "ada-card ui-modal-card";
    body.className = "ui-modal-content";
    title.textContent = options.title;
    header.append(title);
    card.append(header, body, footer, close);
    frame.append(card);
    return {
      body,
      card,
      dispose: native.dispose,
      fit: native.fit,
      footer,
      frame,
      header,
      setSize: vi.fn(),
      setTitle: (text: string) => {
        title.textContent = text;
      },
      title,
    };
  },
}));
vi.mock("../modal.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../modal.ts")>()),
  createActions: () => new Element(),
  createButton: (label: string) => {
    const button = new Element("button");
    button.firstChild.nodeValue = label;
    return button;
  },
  setFooterAction: (intent: string, root: Element) => {
    root.dataset.footerAction = intent;
  },
}));
vi.mock("../buttonPresentation.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../buttonPresentation.ts")>();
  return {
    ...actual,
    applyAdaControlTheme: () => {},
    presentAdaButtonContent: (...args: Parameters<typeof actual.presentAdaButtonContent>) => {
      const presented = actual.presentAdaButtonContent(...args);
      return {
        ...presented,
        update(props: Parameters<typeof presented.update>[0]) {
          native.present(props);
          presented.update(props);
        },
      };
    },
  };
});
// The controls overlay's shared modal layer, recorded: the confirm must take the top over Cheats.
const published = vi.hoisted(() => ({
  dispose: vi.fn(),
  leave: vi.fn(),
  open: vi.fn(),
  roots: [] as unknown[],
}));
vi.mock("@andornaut/game-kit/runtime/web/ui/dom/modalLayer", async (original) => ({
  ...(await original<typeof import("@andornaut/game-kit/runtime/web/ui/dom/modalLayer")>()),
  createModalLayer: (root: unknown) => {
    published.roots.push(root);
    const open = new Set<unknown>();
    return {
      back: () => false,
      dialogs: () => [...open],
      dispose: published.dispose,
      open: (options: unknown, dialog: unknown) => {
        published.open(options, dialog);
        open.add(dialog);
        return () => {
          open.delete(dialog);
          published.leave();
        };
      },
    };
  },
}));
const focusTarget = vi.hoisted(() => vi.fn((element: Element) => element.focus()));
vi.mock("@andornaut/game-kit/runtime/web/ui/dom/focusModality", async (original) => ({
  ...(await original<typeof import("@andornaut/game-kit/runtime/web/ui/dom/focusModality")>()),
  focusDefault: (element: Element) => {
    focusTarget(element);
    return true;
  },
  focusTarget,
}));

beforeEach(() => {
  doc = Object.assign(new EventTarget(), {
    activeElement: null,
    createElement: (tag: string) => new Element(tag),
    defaultView: Object.assign(new EventTarget(), {
      HTMLElement: Element,
      Node: Element,
      clearTimeout,
      getComputedStyle: () => ({ getPropertyValue: () => "1" }),
      performance,
      setTimeout,
    }),
    elementFromPoint: () => doc.hitTarget,
    fonts: { ready: Promise.resolve() },
    hitTarget: null as Element | null,
  });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
});
const rootReleases: (() => void)[] = [];
afterEach(() => {
  for (const stop of rootReleases.splice(0).reverse()) {
    stop();
  }
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
function fixture(
  rewind?: (current: () => boolean) => Promise<(() => void) | null>,
  requestExit?: () => Promise<boolean>,
  canExit = () => true,
) {
  const root = new Element(),
    onRestart = vi.fn();
  const guard = rootPressGuard(root as unknown as HTMLElement);
  rootReleases.push(
    createAdaActionRoot(
      { pointerRelease: { resolvePointer: () => undefined } },
      root as unknown as HTMLElement,
    ).dispose,
  );
  const labels = {
    cancel: "Cancel",
    close: "Close",
    restart: "Restart",
    title: "Restart?",
    warning: CONTENT.labels.restartWarning!,
  };
  const card = createRestartCard(
    root as unknown as HTMLElement,
    requestExit
      ? {
          canExit,
          kind: "exit-prompt",
          labels: { ...labels, restart: "Exit", title: "Exit" },
          refusalReason: CONTENT.labels.actionUnavailable!,
          requestExit,
        }
      : rewind
        ? { commit: rewind, kind: "rewind-quests", labels: { ...labels, body: "Confirm rewind." } }
        : { labels, onRestart },
  );
  const modal = root.children[0]!;
  const action = (name: string) => modal.querySelector(`[data-action="${name}"]`)!;
  return { action, card, guard, modal, onRestart, root };
}

it("confirms platform Exit once, keeps a declined request open, and lets Cancel and X stay", async () => {
  let finish!: (left: boolean) => void;
  const requestExit = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        finish = resolve;
      }),
  );
  const f = fixture(undefined, requestExit);
  const cancel = f.action("exit-prompt-cancel");
  const exit = f.action("exit-prompt-confirm");
  const close = f.action("close-exit-prompt");
  f.card.open();
  expect(f.modal.querySelector(".ada-confirm-warning")).toBeNull();
  expect(native.present).toHaveBeenCalledWith(
    expect.objectContaining({ actionId: "exit-prompt-cancel", label: "Cancel" }),
  );
  expect(native.present).toHaveBeenCalledWith(
    expect.objectContaining({ actionId: "exit-prompt-confirm", label: "Exit" }),
  );
  expect(doc.activeElement).toBe(cancel);
  cancel.click();
  expect(f.card.isOpen()).toBe(false);
  f.card.open();
  close.click();
  expect(f.card.isOpen()).toBe(false);
  expect(requestExit).not.toHaveBeenCalled();

  f.card.open();
  exit.click();
  exit.click();
  expect(requestExit).toHaveBeenCalledOnce();
  cancel.click();
  expect(f.card.isOpen()).toBe(true);
  finish(false);
  await Promise.resolve();
  expect(f.card.isOpen()).toBe(true);
  exit.click();
  exit.click();
  expect(requestExit).toHaveBeenCalledTimes(2);
  finish(true);
  await Promise.resolve();
  exit.click();
  expect(requestExit).toHaveBeenCalledTimes(2);
  expect(f.card.isOpen()).toBe(false);
  f.card.dispose();
});

it("keeps Cancel live and declines an Exit that is unavailable at activation", () => {
  let available = true;
  const requestExit = vi.fn(async () => true);
  const f = fixture(undefined, requestExit, () => available);
  f.card.open();
  const exit = f.action("exit-prompt-confirm");
  available = false;
  exit.click();
  expect(exit.hidden).toBe(false);
  expect(exit.getAttribute("aria-disabled")).toBe("true");
  expect(exit.getAttribute("aria-description")).toBe("Action unavailable.");
  expect(requestExit).not.toHaveBeenCalled();
  expect(f.card.isOpen()).toBe(true);
  f.action("exit-prompt-cancel").click();
  expect(f.card.isOpen()).toBe(false);
  f.card.dispose();
});

describe("Restart's configured production binding", () => {
  it("opens on top of the controls overlay's shared modal layer, focused on Cancel", () => {
    published.roots.length = 0;
    const f = fixture(),
      cancel = f.action("restart-cancel"),
      frame = f.modal.querySelector('[role="dialog"]')!;
    // One layer shared by every modal in the overlay, Cheats and Settings included.
    expect(published.roots).toEqual([f.root]);
    f.card.open();
    expect(published.open).toHaveBeenCalledOnce();
    expect(published.open.mock.calls[0]![1]).toBe(frame);
    expect(published.open.mock.calls[0]![0]).toMatchObject({ focus: cancel });
    f.card.open();
    expect(published.open).toHaveBeenCalledOnce();
    cancel.click();
    expect(published.leave).toHaveBeenCalledOnce();
    f.card.dispose();
    expect(published.dispose).toHaveBeenCalledOnce();
  });

  it("retains the accessible warning, keyed controls and Cancel focus across reopen", async () => {
    const f = fixture(),
      cancel = f.action("restart-cancel"),
      frame = f.modal.querySelector('[role="dialog"]')!;
    expect(cancel.classList.contains("ui-standard-button")).toBe(true);
    expect(f.action("restart-confirm").classList.contains("ui-standard-button")).toBe(true);
    expect(f.modal.hidden).toBe(true);
    expect(f.modal.querySelector(".ada-card")?.dataset.dialog).toBe("restart");
    const body = f.modal.querySelector(".ui-modal-content")!;
    const warning = body.querySelector(".ada-confirm-warning")!;
    expect(warning.textContent).toBe(CONTENT.labels.restartWarning);
    expect(warning.getAttribute("id")).toMatch(/^ada-restart-warning-\d+$/u);
    expect(frame.getAttribute("aria-describedby")).toBe(warning.getAttribute("id"));
    f.card.open();
    expect(doc.activeElement).toBe(cancel);
    expect(focusTarget).toHaveBeenLastCalledWith(cancel);
    expect(native.fit).toHaveBeenCalledOnce();
    await f.card.settle();
    cancel.click();
    expect(f.card.isOpen()).toBe(false);
    expect(f.onRestart).not.toHaveBeenCalled();
    f.card.open();
    expect(f.action("restart-cancel")).toBe(cancel);
    expect(f.modal.querySelector('[role="dialog"]')).toBe(frame);
    expect(body.querySelector(".ada-confirm-warning")).toBe(warning);
    expect(frame.getAttribute("aria-describedby")).toBe(warning.getAttribute("id"));
    expect(doc.activeElement).toBe(cancel);
    expect(focusTarget).toHaveBeenCalledTimes(2);
    f.card.dispose();
  });

  it("holds the original Restart action once and refuses hidden or covered controls", () => {
    const f = fixture();
    f.card.open();
    const button = f.action("restart-confirm");
    const resolve = () =>
      resolveHold(f.root as unknown as HTMLElement, button as unknown as HTMLElement);
    const other = new Element();
    f.root.append(other);
    const leave = enterPressView(f.root as unknown as HTMLElement, other as unknown as HTMLElement);
    expect(resolve()?.available() ?? false).toBe(false);
    resolve()?.activate();
    expect(f.onRestart).not.toHaveBeenCalled();
    leave();
    expect(resolve()?.available()).toBe(true);
    resolve()?.activate();
    expect(f.card.isOpen()).toBe(false);
    expect(f.onRestart).toHaveBeenCalledOnce();
    button.click();
    resolve()?.activate();
    expect(f.onRestart).toHaveBeenCalledOnce();
    f.card.dispose();
    expect(resolve()).toBeNull();
  });

  it("invalidates captured gestures on open, Close and imperative Back without restarting", () => {
    const f = fixture(),
      before = f.guard.gate.capture();
    f.card.open();
    expect(before()).toBe(false);
    const whileOpen = f.guard.gate.capture();
    f.modal.querySelector(".ada-close")!.click();
    expect(whileOpen()).toBe(false);
    expect(f.card.isOpen()).toBe(false);
    f.card.open();
    const reopened = f.guard.gate.capture();
    f.card.close();
    expect(reopened()).toBe(false);
    expect(f.onRestart).not.toHaveBeenCalled();
    f.card.dispose();
    f.card.open();
    expect(f.card.isOpen()).toBe(false);
    expect(f.root.className).not.toContain("ada-restart-open");
  });

  it("delegates outside dismissal to the native tap guard without restarting", () => {
    const f = fixture();
    f.card.open();
    const event = (type: string, x: number) => {
      const e = new Event(type, { cancelable: true });
      Object.defineProperties(
        e,
        Object.fromEntries(
          Object.entries({
            button: 0,
            clientX: x,
            clientY: 0,
            detail: type === "click" ? 1 : 0,
            isPrimary: true,
            pointerId: 1,
            target: f.modal,
          }).map(([key, value]) => [key, { value }]),
        ),
      );
      doc.hitTarget = f.modal;
      if (type === "pointerdown") {
        doc.dispatchEvent(e);
        f.root.dispatchEvent(e);
      } else if (type === "click") {
        f.root.dispatchEvent(e);
        if (!e.defaultPrevented) {
          f.modal.dispatchEvent(e);
        }
      } else {
        doc.dispatchEvent(e);
      }
      return e;
    };
    event("pointerdown", 0);
    event("pointerup", 30);
    const dragClick = event("click", 30);
    expect(f.card.isOpen()).toBe(true);
    event("pointerdown", 0);
    event("pointerup", 1);
    const tapClick = event("click", 1);
    expect(f.card.isOpen()).toBe(false);
    expect(dragClick.defaultPrevented).toBe(true);
    expect(tapClick.defaultPrevented).toBe(true);
    expect(f.onRestart).not.toHaveBeenCalled();
    f.card.dispose();
    expect(native.dispose).toHaveBeenCalledOnce();
  });
});

it("keeps rewind confirmation open on failed commit and accepts a successful retry only once", async () => {
  let finish!: (handoff: (() => void) | null) => void;
  const commit = vi.fn<(current: () => boolean) => Promise<(() => void) | null>>(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const f = fixture(commit);
  f.card.open();
  // The confirm opens on the Kit modal stack, which draws it over Cheats; it does not pause play.
  const held = holdModalStack(f.root as unknown as HTMLElement);
  expect(held.stack.dialogs()).toHaveLength(1);
  expect(held.pausesPlay()).toBe(false);
  held.release();
  const reset = f.action("rewind-quests-confirm");
  expect(f.modal.querySelector(".ada-confirm-warning")).toBeNull();
  reset.dispatchEvent(new Event("click"));
  reset.dispatchEvent(new Event("click"));
  expect(commit).toHaveBeenCalledOnce();
  expect(commit.mock.calls[0]![0]()).toBe(true);
  f.card.close();
  expect(f.card.isOpen()).toBe(true);
  finish(null);
  await vi.waitFor(() => {
    reset.dispatchEvent(new Event("click"));
    expect(commit).toHaveBeenCalledTimes(2);
  });
  const handoff = vi.fn(() => expect(f.card.isOpen()).toBe(false));
  finish(handoff);
  await vi.waitFor(() => expect(handoff).toHaveBeenCalledOnce());
  expect(f.onRestart).not.toHaveBeenCalled();
  f.card.dispose();
});
