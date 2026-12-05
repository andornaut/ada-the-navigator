import { afterEach, describe, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { BUTTON_SLICE } from "../../data/layout.ts";
import { TASK_COLORS } from "../../data/taskCategories.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { chartsQuestEntry } from "../../model/chartSales.ts";
import type { MapPlace } from "../../model/map.ts";
import type { QuestEntry } from "../../model/questDetails.ts";
import * as actionBinding from "../actions/actionBinding.ts";
import { fixtureActionRoot } from "../actions/actionRoot.fixture.ts";
import { slice, units } from "../layout/core/css.ts";
import { QUEST_ICON, QUESTS_SCREEN_STYLE } from "../layout/questsScreen.ts";
import { mapScreenLabels } from "../map/index.ts";
import { MAP_SCREEN } from "../map/layout/index.ts";
import { createQuestsScreen, questRoute } from "./questsScreen.ts";

const entry: QuestEntry = {
  galaxy: 1,
  id: "story:1:1",
  line: {
    destination: "workshop",
    kind: "story",
    source: "growers",
    target: "growers",
    text: "Food",
  },
  locations: [
    { id: "growers", label: "Growers", symbol: "growers" },
    { id: "workshop", label: "Workshop", symbol: "workshop" },
  ],
};
const place = (id: string) => ({ id }) as MapPlace;
describe("quest detail routes", () => {
  it("keeps the final destination distinct from the pickup target before collection", () => {
    expect(
      questRoute(entry, [place("growers"), place("workshop")]).map(({ kind, location, place }) => [
        kind,
        location?.id,
        place?.id,
      ]),
    ).toEqual([
      ["source", "growers", "growers"],
      ["target", "workshop", "workshop"],
    ]);
  });
  it("does not reveal an explicit unknown destination or fall back to its pickup target", () => {
    for (const target of [entry.line.target, null]) {
      const route = questRoute({ ...entry, line: { ...entry.line, destination: null, target } }, [
        { ...place("growers"), objective: true },
      ]);
      expect(route[1]).toEqual({ kind: "target", location: null, place: null });
    }
  });
  it("shows known location labels from another galaxy without enabling current-map locating", () => {
    const route = questRoute(entry, []);
    expect(route.map(({ location }) => location?.label)).toEqual(["Growers", "Workshop"]);
    expect(route.every(({ place }) => place === null)).toBe(true);
  });
  it("uses the legacy target only when the destination is omitted and never guesses hidden labels", () => {
    const line = { kind: "job" as const, target: "unknown", text: "Survey" };
    expect(questRoute({ ...entry, line }, [])).toEqual([
      { kind: "target", location: null, place: null },
    ]);
    expect(
      questRoute({ ...entry, line: { ...line, target: "workshop" } }, [place("workshop")])[0]
        ?.location?.label,
    ).toBe("Workshop");
  });
});

describe("quest objective presentation", () => {
  it("keeps the current revealed action for every legacy quest without generating future steps", async () => {
    const { questChecklist } = await import("./questsScreen.ts");
    for (const kind of ["story", "job"] as const) {
      const current = { ...entry, line: { kind, target: null, text: "Find the known signal" } };
      expect(questChecklist(current)).toEqual([{ checked: false, label: "Find the known signal" }]);
    }
  });

  it("retains supplied completion and quantities and uses the same canonical identity icons", async () => {
    const { questChecklist, questObjectiveIcon } = await import("./questsScreen.ts");
    const { CARGO_ICONS } = await import("../statusPill.ts");
    const objectives = [
      { checked: true, itemKind: "ore" as const, label: "Collect Ore" },
      { checked: false, count: "35 / 100", itemKind: "ore" as const, label: "Deliver Ore" },
    ];
    const current = { ...entry, line: { ...entry.line, objectives } };
    expect(questChecklist(current)).toBe(objectives);
    expect(questObjectiveIcon(current, objectives[0]!)).toBe(CARGO_ICONS.ore);
    expect(
      questObjectiveIcon(current, { checked: false, label: "Visit", location: "growers" }),
    ).toBe(uiIconUrl("map-growers"));
    expect(
      questObjectiveIcon(current, { checked: false, label: "Visit", location: "unrevealed" }),
    ).toBeNull();
  });
});

it("draws an objective's map symbol on the list row's face-colour chip, never an inventory icon", async () => {
  // art/layout.md "Quest detail": a 20 disc in the symbol's face, a 1 ink edge inside it and the
  // ink glyph centred.
  const { questObjectiveFace } = await import("./questsScreen.ts");
  const { COLOURS } = await import("../layout/core/colours.ts");
  const visit = { checked: false, label: "Visit", location: "growers" };
  expect(questObjectiveFace(entry, visit)).toBe(TASK_COLORS.story);
  const job = { ...entry, line: { ...entry.line, kind: "job" as const } };
  expect(questObjectiveFace(job, visit)).toBe(TASK_COLORS.job);
  // A job's own symbol, such as the chart sales row's Survey icon.
  const survey = {
    ...job,
    jobType: "survey" as const,
    line: { ...job.line, destination: null, target: null },
  };
  expect(questObjectiveFace(survey, { checked: false, label: "Sell" })).toBe(TASK_COLORS.job);
  const ore = { checked: false, itemKind: "ore" as const, label: "Collect Ore" };
  expect(questObjectiveFace(entry, ore)).toBeNull();
  expect(questObjectiveFace(entry, { ...visit, location: "unrevealed" })).toBeNull();
  const chip = /\.ada-quest-requirement>\.ada-quest-chip\{([^}]*)\}/u.exec(
    QUESTS_SCREEN_STYLE,
  )![1]!;
  expect(chip).toContain(`width:${units(20)}`);
  expect(chip).toContain(`height:${units(20)}`);
  expect(chip).toContain(`padding:${units(2)}`);
  // Every quest chip, the list row's 24 disc included, draws the Map chip's 1 ink edge.
  const edge = /\.ada-controls \.ada-quest-chip\{([^}]*)\}/u.exec(QUESTS_SCREEN_STYLE)![1]!;
  expect(edge).toBe(`box-shadow:inset 0 0 0 ${units(1)} ${COLOURS.ink}`);
  expect(COLOURS.ink).toBe("#181425");
});

