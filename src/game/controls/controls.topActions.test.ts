import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import {
  admitsShortcutEvent,
  admitsShortcutTarget,
} from "@andornaut/game-kit/runtime/input/shortcutKeys";
import { PAGE_BACK_EVENT } from "@andornaut/game-kit/runtime/web/pwa/backNavigation";
import { followUpdateOffer } from "@andornaut/game-kit/runtime/web/pwa/dom/updateOfferCard";
import type { ActionRoot } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import ts from "typescript";
import { afterEach, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { DESKTOP_SHORTCUT_KEYS, isMenuExitKey } from "../../input/desktop.ts";
import { createUpdateOffer } from "../../pwa/updateOffer.ts";
import { adaActions, createAdaActionRoot } from "../../ui/actions/index.ts";
import { enterPressView, inCurrentView } from "../../ui/actions/pressScope.ts";
import { createBackStack, pressBack } from "../../ui/backStack.ts";
import { SCROLL } from "../../ui/layout/core/contentCard.ts";
import { readViewUnit } from "../../ui/layoutDom/viewScaleBridge.ts";
import { createHudNavigationButton } from "../../ui/pauseButton.ts";
import { EXIT_SHOWN_ATTRIBUTE } from "../../ui/settings/index.ts";
import { createUseDisc } from "../../ui/useDisc.ts";

const source = ts.createSourceFile(
  "controls.ts",
  readFileSync(new URL("./index.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
function actualLeaves(): string {
  let statements: readonly ts.Statement[] = [];
  let disposal: ts.MethodDeclaration | undefined;
  let updateExit: ts.MethodDeclaration | undefined;
  let updateContext: ts.Statement | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === "createControls") {
      statements = node.body!.statements;
    }
    if (
      ts.isVariableDeclaration(node) &&
      node.name.getText(source) === "controls" &&
      node.initializer &&
      ts.isObjectLiteralExpression(node.initializer)
    ) {
      const methods = node.initializer.properties.filter(ts.isMethodDeclaration);
      disposal = methods.find((method) => method.name.getText(source) === "dispose");
      updateExit = methods.find((method) => method.name.getText(source) === "setExitButton");
      updateContext = methods
        .find((method) => method.name.getText(source) === "setPause")
        ?.body?.statements.find((line) => line.getText(source).startsWith("menuContext ="));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const variable = (node: ts.Statement, name: string) =>
    ts.isVariableStatement(node) &&
    node.declarationList.declarations.some((d) => d.name.getText(source) === name);
  const exit = statements.filter((node) =>
    ["exit", "exitButton"].some((name) => variable(node, name)),
  );
  const use = statements.find((node) => variable(node, "use"));
  const useButton = statements.find((node) => variable(node, "useButton"));
  const audit = statements.find(
    (node) => node.getText(source) === "actions.assertBound(useButton);",
  );
  const keys = ["requiredReady", "menuContext", "onBack", "keyDown", "gameEscape"].map((name) => {
    const statement = statements.find((node) => variable(node, name));
    if (!statement) {
      throw Error(`Missing actual Controls declaration ${name}`);
    }
    return statement.getText(source);
  });
  const listen = [
    'window.addEventListener("keydown", keyDown);',
    "window.addEventListener(PAGE_BACK_EVENT, onBack);",
  ];
  const listeners = statements.filter((node) => listen.includes(node.getText(source)));
  const cleanup =
    disposal?.body?.statements.filter((n) =>
      [
        "exit?.dispose();",
        "use.dispose();",
        "for (const leave of leaveBack) {\n        leave();\n      }",
        ...listen.map((statement) => statement.replace("addEventListener", "removeEventListener")),
      ].includes(n.getText(source)),
    ) ?? [];
  if (
    exit.length !== 2 ||
    !use ||
    !useButton ||
    !audit ||
    cleanup.length !== 5 ||
    listeners.length !== 2 ||
    !updateExit ||
    !updateContext
  ) {
    throw Error("Missing actual top-button construction, listener or owned disposal");
  }
  return [
    "let disposed = false; const foregroundRoot = settings.root;",
    ...exit.map((n) => n.getText(source)),
    use.getText(source),
    useButton.getText(source),
    audit.getText(source),
    ...keys,
    ...listeners.map((n) => n.getText(source)),
    `({exitButton, gameEscape, useButton, ${updateExit.getText(source)}, updateContext(view) {
      ${updateContext.getText(source)}
    }, dispose(){ disposed = true;`,
    ...cleanup.map((n) => n.getText(source)),
    "}});",
  ].join("\n");
}
class Element extends EventTarget {
  parentElement: Element | null = null;
  connected = false;
  hidden = false;
  inert = false;
  disabled = false;
  readonly dataset: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  readonly properties = new Map<string, string>();
  readonly style = {
    getPropertyValue: (name: string) => this.properties.get(name) ?? "",
    removeProperty: (name: string) => this.properties.delete(name),
    setProperty: (name: string, value: string) => this.properties.set(name, value),
  };
  className = "";
  readonly classList = {
    add: (...values: string[]) => {
      this.className = [
        ...new Set([...this.className.split(/\s+/u).filter(Boolean), ...values]),
      ].join(" ");
    },
    remove: (...values: string[]) => {
      this.className = this.className
        .split(/\s+/u)
        .filter((token) => token && !values.includes(token))
        .join(" ");
    },
  };
  readonly ownerDocument: FixtureDocument;
  readonly tag: string;
  constructor(document: FixtureDocument, tag = "div") {
    super();
    this.ownerDocument = document;
    this.tag = tag;
  }
  get isConnected(): boolean {
    return this.parentElement?.isConnected ?? this.connected;
  }
  append(...nodes: Element[]) {
    for (const node of nodes) {
      node.parentElement = this;
    }
  }
  replaceChildren(...nodes: Element[]) {
    for (const node of this.ownerDocument.nodes) {
      if (node.parentElement === this) {
        node.parentElement = null;
      }
    }
    this.append(...nodes);
  }
  before(node: Element) {
    node.parentElement = this.parentElement;
  }
  remove() {
    this.parentElement = null;
  }
  contains(node: unknown): boolean {
    return (
      node === this ||
      (node instanceof Element && Boolean(node.parentElement && this.contains(node.parentElement)))
    );
  }
  get outerHTML(): string {
    return `<${this.tag}>`;
  }
  get isContentEditable(): boolean {
    const editable = this.getAttribute("contenteditable");
    if (editable === "false") {
      return false;
    }
    return (
      editable === "" ||
      editable === "true" ||
      editable === "plaintext-only" ||
      (this.parentElement?.isContentEditable ?? false)
    );
  }
  closest(selector: string): Element | null {
    return (selector.includes("[hidden]") && this.hidden) ||
      (selector.includes("[inert]") && this.inert) ||
      selector
        .split(",")
        .map((part) => part.trim())
        .includes(this.tag)
      ? this
      : (this.parentElement?.closest(selector) ?? null);
  }
  matches(selector: string) {
    return selector.split(",").some((part) => {
      const key = part.trim();
      return (
        key === this.tag ||
        (key.startsWith(".") && this.className.split(/\s+/u).includes(key.slice(1))) ||
        (key === ":disabled" && this.disabled) ||
        (key === "[data-action]" && this.dataset.action !== undefined)
      );
    });
  }
  querySelectorAll(selector: string): Element[] {
    return this.ownerDocument.nodes.filter(
      (node) => node !== this && this.contains(node) && node.matches(selector),
    );
  }
  hasAttribute(name: string) {
    return this.attributes.has(name);
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  toggleAttribute(name: string, value: boolean) {
    if (value) {
      this.attributes.set(name, "");
    } else {
      this.attributes.delete(name);
    }
  }
}
// A window where, as at a browser event's target, Back's capture listeners run before the others,
// each in registration order.
class FixtureWindow extends EventTarget {
  readonly #back: { capture: boolean; listener: (event: Event) => void }[] = [];
  override addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    if (type !== PAGE_BACK_EVENT || typeof listener !== "function") {
      super.addEventListener(type, listener, options);
      return;
    }
    const capture = typeof options === "boolean" ? options : options?.capture === true;
    this.#back.push({ capture, listener });
  }
  override removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ): void {
    if (type !== PAGE_BACK_EVENT || typeof listener !== "function") {
      super.removeEventListener(type, listener, options);
      return;
    }
    const capture = typeof options === "boolean" ? options : options?.capture === true;
    const index = this.#back.findIndex(
      (entry) => entry.listener === listener && entry.capture === capture,
    );
    if (index >= 0) {
      this.#back.splice(index, 1);
    }
  }
  override dispatchEvent(event: Event): boolean {
    if (event.type !== PAGE_BACK_EVENT) {
      return super.dispatchEvent(event);
    }
    let stopped = false;
    event.stopImmediatePropagation = () => {
      stopped = true;
    };
    const ordered = [
      ...this.#back.filter(({ capture }) => capture),
      ...this.#back.filter(({ capture }) => !capture),
    ];
    for (const { listener } of ordered) {
      if (stopped) {
        break;
      }
      listener(event);
    }
    return !event.defaultPrevented;
  }
}
class FixtureDocument extends EventTarget {
  readonly nodes: Element[] = [];
  hidden = false;
  defaultView = Object.assign(new FixtureWindow(), {
    HTMLElement: Element,
    Node: Element,
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    getComputedStyle: () => ({ getPropertyValue: () => "1" }),
    performance: { now: () => Date.now() },
    setTimeout: (fn: () => void, delay: number) => setTimeout(fn, delay),
  });
  createElement(tag?: string) {
    const node = new Element(this, tag);
    this.nodes.push(node);
    return node;
  }
}
const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0).reverse()) {
    stop();
  }
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function fixture(exit = true, audit?: (actions: ActionRoot) => void, onStartBack?: () => void) {
  vi.useFakeTimers();
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
  vi.stubGlobal("fetch", () => Promise.reject(new Error("No pose asset in this fixture")));
  const document = new FixtureDocument(),
    root = document.createElement(),
    useHost = document.createElement();
  root.connected = true;
  root.append(useHost);
  let ready = true,
    notify = () => {};
  const host = root as unknown as HTMLElement;
  const actions = createAdaActionRoot(
    {
      required: {
        ready: () => ready,
        subscribe: (next) => {
          notify = next;
          return () => {};
        },
      },
    },
    host,
  );
  stops.push(actions.dispose);
  audit?.(actions);
  const backStack = createBackStack();
  const openNavigation = vi.fn();
  const options = {
    onStartBack,
    requiredReady: () => ready,
    ...(exit ? { exit: { label: "Exit", onExit: vi.fn() } } : {}),
  };
  const value = runInContext(
    ts.transpileModule(actualLeaves(), { compilerOptions: { target: ts.ScriptTarget.ES2023 } })
      .outputText,
    createContext({
      CONTENT,
      CONTROL_KEYS: new Set(),
      DESKTOP_SHORTCUT_KEYS,
      EXIT_SHOWN_ATTRIBUTE,
      Element,
      HTMLElement: Element,
      PAGE_BACK_EVENT,
      SCROLL,
      actions,
      admitsShortcutEvent,
      admitsShortcutTarget,
      backStack,
      context: undefined,
      createHudNavigationButton,
      createUseDisc,
      document,
      inCurrentView,
      isMenuExitKey,
      leaveBack: [],
      openNavigation,
      options,
      pressBack,
      readViewUnit,
      reducedMotion: false,
      settings: { root, useHost },
      state: { accepts: () => false },
      useShown: false,
      window: document.defaultView,
    }),
  ) as {
    exitButton?: Element;
    useButton: Element;
    gameEscape(): (() => void) | undefined;
    dispose: () => void;
    setExitButton(shown: boolean): void;
    updateContext(view: { menuContext: "start" | "nonplay" }): void;
  };
  stops.push(value.dispose);
  const event = (type: string, target: Element, detail = 1) => {
    const e = new Event(type, { cancelable: true });
    Object.defineProperties(
      e,
      Object.fromEntries(
        Object.entries({
          button: 0,
          clientX: 0,
          clientY: 0,
          detail,
          isPrimary: true,
          pointerId: 7,
          target,
        }).map(([key, item]) => [key, { value: item }]),
      ),
    );
    return e;
  };
  const down = (target: Element) => {
    document.dispatchEvent(event("pointerdown", target));
    root.dispatchEvent(event("pointerdown", target));
  };
  const click = (target: Element, detail = 0) => {
    const e = event("click", target, detail);
    root.dispatchEvent(e);
    if (!e.defaultPrevented) {
      target.dispatchEvent(event("click", target, detail));
    }
    return e;
  };
  const up = (target: Element) => {
    document.dispatchEvent(event("pointerup", target));
    return click(target, 1);
  };
  const key = (code: string, target = root, repeat = false) => {
    const e = event("keydown", target, 0);
    Object.defineProperties(e, { code: { value: code }, repeat: { value: repeat } });
    document.defaultView.dispatchEvent(e);
    return e;
  };
  return {
    ...value,
    backStack,
    click,
    document,
    down,
    host,
    key,
    openNavigation,
    options,
    phoneBack: () => document.defaultView.dispatchEvent(new Event(PAGE_BACK_EVENT)),
    root,
    setReady(value: boolean) {
      ready = value;
      notify();
    },
    up,
  };
}
it("routes actual Exit through one hold and the current native callback", () => {
  const f = fixture();
  const node = f.exitButton!;
  expect(node.matches("button")).toBe(true);
  expect(node.matches(".ui-standard-button")).toBe(true);
  expect(node.getAttribute("aria-label")).toBe("Exit");
  // The Kit HUD disc's face shows Art's Exit faces.
  expect(node.querySelectorAll(".ui-button-face").map((face) => face.hidden)).toEqual([false]);
  expect(node.style.getPropertyValue("--ui-hud-disc-image")).toBe(
    'url("/art/ui/hud-discs/exit-rest.svg")',
  );
  node.hidden = false;
  const initial = f.options.exit!.onExit;
  const current = vi.fn();
  f.down(node);
  vi.advanceTimersByTime(499);
  expect(initial).not.toHaveBeenCalled();
  f.options.exit!.onExit = current;
  vi.advanceTimersByTime(1);
  expect(current).toHaveBeenCalledOnce();
  expect(f.up(node).defaultPrevented).toBe(true);
  expect(current).toHaveBeenCalledOnce();
  f.click(node, 0);
  expect(current).toHaveBeenCalledTimes(2);
  expect(initial).not.toHaveBeenCalled();
});

