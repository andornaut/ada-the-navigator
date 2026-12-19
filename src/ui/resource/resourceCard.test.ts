import { afterEach, expect, it, vi } from "vitest";

import { fixtureActionRoot } from "../actions/actionRoot.fixture.ts";
import { adaActions } from "../actions/index.ts";
import { currentView, enterPressView, rootPressGuard } from "../actions/pressScope.ts";
import { createResourceCard } from "./resourceCard.ts";

const fixture = vi.hoisted(() => {
  class Node extends EventTarget {
    tagName = "DIV";
    type = "";
    disabled = false;
    nodeType = 1;
    parentElement: Node | null = null;
    get isConnected(): boolean {
      return (
        this === (document.body as unknown as Node) || (this.parentElement?.isConnected ?? false)
      );
    }
    get ownerDocument() {
      const doc = document as unknown as {
        activeElement?: Node | null;
        addEventListener?: EventTarget["addEventListener"];
        removeEventListener?: EventTarget["removeEventListener"];
        defaultView?: object;
      };
      if (!doc.addEventListener) {
        const events = new EventTarget();
        doc.addEventListener = events.addEventListener.bind(events);
        doc.removeEventListener = events.removeEventListener.bind(events);
      }
      doc.activeElement ??= null;
      doc.defaultView ??= Object.assign(new EventTarget(), {
        Element: Node,
        HTMLElement: Node,
        MutationObserver: class {
          disconnect() {}
          observe() {}
          takeRecords() {
            return [];
          }
        },
        Node,
        clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
        getComputedStyle: () => ({}),
        performance: { now: () => Date.now() },
        setTimeout: (fn: () => void, delay: number) => setTimeout(fn, delay),
      });
      return document;
    }
    get outerHTML(): string {
      return `<${this.tagName.toLowerCase()}>`;
    }
    get parentNode() {
      return this.parentElement;
    }
    get nextSibling(): Node | null {
      return this.parentElement?.children[this.parentElement.children.indexOf(this) + 1] ?? null;
    }
    get firstChild() {
      const getText = () => this.textContent;
      const setText = (value: string) => {
        this.textContent = value;
      };
      return {
        nodeType: 3,
        get nodeValue() {
          return getText();
        },
        set nodeValue(value: string) {
          setText(value);
        },
      };
    }
    classList = {
      add: (name: string) => this.classList.toggle(name, true),
      remove: (name: string) => this.classList.toggle(name, false),
      toggle: (name: string, on: boolean) => {
        const names = new Set(this.className.split(" ").filter(Boolean));
        if (on) {
          names.add(name);
        } else {
          names.delete(name);
        }
        this.className = [...names].join(" ");
      },
    };
    contains(node: unknown): boolean {
      return node === this || this.children.some((child) => child.contains(node));
    }
    closest(): Node | null {
      return this.hidden || "inert" in this.attributes
        ? this
        : (this.parentElement?.closest() ?? null);
    }
    insertBefore(node: Node, before: Node | null) {
      node.remove();
      node.parentElement = this;
      this.children.splice(
        before === null ? this.children.length : this.children.indexOf(before),
        0,
        node,
      );
    }
    querySelector(selector: string): Node | null {
      return this.querySelectorAll(selector)[0] ?? null;
    }
    children: Node[] = [];
    className = "";
    dataset: Record<string, string> = {};
    hidden = false;
    private text = "";
    get textContent(): string {
      return this.text + this.children.map((child) => child.textContent).join("");
    }
    set textContent(value: string) {
      this.replaceChildren();
      this.text = value;
    }
    attributes: Record<string, string> = {};
    style = {
      getPropertyValue: () => "",
      removeProperty: vi.fn(),
      setProperty: vi.fn(),
    };
    tabIndex = 0;
    focus = vi.fn(() => {
      (document as unknown as { activeElement: Node | null }).activeElement = this;
    });
    hasAttribute(name: string) {
      return name === "hidden" ? this.hidden : name in this.attributes;
    }
    toggleAttribute(name: string, force?: boolean) {
      const enabled = force ?? !this.hasAttribute(name);
      if (enabled) {
        this.setAttribute(name, "");
      } else {
        this.removeAttribute(name);
      }
      return enabled;
    }
    getAttribute(name: string) {
      return this.attributes[name] ?? null;
    }
    matches(selector: string): boolean {
      if (this.nodeType !== 1) {
        return false;
      }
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
    querySelectorAll(selector: string): Node[] {
      return this.children.flatMap((child) => [
        ...(child.matches(selector) ? [child] : []),
        ...child.querySelectorAll(selector),
      ]);
    }
    remove = vi.fn(() => {
      if (this.parentElement) {
        this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1);
      }
      this.parentElement = null;
    });
    append(...nodes: (Node | string)[]) {
      for (const node of nodes) {
        if (typeof node === "string") {
          this.text += node;
        } else {
          this.insertBefore(node, null);
        }
      }
    }
    replaceChildren(...nodes: (Node | string)[]) {
      for (const child of [...this.children]) {
        child.remove();
      }
      this.text = "";
      this.append(...nodes);
    }
    removeAttribute(name: string) {
      delete this.attributes[name];
    }
    cloneNode(): Node {
      return Object.assign(new Node(), { className: this.className });
    }
    setAttribute(name: string, value: string) {
      this.attributes[name] = value;
    }
  }
  const card = {
    body: new Node(),
    card: new Node(),
    close: Object.assign(new Node(), { tagName: "BUTTON", type: "button" }),
    dispose: vi.fn(),
    fit: vi.fn(),
    footer: new Node(),
    frame: new Node(),
    title: new Node(),
  };
  return { Node, card, footerGrid: undefined as unknown };
});
vi.mock("../modal.ts", async (original) => ({
  ...(await original<typeof import("../modal.ts")>()),
  createButton: (label: string, role: string) => {
    const button = Object.assign(new fixture.Node(), { tagName: "BUTTON", type: "button" });
    button.textContent = label;
    button.dataset.role = role;
    return button;
  },
  setFooterAction: (action: string, row: { dataset: Record<string, string> }) => {
    row.dataset.footerAction = action;
  },
}));
vi.mock("../kitCard.ts", async (original) => ({
  ...(await original<typeof import("../kitCard.ts")>()),
  createKitCard: (
    _document: unknown,
    close: InstanceType<typeof fixture.Node>,
    options: { readonly footerGrid?: unknown },
  ) => {
    fixture.footerGrid = options.footerGrid;
    fixture.card.close = close;
    fixture.card.card.replaceChildren(
      fixture.card.title,
      fixture.card.body,
      fixture.card.footer,
      fixture.card.close,
    );
    fixture.card.frame.replaceChildren(fixture.card.card);
    return fixture.card;
  },
}));
vi.mock("../layoutDom/viewScaleBridge.ts", () => ({ readViewUnit: () => 1 }));
vi.mock("@andornaut/game-kit/runtime/web/ui/dom/focusModality", async (original) => ({
  ...(await original<typeof import("@andornaut/game-kit/runtime/web/ui/dom/focusModality")>()),
  focusTarget: (node: { focus(): void }) => node.focus(),
}));
afterEach(() => {
  if (typeof document !== "undefined") {
    document.body?.replaceChildren();
  }
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  fixture.card.body.children = [];
  fixture.card.footer.children = [];
});