it("uses the shipped holodisk SVG only for the revealed current item", async () => {
  const { questChecklist, questObjectiveIcon } = await import("./questsScreen.ts");
  const current = {
    ...entry,
    line: {
      currentItemKind: "holodisk" as const,
      kind: "story" as const,
      target: null,
      text: "Find the holodisk",
    },
  };
  const row = questChecklist(current)[0]!;
  expect(questObjectiveIcon(current, row)).toBe(uiIconUrl("icon-holodisk-20"));
  expect(
    questObjectiveIcon(
      { ...current, line: { kind: "story", target: null, text: "Explore" } },
      { checked: false, label: "Explore" },
    ),
  ).toBeNull();
});

it("presents only canonical supplied quest identities and never uses a label dictionary as links", async () => {
  const { questContextIcon } = await import("./questsScreen.ts");
  expect(questContextIcon(null)).toBeNull();
  expect(questContextIcon({ quests: [] })).toBeNull();
  expect(questContextIcon({ quests: [{ ...entry, jobType: "survey" }] })).toBe(
    uiIconUrl("map-job-survey"),
  );
  expect(questContextIcon({ quests: [entry, { ...entry, id: "other" }] })).toBe(
    uiIconUrl("map-destination"),
  );
  const unknown = { ...entry, line: { kind: "story" as const, target: null, text: "Explore" } };
  expect(questContextIcon({ quests: [unknown] })).toBe(uiIconUrl("map-destination"));
});