it("keeps actual Exit unavailable under hidden, inert, covered, readiness and disposal guards", () => {
  const f = fixture();
  const node = f.exitButton!;
  const run = f.options.exit!.onExit;
  f.click(node);
  expect(run).not.toHaveBeenCalled();
  node.hidden = false;
  for (const flag of ["hidden", "inert", "disabled"] as const) {
    node[flag] = true;
    f.click(node);
    expect(run).not.toHaveBeenCalled();
    node[flag] = false;
  }
  f.setReady(false);
  f.click(node);
  expect(run).not.toHaveBeenCalled();
  f.setReady(true);
  const dialog = new Element(node.ownerDocument);
  dialog.parentElement = f.root;
  f.down(node);
  const leave = enterPressView(f.host, dialog as unknown as HTMLElement);
  vi.advanceTimersByTime(500);
  f.up(node);
  expect(run).not.toHaveBeenCalled();
  leave();
  node.parentElement = null;
  f.click(node);
  expect(run).not.toHaveBeenCalled();
  node.parentElement = f.root;
  f.down(node);
  f.dispose();
  vi.advanceTimersByTime(500);
  f.up(node);
  f.click(node);
  expect(adaActions(f.host).resolveHold(node as unknown as HTMLElement)).toBeNull();
  expect(run).not.toHaveBeenCalled();
});