function attach(root: InstanceType<typeof fixture.Node>) {
  if (!document.body) {
    Object.assign(document, { body: Object.assign(new fixture.Node(), { tagName: "BODY" }) });
  }
  document.body.append(root as unknown as HTMLElement);
  return root;
}
function detailParts() {
  // The description and quantity follow the optional subtitle in the body stack.
  return [...fixture.card.body.children[0]!.children.slice(1), fixture.card.footer];
}

function attachedActionRoot(root = new fixture.Node()) {
  attach(root);
  fixtureActionRoot(root);
  return root;
}

it("uses the shared card and reports exactly one pause/close transition, restoring origin focus", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const root = new fixture.Node();
  attachedActionRoot(root);
  const origin = new fixture.Node();
  const onOpenChange = vi.fn();
  const resource = createResourceCard(root as unknown as HTMLElement, {
    closeLabel: "Close",
    onOpenChange,
  });
  expect(resource.isOpen()).toBe(false);
  resource.open("Ore", "Approved description", origin as unknown as HTMLElement);
  expect(resource.isOpen()).toBe(true);
  expect(fixture.card.title.textContent).toBe("Ore");
  expect(detailParts()[0]!.textContent).toBe("Approved description");
  expect(onOpenChange).toHaveBeenLastCalledWith(true);
  expect(fixture.card.fit).toHaveBeenCalledOnce();
  // Four actions, or actions too wide for one row, take two equal columns (art/layout.md
  // "Target details").
  expect(fixture.footerGrid).toEqual({ cellWidth: "fill", columns: 2, from: 4 });
  resource.close();
  resource.close();
  expect(resource.isOpen()).toBe(false);
  expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  expect(origin.focus).toHaveBeenCalledOnce();
  resource.dispose();
  expect(fixture.card.dispose).toHaveBeenCalledOnce();
});

