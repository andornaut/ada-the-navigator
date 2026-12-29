import assert from "node:assert/strict";

import type {
  ActionView,
  RootViewOptions,
} from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { TASK_COLORS } from "../../data/taskCategories.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { chartsQuestEntry } from "../../model/chartSales.ts";
import type { MapPlace } from "../../model/map.ts";
import type { QuestEntry } from "../../model/questDetails.ts";
import { fixtureActionRoot } from "../actions/actionRoot.fixture.ts";
import { adaActions } from "../actions/index.ts";
import { units } from "../layout/index.ts";
import { QUEST_OBJECTIVE_SLOT, QUESTS_SCREEN_STYLE } from "../layout/questsScreen.ts";
import { mapScreenLabels } from "../map/index.ts";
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
});

it("picks a lone job's icon for the context, the destination icon otherwise and none without quests", async () => {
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

// The route box's clientWidth in route stacking tests.
let routeWidth = 0;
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
  getBoundingClientRect() {
    return { height: this.tag === "h3" ? 20 : 48, left: 0, top: 0, width: 96 };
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
  // The laid-out width a route reads for its stacking check; 0 while unlaid-out.
  get clientWidth(): number {
    return this.className === "ada-quest-route" ? routeWidth : 0;
  }
  readonly tag: string;
  constructor(tag = "div") {
    super();
    this.tag = tag;
  }
  get ownerDocument() {
    return document;
  }
  get outerHTML(): string {
    return `<${this.tag}>`;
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
  append(...nodes: (QuestNode | string)[]) {
    for (const node of nodes) {
      this.insertBefore(
        typeof node === "string"
          ? Object.assign(new QuestNode("#text"), { textContent: node })
          : node,
        null,
      );
    }
  }
  prepend(...nodes: (QuestNode | string)[]) {
    const before = this.firstElementChild;
    for (const node of nodes) {
      this.insertBefore(
        typeof node === "string"
          ? Object.assign(new QuestNode("#text"), { textContent: node })
          : node,
        before,
      );
    }
  }
  replaceChildren(...nodes: (QuestNode | string)[]) {
    this.text = "";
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
  room: undefined as number | undefined,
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
      bodyRoom: () => producer.room,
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
  producer.room = undefined;
});
function screenFixture(
  orphan = false,
  beforeCreate?: (root: QuestNode) => void,
  tracking?: Parameters<typeof createQuestsScreen>[1]["tracking"],
) {
  vi.stubGlobal("document", {
    addEventListener: vi.fn(),
    body: new QuestNode(),
    createElement: (tag: string) => new QuestNode(tag),
    createElementNS: (_namespace: string, tag: string) => new QuestNode(tag),
    createTextNode: (text: string) => Object.assign(new QuestNode("#text"), { textContent: text }),
    defaultView: {
      HTMLElement: QuestNode,
      Node: QuestNode,
      addEventListener: vi.fn(),
      clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
      getComputedStyle: () => ({ getPropertyValue: () => "" }),
      performance: { now: () => Date.now() },
      removeEventListener: vi.fn(),
      setTimeout: (fn: () => void, delay: number) => setTimeout(fn, delay),
    },
  });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "", rowGap: "8px" }));
  const root = new QuestNode();
  if (!orphan) {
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

// The next Kit button the root builds keeps its element but loses its binding.
function unbindNextButton(root: QuestNode) {
  const actions = adaActions(root as unknown as HTMLElement);
  const button = actions.button.bind(actions);
  vi.spyOn(actions, "button").mockImplementationOnce((options) => {
    const view = button(options);
    view.dispose();
    return view;
  });
}

// The next Kit view the root registers, the close X, keeps its element but loses its binding.
function unbindNextView(root: QuestNode) {
  const actions = adaActions(root as unknown as HTMLElement);
  const bindView = actions.bindView.bind(actions);
  vi.spyOn(actions, "bindView").mockImplementationOnce(
    (first: ActionView | RootViewOptions, second?: ActionView) => {
      (second === undefined
        ? bindView(first as ActionView)
        : bindView(first as RootViewOptions, second))();
      return () => {};
    },
  );
}

it("rejects a missing permanent Quests binding before first attachment", () => {
  const attached = vi.fn();
  expect(() =>
    screenFixture(false, (root) => {
      unbindNextView(root);
      vi.spyOn(root, "append").mockImplementation(attached);
    }),
  ).toThrow("has no action binding");
  expect(attached).not.toHaveBeenCalled();
  expect(producer.disposeCard).toHaveBeenCalledOnce();
});

it("releases the permanent Quests binding if attachment throws after insertion", () => {
  let publishedRoot: QuestNode | undefined;
  let close: HTMLElement | undefined;
  expect(() =>
    screenFixture(false, (root) => {
      publishedRoot = root;
      const append = root.append.bind(root);
      vi.spyOn(root, "append").mockImplementation((...nodes) => {
        append(...nodes);
        const [frame] = nodes;
        assert(frame instanceof QuestNode);
        close = frame.querySelectorAll("button")[0] as unknown as HTMLElement;
        adaActions(root as unknown as HTMLElement).assertBound(close);
        throw Error("attachment failed");
      });
    }),
  ).toThrow("attachment failed");
  expect(publishedRoot?.children).toEqual([]);
  expect(close).toBeDefined();
  expect(() => adaActions(publishedRoot as unknown as HTMLElement).assertBound(close!)).toThrow(
    "has no action binding",
  );
  expect(producer.disposeCard).toHaveBeenCalledOnce();
});

it("rejects a missing dynamic Quests row binding before reveal", () => {
  const { root, screen } = screenFixture();
  screen.setState([entry], [], 1);
  unbindNextButton(root);
  expect(() => screen.open()).toThrow("has no action binding");
  expect(producer.reveal).not.toHaveBeenCalled();
  screen.dispose();
});

it("builds no Quests screen without a live action root", () => {
  expect(() => screenFixture(true)).toThrow("No live action root");
  expect(producer.reveal).not.toHaveBeenCalled();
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
    .find((button) => button.dataset.action === "quest-track" && button.textContent === "Track");
const stopButton = (root: QuestNode) =>
  root
    .querySelectorAll("button")
    .find((button) => button.dataset.action === "quest-track" && button.textContent === "Untrack");
const clickQuestAction = (button: QuestNode) =>
  button.dispatchEvent(new Event("click", { cancelable: true }));
/** Tracking where nothing is tracked, every given quest trackable. */
const untracked = (canTrack: (id: string) => boolean = () => true) => ({
  canTrack,
  isTracked: () => false,
  stop: vi.fn(() => true),
  track: vi.fn(() => true),
});

it.each([228, 300])("fits Quest pages to %i logical pixels and reconciles filtering", (room) => {
  producer.room = room;
  const jobs = Array.from({ length: 4 }, (_, index) => ({
    ...trackableJob,
    id: `job:1:delivery-${index}`,
  }));
  const entries = [...jobs, entry];
  const { root, screen } = screenFixture(false, undefined, untracked());
  const buttons = () => root.querySelectorAll("button");
  const rows = () => buttons().flatMap(({ dataset }) => dataset.questId ?? []);
  const headings = () => root.querySelectorAll("h3").map(({ textContent }) => textContent);
  const action = (name: string) => buttons().find(({ dataset }) => dataset.action === name);
  screen.setState(entries, [], 1);
  screen.open(null, "list", undefined, "pause");
  const title = () => root.querySelectorAll("h2")[0]?.textContent;
  expect(title()).toBe("Quests / Jobs");
  const count = room === 228 ? 3 : 4;
  const ordered = [entry.id, ...jobs.map(({ id }) => id)];
  expect(rows()).toEqual(ordered.slice(0, count));
  expect(headings()).toEqual([CONTENT.labels.questsStoryHeading, CONTENT.labels.questsJobsHeading]);
  clickQuestAction(action("quest-next")!);
  expect(rows()).toEqual(ordered.slice(count));
  expect(headings()).toEqual([CONTENT.labels.questsJobsHeading]);
  clickQuestAction(buttons().find(({ dataset }) => dataset.questId === jobs[3]!.id)!);
  expect(rows()).toEqual([]);
  expect(trackButton(root)).toBeDefined();
  clickQuestAction(action("quest-back")!);
  expect(title()).toBe("Quests / Jobs");
  expect(rows()).toEqual(ordered.slice(count));
  screen.setState(
    entries.filter(({ id }) => id !== jobs[2]!.id && id !== jobs[3]!.id),
    [],
    1,
  );
  expect(rows()).toEqual(ordered.slice(0, 3));
  expect(action("quest-next")).toBeUndefined();
  screen.dispose();
});

it("lists current galaxy active objectives in Pause and retains other quest routes", () => {
  const { root, screen } = screenFixture();
  const job = { ...trackableJob, id: "job:1:survey" };
  const activity: QuestEntry = { ...trackableJob, galaxy: 2, id: "activity:2:miningContract" };
  const otherStory: QuestEntry = { ...entry, galaxy: 2, id: "story:2:1" };
  const lead = { ...trackableJob, id: "lead:1:growers" };
  const charts = chartsQuestEntry((key) => CONTENT.labels[key], {}, 1, ["chart"])!;
  const all = [lead, activity, otherStory, entry, charts, job];
  const rows = () =>
    root.querySelectorAll("button").flatMap(({ dataset }) => dataset.questId ?? []);

  screen.setState(all, [], 1);
  screen.open(null, "list", undefined, "pause");
  expect(rows()).toEqual([entry.id, charts.id, job.id]);
  screen.setState(all, [], 2);
  expect(rows()).toEqual([otherStory.id, activity.id]);
  screen.setState(all, [], 3);
  expect(rows()).toEqual([]);
  expect(root.textContent).toContain(CONTENT.labels.questsEmpty);
  expect(root.querySelectorAll("h3")).toEqual([]);
  screen.setState(all, [], 1);
  expect(rows()).toEqual([entry.id, charts.id, job.id]);

  screen.openContext({ quests: [lead, charts], targetId: "growers" });
  expect(rows()).toEqual([lead.id, charts.id]);
  screen.open();
  expect(rows()).toEqual([otherStory.id, entry.id]);
  clickQuestAction(
    root.querySelectorAll("button").find(({ dataset }) => dataset.action === "quest-next")!,
  );
  expect(rows()).toContain(lead.id);
  screen.dispose();
});

it("stops tracking through the footer and badges only a tracked quest's row and title", () => {
  let tracked = true;
  const stop = vi.fn(() => {
    tracked = false;
    return true;
  });
  const { root, screen } = screenFixture(false, undefined, {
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
  const title = root.querySelector("h2")!;
  const tail = title.querySelector(".ada-tracked-title-end");
  const badge = tail?.querySelector(".ada-tracked-badge");
  expect(tail?.textContent).toBe(trackableJob.line.text.split(" ").at(-1));
  expect(title.textContent).toBe(trackableJob.line.text);
  expect(badge?.getAttribute("role")).toBe("img");
  expect(badge?.getAttribute("aria-label")).toBe("Tracked");
  expect(title.getAttribute("aria-label")).toBe(trackableJob.line.text);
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
  const { onClose, root, screen } = screenFixture(false, undefined, tracking);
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
  expect(stopButton(root)?.textContent).toBe("Untrack");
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

it("keeps a named delivery item inline in the existing description and the reward separate", () => {
  const { root, screen } = screenFixture(false);
  const description = "Take the maps to Rivet.";
  const inlineDescription = {
    icons: [{ end: 13, icon: "cargo", start: 9 }],
    text: description,
  } as const;
  const job: QuestEntry = {
    ...trackableJob,
    id: "job:1:maps",
    jobType: "delivery",
    line: { ...trackableJob.line, description, inlineDescription, reward: "90 Stardust" },
  };
  screen.setState([job], [], 1);
  screen.open();
  const title = root.querySelector("h2")!;
  const row = root.querySelectorAll("button").find(({ dataset }) => dataset.questId === job.id)!;
  expect(title.textContent).toBe("Quests");
  expect(title.querySelectorAll("img")).toHaveLength(0);
  const rowGlyph = row.querySelector("img")?.src;
  clickQuestAction(row);
  expect(title.textContent).toBe(job.line.text);
  expect(title.getAttribute("aria-label")).toBe(job.line.text);
  expect(title.children[0]?.src).toBe(uiIconUrl("map-job-delivery"));
  expect(title.children[0]?.src).toBe(rowGlyph);
  expect(root.querySelector(".ada-quest-content")?.textContent).not.toContain(job.line.text);
  expect(root.querySelector(".ada-quest-objectives")).toBeNull();
  const prose = root.querySelector(".ada-quest-description");
  expect(prose?.tag).toBe("p");
  expect(prose?.querySelector("strong")?.textContent).toBe("Delivery");
  expect(prose?.children[1]?.textContent).toBe(` · ${description}`);
  const item = prose?.querySelector(".ada-dialogue-inline");
  expect(item?.textContent).toBe("maps");
  expect(item?.querySelector("img")?.src).toBe(uiIconUrl("icon-cargo-20"));
  const reward = root.querySelector(".ada-quest-reward")?.querySelector("p");
  expect(reward?.textContent).toBe("90 Stardust");
  expect(reward?.querySelectorAll("img")).toHaveLength(1);
  expect(reward?.querySelector("img")?.src).toBe(uiIconUrl("icon-stardust-20"));
  expect(reward?.querySelector("img")?.getAttribute("aria-hidden")).toBe("true");

  screen.setState([{ ...job, line: { ...job.line, reward: "Story progress" } }], [], 1);
  expect(root.querySelector(".ada-quest-reward")?.querySelector("p")?.textContent).toBe(
    "Story progress",
  );
  expect(root.querySelector(".ada-quest-reward")?.querySelector("img")).toBeNull();
  screen.back();
  expect(title.textContent).toBe("Quests");
  expect(title.getAttribute("aria-label")).toBeNull();
  expect(title.querySelectorAll("img")).toHaveLength(0);
  screen.dispose();
});

it.each([
  "Deliver 100 ore in one shipment.",
  "Deposit 30 ore at the hub after accepting this contract.",
])("keeps the named contract amount unsigned in Quest Details: %s", (description) => {
  const { root, screen } = screenFixture(false);
  const contract: QuestEntry = {
    galaxy: 2,
    id: "activity:2:miningContract",
    line: {
      description,
      kind: "job",
      objectives: [{ checked: false, label: description }],
      target: null,
      text: "Deliver ore to the hub: 5 of 100 aboard",
    },
    locations: [],
  };
  screen.setState([contract], [], 2);
  screen.open(contract.id, "flight");
  const detail = root.querySelector(".ada-quest-description");
  const objective = root.querySelector(".ada-quest-requirement");
  expect(detail?.textContent).toBe(description);
  for (const text of [detail, objective]) {
    expect(text?.querySelectorAll(".ada-dialogue-inline")).toHaveLength(1);
    const phrase = text?.querySelector(".ada-dialogue-inline");
    expect(phrase?.textContent).toBe(description.startsWith("Deliver") ? "100 ore" : "30 ore");
    expect(phrase?.querySelector("img")?.src).toBe(uiIconUrl("icon-ore-20"));
    expect(phrase?.querySelector("img")?.getAttribute("aria-hidden")).toBe("true");
  }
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
  const { onClose, root, screen } = screenFixture(false, undefined, {
    ...untracked(canTrack),
    isTracked: () => tracked,
    track,
  });
  const state = [trackableJob];
  screen.setState(state, [], 1);
  screen.open(trackableJob.id, "flight");
  const initial = trackButton(root)!;
  const resolve = (node: QuestNode) =>
    adaActions(root as unknown as HTMLElement).resolveHold(node)!;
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

it("disables pager ends in place, pages once per tap or hold and keeps focus on the step", () => {
  const { onClose, root, screen } = screenFixture();
  screen.setState([entry, { ...entry, id: "extra" }, { ...entry, id: "last" }], [], 1);
  screen.open();
  const labels = mapScreenLabels(CONTENT.labels);
  const footer = () => root.querySelectorAll(".ada-quest-footer")[0]!;
  const buttons = () => footer().querySelectorAll(".ui-standard-button");
  const button = (label: string) => buttons().find((node) => node.textContent === label)!;
  const hold = (node: QuestNode) => adaActions(root as unknown as HTMLElement).resolveHold(node);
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
  expect(hold(previous)?.available() ?? false).toBe(false);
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
    (node) => node.getAttribute("aria-label") === `Show on map: ${CONTENT.labels.questTo} Workshop`,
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
  expect(restored.getAttribute("aria-label")).toBe(
    `Show on map: ${CONTENT.labels.questTo} Workshop`,
  );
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
    root
      .querySelectorAll("button")
      .find((node) => node.className.split(" ").includes("ada-quest-endpoint"));

  screen.setState([story], [{ ...channel, objective: false }], 4);
  screen.open(story.id, "list");
  expect(endpoint()).toBeUndefined();
  screen.setState([story], [channel], 5);
  expect(endpoint()).toBeUndefined();
  screen.setState([story], [channel], 4);
  expect(endpoint()?.textContent).toContain("Practice Channel");
  // A destination alone follows the arrow.
  expect(root.querySelector(".ada-quest-route")!.children.map(({ tag }) => tag)).toEqual([
    "svg",
    "button",
  ]);
  endpoint()!.dispatchEvent(new Event("click", { cancelable: true }));
  expect(onLocate).toHaveBeenCalledExactlyOnceWith("needlePractice");
  screen.dispose();
});

it("shows the Explore the galaxy description alone, with no route or repeated title row", () => {
  const { root, screen } = screenFixture();
  const description = CONTENT.labels.questExploreDetail;
  const story: QuestEntry = {
    galaxy: 1,
    id: "story:1:0",
    line: { description, kind: "story", target: null, text: "Explore the galaxy" },
    locations: [],
  };
  screen.setState([story], [place("growers")], 1);
  screen.open(story.id, "list");
  const objective = root.querySelector(".ada-quest-objective")!;
  expect(objective.children).toHaveLength(1);
  expect(objective.querySelector(".ada-quest-description")?.textContent).toBe(description);
  expect(root.querySelector(".ada-quest-route")).toBeNull();
  expect(root.querySelector(".ada-quest-objectives")).toBeNull();
  screen.dispose();
});

it("lists no objective row that repeats the title, whatever its icon, and shows an accepted job's reward", () => {
  const { root, screen } = screenFixture();
  const job: QuestEntry = {
    galaxy: 1,
    id: "job:1:delivery",
    line: {
      kind: "job",
      reward: "120 Stardust",
      target: "growers",
      text: "Deliver supplies to Sunflower Growers",
    },
    locations: [{ id: "growers", label: "Sunflower Growers", symbol: "station" }],
  };
  const holodisk: QuestEntry = {
    galaxy: 1,
    id: "story:1:4",
    line: { currentItemKind: "holodisk", kind: "story", target: null, text: "Find the holodisk" },
    locations: [],
  };
  screen.setState([job, holodisk], [place("growers")], 1);
  screen.open(job.id, "list");
  expect(root.querySelector(".ada-quest-objectives")).toBeNull();
  const reward = root.querySelector(".ada-quest-reward")?.querySelector("p");
  expect(reward?.textContent).toBe("120 Stardust");
  expect(reward?.querySelector("img")?.src).toBe(uiIconUrl("icon-stardust-20"));
  screen.back();
  screen.open(holodisk.id, "list");
  expect(root.querySelector(".ada-quest-objectives")).toBeNull();
  screen.dispose();
});

/**
 * The declarations the Quests stylesheet gives an objective row's child with these classes: rules
 * on the classes alone or under `.ada-quest-requirement>`, the more specific and the later winning.
 */
function objectiveChildStyle(className: string): Record<string, string> {
  const classes = new Set(className.split(" "));
  const matched: { declarations: string; specificity: number }[] = [];
  const css = QUESTS_SCREEN_STYLE.replace(/\/\*[\s\S]*?\*\//gu, "");
  for (const [, selectors, declarations] of css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)) {
    for (const selector of selectors!.split(",")) {
      const path = /^\.ada-controls (\.ada-quest-requirement\s*>\s*)?((?:\.[\w-]+)+)$/u.exec(
        selector.trim(),
      );
      const own = path?.[2]?.slice(1).split(".") ?? [];
      if (path && own.every((name) => classes.has(name))) {
        matched.push({ declarations: declarations!, specificity: own.length + (path[1] ? 1 : 0) });
      }
    }
  }
  const style: Record<string, string> = {};
  // A stable sort keeps source order among rules of one specificity.
  for (const { declarations } of matched.sort((a, b) => a.specificity - b.specificity)) {
    for (const declaration of declarations.split(";")) {
      const colon = declaration.indexOf(":");
      if (colon > 0) {
        style[declaration.slice(0, colon).trim()] = declaration.slice(colon + 1).trim();
      }
    }
  }
  return style;
}

it("gives every objective row one icon slot, whichever icon kind it holds or none", () => {
  const { root, screen } = screenFixture();
  const mixed: QuestEntry = {
    ...entry,
    id: "story:1:2",
    line: {
      kind: "story",
      objectives: [
        { checked: false, label: "Search the Growers", location: "growers" },
        { checked: false, itemKind: "ore", label: "Mine ore" },
        { checked: false, itemKind: "holodisk", label: "Find the holodisk" },
        { checked: false, label: "Ask around", location: "unknown" },
      ],
      target: null,
      text: "Help the Growers",
    },
  };
  screen.setState([mixed], [place("growers")], 1);
  screen.open(mixed.id, "list");
  const slots = root.querySelectorAll(".ada-quest-requirement").map((row) => row.children[1]!);
  expect(slots.map(({ className }) => className)).toEqual([
    "ada-quest-icon ada-quest-slot ada-quest-chip",
    "ada-quest-icon ada-quest-slot",
    "ada-quest-icon ada-quest-slot",
    "ada-quest-slot",
  ]);
  expect(slots.map(({ tag }) => tag)).toEqual(["img", "img", "img", "div"]);
  const size = units(QUEST_OBJECTIVE_SLOT.size);
  for (const { className } of slots) {
    const style = objectiveChildStyle(className);
    expect([className, style["box-sizing"], style.width, style.height, style.flex]).toEqual([
      className,
      "border-box",
      size,
      size,
      "none",
    ]);
  }
  // A chip insets its glyph inside the slot; a bare inventory icon fills it unclipped.
  expect(objectiveChildStyle(slots[0]!.className)).toMatchObject({
    "border-radius": "50%",
    padding: units(QUEST_OBJECTIVE_SLOT.chipGlyphInset),
  });
  expect(objectiveChildStyle(slots[1]!.className)).toMatchObject({
    "border-radius": "0",
    padding: "0",
  });
  screen.dispose();
});

it("keeps no icon slot in an objective list without icons", () => {
  const { root, screen } = screenFixture();
  const plain: QuestEntry = {
    ...entry,
    id: "story:1:3",
    line: {
      kind: "story",
      objectives: [
        { checked: false, label: "Ask around", location: "unknown" },
        { checked: false, label: "Listen in", location: "unknown" },
      ],
      target: null,
      text: "Find a lead",
    },
  };
  screen.setState([plain], [], 1);
  screen.open(plain.id, "list");
  const rows = root.querySelectorAll(".ada-quest-requirement");
  expect(rows).toHaveLength(2);
  expect(rows.map((row) => row.children.map(({ tag }) => tag))).toEqual([
    ["span", "span"],
    ["span", "span"],
  ]);
  screen.dispose();
});

it("focuses dismissal when the located endpoint is no longer on the map", () => {
  const { onClose, root, screen } = screenFixture();
  screen.setState([entry], [place("growers"), place("workshop")], 1);
  screen.openContext({ quests: [entry], targetId: "growers" });
  const target = root
    .querySelectorAll("button")
    .find((node) => node.className.split(" ").includes("ada-quest-endpoint"))!;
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
      .find(
        (node) =>
          node.getAttribute("aria-label") === `Show on map: ${CONTENT.labels.questTo} Workshop`,
      )!;
  const original = endpoint();
  const hold = adaActions(root as unknown as HTMLElement).resolveHold(original);
  expect(hold?.available()).toBe(true);
  expect(original.children.map(({ tag }) => tag)).toEqual(["img", "span"]);
  hold!.activate();
  original.dispatchEvent(new Event("click", { cancelable: true }));
  expect(onLocate).toHaveBeenCalledExactlyOnceWith("workshop");

  screen.resume();
  expect(hold?.available() ?? false).toBe(false);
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
    root
      .querySelectorAll("button")
      .filter((node) => node.className.split(" ").includes("ada-quest-endpoint"));
  const click = (node: QuestNode) => node.dispatchEvent(new Event("click", { cancelable: true }));
  const hold = (node: QuestNode) => adaActions(root as unknown as HTMLElement).resolveHold(node);
  screen.open(entry.id, "list");
  const [from, to] = endpoints();
  expect(root.querySelector(".ada-quest-route")!.children.map(({ tag }) => tag)).toEqual([
    "button",
    "svg",
    "button",
  ]);
  // The arrow shows the direction: From and To are in each accessible name, never shown.
  for (const [endpoint, direction] of [
    [from!, CONTENT.labels.questFrom],
    [to!, CONTENT.labels.questTo],
  ] as const) {
    expect(endpoint.getAttribute("aria-label")).toContain(`${direction} `);
    expect(endpoint.textContent).not.toContain(direction);
  }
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
    .find((node) => node.className.split(" ").includes("ada-quest-endpoint"))!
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

it("shows an unavailable endpoint in Disabled label, focus left to the Kit ring", () => {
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
  expect(QUESTS_SCREEN_STYLE).not.toContain(":focus-visible");
});

it("splits the detail 3:2 and sets the Reward heading and value on one row", () => {
  // art/layout.md "Quest detail": the left column takes 3/5 of the two-column width.
  const style = QUESTS_SCREEN_STYLE.replace(/\s+/gu, " ");
  expect(style).toContain("grid-template-columns:minmax(0,3fr) minmax(0,2fr);");
  expect(style).toMatch(/\.ada-quest-reward\{display:flex; flex-wrap:wrap;/u);
  expect(style).not.toContain("small");
});

it("fits the card again whenever the route moves To to or from its own row", () => {
  const { root, screen } = screenFixture();
  let resized: (() => void) | undefined;
  // Each endpoint face is 200 wide and the arrow 18, with BUTTON_GAP (16) each side of the arrow
  // and 8 of box padding each side: one row needs 450, so a 300 route stacks and a 500 one does not.
  Object.assign(document.defaultView!, {
    ResizeObserver: class {
      constructor(callback: () => void) {
        resized = callback;
      }
      disconnect() {}
      observe() {}
    },
    getComputedStyle: (element: QuestNode) => ({
      columnGap: "16px",
      getPropertyValue: () => "",
      paddingLeft: "8px",
      paddingRight: "8px",
      width: element.tag === "svg" ? "18px" : "200px",
    }),
  });
  const route = () => root.querySelector(".ada-quest-route")!;
  // Whether the route was stacked at each card fit.
  const fits: boolean[] = [];
  producer.fit.mockImplementation(() => {
    fits.push(Boolean(root.querySelector(".ada-quest-route")?.hasAttribute("data-stacked")));
  });
  try {
    routeWidth = 300;
    screen.setState([entry], [place("growers"), place("workshop")], 1);
    screen.open(entry.id, "list");
    expect(route().hasAttribute("data-stacked")).toBe(true);
    // The last fit measured the stacked route, so the body has its second row.
    expect(fits.at(-1)).toBe(true);
    fits.length = 0;
    resized!();
    expect(fits).toEqual([]);
    routeWidth = 500;
    resized!();
    expect(route().hasAttribute("data-stacked")).toBe(false);
    expect(fits).toEqual([false]);
  } finally {
    routeWidth = 0;
    producer.fit.mockReset();
    screen.dispose();
  }
});

it("edges the quest detail, its column rule and the route in the card rim at one game pixel", () => {
  const edge = "var(--ada-slice-1) solid #6b6685";
  const style = QUESTS_SCREEN_STYLE.replace(/\s+/gu, " ");
  expect(style.split(`border:${edge}`)).toHaveLength(3);
  expect(style).toMatch(
    /\.ada-quest-content::before\{[^}]*width:var\(--ada-slice-1\);[^}]*#6b6685/u,
  );
  expect(style).not.toMatch(/(?:border|width):1px/u);
});

it("offers Track and Untrack on a galaxy's chart sale row", () => {
  const charts = chartsQuestEntry((key) => CONTENT.labels[key], {}, 1, ["chart"])!;
  let tracked = false;
  const track = vi.fn(() => {
    tracked = true;
    return true;
  });
  const stop = vi.fn(() => {
    tracked = false;
    return true;
  });
  const { root, screen } = screenFixture(false, undefined, {
    canTrack: (id) => !tracked && id === charts.id,
    isTracked: (id) => tracked && id === charts.id,
    stop,
    track,
  });
  screen.setState([entry, charts], [], 1);
  screen.open(charts.id);
  expect(trackButton(root)?.textContent).toBe("Track");
  clickQuestAction(trackButton(root)!);
  expect(track).toHaveBeenCalledExactlyOnceWith(charts.id);
  screen.setState([entry, { ...charts, line: { ...charts.line, target: "buyer" } }], [], 1);
  expect(trackButton(root)).toBeUndefined();
  expect(stopButton(root)?.textContent).toBe("Untrack");
  expect(document.activeElement).toBe(stopButton(root));
  expect(root.querySelectorAll(".ada-tracked-badge")).toHaveLength(1);
  clickQuestAction(stopButton(root)!);
  expect(stop).toHaveBeenCalledExactlyOnceWith(charts.id);
  expect(trackButton(root)?.textContent).toBe("Track");
  expect(document.activeElement).toBe(trackButton(root));
  expect(root.querySelectorAll(".ada-tracked-badge")).toHaveLength(0);
  expect(screen.isOpen()).toBe(true);
  screen.dispose();
});

it("updates marker use across context changes without replacing Track or opening an action", () => {
  let tracked = false;
  const tracking = {
    ...untracked(),
    isTracked: () => tracked,
    track: vi.fn(() => {
      tracked = true;
      return true;
    }),
  };
  const { onClose, root, screen } = screenFixture(false, undefined, tracking);
  const state = [trackableJob];
  let reason: string | null = null;
  let label: string | null = null;
  const run = vi.fn(() => {
    expect(screen.isOpen()).toBe(false);
    expect(onClose).toHaveBeenCalledOnce();
  });
  screen.setState(state, [], 1);
  screen.openContext({
    quests: state,
    targetId: "signal",
    use: { label: () => label, reason: () => reason, run },
  });
  const button = () =>
    root.querySelectorAll("button").find(({ dataset }) => dataset.action === "quest-use");
  const track = trackButton(root)!;
  expect(button()).toBeUndefined();
  expect(run).not.toHaveBeenCalled();

  label = "Scan";
  screen.setState(state, [], 1);
  const scan = button()!;
  expect(scan.textContent).toBe("Scan");
  clickQuestAction(track);
  expect(stopButton(root)).toBe(track);
  expect(button()).toBe(scan);

  label = "Dock";
  clickQuestAction(scan);
  const dock = button()!;
  expect(dock.textContent).toBe("Dock");
  expect(dock).not.toBe(scan);
  expect(stopButton(root)).toBe(track);
  expect(screen.isOpen()).toBe(true);
  expect(run).not.toHaveBeenCalled();

  reason = "Move closer to dock";
  screen.setState(state, [], 1);
  expect(dock.disabled).toBe(true);
  expect(dock.getAttribute("aria-describedby")).toBe("ada-quest-use-reason");
  clickQuestAction(dock);
  expect(screen.isOpen()).toBe(true);
  expect(run).not.toHaveBeenCalled();
  reason = null;
  screen.setState(state, [], 1);
  expect(dock.disabled).toBe(false);

  clickQuestAction(dock);
  clickQuestAction(dock);
  expect(run).toHaveBeenCalledOnce();
  screen.dispose();
});