it("audits the completed Controls construction's Use and Exit bindings on the action root", () => {
  const audited: Element[] = [];
  const f = fixture(true, (actions) => {
    const assertBound = actions.assertBound.bind(actions);
    vi.spyOn(actions, "assertBound").mockImplementation((subtree) => {
      audited.push(subtree as unknown as Element);
      assertBound(subtree);
    });
  });
  expect(audited).toEqual(expect.arrayContaining([f.useButton, f.exitButton]));
});

it("keeps optional Exit absent and retains the owned Use binding", () => {
  const f = fixture(false);
  expect(f.exitButton).toBeUndefined();
  expect(f.options.exit).toBeUndefined();
  expect(f.useButton.hidden).toBe(true);
  expect(f.root.querySelectorAll("[data-action]")).toEqual([]);
  const actions = adaActions(f.host);
  const audit = () => actions.assertBound(f.useButton as unknown as HTMLElement);
  expect(audit).not.toThrow();
  f.dispose();
  expect(audit).toThrow("Discrete control has no action binding: <button>");
});

it("routes Start Q once and guards the game fallback and phone Back through disposal", () => {
  const f = fixture();
  const exit = f.options.exit!.onExit;
  const button = f.exitButton!;
  f.setExitButton(true);
  f.updateContext({ menuContext: "start" });
  expect(f.key("KeyQ", button, true).defaultPrevented).toBe(false);
  for (const tag of ["input", "textarea", "select"]) {
    const editable = f.document.createElement(tag);
    f.root.append(editable);
    expect(f.key("KeyQ", editable).defaultPrevented).toBe(false);
  }
  expect(exit).not.toHaveBeenCalled();
  expect(f.key("KeyQ", button).defaultPrevented).toBe(true);
  expect(exit).toHaveBeenCalledOnce();
  expect(f.key("Enter", button).defaultPrevented).toBe(false);
  f.click(button);
  expect(exit).toHaveBeenCalledTimes(2);
  expect(f.gameEscape()).toBeTypeOf("function");
  f.gameEscape()?.();
  f.phoneBack();
  expect(f.openNavigation).toHaveBeenCalledTimes(2);
  expect(exit).toHaveBeenCalledTimes(2);

  f.dispose();
  expect(f.key("KeyQ", button).defaultPrevented).toBe(false);
  expect(f.gameEscape()).toBeUndefined();
  f.phoneBack();
  expect(f.openNavigation).toHaveBeenCalledTimes(2);
  f.click(button);
  expect(exit).toHaveBeenCalledTimes(2);
});