it("reopens with current content and traps Tab on the close control", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const root = new fixture.Node();
  attachedActionRoot(root);
  const origin = new fixture.Node();
  const resource = createResourceCard(root as unknown as HTMLElement, {
    closeLabel: "Close",
    onOpenChange: vi.fn(),
  });
  resource.open("Ore", "First", origin as unknown as HTMLElement);
  resource.close();
  resource.open("Stardust", "Second", origin as unknown as HTMLElement);
  const target = document.activeElement;
  const event = Object.assign(new Event("keydown", { cancelable: true }), {
    composedPath: () => [target, document, document.defaultView],
    key: "Tab",
  });
  document.defaultView!.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(fixture.card.title.textContent).toBe("Stardust");
  expect(detailParts()[0]!.textContent).toBe("Second");
  resource.dispose();
});

it("shows canonical supplied content and secondary Quests before primary Close without a resume gap", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const root = new fixture.Node();
  attachedActionRoot(root);
  const origin = new fixture.Node();
  const icon = new fixture.Node();
  const lifecycle: string[] = [];
  const resource = createResourceCard(root as unknown as HTMLElement, {
    closeLabel: "Close",
    onOpenChange: (open) => lifecycle.push(open ? "paused" : "closed"),
  });
  resource.open("Toolkit", "Canonical quest description", origin as unknown as HTMLElement, {
    icon: icon as unknown as HTMLElement,
    quests: {
      label: "Quests",
      onOpen: () => {
        lifecycle.push("quests-open");
      },
    },
  });
  const [description, quantity, actions] = detailParts();
  expect(fixture.card.title.children[0]).toBe(icon);
  expect(quantity!.hidden).toBe(true);
  expect(description!.textContent).toBe("Canonical quest description");
  // The Kit card is named by its title.
  expect(fixture.card.title.textContent).toBe("Toolkit");
  expect(actions!.dataset.footerAction).toBe("close");
  const buttons = actions!.querySelectorAll("button");
  expect(
    buttons.map((button) => [
      button.textContent,
      button.getAttribute("data-ui-button-role") ?? button.dataset.role,
    ]),
  ).toEqual([
    ["Quests", "secondary"],
    ["Close", "primary"],
  ]);
  expect(buttons[0]!.matches(".ui-standard-button")).toBe(true);
  expect(buttons[1]!.matches(".ui-standard-button")).toBe(true);
  buttons[0]!.dispatchEvent(new Event("click"));
  expect(lifecycle).toEqual(["paused", "quests-open", "closed"]);
  expect(origin.focus).not.toHaveBeenCalled();
  resource.open("Ore", "Ore use", origin as unknown as HTMLElement);
  expect(quantity!.hidden).toBe(true);
  expect(quantity!.children).toEqual([]);
  expect(fixture.card.title.children).toHaveLength(1);
  expect(buttons[0]!.hidden).toBe(true);
  buttons[1]!.dispatchEvent(new Event("click"));
  expect(origin.focus).toHaveBeenCalledOnce();
  expect(resource.isOpen()).toBe(false);
  resource.dispose();
});