class QuestNode extends EventTarget {
  parentElement: QuestNode | null = null;
  children: QuestNode[] = [];
  scrollTop = 0;
  readonly attributes = new Map<string, string>();
  readonly dataset: Record<string, string> = {};
  readonly style = { getPropertyValue: () => "", removeProperty: vi.fn(), setProperty: vi.fn() };
  // Unlaid-out: Kit groups measure nothing here and leave their arrangement to browser checks.
  getClientRects() {
    return [];
  }
  readonly classList = {
    add: (name: string) => this.classList.toggle(name, true),
    remove: (name: string) => this.classList.toggle(name, false),
    toggle: (name: string, enabled: boolean) => {
      const classes = new Set(this.className.split(" ").filter(Boolean));
      if (enabled) {
        classes.add(name);
      } else {
        classes.delete(name);
      }
      this.className = [...classes].join(" ");
      return enabled;
    },
  };
  attached = false;
  className = "";
  src = "";
  disabled = false;
  hidden = false;
  focus = vi.fn(() => {
    Object.assign(document, { activeElement: this });
  });
  get tabIndex(): number {
    return Number(this.getAttribute("tabindex") ?? 0);
  }
  set tabIndex(value: number) {
    this.setAttribute("tabindex", String(value));
  }
  private text = "";
  get textContent(): string {
    return this.text + this.children.map((child) => child.textContent).join("");
  }
  set textContent(value: string) {
    this.replaceChildren();
    this.text = value;
  }
  readonly tag: string;
  constructor(tag = "div") {
    super();
    this.tag = tag;
  }
  get ownerDocument() {
    return document;
  }
  get parentNode() {
    return this.parentElement;
  }
  get isConnected(): boolean {
    return this.parentElement?.isConnected ?? this.attached;
  }
  get firstElementChild(): QuestNode | null {
    return this.children[0] ?? null;
  }
  get childElementCount() {
    return this.children.length;
  }
  get nextSibling(): QuestNode | null {
    return this.parentElement?.children[this.parentElement.children.indexOf(this) + 1] ?? null;
  }
  matches(selector: string): boolean {
    return selector.split(",").some((item) => {
      const part = item.trim();
      switch (part) {
        case ":disabled":
          return this.disabled;
        case "[hidden]":
          return this.hidden;
        case "[data-action]":
          return this.dataset.action !== undefined || this.attributes.has("data-action");
        case '[aria-disabled="true" i]':
          return this.getAttribute("aria-disabled")?.toLowerCase() === "true";
        case '[role="button"]':
          return this.getAttribute("role") === "button";
        case "[inert]":
          return this.attributes.has("inert");
        default:
          return part.startsWith(".")
            ? this.className.split(" ").includes(part.slice(1))
            : this.tag === part;
      }
    });
  }
  closest(selector: string): QuestNode | null {
    return this.matches(selector) ? this : (this.parentElement?.closest(selector) ?? null);
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }
  querySelector(selector: string): QuestNode | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  querySelectorAll(selector: string): QuestNode[] {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }
  contains(target: unknown): boolean {
    return target === this || this.children.some((child) => child.contains(target));
  }
  remove() {
    if (this.parentElement) {
      this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1);
      this.parentElement = null;
    }
  }
  insertBefore(node: QuestNode, before: QuestNode | null) {
    node.remove();
    node.parentElement = this;
    this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, node);
    return node;
  }
  append(...nodes: QuestNode[]) {
    for (const node of nodes) {
      this.insertBefore(node, null);
    }
  }
  prepend(node: QuestNode) {
    this.insertBefore(node, this.firstElementChild);
  }
  replaceChildren(...nodes: QuestNode[]) {
    for (const node of [...this.children]) {
      node.remove();
    }
    this.append(...nodes);
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  toggleAttribute(name: string, enabled: boolean) {
    if (enabled) {
      this.setAttribute(name, "");
    } else {
      this.removeAttribute(name);
    }
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
}

const producer = vi.hoisted(() => ({
  // The Kit card's scroll body and pinned footer group, and its footer actions.
  actions: undefined as (() => readonly { button: unknown; role: string }[]) | undefined,
  card: undefined as { readonly body: QuestNode; readonly footer: QuestNode } | undefined,
  disposeCard: vi.fn(),
  fit: vi.fn(),
  reveal: vi.fn(),
}));
vi.mock("../modal.ts", async (load) => ({
  ...(await load<typeof import("../modal.ts")>()),
  createButton: (label: string) => Object.assign(new QuestNode("button"), { textContent: label }),
}));
vi.mock("../kitCard.ts", async (load) => ({
  ...(await load<typeof import("../kitCard.ts")>()),
  createKitCard: (
    _document: unknown,
    close: QuestNode,
    _options: unknown,
    actions: NonNullable<typeof producer.actions>,
  ) => {
    const frame = new QuestNode();
    const card = new QuestNode();
    const title = new QuestNode("h2");
    const body = new QuestNode();
    const slot = new QuestNode();
    const footer = new QuestNode();
    slot.append(footer);
    card.append(title, body, slot, close);
    frame.append(card);
    producer.actions = actions;
    producer.card = { body, footer };
    return {
      body,
      card,
      dispose: producer.disposeCard,
      fit: producer.fit,
      footer,
      frame,
      setSize: vi.fn(),
      setTitle: (text: string) => {
        title.textContent = text;
      },
      title,
    };
  },
}));
vi.mock("../modalLayer.ts", () => ({
  createModalLayer: () => ({ dispose() {}, open: producer.reveal.mockReturnValue(() => {}) }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  producer.disposeCard.mockClear();
  producer.reveal.mockClear();
});
function screenFixture(
  owned = true,
  beforeCreate?: (root: QuestNode) => void,
  tracking?: Parameters<typeof createQuestsScreen>[1]["tracking"],
) {
  vi.stubGlobal("document", {
    addEventListener: vi.fn(),
    createElement: (tag: string) => new QuestNode(tag),
    createElementNS: (_namespace: string, tag: string) => new QuestNode(tag),
    createTextNode: (text: string) => Object.assign(new QuestNode("#text"), { textContent: text }),
    defaultView: {
      HTMLElement: QuestNode,
      Node: QuestNode,
      addEventListener: vi.fn(),
      getComputedStyle: () => ({ getPropertyValue: () => "" }),
      removeEventListener: vi.fn(),
    },
  });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
  const root = new QuestNode();
  if (owned) {
    fixtureActionRoot(root);
  }
  root.attached = true;
  beforeCreate?.(root);
  const onClose = vi.fn();
  const onLocate = vi.fn();
  const screen = createQuestsScreen(root as unknown as HTMLElement, {
    labels: mapScreenLabels(CONTENT.labels),
    onClose,
    onLocate,
    reducedMotion: () => true,
    ...(tracking ? { tracking } : {}),
  });
  return { onClose, onLocate, root, screen };
}

it("publishes the hidden Quests modal with its original Close already registered", () => {
  const publication: { bound: boolean; hidden: boolean }[] = [];
  const { root, screen } = screenFixture(true, (root) => {
    const append = root.append.bind(root);
    vi.spyOn(root, "append").mockImplementation((...nodes) => {
      append(...nodes);
      const [modal] = nodes;
      expect(modal?.isConnected).toBe(true);
      const controls = modal!.querySelectorAll("button");
      expect(controls).toHaveLength(1);
      let bound = true;
      try {
        actionBinding.assertAdaActionMetadata(controls[0] as unknown as HTMLElement);
      } catch {
        bound = false;
      }
      publication.push({ bound, hidden: modal!.hidden });
    });
  });
  expect(publication).toEqual([{ bound: true, hidden: true }]);
  expect(screen.isOpen()).toBe(false);
  screen.dispose();
  expect(root.children).toEqual([]);
});

it("rejects a missing permanent Quests binding before first attachment", () => {
  vi.spyOn(actionBinding, "bindAdaAction").mockImplementationOnce(() => ({
    activate: () => false,
    dispose() {},
    update() {},
  }));
  const attached = vi.fn();
  expect(() =>
    screenFixture(true, (root) => {
      vi.spyOn(root, "append").mockImplementation(attached);
    }),
  ).toThrow("no registered action binding");
  expect(attached).not.toHaveBeenCalled();
  expect(producer.disposeCard).toHaveBeenCalledOnce();
});

it("releases the permanent Quests binding if attachment throws after insertion", () => {
  let publishedRoot: QuestNode | undefined;
  let close: HTMLElement | undefined;
  expect(() =>
    screenFixture(true, (root) => {
      publishedRoot = root;
      const append = root.append.bind(root);
      vi.spyOn(root, "append").mockImplementation((...nodes) => {
        append(...nodes);
        close = nodes[0]!.querySelectorAll("button")[0] as unknown as HTMLElement;
        actionBinding.assertAdaActionMetadata(close);
        throw Error("attachment failed");
      });
    }),
  ).toThrow("attachment failed");
  expect(publishedRoot?.children).toEqual([]);
  expect(close).toBeDefined();
  expect(() => actionBinding.assertAdaActionMetadata(close!)).toThrow(
    "no registered action binding",
  );
  expect(producer.disposeCard).toHaveBeenCalledOnce();
});

it("audits completed Quests rows on semantic changes, including disabled routes, before reveal", () => {
  const audit = vi.spyOn(actionBinding, "assertAdaActionBindings");
  const original = actionBinding.bindAdaAction;
  const policy = vi.fn(() => {
    throw Error("construction evaluated runtime policy");
  });
  vi.spyOn(actionBinding, "bindAdaAction").mockImplementation((options, node) =>
    original(
      { ...options, click: { ...options.click, availability: policy }, current: policy },
      node,
    ),
  );
  const { screen } = screenFixture();
  screen.setState([entry], [], 1);
  screen.open();
  expect(audit).toHaveBeenCalledTimes(1);
  screen.setState([entry], [], 1);
  expect(audit).toHaveBeenCalledTimes(1);
  screen.setState([entry, { ...entry, id: "other" }], [], 1);
  expect(audit).toHaveBeenCalledTimes(2);
  screen.open(entry.id, "ship");
  expect(audit).toHaveBeenCalledTimes(3);
  expect(policy).not.toHaveBeenCalled();
  expect(producer.reveal).toHaveBeenCalledTimes(3);
  screen.dispose();
});

it("rejects a missing dynamic Quests row binding before reveal", () => {
  const { screen } = screenFixture();
  screen.setState([entry], [], 1);
  vi.spyOn(actionBinding, "bindAdaAction").mockImplementationOnce(() => ({
    activate: () => false,
    dispose() {},
    update() {},
  }));
  expect(() => screen.open()).toThrow("no registered action binding");
  expect(producer.reveal).not.toHaveBeenCalled();
  screen.dispose();
});

it("rejects an unowned connected Quests subtree before reveal without evaluating readiness", () => {
  const { screen } = screenFixture(false);
  screen.setState([entry], [], 1);
  expect(() => screen.open()).toThrow("no live action root");
  expect(producer.reveal).not.toHaveBeenCalled();
  screen.dispose();
});

it("keeps Back in the Kit card's pinned footer, outside the quest detail's scroll body", () => {
  const { screen } = screenFixture();
  screen.setState([entry], [place("growers")], 1);
  screen.open(entry.id);
  const { body, footer } = producer.card!;
  expect(body.children.map(({ className }) => className)).toEqual(["ada-quest-content"]);
  expect(footer.className).toContain("ada-quest-footer");
  const back = footer.querySelectorAll("button")[0]!;
  expect(back.dataset.action).toBe("quest-back");
  expect(footer.children.map(({ className }) => className)).toEqual(["ada-footer-face"]);
  expect(producer.actions!()).toEqual([{ button: back, role: "primary" }]);
  screen.dispose();
});

const trackableJob: QuestEntry = {
  ...entry,
  id: "survey:active",
  jobType: "survey",
  line: { kind: "job", target: null, text: "Survey the signal" },
};
const trackButton = (root: QuestNode) =>
  root
    .querySelectorAll("button")
    .find(
      (button) => button.dataset.action === "quest-track" && button.textContent !== "Stop tracking",
    );
const stopButton = (root: QuestNode) =>
  root
    .querySelectorAll("button")
    .find(
      (button) => button.dataset.action === "quest-track" && button.textContent === "Stop tracking",
    );
const clickQuestAction = (button: QuestNode) =>
  button.dispatchEvent(new Event("click", { cancelable: true }));
/** Tracking where nothing is tracked, every given quest trackable. */
const untracked = (canTrack: (id: string) => boolean = () => true) => ({
  canTrack,
  isTracked: () => false,
  stop: vi.fn(() => true),
  track: vi.fn(() => true),
});

it("offers Track job for an untracked active job and Stop tracking for a tracked one", () => {
  const completed = { ...trackableJob, id: "survey:complete" };
  const away = { ...trackableJob, galaxy: 2 as const, id: "survey:away" };
  const canTrack = vi.fn((id: string) => id !== completed.id && id !== entry.id);
  const isTracked = vi.fn((id: string) => id === entry.id);
  const stop = vi.fn(() => true);
  const track = vi.fn(() => true);
  const { root, screen } = screenFixture(true, undefined, { canTrack, isTracked, stop, track });
  screen.setState([entry, trackableJob, completed, away], [], 1);
  screen.open();
  expect(trackButton(root)).toBeUndefined();
  // The tracked story quest offers Stop tracking, a quest in another galaxy neither.
  screen.open(entry.id);
  expect(trackButton(root)).toBeUndefined();
  expect(stopButton(root)?.textContent).toBe("Stop tracking");
  screen.open(away.id);
  expect(trackButton(root)).toBeUndefined();
  expect(stopButton(root)).toBeUndefined();
  expect(canTrack).not.toHaveBeenCalledWith(away.id);
  screen.open(completed.id);
  expect(trackButton(root)).toBeUndefined();
  screen.open(trackableJob.id);
  expect(trackButton(root)?.textContent).toBe("Track job");
  expect(stopButton(root)).toBeUndefined();
  expect(
    root.querySelectorAll("button").filter((node) => node.textContent === "Track job"),
  ).toHaveLength(1);
  expect(track).not.toHaveBeenCalled();
  expect(stop).not.toHaveBeenCalled();
  screen.dispose();
});

it("tracks the chosen project through the selected map place without replacing the button", () => {
  const project: QuestEntry = {
    ...entry,
    id: "greenhouseRing",
    line: { kind: "job", target: "station", text: "Greenhouse ring" },
    project: true,
  };
  let tracked = false;
  const toggleTracking = vi.fn(() => {
    tracked = !tracked;
    return true;
  });
  const tracking = { ...untracked(), isTracked: () => tracked };
  const { root, screen } = screenFixture(true, undefined, tracking);
  screen.setState([entry, project], [], 1);
  screen.openContext({ quests: [entry, project], targetId: "station", toggleTracking });
  const row = root.querySelectorAll("button").find(({ dataset }) => dataset.questId === project.id);
  expect(row?.querySelectorAll("img")[0]?.src).toBe(uiIconUrl("icon-project-greenhouse-ring"));
  clickQuestAction(row!);
  const button = trackButton(root)!;
  expect(button.textContent).toBe("Track project");
  expect(root.querySelectorAll(".ada-quest-reward")).toHaveLength(0);
  clickQuestAction(button);
  expect(toggleTracking).toHaveBeenCalledExactlyOnceWith(project.id);
  expect(tracking.track).not.toHaveBeenCalled();
  expect(stopButton(root)).toBe(button);
  const badge = root.querySelectorAll(".ada-tracked-badge")[0]!;
  expect(badge.style.setProperty).toHaveBeenCalledWith("--tracked-face", TASK_COLORS.project);
  clickQuestAction(button);
  expect(toggleTracking).toHaveBeenCalledTimes(2);
  expect(tracking.stop).not.toHaveBeenCalled();
  expect(trackButton(root)).toBe(button);
  expect(screen.isOpen()).toBe(true);
  screen.dispose();
});

it("stops tracking through the footer and badges only a tracked quest's row and title", () => {
  let tracked = true;
  const stop = vi.fn(() => {
    tracked = false;
    return true;
  });
  const { root, screen } = screenFixture(true, undefined, {
    canTrack: () => !tracked,
    isTracked: (id) => tracked && id === trackableJob.id,
    stop,
    track: () => true,
  });
  screen.setState([entry, trackableJob], [], 1);
  screen.open();
  const badges = () =>
    root
      .querySelectorAll(".ada-tracked-badge")
      .map((badge) => [
        badge.getAttribute("aria-label"),
        badge.style.setProperty.mock.calls.find(([name]) => name === "--tracked-face")?.[1],
      ]);
  const row = (id: string) =>
    root.querySelectorAll("button").find(({ dataset }) => dataset.questId === id)!;
  // The row's text carries no "Tracked"; its badge, named Tracked, ends the row.
  expect(row(trackableJob.id).querySelectorAll(".ui-control-label")[0]?.textContent).toBe(
    trackableJob.line.text,
  );
  expect(row(trackableJob.id).children.at(-1)?.className).toBe("ada-tracked-badge");
  expect(row(entry.id).querySelectorAll(".ada-tracked-badge")).toHaveLength(0);
  expect(badges()).toEqual([["Tracked", TASK_COLORS.job]]);
  clickQuestAction(row(trackableJob.id));
  // Beside the Quest Details title too.
  const title = root.querySelectorAll(".ada-quest-objective")[0]!.children[0]!;
  expect(title.querySelectorAll(".ada-tracked-badge")).toHaveLength(1);
  clickQuestAction(stopButton(root)!);
  expect(stop).toHaveBeenCalledExactlyOnceWith(trackableJob.id);
  screen.setState([entry, trackableJob], [], 1);
  expect(badges()).toEqual([]);
  screen.dispose();
});

it("tracks in place, then Back returns to the same list page and row", () => {
  let tracked = false;
  const track = vi.fn(() => {
    tracked = true;
    return true;
  });
  const tracking = {
    ...untracked(),
    isTracked: (id: string) => tracked && id === trackableJob.id,
    track,
  };
  const { onClose, root, screen } = screenFixture(true, undefined, tracking);
  screen.setState([entry, { ...trackableJob, id: "survey:other" }, trackableJob], [], 1);
  screen.open();
  clickQuestAction(
    root.querySelectorAll("button").find(({ textContent }) => textContent === "Next")!,
  );
  const row = () =>
    root.querySelectorAll("button").find(({ dataset }) => dataset.questId === trackableJob.id)!;
  clickQuestAction(row());
  const button = trackButton(root)!;
  expect(button.matches(".ui-standard-button")).toBe(true);
  expect(button.getAttribute("data-ui-button-role")).toBe("secondary");
  const { body, footer } = producer.card!;
  expect(body.querySelectorAll("button")).not.toContain(button);
  expect(footer.querySelectorAll("button").map(({ dataset }) => dataset.action)).toEqual([
    "quest-track",
    "quest-back",
  ]);
  expect(producer.reveal.mock.lastCall?.[0].focus.dataset.action).toBe("quest-back");
  body.scrollTop = 18;
  const reveals = producer.reveal.mock.calls.length;
  clickQuestAction(button);
  expect(track).toHaveBeenCalledExactlyOnceWith(trackableJob.id);
  expect(trackButton(root)).toBeUndefined();
  expect(stopButton(root)).toBe(button);
  expect(stopButton(root)?.textContent).toBe("Stop tracking");
  expect(document.activeElement).toBe(stopButton(root));
  expect(body.scrollTop).toBe(18);
  expect(producer.reveal).toHaveBeenCalledTimes(reveals);
  expect(root.querySelectorAll(".ada-quest-content")).toHaveLength(1);
  screen.back();
  expect(root.querySelectorAll(".ui-pager-count")[0]?.textContent).toBe("2/2");
  expect(producer.reveal.mock.lastCall?.[0].focus).toBe(row());
  expect(onClose).not.toHaveBeenCalled();
  screen.dispose();
});

it("rechecks tracking on a held action and keeps the flight detail open after success", () => {
  const canTrack = vi.fn(() => true);
  let tracked = false;
  const track = vi
    .fn<(questId: string) => boolean>(() => {
      tracked = true;
      return true;
    })
    .mockReturnValueOnce(false);
  const { onClose, root, screen } = screenFixture(true, undefined, {
    ...untracked(canTrack),
    isTracked: () => tracked,
    track,
  });
  const state = [trackableJob];
  screen.setState(state, [], 1);
  screen.open(trackableJob.id, "flight");
  const initial = trackButton(root)!;
  const resolve = (node: QuestNode) =>
    actionBinding.resolveAdaHoldAction(root as unknown as HTMLElement, node)!;
  const initialHold = resolve(initial);
  canTrack.mockReturnValue(false);
  expect(initialHold.available()).toBe(false);
  initialHold.activate();
  clickQuestAction(initial);
  expect(track).not.toHaveBeenCalled();
  screen.setState(state, [], 1);
  expect(trackButton(root)).toBeUndefined();

  canTrack.mockReturnValue(true);
  screen.setState(state, [], 1);
  const current = trackButton(root)!;
  expect(current).toBeDefined();
  expect(
    root
      .querySelectorAll(".ada-quest-footer")[0]!
      .querySelectorAll("button")
      .map(({ dataset }) => dataset.action),
  ).toEqual(["quest-other", "quest-track", "quest-close"]);
  const hold = resolve(current);
  hold.activate();
  expect(screen.isOpen()).toBe(true);
  expect(onClose).not.toHaveBeenCalled();
  hold.activate();
  clickQuestAction(current);
  expect(track.mock.calls).toEqual([[trackableJob.id], [trackableJob.id]]);
  expect(screen.isOpen()).toBe(true);
  expect(document.activeElement).toBe(stopButton(root));
  expect(onClose).not.toHaveBeenCalled();
  screen.back();
  expect(onClose).toHaveBeenCalledOnce();
  screen.dispose();
});

it("keeps the paged list at its tallest page's height, so the card holds its size", () => {
  const { root, screen } = screenFixture();
  // Each quest row is 48 logical px tall.
  vi.stubGlobal("getComputedStyle", (node: QuestNode) => ({
    getPropertyValue: () => "",
    height: `${node.querySelectorAll("button").filter(({ dataset }) => dataset.questId).length * 48}px`,
  }));
  screen.setState([entry, { ...entry, id: "extra" }, { ...entry, id: "last" }], [], 1);
  screen.open();
  const labels = mapScreenLabels(CONTENT.labels);
  const list = () => root.querySelectorAll(".ada-quest-list")[0]!;
  const step = (label: string) =>
    root
      .querySelectorAll(".ada-quest-footer")[0]!
      .querySelectorAll(".ui-standard-button")
      .find((node) => node.textContent === label)!
      .dispatchEvent(new Event("click", { cancelable: true }));
  expect((list().style as { minHeight?: string }).minHeight).toBeUndefined();
  step(labels.next);
  expect(root.querySelectorAll(".ui-pager-count")[0]?.textContent).toBe("2/2");
  // The one-row last page keeps the two-row first page's height.
  expect((list().style as { minHeight?: string }).minHeight).toBe(units(96));
  step(labels.previous);
  expect((list().style as { minHeight?: string }).minHeight).toBeUndefined();
  screen.close();
  screen.open();
  screen.dispose();
});

it("disables pager ends in place, pages once per tap or hold and keeps focus on the step", () => {
  const { onClose, root, screen } = screenFixture();
  screen.setState([entry, { ...entry, id: "extra" }, { ...entry, id: "last" }], [], 1);
  screen.open();
  const labels = mapScreenLabels(CONTENT.labels);
  const footer = () => root.querySelectorAll(".ada-quest-footer")[0]!;
  const buttons = () => footer().querySelectorAll(".ui-standard-button");
  const button = (label: string) => buttons().find((node) => node.textContent === label)!;
  const hold = (node: QuestNode) =>
    actionBinding.resolveAdaHoldAction(root as unknown as HTMLElement, node);
  const click = (node: QuestNode) => node.dispatchEvent(new Event("click", { cancelable: true }));
  const count = () => root.querySelectorAll(".ui-pager-count")[0]?.textContent;
  // Focus order: Previous, the count, Next, then the primary Close.
  expect(buttons().map(({ textContent }) => textContent)).toEqual([
    labels.previous,
    labels.next,
    labels.close,
  ]);
  const pager = footer().children[0]!;
  expect(pager.className).toBe("ada-pager ui-pager ui-action-group");
  expect(pager.children.map(({ className }) => className.split(" ")[0])).toEqual([
    "ada-button",
    "ui-pager-count",
    "ada-button",
  ]);
  const previous = button(labels.previous);
  expect(previous.disabled).toBe(true);
  expect(previous.hidden).toBe(false);
  expect(previous.getAttribute("aria-disabled")).not.toBe("true");
  expect(previous.hasAttribute("data-ui-refusal-red")).toBe(false);
  expect(hold(previous)?.available()).toBe(false);
  expect(count()).toBe("1/2");

  const next = button(labels.next);
  const paging = hold(next)!;
  expect(paging.available()).toBe(true);
  paging.activate();
  expect(count()).toBe("2/2");
  expect(paging.available()).toBe(false);
  const lastNext = button(labels.next);
  expect(lastNext.disabled).toBe(true);
  expect(lastNext.hasAttribute("data-ui-refusal-red")).toBe(false);
  expect(button(labels.previous).disabled).toBe(false);
  // Next reached its end, so focus moves to Previous.
  expect(producer.reveal.mock.lastCall?.[0].focus).toBe(button(labels.previous));
  click(button(labels.previous));
  expect(count()).toBe("1/2");
  expect(producer.reveal.mock.lastCall?.[0].focus).toBe(button(labels.next));
  click(button(labels.next));
  expect(
    root
      .querySelectorAll("button")
      .filter(({ dataset }) => dataset.questId)
      .map(({ dataset }) => dataset.questId),
  ).toEqual(["last"]);
  const row = root.querySelectorAll("button").find(({ dataset }) => dataset.questId === "last")!;
  expect(row.matches(".ui-standard-button")).toBe(true);
  expect(row.children[0]?.className).toBe("ada-quest-icon ada-quest-chip");
  expect(row.querySelectorAll(".ui-control-label")[0]?.textContent).toBe(entry.line.text);
  click(row);
  expect(hold(row)).toBeNull();
  click(button(labels.questBack ?? labels.close));
  expect(producer.reveal.mock.lastCall?.[0].focus.dataset.questId).toBe("last");

  const close = button(labels.close);
  expect(close.getAttribute("data-ui-button-role")).toBe("primary");
  click(close);
  click(close);
  expect(onClose).toHaveBeenCalledOnce();
  screen.dispose();
});

it("resumes the selected endpoint and original filtered list page after locating", () => {
  const { onClose, onLocate, root, screen } = screenFixture();
  const quests = [entry, { ...entry, id: "extra" }, { ...entry, id: "last" }];
  const places = [place("growers"), place("workshop")];
  screen.setState([...quests, { ...entry, id: "unrelated" }], places, 1);
  screen.openContext({ quests, targetId: "growers" });
  const buttons = () => root.querySelectorAll("button");
  const click = (button: QuestNode) => button.dispatchEvent(new Event("click"));
  click(buttons().find(({ textContent }) => textContent === CONTENT.labels.next)!);
  click(buttons().find(({ dataset }) => dataset.questId === "last")!);
  const original = buttons().find(
    (node) => node.getAttribute("aria-label") === "Show on map: Workshop",
  )!;
  click(original);
  expect(onLocate).toHaveBeenCalledExactlyOnceWith("workshop");
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.isOpen()).toBe(false);
  expect(screen.isSuspended()).toBe(true);

  screen.resume();
  expect(screen.isOpen()).toBe(true);
  expect(screen.isSuspended()).toBe(false);
  const restored = producer.reveal.mock.lastCall?.[0].focus;
  expect(restored).not.toBe(original);
  expect(restored.getAttribute("aria-label")).toBe("Show on map: Workshop");
  screen.back();
  expect(
    buttons()
      .filter(({ dataset }) => dataset.questId)
      .map(({ dataset }) => dataset.questId),
  ).toEqual(["last"]);
  expect(producer.reveal.mock.lastCall?.[0].focus.dataset.questId).toBe("last");
  screen.back();
  expect(onClose).toHaveBeenCalledOnce();
  screen.dispose();
});

it("opens the flight log on the existing card and returns to the original page and opener", () => {
  const { onClose, root, screen } = screenFixture();
  const quests = [entry, { ...entry, id: "extra" }, { ...entry, id: "last" }];
  const intercepted = { id: "needle:orders", text: "Orders from fleet command." };
  const log = [intercepted, { id: "relay", text: "<Relay>" }];
  const button = (id: string) =>
    root.querySelectorAll("button").find(({ dataset }) => dataset.action === id);
  const click = (node: QuestNode) => node.dispatchEvent(new Event("click", { cancelable: true }));
  screen.setState(quests, [], 1);
  screen.open();
  expect(button("quest-flight-log")).toBeUndefined();
  screen.setState(quests, [], 1, log);
  const next = root.querySelectorAll("button").find(({ textContent }) => textContent === "Next");
  click(next!);
  const opener = button("quest-flight-log")!;
  click(opener);
  expect(root.querySelectorAll("h2")[0]?.textContent).toBe("Flight log");
  expect(
    root
      .querySelectorAll("li")
      .map(({ dataset, textContent }) => [dataset.flightLogId, textContent]),
  ).toEqual(log.map(({ id, text }) => [id, text]));
  const { body, footer } = producer.card!;
  expect(body.querySelectorAll("button")).toEqual([]);
  expect(footer.querySelectorAll("button")).toEqual([button("quest-back")]);

  producer.reveal.mock.lastCall?.[0].close();
  expect(root.querySelectorAll(".ui-pager-count")[0]?.textContent).toBe("2/2");
  expect(producer.reveal.mock.lastCall?.[0].focus).toBe(button("quest-flight-log"));
  expect(onClose).not.toHaveBeenCalled();

  click(button("quest-flight-log")!);
  screen.setState(quests, [], 1);
  expect(root.querySelectorAll("li")).toEqual([]);
  expect(root.querySelectorAll("h2")[0]?.textContent).toBe(CONTENT.labels.quests);
  expect(button("quest-flight-log")).toBeUndefined();
  screen.setState(quests, [], 1, log);
  expect(screen.openContext({ quests: quests.slice(0, 2), targetId: "growers" })).toBe(true);
  expect(button("quest-flight-log")).toBeUndefined();
  expect(root.querySelectorAll("button").flatMap(({ dataset }) => dataset.questId ?? [])).toEqual(
    quests.slice(0, 2).map(({ id }) => id),
  );
  screen.dispose();
});

it("locates the revealed story objective from the current map when the quest has no route", () => {
  const { onLocate, root, screen } = screenFixture();
  const story: QuestEntry = {
    galaxy: 4,
    id: "story:4:2",
    line: { kind: "story", target: null, text: "Fly the Practice Channel" },
    locations: [],
  };
  const channel: MapPlace = {
    id: "needlePractice",
    identified: true,
    job: false,
    kind: "destination",
    label: "Practice Channel",
    objective: true,
    symbol: "destination",
    travel: true,
    x: 80,
    y: 20,
  };
  const endpoint = () =>
    root.querySelectorAll("button").find((node) => node.className === "ada-quest-endpoint");

  screen.setState([story], [{ ...channel, objective: false }], 4);
  screen.open(story.id, "list");
  expect(endpoint()).toBeUndefined();
  screen.setState([story], [channel], 5);
  expect(endpoint()).toBeUndefined();
  screen.setState([story], [channel], 4);
  expect(endpoint()?.textContent).toContain("Practice Channel");
  endpoint()!.dispatchEvent(new Event("click", { cancelable: true }));
  expect(onLocate).toHaveBeenCalledExactlyOnceWith("needlePractice");
  screen.dispose();
});

it("focuses dismissal when the located endpoint is no longer on the map", () => {
  const { onClose, root, screen } = screenFixture();
  screen.setState([entry], [place("growers"), place("workshop")], 1);
  screen.openContext({ quests: [entry], targetId: "growers" });
  const target = root
    .querySelectorAll("button")
    .find((node) => node.className === "ada-quest-endpoint")!;
  target.dispatchEvent(new Event("click"));
  expect(screen.isSuspended()).toBe(true);
  screen.setState([entry], [place("workshop")], 1);
  screen.resume();
  expect(producer.reveal.mock.lastCall?.[0].focus.dataset.action).toBe("quest-close");
  expect(onClose).not.toHaveBeenCalled();
  screen.back();
  expect(onClose).toHaveBeenCalledOnce();
  screen.dispose();
});

it("uses the registered Locate action once and drops the old binding after resume", () => {
  const { onLocate, root, screen } = screenFixture();
  screen.setState([entry], [place("growers"), place("workshop")], 1);
  screen.open(entry.id, "list");
  const endpoint = () =>
    root
      .querySelectorAll("button")
      .find((node) => node.getAttribute("aria-label") === "Show on map: Workshop")!;
  const original = endpoint();
  const hold = actionBinding.resolveAdaHoldAction(root as unknown as HTMLElement, original);
  expect(hold?.available()).toBe(true);
  expect(original.children.map(({ tag }) => tag)).toEqual(["img", "span"]);
  hold!.activate();
  original.dispatchEvent(new Event("click", { cancelable: true }));
  expect(onLocate).toHaveBeenCalledExactlyOnceWith("workshop");

  screen.resume();
  expect(hold?.available()).toBe(false);
  hold!.activate();
  original.dispatchEvent(new Event("click", { cancelable: true }));
  expect(onLocate).toHaveBeenCalledOnce();
  expect(producer.reveal.mock.lastCall?.[0].focus).toBe(endpoint());
  screen.dispose();
});

it("refuses an unavailable Locate endpoint without making the Ship route actionable", () => {
  const { onLocate, root, screen } = screenFixture();
  screen.setState([entry], [place("growers")], 1);
  const endpoints = () =>
    root.querySelectorAll("button").filter((node) => node.className === "ada-quest-endpoint");
  const click = (node: QuestNode) => node.dispatchEvent(new Event("click", { cancelable: true }));
  const hold = (node: QuestNode) =>
    actionBinding.resolveAdaHoldAction(root as unknown as HTMLElement, node);
  screen.open(entry.id, "list");
  const [from, to] = endpoints();
  expect(to!.getAttribute("aria-disabled")).toBe("true");
  expect(to!.tabIndex).toBe(-1);
  expect(to!.children.map((child) => child.tag)).toEqual(["img", "span"]);
  expect(to!.textContent).toContain("Workshop");
  click(to!);
  expect(to!.hasAttribute("data-ui-refusal-red")).toBe(false);
  hold(to!)!.activate();
  expect(to!.hasAttribute("data-ui-refusal-red")).toBe(true);
  expect(to!.hasAttribute("data-ui-refusal-shake")).toBe(false);
  expect(screen.isOpen()).toBe(true);
  expect(screen.isSuspended()).toBe(false);
  expect(onLocate).not.toHaveBeenCalled();
  click(from!);
  expect(onLocate).toHaveBeenCalledExactlyOnceWith("growers");
  expect(screen.isSuspended()).toBe(true);
  screen.open(entry.id, "ship");
  expect(endpoints().every((button) => button.disabled && !hold(button)?.available())).toBe(true);
  expect(to!.hasAttribute("data-ui-refusal-red")).toBe(false);
  screen.dispose();
});

it("returns to the caller when a suspended filtered context becomes empty", () => {
  const { onClose, root, screen } = screenFixture();
  screen.setState([entry], [place("growers")], 1);
  screen.openContext({ quests: [entry], targetId: "growers" });
  root
    .querySelectorAll("button")
    .find((node) => node.className === "ada-quest-endpoint")!
    .dispatchEvent(new Event("click"));
  expect(screen.isSuspended()).toBe(true);
  screen.setState([{ ...entry, id: "unrelated" }], [place("growers")], 1);
  expect(onClose).not.toHaveBeenCalled();
  screen.resume();
  expect(screen.isSuspended()).toBe(false);
  expect(screen.isOpen()).toBe(false);
  expect(onClose).toHaveBeenCalledOnce();
  screen.dispose();
});

it("shows an unavailable endpoint in Disabled label and underlines it on focus, no outline", () => {
  // art/controls.md "Disabled states": a refusing quest route endpoint follows the faceless rule.
  const unavailable = ".ada-controls .ada-quest-endpoint:is(:disabled,[aria-disabled=true])";
  const rules = QUESTS_SCREEN_STYLE.replace(/\/\*[\s\S]*?\*\//gu, "")
    .split("}")
    .map((chunk) => chunk.split("{"))
    .filter((parts) => parts.length >= 2)
    .map((parts) => [parts.at(-2)!.trim(), parts.at(-1)!.replace(/\s+/gu, "")] as const);
  const of = (selector: string) =>
    rules.filter(([name]) => name === selector).map(([, declarations]) => declarations);
  expect(of(unavailable)).toEqual(["color:#9a96ad;cursor:default", "color:GrayText"]);
  expect(of(`${unavailable} small`)).toEqual(["color:inherit"]);
  expect(of(`${unavailable}:focus-visible`)).toEqual(["outline:none;text-decoration:underline"]);
});

it("marks only an activity's Quests row Repeatable, on its own line under the title", () => {
  const { root, screen } = screenFixture();
  const activity: QuestEntry = {
    ...entry,
    id: "activity:1:supplyRun",
    line: { kind: "job", target: null, text: "Carry fresh food to Station Amber." },
  };
  const job: QuestEntry = { ...activity, id: "job:1:job" };
  screen.setState([activity, job], [], 1);
  screen.open();
  const row = (id: string) =>
    root.querySelectorAll("button").find(({ dataset }) => dataset.questId === id)!;
  const label = row(activity.id).querySelector(".ui-control-label")!;
  const mark = label.querySelector(".ada-repeatable")!;
  expect(mark.textContent).toBe("Repeatable");
  expect(mark.getAttribute("aria-hidden")).toBe("true");
  expect(row(activity.id).dataset.repeatable).toBe("");
  expect(row(job.id).querySelector(".ada-repeatable")).toBeNull();
  const column = QUESTS_SCREEN_STYLE.match(
    /\[data-quest-id\]\[data-repeatable\]>\.ui-control-label\{([^}]+)\}/u,
  )![1]!;
  expect(column).toContain("flex-direction:column");
  expect(column).toContain(`row-gap:${units(4)}`);
  screen.dispose();
});

it("left-aligns a quest line button's chip and label from the button's inset", () => {
  // art/map.md "Quests modal": content left-aligned, not the base button's centred content.
  const rule = QUESTS_SCREEN_STYLE.match(
    /\.ada-controls \.ada-quest-list \.ada-button\{([^}]+)\}/u,
  )?.[1];
  expect(rule).toContain("justify-content:flex-start");
  expect(rule).toContain("text-align:left");
  expect(QUESTS_SCREEN_STYLE).toMatch(
    /\[data-quest-id\]>.ui-control-label\{[^}]*text-align:inherit/u,
  );
});

it("starts a quest line's label on the 42 text column, its disc centred in the 28 slot", () => {
  // art/map.md "Quests modal": the 28 chip slot from the face's inset, markGap, then the text.
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  // A declaration's logical length, from the ruleset whose whole selector is the one given.
  const length = (css: string, selector: string, property: string) => {
    const rule = new RegExp(`${escape(selector)}\\{([^}]+)\\}`, "u").exec(css)?.[1] ?? "";
    const value = `(?:0 )?${escape("calc(var(--ada-unit) * ")}([\\d.]+)px\\)`;
    return Number(new RegExp(`(?:^|[\\s;])${property}:${value}`, "u").exec(rule)?.[1]);
  };
  const list = ".ada-controls .ada-quest-list .ada-button";
  const gap = length(QUESTS_SCREEN_STYLE, list, "gap");
  const icon = `${list}>.ada-quest-icon`;
  const iconRule = QUESTS_SCREEN_STYLE.match(new RegExp(`${escape(icon)}\\{([^}]+)\\}`, "u"))?.[1];
  const margin = 2;
  expect(iconRule).toContain(`margin:${units(-2)} ${units(margin)}`);
  const questLine = ".ada-controls .ada-quests-screen .ada-quest-list .ada-button[data-quest-id]";
  expect(QUESTS_SCREEN_STYLE).toContain(
    `${questLine}{\n  padding-inline:calc(${units(8)} - ${slice(BUTTON_SLICE.left)})}`,
  );
  expect({
    gap,
    mapped: MAP_SCREEN.quests.inset + margin + QUEST_ICON + margin + gap,
    slot: margin + QUEST_ICON + margin,
    visibleGap: margin + gap,
  }).toEqual({
    gap: MAP_SCREEN.quests.markGap,
    mapped: MAP_SCREEN.quests.textColumn,
    slot: MAP_SCREEN.quests.chip,
    visibleGap: 8,
  });
  expect(MAP_SCREEN.quests.textColumn).toBe(42);
});

it("leaves the Quests footer's placement to the Kit card, the pager in its middle slot", () => {
  // The Kit places the actions: a pair centred, a counted pager centred on the full row with the
  // secondary actions from the left edge and the primary at the right; no Quests rule moves a
  // footer face.
  const uncommented = QUESTS_SCREEN_STYLE.replace(/\/\*[\s\S]*?\*\//gu, "");
  expect(uncommented).not.toMatch(/\.ada-(?:quest|flight-log)-footer/u);
  const { screen } = screenFixture();
  screen.setState([entry, { ...entry, id: "extra" }, { ...entry, id: "last" }], [], 1);
  screen.open();
  const { footer } = producer.card!;
  const [pager, close] = footer.children;
  expect(pager!.className).toContain("ui-pager");
  // The actions leave out the pager, which centres on the full row; the primary Close keeps the
  // right edge.
  expect(producer.actions!()).toEqual([{ button: close!.children[0], role: "primary" }]);
  screen.dispose();
});

it("offers Track job and Stop tracking on a galaxy's chart sale row", () => {
  const charts = chartsQuestEntry((key) => CONTENT.labels[key] ?? "", 1, ["chart"])!;
  let tracked = false;
  const track = vi.fn(() => {
    tracked = true;
    return true;
  });
  const stop = vi.fn(() => {
    tracked = false;
    return true;
  });
  const { root, screen } = screenFixture(true, undefined, {
    canTrack: (id) => !tracked && id === charts.id,
    isTracked: (id) => tracked && id === charts.id,
    stop,
    track,
  });
  screen.setState([entry, charts], [], 1);
  screen.open(charts.id);
  expect(trackButton(root)?.textContent).toBe("Track job");
  clickQuestAction(trackButton(root)!);
  expect(track).toHaveBeenCalledExactlyOnceWith(charts.id);
  screen.setState([entry, { ...charts, line: { ...charts.line, target: "buyer" } }], [], 1);
  expect(trackButton(root)).toBeUndefined();
  expect(stopButton(root)?.textContent).toBe("Stop tracking");
  expect(document.activeElement).toBe(stopButton(root));
  expect(root.querySelectorAll(".ada-tracked-badge")).toHaveLength(1);
  clickQuestAction(stopButton(root)!);
  expect(stop).toHaveBeenCalledExactlyOnceWith(charts.id);
  expect(trackButton(root)?.textContent).toBe("Track job");
  expect(document.activeElement).toBe(trackButton(root));
  expect(root.querySelectorAll(".ada-tracked-badge")).toHaveLength(0);
  expect(screen.isOpen()).toBe(true);
  screen.dispose();
});