it("fences phone Back on an empty stack until required resources are ready", () => {
  const f = fixture();
  f.setReady(false);
  f.phoneBack();
  expect(f.openNavigation).not.toHaveBeenCalled();

  f.setReady(true);
  f.phoneBack();
  expect(f.openNavigation).toHaveBeenCalledOnce();
});

it("fences phone Back on an open stack, then restores focus one layer at a time", () => {
  const f = fixture();
  let parentOpen = true;
  let focused: "child" | "parent" | "opener" = "child";
  const defer = vi.fn(() => {
    focused = "parent";
  });
  const parentBack = vi.fn(() => {
    parentOpen = false;
    focused = "opener";
  });
  f.backStack.register({ back: parentBack, isOpen: () => parentOpen });
  f.backStack.register({ back: defer, isOpen: () => focused === "child" });

  f.setReady(false);
  f.phoneBack();
  expect(defer).not.toHaveBeenCalled();
  expect(parentBack).not.toHaveBeenCalled();
  expect(focused).toBe("child");
  expect(f.openNavigation).not.toHaveBeenCalled();

  f.setReady(true);
  f.phoneBack();
  expect(defer).toHaveBeenCalledOnce();
  expect(parentBack).not.toHaveBeenCalled();
  expect(focused).toBe("parent");
  f.phoneBack();
  expect(defer).toHaveBeenCalledOnce();
  expect(parentBack).toHaveBeenCalledOnce();
  expect(focused).toBe("opener");
  expect(f.openNavigation).not.toHaveBeenCalled();
});