it("routes Track and Untrack through the same focused action and drops it on unrelated reopen", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const root = attachedActionRoot();
  const host = root as unknown as HTMLElement;
  const origin = new fixture.Node();
  root.append(origin);
  const onOpenChange = vi.fn();
  const detail = createResourceCard(host, { closeLabel: "Close", onOpenChange });
  let tracked = false;
  const toggle = vi.fn(() => {
    tracked = !tracked;
    return true;
  });
  detail.open("Unknown signal", "A distant signal", origin as unknown as HTMLElement, {
    tracking: { label: () => (tracked ? "Untrack" : "Track"), toggle },
  });
  const footer = detailParts()[2]!;
  const track = footer.querySelector('[data-action="resource-track"]')!;
  const dismiss = footer.querySelector('[data-action="dismiss-resource"]')!;
  expect(footer.querySelectorAll("button").filter((button) => !button.hidden)).toEqual([
    track,
    dismiss,
  ]);
  expect(track.getAttribute("data-ui-button-role")).toBe("secondary");
  expect(track.textContent).toBe("Track");
  track.focus();
  const action = adaActions(host).resolveHold(track)!;
  const press = rootPressGuard(host).gate.capture();
  const title = fixture.card.title.children[0];

  track.dispatchEvent(new Event("click"));
  expect(toggle).toHaveBeenCalledOnce();
  expect(track.textContent).toBe("Untrack");
  expect(footer.querySelector('[data-action="resource-track"]')).toBe(track);
  expect(document.activeElement).toBe(track);
  expect(track.focus).toHaveBeenCalledOnce();
  expect(fixture.card.title.children[0]).toBe(title);
  expect(onOpenChange.mock.calls).toEqual([[true]]);
  expect(press()).toBe(true);

  action.activate();
  expect(toggle).toHaveBeenCalledTimes(2);
  expect(track.textContent).toBe("Track");
  expect(document.activeElement).toBe(track);
  dismiss.dispatchEvent(new Event("click"));
  expect(document.activeElement).toBe(origin);
  expect(press()).toBe(false);

  detail.open("Ore", "An unrelated resource", origin as unknown as HTMLElement);
  expect(footer.querySelector('[data-action="resource-track"]')).toBeNull();
  expect(action.available()).toBe(false);
  action.activate();
  expect(toggle).toHaveBeenCalledTimes(2);
  expect(onOpenChange.mock.calls).toEqual([[true], [false], [true]]);
  detail.dispose();
});

it("shows the tracked badge after a tracked target's title and toggles it live", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const host = attachedActionRoot() as unknown as HTMLElement;
  const detail = createResourceCard(host, { closeLabel: "Close", onOpenChange: vi.fn() });
  let tracked = true;
  const tracking = {
    label: () => (tracked ? "Untrack" : "Track"),
    toggle: () => {
      tracked = !tracked;
      return true;
    },
    trackedFace: () => (tracked ? "#ead4aa" : null),
  };
  const title = fixture.card.title;
  const badge = () => title.querySelector(".ada-tracked-badge");
  detail.open("Iris Haven Station", "Station", new fixture.Node() as unknown as HTMLElement, {
    tracking,
  });
  // The badge stays with the last word, as on Quest Details, and keeps its name.
  expect(title.querySelector(".ada-tracked-title-end")?.children).toEqual([badge()]);
  expect(badge()?.getAttribute("aria-label")).toBe("Tracked");
  expect(badge()?.style.setProperty).toHaveBeenCalledWith("--tracked-face", "#ead4aa");
  expect(title.getAttribute("aria-label")).toBe("Iris Haven Station");
  expect(title.textContent).toBe("Iris Haven Station");

  const track = detailParts()[2]!.querySelector('[data-action="resource-track"]')!;
  track.dispatchEvent(new Event("click"));
  expect(track.textContent).toBe("Track");
  expect(badge()).toBeNull();
  expect(title.querySelector(".ada-tracked-title-end")).toBeNull();
  expect(title.getAttribute("aria-label")).toBeNull();
  expect(title.textContent).toBe("Iris Haven Station");

  track.dispatchEvent(new Event("click"));
  expect(track.textContent).toBe("Untrack");
  expect(badge()).not.toBeNull();

  // An untracked target, or one without tracking, opens with no badge.
  tracked = false;
  detail.open("Iris Haven Station", "Station", new fixture.Node() as unknown as HTMLElement, {
    tracking,
  });
  expect(badge()).toBeNull();
  tracked = true;
  detail.open("Ore", "A resource", new fixture.Node() as unknown as HTMLElement);
  expect(badge()).toBeNull();
  detail.dispose();
});

