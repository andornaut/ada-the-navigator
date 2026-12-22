import { actionRootOf } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { OVERNIGHT_SLEEP } from "../../data/storybook.ts";
import { GameModel } from "../../model/game/gameModel.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { endArrivalGrace } from "../../testing/arrivalGrace.ts";
import { supportEntropy } from "../../testing/launchSeeds.ts";
import { createAdaActionRoot, enterPressView } from "../actions/index.ts";
import { StoryShell } from "./shell.ts";

const resolveHold = (root: HTMLElement, target: EventTarget | null) =>
  actionRootOf(root)?.resolveHold(target) ?? null;

vi.mock("../uiSkin.ts", () => ({ applyButtonSkin: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@andornaut/game-kit/runtime/web/ui/dom/focusModality", async (original) => {
  const focusTarget = vi.fn();
  return {
    ...(await original<typeof import("@andornaut/game-kit/runtime/web/ui/dom/focusModality")>()),
    // A screen's default focus on open, as on a fine pointer: the focus target.
    focusDefault: (element: HTMLElement) => {
      focusTarget(element);
      return true;
    },
    focusTarget,
  };
});

class Element extends EventTarget {
  children: Element[] = [];
  disabled = false;
  tagName = "DIV";
  id = "";
  readonly attributes = new Map<string, string>();
  className = "";
  readonly classList = {
    add: (name: string) => {
      this.className = [...new Set([...this.className.split(" "), name])].filter(Boolean).join(" ");
    },
    toggle: (name: string, enabled: boolean) => {
      if (enabled) {
        this.classList.add(name);
      } else {
        this.className = this.className
          .split(" ")
          .filter((token) => token !== name)
          .join(" ");
      }
    },
  };
  dataset: Record<string, string> = {};
  hidden = false;
  inert = false;
  parent: Element | null = null;
  get parentElement(): Element | null {
    return this.parent;
  }
  get isConnected(): boolean {
    return this === (document.body as unknown) || (this.parent?.isConnected ?? false);
  }
  contains(node: unknown): boolean {
    return node === this || this.children.some((child) => child.contains(node));
  }
  readonly nodeType = 1;
  get ownerDocument() {
    return document;
  }
  get parentNode() {
    return this.parent;
  }
  get firstChild() {
    return this.children[0] ?? null;
  }
  get nextSibling() {
    return this.parent?.children[this.parent.children.indexOf(this) + 1] ?? null;
  }
  private readonly customProperties = new Map<string, string>();
  readonly style = {
    getPropertyValue: (name: string) => this.customProperties.get(name) ?? "",
    opacity: "",
    removeProperty: (name: string) => {
      const previous = this.customProperties.get(name) ?? "";
      this.customProperties.delete(name);
      return previous;
    },
    setProperty: (name: string, value: string) => {
      this.customProperties.set(name, value);
    },
    visibility: "",
  };
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  hasAttribute(name: string): boolean {
    return name === "hidden" ? this.hidden : this.attributes.has(name);
  }
  toggleAttribute(name: string, enabled: boolean) {
    if (enabled) {
      this.attributes.set(name, "");
    } else {
      this.attributes.delete(name);
    }
  }
  matches(selector: string): boolean {
    return selector.split(",").some((entry) => {
      const value = entry.trim();
      if (value === ":disabled") {
        return this.disabled;
      }
      if (value.startsWith("button")) {
        return (
          this.tagName === "BUTTON" &&
          (!value.includes('[data-ui-button-role="primary"]') ||
            this.getAttribute("data-ui-button-role") === "primary") &&
          (!value.includes(":not([hidden])") || !this.hasAttribute("hidden"))
        );
      }
      if (value === "[data-action]") {
        return this.dataset.action !== undefined || this.getAttribute("data-action") !== null;
      }
      const role = /^\[role=["']([^"']+)["']\]$/.exec(value);
      if (role) {
        return this.getAttribute("role") === role[1];
      }
      const input = /^input\[type=["'](button|submit|reset)["']\]$/.exec(value);
      return (
        input !== null &&
        this.tagName === "INPUT" &&
        (this.getAttribute("type") ?? this.type) === input[1]
      );
    });
  }
  insertBefore(node: Element, before: Element | null): void {
    if (node === before) {
      return;
    }
    node.remove();
    node.parent = this;
    this.children.splice(
      before === null ? this.children.length : this.children.indexOf(before),
      0,
      node,
    );
  }
  private text = "";
  get textContent(): string {
    return this.text + this.children.map((child) => child.textContent).join("");
  }
  set textContent(value: string) {
    this.replaceChildren();
    this.text = value;
  }
  type = "";
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  append(...nodes: (Element | string)[]): void {
    for (const node of nodes) {
      this.insertBefore(
        typeof node === "string" ? Object.assign(new Element(), { textContent: node }) : node,
        null,
      );
    }
  }
  prepend(...nodes: Element[]): void {
    for (const node of [...nodes].reverse()) {
      this.insertBefore(node, this.firstChild);
    }
  }
  replaceChildren(...nodes: (Element | string)[]): void {
    this.text = "";
    for (const node of [...this.children]) {
      node.remove();
    }
    this.append(...nodes);
  }
  remove(): void {
    if (this.parent) {
      this.parent.children = this.parent.children.filter((node) => node !== this);
      this.parent = null;
    }
  }
  querySelectorAll(selector: string): Element[] {
    return this.children.flatMap((node) => [
      ...(node.matches(selector) ? [node] : []),
      ...node.querySelectorAll(selector),
    ]);
  }
  querySelector(selector: string): Element | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  closest(selector: string): Element | null {
    return (selector.includes("[hidden]") && this.hidden) ||
      (selector.includes("[inert]") && this.inert)
      ? this
      : (this.parent?.closest(selector) ?? null);
  }
  click(): void {
    this.dispatchEvent(new Event("click"));
  }
}

let host: Element;
let shell: StoryShell;
let actionRoot: ReturnType<typeof createAdaActionRoot> | undefined;
function setup(model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE)) {
  const actions = {
    continueGame: vi.fn(() => model.continueGame()),
    dismissNotice: vi.fn(),
    restart: vi.fn(),
    start: vi.fn(() => model.start()),
  };
  shell = new StoryShell(actions);
  const buttons = () => host.querySelectorAll("button");
  const ids = () => buttons().map((node) => node.dataset.action);
  return { actions, buttons, ids, model, shell };
}
beforeEach(() => {
  vi.clearAllMocks();
  host = new Element();
  actionRoot = undefined;
  vi.stubGlobal(
    "document",
    Object.assign(new EventTarget(), {
      activeElement: null,
      body: host,
      createElement: (tag: string) => Object.assign(new Element(), { tagName: tag.toUpperCase() }),
      defaultView: Object.assign(new EventTarget(), {
        Element,
        HTMLElement: Element,
        Node: Element,
        clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
        getComputedStyle: () => ({ getPropertyValue: () => "1" }),
        performance: { now: () => Date.now() },
        setTimeout: (callback: () => void, delay: number) => setTimeout(callback, delay),
      }),
      getElementById: () => host,
      hidden: false,
    }),
  );
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
  const root = host as unknown as HTMLElement;
  actionRoot = createAdaActionRoot({}, root);
});
afterEach(() => {
  shell.dispose();
  actionRoot?.dispose();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("title Continue permission", () => {
  it("shows and focuses a real Continue control without starting the first flight", () => {
    const { actions, buttons, ids, model, shell } = setup();
    shell.render(model.state, "start", true);
    expect(ids()).toEqual(["restart", "continue"]);
    const resume = buttons().find((node) => node.dataset.action === "continue")!;
    expect(focusTarget).toHaveBeenLastCalledWith(resume);
    resume.click();
    expect(actions.continueGame).toHaveBeenCalledOnce();
    expect(actions.start).not.toHaveBeenCalled();
    expect(model.state.started).toBe(false);
    expect(model.state.flight).toBeNull();
  });

  it("gives Continue its default focus once the page shows, where the first focus missed", () => {
    const { buttons, model, shell } = setup();
    // The boot reveal holds the play area inert, so the render's focus call does not land.
    shell.render(model.state, "start", true);
    const resume = buttons().find((node) => node.dataset.action === "continue")!;
    expect(focusTarget).toHaveBeenCalledTimes(1);
    shell.focusUnfocusedDefault();
    expect(focusTarget).toHaveBeenCalledTimes(2);
    expect(focusTarget).toHaveBeenLastCalledWith(resume);
  });

  it("leaves focus where a player or card has put it", () => {
    const { buttons, model, shell } = setup();
    shell.render(model.state, "start", true);
    vi.mocked(focusTarget).mockClear();
    (document as unknown as { activeElement: unknown }).activeElement = buttons()[0];
    shell.focusUnfocusedDefault();
    expect(focusTarget).not.toHaveBeenCalled();
  });

  it("redraws when only Continue permission changes and preserves unchanged controls", () => {
    const { buttons, ids, model, shell } = setup();
    shell.render(model.state, "start", false);
    expect(ids()).toEqual(["start"]);
    shell.render(model.state, "start", true);
    expect(ids()).toEqual(["restart", "continue"]);
    const resume = buttons()[1];
    shell.render(model.state, "start", true);
    expect(buttons()[1]).toBe(resume);
    shell.render(model.state, "start", false);
    expect(ids()).toEqual(["start"]);
    expect(model.state.started).toBe(false);
  });

  it.each(["unavailable", "updating"] as const)(
    "keeps a forced %s update fenced despite Continue permission",
    (state) => {
      const { actions, ids, model, shell } = setup();
      shell.setRequiredUpdate(state);
      shell.render(model.state, "start", true);
      expect(ids()).toEqual([]);
      expect(actions.continueGame).not.toHaveBeenCalled();
      expect(actions.start).not.toHaveBeenCalled();
    },
  );
});

describe("held story title consumer", () => {
  function opening() {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.start();
    CONTENT.premise.gardenArrival.forEach(() => model.storyNext());
    expect(model.storyView?.page.id).toBe("opening");
    expect(model.storyView!.choices.length).toBeGreaterThan(1);
    return model;
  }

  function continueFromTitle(model: GameModel) {
    const ui = setup(model);
    ui.shell.render(model.state, model.screen, model.canContinue);
    expect(ui.ids()).toEqual(["restart", "continue"]);
    const button = ui.buttons()[1]!;
    expect(button.textContent).toBe(CONTENT.labels.continue);
    button.click();
    expect(ui.actions.continueGame).toHaveBeenCalledOnce();
    expect(ui.actions.start).not.toHaveBeenCalled();
    return ui;
  }

  it.each([false, true])(
    "resumes the real initial unanswered choice through Continue (reload=%s)",
    (reload) => {
      const model = opening();
      const state = structuredClone(model.state);
      const page = structuredClone(model.storyView);
      model.backToTitle();
      expect(model.screen).toBe("start");
      expect(model.state.started).toBe(false);
      const active = reload
        ? new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save())
        : model;
      expect(active.canContinue).toBe(true);
      expect(active.state.started).toBe(false);
      continueFromTitle(active);
      expect(active.state).toEqual(state);
      expect(active.state.started).toBe(false);
      expect(active.state.flight).toBeNull();
      expect(active.storyView?.page).toEqual(page?.page);
      expect(active.storyView?.choices).toEqual(page?.choices);
      active.storyNext();
      expect(active.storyView?.page).toEqual(page?.page);
    },
  );

  it("retains completed, replayable topics and Previous through reload and a visible Continue click", () => {
    const model = opening();
    model.storyChoose(0);
    for (let turn = 0; turn < 60 && !model.storyView?.page.questions?.length; turn++) {
      model.storyNext();
    }
    expect(model.storyView?.page.questions?.length).toBeGreaterThan(0);
    const topics = model.storyView!.choices;
    model.storyChoose(0);
    const answer = model.storyView!.page;
    model.storyNext();
    const before = structuredClone(model.storyView);
    const state = structuredClone(model.state);
    expect(before!.choices).toEqual([{ ...topics[0], completed: true }, ...topics.slice(1)]);
    model.backToTitle();
    const active = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    continueFromTitle(active);
    expect(active.state).toEqual(state);
    expect(active.storyView?.page).toEqual(before?.page);
    expect(active.storyView?.choices).toEqual(before?.choices);
    expect(active.storyView?.canGoBack).toBe(true);
    active.storyPrevious();
    // Previous goes to the question page's parent, never to the answer Ada left.
    expect(active.storyView?.page.id).not.toContain(":answer:");
    active.storyNext();
    expect(active.storyView?.choices).toEqual(before?.choices);
    active.storyChoose(0);
    expect(active.storyView?.page).toEqual(answer);
    expect(active.state.started).toBe(false);
    expect(active.state.prologueSeen).toBe(false);
  });

  it("continues the remaining sleep clock after reload instead of replaying the interlude", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    const flight = model.state.flight!;
    flight.shield = CONTENT.tuning.hazardDamage;
    endArrivalGrace(flight);
    flight.objects = [{ ...flight.player, hp: 1, id: "depletion", kind: "hazard", radius: 1000 }];
    model.step(0.1, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    model.storyNext();
    expect(model.storyView?.page.sleep).toBe(true);
    model.storyTick(OVERNIGHT_SLEEP.seconds, OVERNIGHT_SLEEP.seconds / 2);
    const saved = model.saveDocument();
    model.backToTitle();
    const active = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    continueFromTitle(active);
    expect(active.saveDocument()).toEqual(saved);
    expect(active.storyView?.page.sleep).toBe(true);
    active.storyTick(OVERNIGHT_SLEEP.seconds, OVERNIGHT_SLEEP.seconds / 2);
    expect(active.storyView?.page.id).toBe("morning");
  });
});

it.each([
  ["Back", true],
  ["X", true],
  ["backdrop", true],
  ["backdrop", false],
] as const)(
  "consumes the touch that closes Start Menu via %s before Continue (attached root %s)",
  (dismissal, attached) => {
    const saved = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    saved.start();
    saved.backToTitle();
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, saved.save());
    const html = (element: Element) => element as unknown as HTMLElement;
    let hit: HTMLElement | null = null;
    Object.assign(document, { elementFromPoint: () => hit });
    actionRoot?.dispose();
    actionRoot = createAdaActionRoot({ pointerRelease: { pointerTarget: document } }, html(host));
    const ui = setup(model);
    ui.shell.render(model.state, model.screen, model.canContinue);
    const resume = ui.buttons().find((button) => button.dataset.action === "continue")!;
    const controls = new Element();
    const backdrop = new Element();
    const dialog = new Element();
    const close = new Element();
    controls.append(backdrop);
    backdrop.append(dialog);
    dialog.append(close);
    // Production constructs the controls root before publishing it under the app.
    if (attached) {
      host.append(controls);
    }
    const inner = createAdaActionRoot(
      { pointerRelease: { pointerTarget: document } },
      html(controls),
    );
    if (!attached) {
      host.append(controls);
    }
    const dismiss = vi.fn(() => leave());
    const leave = enterPressView(html(controls), html(dialog), [], {
      backdrop: html(backdrop),
      close: dismiss,
    });
    const unbind = inner.bind({ activate: dismiss, available: () => true }, html(close));
    const target = dismissal === "backdrop" ? backdrop : close;
    const dispatch = (
      type: string,
      element: Element,
      capabilities: boolean,
      pointerType = "touch",
    ) => {
      const event = new Event(type, { cancelable: true });
      const path: EventTarget[] = [];
      for (let node: Element | null = element; node; node = node.parentElement) {
        path.push(node);
      }
      path.push(document, document.defaultView!);
      Object.defineProperties(event, {
        button: { value: 0 },
        changedTouches: { value: [{ identifier: 1 }] },
        clientX: { value: 100 },
        clientY: { value: 120 },
        composedPath: { value: () => path },
        detail: { value: type === "click" && pointerType !== "" ? 1 : 0 },
        isPrimary: { value: true },
        isTrusted: { value: true },
        pointerId: { value: 7 },
        pointerType: { value: pointerType },
        sourceCapabilities: { value: capabilities ? { firesTouchEvents: true } : undefined },
        target: { value: element },
        touches: { value: [{ identifier: 1 }] },
      });
      hit = html(element);
      document.dispatchEvent(event);
      if (type === "pointerdown") {
        host.dispatchEvent(event);
        if (controls.contains(element)) {
          controls.dispatchEvent(event);
        }
      }
      if (type === "click" && !event.defaultPrevented) {
        host.dispatchEvent(event);
        if (!event.defaultPrevented) {
          element.dispatchEvent(event);
        }
      }
      return event;
    };
    try {
      dispatch("pointerdown", target, true);
      dispatch("touchstart", target, true);
      dispatch("pointerup", target, true);
      expect(dismiss).toHaveBeenCalledOnce();
      expect(dispatch("touchend", target, true).defaultPrevented).toBe(true);
      expect(dispatch("mousedown", resume, true).defaultPrevented).toBe(true);
      // Chromium can send a touch PointerEvent click without sourceCapabilities.
      expect(dispatch("click", resume, dismissal !== "X").defaultPrevented).toBe(true);
      expect(ui.actions.continueGame).not.toHaveBeenCalled();
      expect(model.screen).toBe("start");
      // A fresh touch (or keyboard activation) remains available on the exposed button.
      if (dismissal === "X") {
        resume.click();
      } else {
        dispatch("pointerdown", resume, true);
        dispatch("touchstart", resume, true);
        dispatch("pointerup", resume, true);
        dispatch("touchend", resume, true);
        dispatch("click", resume, true);
      }
      expect(ui.actions.continueGame).toHaveBeenCalledOnce();
      expect(model.screen).not.toBe("start");
    } finally {
      leave();
      unbind();
      inner.dispose();
    }
  },
);

function holdFixture() {
  vi.useFakeTimers();
  const ui = setup();
  const root = host as unknown as HTMLElement;
  const event = (type: string, target: Element) => {
    const value = new Event(type, { cancelable: true });
    Object.defineProperties(
      value,
      Object.fromEntries(
        Object.entries({
          button: 0,
          clientX: 0,
          clientY: 0,
          detail: type === "click" ? 1 : 0,
          isPrimary: true,
          pointerId: 7,
          target,
        }).map(([key, property]) => [key, { value: property }]),
      ),
    );
    return value;
  };
  const down = (target: Element) => {
    document.dispatchEvent(event("pointerdown", target));
    host.dispatchEvent(event("pointerdown", target));
  };
  const release = (target: Element) => {
    document.dispatchEvent(event("pointerup", target));
    const click = event("click", target);
    host.dispatchEvent(click);
    if (!click.defaultPrevented) {
      target.dispatchEvent(event("click", target));
    }
    return click;
  };
  return {
    ...ui,
    down,
    release,
    resolve: (node: Element) => resolveHold(root, node),
  };
}
it("unregisters disposed notice actions without replaying stale captures", () => {
  const f = holdFixture();
  f.model.state.notice = "Current notice";
  f.shell.render(f.model.state, "space");
  const status = host.children.find((node) => node.id === "game-status")!;
  f.down(status);
  const dismiss = vi.fn();
  f.actions.dismissNotice = dismiss;
  vi.advanceTimersByTime(500);
  expect(dismiss).toHaveBeenCalledOnce();
  expect(f.release(status).defaultPrevented).toBe(true);
  f.model.state.notice = "";
  f.shell.render(f.model.state, "space");
  expect(f.resolve(status)?.available() ?? false).toBe(false);
  status.click();
  expect(dismiss).toHaveBeenCalledOnce();
  f.shell.dispose();
  expect(f.resolve(status)).toBeNull();
  status.click();
  expect(dismiss).toHaveBeenCalledOnce();
});

it("keeps the tap that dismisses a notice from becoming a click on whatever lies under it", () => {
  const { model, shell } = setup();
  const status = host.children.find((node) => node.id === "game-status")!;
  const lift = () => {
    const event = new Event("touchend", { cancelable: true });
    status.dispatchEvent(event);
    return event.defaultPrevented;
  };
  model.state.notice = "Current notice";
  shell.render(model.state, "space");
  expect(lift()).toBe(true);
  model.state.notice = "";
  shell.render(model.state, "space");
  expect(lift()).toBe(true);
  shell.dispose();
  expect(lift()).toBe(false);
});

it("hides a notice waiting under a card or story moment until it shows again", () => {
  const { model, shell } = setup();
  const status = host.children.find((node) => node.id === "game-status")!;
  model.state.notice = "Chapter complete. You can keep exploring.";
  shell.render(model.state, "space", true, 0);
  expect(status.textContent).toBe("Chapter complete. You can keep exploring.");
  expect(status.style.visibility).toBe("hidden");
  shell.render(model.state, "space", true, 1);
  expect(status.style.visibility).toBe("");
  expect(status.style.opacity).toBe("");
});

it("renders a current decorated payout once and removes its icon when the notice changes", () => {
  const { model, shell } = setup();
  const status = host.children.find((node) => node.id === "game-status")!;
  const text = "Charts sold: +20 Stardust";
  const inline = { icons: [{ end: 16, icon: "stardust", start: 14 }], text } as const;
  model.state.notice = text;
  shell.render(model.state, "space", true, 0, inline);
  const contents = status.children[0]!;
  const amount = contents.children[1]!;
  expect(status.textContent).toBe(text);
  expect(amount.textContent).toBe("20");
  expect(
    amount.children.find(({ tagName }) => tagName === "IMG")?.getAttribute("aria-hidden"),
  ).toBe("true");
  expect(status.style.visibility).toBe("hidden");
  shell.render(model.state, "space", true, 0.5, inline);
  expect(status.children[0]).toBe(contents);
  expect(status.style.opacity).toBe("0.5");
  expect(status.style.visibility).toBe("");
  model.state.notice = "A different notice";
  shell.render(model.state, "space", true, 1, inline);
  expect(status.textContent).toBe("A different notice");
  expect(status.children).toEqual([]);
});

it("checks notice reconciliation against the actual live App root", () => {
  const f = setup();
  actionRoot!.dispose();
  f.model.state.notice = "Current notice";
  expect(() => f.shell.render(f.model.state, "space")).toThrow("No live action root");
  expect(f.actions.dismissNotice).not.toHaveBeenCalled();
});

describe("save status slot", () => {
  it("shows the network-play notice over the save status while it shows, with no control", () => {
    setup();
    const status = host.children.find((node) => node.id === "save-status")!;
    expect(status.textContent ?? "").toBe("");
    shell.setSavingAvailable(false);
    expect(status.textContent).toBe(CONTENT.labels.savingUnavailable);
    shell.setNetworkPlay("unsupported");
    expect(status.textContent).toBe(CONTENT.labels.networkPlayUnsupported);
    shell.setNetworkPlay("quota");
    expect(status.textContent).toBe(CONTENT.labels.networkPlayQuota);
    expect(status.querySelectorAll("button")).toEqual([]);
    shell.setNetworkPlay(undefined);
    expect(status.textContent).toBe(CONTENT.labels.savingUnavailable);
    shell.setSavingAvailable(true);
    expect(status.textContent).toBe("");
  });
});