it("cancels the update offer on phone Back while loading and once ready, before Controls' Back", () => {
  const f = fixture();
  // The Kit's update offer follower over a card that takes input: while the card shows, its
  // capture listener on window cancels the offer on Back, as mountUpdateOfferCard registers it.
  const offer = createUpdateOffer();
  const save = vi.fn();
  const release = vi.fn();
  const follower = followUpdateOffer(
    {
      back: f.document.defaultView,
      card: () => ({
        accepts: () => true,
        close: vi.fn(),
        open: vi.fn(),
        setEnabled: vi.fn(),
        setTitle: vi.fn(),
      }),
      pause: () => release,
      save,
    },
    offer,
  );
  stops.push(follower.dispose);
  for (const ready of [false, true]) {
    f.setReady(ready);
    const next = { dismiss: vi.fn(), updateNow: vi.fn(async () => {}), version: `next-${ready}` };
    offer.offer(next);
    expect(follower.isOpen()).toBe(true);
    f.phoneBack();
    // Cancelled like Cancel: the staged build stays for the next launch, and play continues.
    expect(next.dismiss).toHaveBeenCalledOnce();
    expect(next.updateNow).not.toHaveBeenCalled();
    expect(offer.current().visible).toBe(false);
    expect(follower.isOpen()).toBe(false);
  }
  expect(release).toHaveBeenCalledTimes(2);
  expect(save).not.toHaveBeenCalled();
  // The offer took each Back: nothing reached Controls' Back.
  expect(f.openNavigation).not.toHaveBeenCalled();
  f.phoneBack();
  expect(f.openNavigation).toHaveBeenCalledOnce();
});