it("uses the live label after a rejected toggle and removes a stale action before toggling again", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const host = attachedActionRoot() as unknown as HTMLElement;
  const onOpenChange = vi.fn();
  const detail = createResourceCard(host, { closeLabel: "Close", onOpenChange });
  let label: string | null = "Track";
  const toggle = vi.fn(() => false);
  detail.open("Unknown signal", "A distant signal", new fixture.Node() as unknown as HTMLElement, {
    tracking: { label: () => label, toggle },
  });
  const footer = detailParts()[2]!;
  const track = footer.querySelector('[data-action="resource-track"]')!;
  track.focus();

  label = "Untrack";
  track.dispatchEvent(new Event("click"));
  expect(toggle).toHaveBeenCalledOnce();
  expect(track.textContent).toBe("Untrack");
  expect(document.activeElement).toBe(track);

  label = null;
  track.dispatchEvent(new Event("click"));
  expect(toggle).toHaveBeenCalledOnce();
  expect(footer.querySelector('[data-action="resource-track"]')).toBeNull();
  expect(adaActions(host).resolveHold(track)).toBeNull();
  expect(detail.isOpen()).toBe(true);
  expect(onOpenChange.mock.calls).toEqual([[true]]);
  detail.dispose();
});

it("shows current resource quantities including zero separately and updates them on reopening", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const detail = createResourceCard(attachedActionRoot() as unknown as HTMLElement, {
    closeLabel: "Close",
    onOpenChange: vi.fn(),
  });
  const icon = new fixture.Node();
  icon.className = "ada-status-ore";
  const origin = new fixture.Node() as unknown as HTMLElement;
  for (const [count, expected] of [
    [12345, "12,345"],
    [0, "0"],
    [17, "17"],
  ] as const) {
    detail.open("Ore", "Approved ore description", origin, {
      count,
      icon: icon as unknown as HTMLElement,
    });
    const row = detailParts()[1]!;
    expect(row.hidden).toBe(false);
    expect(fixture.card.title.children).toHaveLength(2);
    expect(fixture.card.title.children[0]).toBe(icon);
    expect(fixture.card.title.children[1]!.textContent).toBe("Ore");
    expect(row.children[0]!.className).toBe("ada-status-ore");
    expect(row.children[0]).not.toBe(icon);
    expect(row.children[1]!.textContent).toBe(expected);
    expect(row.attributes["aria-label"]).toBe(`Ore: ${expected}`);
    expect(detailParts()[0]!.textContent).toBe("Approved ore description");
    detail.close();
  }
  detail.open("Ore", "Approved ore description", origin);
  expect(detailParts()[1]!.hidden).toBe(true);
  detail.dispose();
});

it("shows the equipment level before the description and clears it for resources", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const detail = createResourceCard(attachedActionRoot() as unknown as HTMLElement, {
    closeLabel: "Close",
    onOpenChange: vi.fn(),
  });
  const origin = new fixture.Node() as unknown as HTMLElement;
  const icon = document.createElement("span");
  detail.open("Engine", "Raises top speed.", origin, {
    icon,
    level: 2,
    levelSubtitle: "Level 2 of 4",
  });
  const pips = fixture.card.title.querySelector(".ada-level-pips")!;
  expect(pips.children).toHaveLength(2);
  expect(pips.getAttribute("aria-hidden")).toBe("true");
  const [subtitle, description] = fixture.card.body.children[0]!.children;
  expect(fixture.card.title.textContent).toBe("Engine");
  expect(subtitle).toMatchObject({ hidden: false, textContent: "Level 2 of 4" });
  expect(description!.textContent).toBe("Raises top speed.");
  detail.close();
  detail.open("Ore", "Ore description", origin);
  expect(subtitle).toMatchObject({ hidden: true, textContent: "" });
  detail.dispose();
});