it("offers Exit confirmation only for a ready bare Start platform Back", () => {
  let open = false;
  const show = vi.fn(() => {
    open = true;
  });
  const cancel = vi.fn(() => {
    open = false;
  });
  const f = fixture(false, undefined, show);
  f.backStack.register({ back: cancel, isOpen: () => open });
  f.phoneBack();
  expect(f.openNavigation).toHaveBeenCalledOnce();
  expect(show).not.toHaveBeenCalled();
  f.updateContext({ menuContext: "start" });
  f.setReady(false);
  f.phoneBack();
  expect(show).not.toHaveBeenCalled();
  f.setReady(true);
  const closeChild = vi.fn();
  const unregister = f.backStack.register({ back: closeChild, isOpen: () => true });
  f.phoneBack();
  expect(closeChild).toHaveBeenCalledOnce();
  expect(show).not.toHaveBeenCalled();
  unregister();
  f.gameEscape()?.();
  expect(f.openNavigation).toHaveBeenCalledTimes(2);
  expect(show).not.toHaveBeenCalled();
  f.phoneBack();
  expect(show).toHaveBeenCalledOnce();
  f.phoneBack();
  expect(cancel).toHaveBeenCalledOnce();
  expect(show).toHaveBeenCalledOnce();
  f.phoneBack();
  expect(show).toHaveBeenCalledTimes(2);
  f.gameEscape()?.();
  expect(cancel).toHaveBeenCalledTimes(2);
  expect(f.openNavigation).toHaveBeenCalledTimes(2);
});

it("keeps Q fenced by runtime capability, readiness, menu context and the registered back stack", () => {
  const absent = fixture(false);
  absent.updateContext({ menuContext: "start" });
  expect(absent.key("KeyQ").defaultPrevented).toBe(false);
  const f = fixture();
  const exit = f.options.exit!.onExit;
  f.setExitButton(true);
  f.updateContext({ menuContext: "nonplay" });
  expect(f.key("KeyQ").defaultPrevented).toBe(false);
  f.updateContext({ menuContext: "start" });
  f.setReady(false);
  expect(f.key("KeyQ").defaultPrevented).toBe(false);
  f.click(f.exitButton!);
  expect(exit).not.toHaveBeenCalled();
  f.setReady(true);
  const back = vi.fn();
  const leave = f.backStack.register({ back, isOpen: () => true });
  expect(f.key("KeyQ").defaultPrevented).toBe(false);
  f.phoneBack();
  expect(back).toHaveBeenCalledOnce();
  expect(exit).not.toHaveBeenCalled();
  leave();
  expect(f.key("KeyQ").defaultPrevented).toBe(true);
  expect(exit).toHaveBeenCalledOnce();
});

it.each(["hidden", "inert", "disabled", "detached", "background", "covered"] as const)(
  "bare Start Exit contract refuses Q while its native action is %s",
  (kind) => {
    const f = fixture();
    const button = f.exitButton!;
    const exit = f.options.exit!.onExit;
    f.setExitButton(kind !== "hidden");
    f.updateContext({ menuContext: "start" });
    let leave: (() => void) | undefined;
    if (kind === "inert" || kind === "disabled") {
      button[kind] = true;
    } else if (kind === "background") {
      f.document.hidden = true;
    } else if (kind === "detached") {
      button.parentElement = null;
    } else if (kind === "covered") {
      const cover = f.document.createElement();
      f.root.append(cover);
      leave = enterPressView(f.host, cover as unknown as HTMLElement);
    }
    try {
      f.click(button);
      expect(exit).not.toHaveBeenCalled();
      const key = f.key("KeyQ");
      expect({ calls: exit.mock.calls.length, prevented: key.defaultPrevented }).toEqual({
        calls: 0,
        prevented: false,
      });
    } finally {
      leave?.();
    }
  },
);

it("bare Start Exit contract refuses Q from editable content", () => {
  const f = fixture();
  f.setExitButton(true);
  f.updateContext({ menuContext: "start" });
  const edit = f.document.createElement();
  edit.setAttribute("contenteditable", "true");
  const target = f.document.createElement("span");
  f.root.append(edit);
  edit.append(target);
  for (const contentEditable of ["true", "plaintext-only"]) {
    edit.setAttribute("contenteditable", contentEditable);
    const key = f.key("KeyQ", target);
    expect({
      calls: f.options.exit!.onExit.mock.calls.length,
      prevented: key.defaultPrevented,
    }).toEqual({
      calls: 0,
      prevented: false,
    });
  }
  target.setAttribute("contenteditable", "false");
  expect(f.key("KeyQ", target).defaultPrevented).toBe(true);
  expect(f.options.exit!.onExit).toHaveBeenCalledOnce();
});