it("retains footer nodes, resolves the current Quests closure and unregisters disposed actions", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const root = new fixture.Node();
  attachedActionRoot(root);
  const origin = new fixture.Node();
  const first = vi.fn(),
    second = vi.fn<() => boolean>().mockReturnValueOnce(false).mockReturnValue(true),
    onOpenChange = vi.fn();
  const detail = createResourceCard(root as unknown as HTMLElement, {
    closeLabel: "Close",
    onOpenChange,
  });
  detail.open("Toolkit", "First", origin as unknown as HTMLElement, {
    quests: { label: "Quests", onOpen: first },
  });
  const footer = detailParts()[2]!;
  const [quests, dismiss] = footer.querySelectorAll("button");
  const captured = adaActions(root as unknown as HTMLElement).resolveHold(quests!);
  expect(captured?.available()).toBe(true);
  detail.open("Toolkit", "Second", origin as unknown as HTMLElement, {
    quests: { label: "Current quests", onOpen: second },
  });
  expect(footer.querySelectorAll("button")).toEqual([quests, dismiss]);
  captured?.activate();
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledOnce();
  expect(detail.isOpen()).toBe(true);
  expect(onOpenChange.mock.calls).toEqual([[true], [true]]);
  captured?.activate();
  expect(second).toHaveBeenCalledTimes(2);
  expect(onOpenChange.mock.calls).toEqual([[true], [true], [false]]);
  detail.open("Ore", "No quests", origin as unknown as HTMLElement);
  expect(quests!.hidden).toBe(true);
  expect(captured?.available() ?? false).toBe(false);
  captured?.activate();
  expect(second).toHaveBeenCalledTimes(2);
  const dismissal = adaActions(root as unknown as HTMLElement).resolveHold(dismiss!);
  expect(dismissal?.available()).toBe(true);
  detail.dispose();
  expect(adaActions(root as unknown as HTMLElement).resolveHold(dismiss!)).toBeNull();
  dismissal?.activate();
  dismiss!.dispatchEvent(new Event("click"));
  expect(onOpenChange.mock.calls).toEqual([[true], [true], [false], [true]]);
});

it("releases Resource scope before parent restore and invalidates close/reopen/dispose captures", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const root = new fixture.Node(),
    parent = new fixture.Node(),
    origin = new fixture.Node();
  attachedActionRoot(root);
  root.append(parent);
  parent.append(origin);
  const host = root as unknown as HTMLElement;
  const guard = rootPressGuard(host);
  let leaveParent: (() => void) | undefined = enterPressView(
    host,
    parent as unknown as HTMLElement,
  );
  const releaseParent = () => {
    leaveParent?.();
    leaveParent = undefined;
  };
  const parentPress = guard.gate.capture();
  releaseParent();
  expect(parentPress()).toBe(false);
  const afterParentDismissal = guard.gate.capture(),
    transitions: boolean[] = [];
  const detail = createResourceCard(host, {
    closeLabel: "Close",
    onOpenChange(open) {
      transitions.push(open);
      if (!open) {
        expect(currentView(host) === host).toBe(true);
        leaveParent = enterPressView(host, parent as unknown as HTMLElement);
      }
    },
  });
  try {
    detail.open("Ore", "Current", origin as unknown as HTMLElement);
    expect(afterParentDismissal()).toBe(false);
    const resourcePress = guard.gate.capture();
    const dismiss = detailParts()[2]!.querySelector('[data-action="dismiss-resource"]')!;
    adaActions(host).resolveHold(dismiss)?.activate();
    expect(resourcePress()).toBe(false);
    expect(transitions).toEqual([true, false]);
    expect(currentView(host) === (parent as unknown as HTMLElement)).toBe(true);
    expect(origin.focus).toHaveBeenCalledOnce();
    releaseParent();
    const beforeReopen = guard.gate.capture();
    detail.open("Shield", "Current", origin as unknown as HTMLElement, { quantity: "12 / 20" });
    expect(beforeReopen()).toBe(false);
    const beforeDispose = guard.gate.capture();
    detail.dispose();
    expect(beforeDispose()).toBe(false);
    expect(currentView(host) === host).toBe(true);
    expect(transitions).toEqual([true, false, true]);
    expect(origin.focus).toHaveBeenCalledOnce();
  } finally {
    detail.dispose();
    releaseParent();
  }
});

it("releases only its own Resource scope after Quests has opened a child", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const root = new fixture.Node(),
    child = new fixture.Node(),
    origin = new fixture.Node();
  attachedActionRoot(root);
  root.append(child);
  const host = root as unknown as HTMLElement,
    guard = rootPressGuard(host);
  const transitions: string[] = [];
  let leaveChild: (() => void) | undefined;
  const detail = createResourceCard(host, {
    closeLabel: "Close",
    onOpenChange: (open) => transitions.push(open ? "resource-open" : "resource-close"),
  });
  try {
    detail.open("Toolkit", "Current", origin as unknown as HTMLElement, {
      quests: {
        label: "Quests",
        onOpen: () => {
          transitions.push("child-open");
          leaveChild = enterPressView(host, child as unknown as HTMLElement);
        },
      },
    });
    const resourcePress = guard.gate.capture();
    const quests = detailParts()[2]!.querySelectorAll("button")[0]!;
    const action = adaActions(host).resolveHold(quests);
    expect(action?.available()).toBe(true);
    action?.activate();
    expect(resourcePress()).toBe(false);
    expect(transitions).toEqual(["resource-open", "child-open", "resource-close"]);
    expect(currentView(host) === (child as unknown as HTMLElement)).toBe(true);
    expect(guard.gate.accepts()).toBe(true);
    expect(origin.focus).not.toHaveBeenCalled();
    const childPress = guard.gate.capture();
    detail.dispose();
    expect(childPress()).toBe(true);
    expect(currentView(host) === (child as unknown as HTMLElement)).toBe(true);
  } finally {
    detail.dispose();
    leaveChild?.();
  }
});

it("audits the completed dynamic tree before opening or focusing an unbound control", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const root = attachedActionRoot();
  const onOpenChange = vi.fn();
  const detail = createResourceCard(root as unknown as HTMLElement, {
    closeLabel: "Close",
    onOpenChange,
  });
  const modal = root.children[0]!;
  const rogue = Object.assign(new fixture.Node(), {
    disabled: true,
    hidden: true,
    tagName: "BUTTON",
    type: "button",
  });
  modal.append(rogue);
  try {
    expect(() =>
      detail.open("Ore", "Approved description", new fixture.Node() as unknown as HTMLElement),
    ).toThrow("has no action binding");
    expect(modal.hidden).toBe(true);
    expect(fixture.card.fit).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  } finally {
    rogue.remove();
    detail.dispose();
  }
});

it("keeps tracking in place and invokes only the live marker use after closing", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) =>
      Object.assign(new fixture.Node(), { tagName: tag.toUpperCase() }),
  });
  const host = attachedActionRoot() as unknown as HTMLElement;
  const onOpenChange = vi.fn();
  const detail = createResourceCard(host, { closeLabel: "Close", onOpenChange });
  const origin = new fixture.Node() as unknown as HTMLElement;
  let reason: string | null = null;
  let label: string | null = "Dock";
  const run = vi.fn(() => {
    expect(detail.isOpen()).toBe(false);
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
    expect(document.activeElement).toBe(origin);
  });
  detail.open("Station", "A station", origin, {
    tracking: { label: () => "Track", toggle: () => false },
    use: { label: () => label, reason: () => reason, run },
  });
  const footer = detailParts()[2]!;
  const button = () => footer.querySelector('[data-action="resource-use"]');
  const track = footer.querySelector('[data-action="resource-track"]');
  const dock = button()!;
  expect(dock.textContent).toBe("Dock");
  expect(run).not.toHaveBeenCalled();

  reason = "Cannot dock during combat";
  detail.refreshUse();
  expect(dock.disabled).toBe(true);
  expect(dock.getAttribute("aria-describedby")).toMatch(/^ada-resource-use-reason-\d+$/);
  dock.dispatchEvent(new Event("click"));
  expect(detail.isOpen()).toBe(true);
  expect(run).not.toHaveBeenCalled();
  reason = null;
  detail.refreshUse();
  expect(dock.disabled).toBe(false);

  label = null;
  dock.dispatchEvent(new Event("click"));
  expect(button()).toBeNull();
  expect(detail.isOpen()).toBe(true);
  expect(run).not.toHaveBeenCalled();

  label = "Scan";
  detail.refreshUse();
  expect(button()?.textContent).toBe("Scan");
  expect(footer.querySelector('[data-action="resource-track"]')).toBe(track);
  dock.dispatchEvent(new Event("click"));
  expect(run).not.toHaveBeenCalled();
  const scan = button()!;
  scan.dispatchEvent(new Event("click"));
  scan.dispatchEvent(new Event("click"));
  expect(run).toHaveBeenCalledOnce();
  detail.dispose();
});
