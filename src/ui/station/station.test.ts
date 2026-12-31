import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import { clampIndex } from "@andornaut/game-kit/runtime/arrays";
import { bindListDragGuard } from "@andornaut/game-kit/runtime/web/input/dom/listDragGuard";
import { actionRootOf } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import { createButton } from "@andornaut/game-kit/runtime/web/ui/dom/button";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";
import { MODAL_COVERED_ATTRIBUTE } from "@andornaut/game-kit/runtime/web/ui/dom/modalLayer";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

import { authoredDialogue } from "../../data/authoredDialogue.ts";
import { CONTENT } from "../../data/content.ts";
import { ECONOMY } from "../../data/economy.ts";
import { EXCHANGE_COPY } from "../../data/exchangeCopy.ts";
import { huntsShip, JOB_TUNING } from "../../data/jobs.ts";
import { TASK_COLORS } from "../../data/taskCategories.ts";
import { jobArtKind, uiIconUrl } from "../../data/uiIconUrl.ts";
import { chartSalePayoutRange } from "../../model/chartSales.ts";
import { GameModel } from "../../model/game/gameModel.ts";
import { dockedJobRows } from "../../model/game/jobBoard.ts";
import { fill } from "../../model/shop.ts";
import type { StationServices } from "../../model/stations/commerce/index.ts";
import type { ConversationRead, DialogueState, JobOffer } from "../../model/types.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import {
  completeCartwheelHubIntroductionFixture,
  visitCartwheelHubFixture,
} from "../../testing/cartwheel.fixture.ts";
import { supportEntropy } from "../../testing/launch.ts";
import { finishedPanel } from "../../testing/topicConversations.ts";
import {
  ADA_ACTION_HOLD_MS,
  ADA_LEGACY_CLICK_MS,
  adaActions,
  createAdaActionRoot,
} from "../actions/index.ts";
import { currentView, inCurrentView, rootPressGuard } from "../actions/pressScope.ts";
import { HEART_MARK, LEAVE_MARK } from "../buttonMarks.ts";
import { ADA_FACED_TEXT_BUTTON } from "../buttonPresentation.ts";
import { mountDetailContent } from "../detailCardFrame.ts";
import { renderDetailQuantity } from "../detailQuantity.ts";
import { createDialoguePaging, DIALOGUE_PANEL_STYLE } from "../dialoguePanel.ts";
import { miningContractOreText, setDialogueText } from "../dialogueText.ts";
import {
  createItemLevelSubtitle,
  itemDetailProse,
  renderItemDetailHeader,
} from "../itemDetailContent.ts";
import { presentedFooterActions } from "../kitCard.ts";
import { SCROLL } from "../layout/core/contentCard.ts";
import { CONFIRM_ITEM, PROJECT_FRIEND } from "../layout/shopCard.ts";
import { fitStationFooterGap, STATION_FOOTER } from "../layout/stationCard.ts";
import { STATION_STYLE } from "../layout/stationStyle.ts";
import { readViewUnit } from "../layoutDom/viewScaleBridge.ts";
import { createLevelPips } from "../levelPips.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createModalLayer } from "../modalLayer.ts";
import { createCardNote, setProseText } from "../prose.ts";
import { createRepeatableMark } from "../repeatableMark.ts";
import { createTrackedBadge, syncTrackedTitleBadge } from "../trackedBadge.ts";
import { trackingLabel } from "../trackingLabel.ts";
import {
  renderUpgradeableItemDetail,
  upgradeableItemDetail,
  upgradeDetailTitle,
} from "../upgradeableItemDetail.ts";
import { createFriendFace, createProjectFriend } from "./projectFriend.ts";
import * as stationSource from "./station.ts";
import { stationBack, stationJobsRows, stationJobsShown, stationProjectsShown } from "./station.ts";
import { stationJobRowTree, stationJobTypeLabel } from "./stationJobsTree.ts";
import { stationMenuTree } from "./stationMenuTree.ts";
import { stationShopRowTree } from "./stationShopTree.ts";
import { createStationTalk, type StationTalkVisit } from "./stationTalk.ts";

const resolveHold = (root: HTMLElement, target: EventTarget | null) =>
  actionRootOf(root)?.resolveHold(target) ?? null;

describe("station card back steps", () => {
  it("returns from the shop and the job board to the station card and undocks only from it", () => {
    expect(stationBack("shop", false)).toBe("card");
    expect(stationBack("jobs", false)).toBe("card");
    expect(stationBack("card", false)).toBe("undock");
  });

  it("cancels an open confirm back to the card under it", () => {
    expect(stationBack("shop", true)).toBe("shop");
    expect(stationBack("jobs", true)).toBe("jobs");
  });
});

describe("Jobs pane rows", () => {
  const services: StationServices = {
    exchange: true,
    heldTask: true,
    jobs: true,
    projects: true,
    shop: ["gear", "ammo"],
  };
  const offer = (id: string): JobOffer => ({
    id,
    item: "a crate",
    reward: 30,
    rewardIsFinal: true,
    station: "station",
    target: { id: "", x: 0, y: 0 },
    type: "delivery",
  });
  const lead = offer("lead:poi:wreck");
  const held = offer("job:held");
  const slots = [offer("job:1"), offer("job:2"), offer("job:3")];
  /** The docked board as the model projects it, then the rows the pane shows. */
  const pane = (
    board: readonly JobOffer[],
    {
      activity = { held: false, id: "miningContract", reward: 180 },
      heldJob = held,
      inFlight = false,
    }: {
      activity?: { held: boolean; id: string; reward: number } | null;
      heldJob?: JobOffer | null;
      inFlight?: boolean;
    } = {},
  ) =>
    stationJobsRows(
      inFlight ? null : services,
      dockedJobRows(
        {
          activity,
          busy: Boolean(heldJob) || Boolean(activity?.held),
          galaxy: 2,
          held: heldJob ?? undefined,
          jobText: (job) => ({ detail: job.id, title: job.id }),
          label: (key) => key,
        },
        board,
      ).map((row) => ({ ...row, rewardText: String(row.reward) })),
    ).map(({ id, state }) => `${id}:${state}`);

  it("keeps the fourth visible job in place on Accept and reachable off dock", () => {
    const board = [slots[0]!, held, ...slots.slice(1), lead];
    expect(JOB_TUNING.paneRows).toBe(4);
    expect(pane(board, { heldJob: null })).toEqual([
      "miningContract:offer",
      "lead:poi:wreck:offer",
      "job:1:offer",
      "job:held:offer",
    ]);
    expect(pane(board)).toEqual([
      "miningContract:busy",
      "lead:poi:wreck:busy",
      "job:1:busy",
      "job:held:held",
    ]);
    expect(pane(board, { activity: null, inFlight: true })).toEqual(["job:held:held"]);
  });
});

describe("shop style", () => {
  it("leaves focus to the Kit ring and keeps current-state cues inside the shared tile", () => {
    const tile = ".ada-controls .ada-shop-row";
    expect(STATION_STYLE).not.toContain(":focus-visible");
    expect(STATION_STYLE).not.toContain("outline:none");
    // The tile draws its nine-slice with no border, so the Kit ring starts at the art's edge.
    expect(STATION_STYLE).toMatch(
      /\.ada-controls :is\(\.ada-shop-row,\.ada-exchange-row\)\{[^}]*border:0 solid;/u,
    );
    // A held job fills the face inside the slices.
    expect(STATION_STYLE).toContain(`${tile}[data-state=inUse]:not([data-ui-pressed]){`);
    expect(STATION_STYLE).not.toMatch(/[.]ada-shop-row[^{}]*::after/u);
    expect(STATION_STYLE).not.toMatch(/[.]ada-shop-row[^{}]*\{[^}]*outline-offset/u);
    // The current page takes the card face under a cream label and keeps the gold underline.
    const current =
      /\.ada-station-footer \.ada-button\[aria-current=page\]:where\([^{]*\{([^}]*)\}/u.exec(
        STATION_STYLE,
      )![1]!;
    expect(current).toContain("--ada-station-footer-face:#3b3850");
    expect(current).toContain("--ada-station-footer-ink:#ead4aa");
    expect(current).toContain("--ada-station-footer-underline:#bfa06f");
    // A held job keeps the tile frame and lip with the In use face, and draws no outline.
    expect(STATION_STYLE).not.toMatch(/[.]ada-job-row[^{}]*\{[^}]*outline:/u);
  });
});

describe("Talk panel style", () => {
  it("draws Talk's content flush with the body and no task box, quest page or not", () => {
    const talk = /> \.ada-station-talk\{([^}]*)\}/u.exec(STATION_STYLE)![1]!;
    expect(talk).toContain("padding:0;");
    expect(STATION_STYLE).not.toMatch(
      /\.ada-station-talk[^{}]*\[data-quest\][^{}]*\{[^}]*(?:padding|outline|background)/u,
    );
    // The task outline and tint skip Talk's panel; the conversation card keeps them.
    const task = /([^{}]*)\{[^}]*outline:[^}]*var\(--ada-dialogue-accent\)/u.exec(
      DIALOGUE_PANEL_STYLE,
    )![1]!;
    expect(task).toContain(".ada-dialogue-panel:not(.ada-station-talk)[data-quest]");
    expect(task).toContain(".ada-conversation:where([data-quest])");
  });
});

describe("canonical station service presentation", () => {
  it("keeps every existing hub capability and exposes nothing off dock", () => {
    const hub: StationServices = {
      exchange: true,
      heldTask: true,
      jobs: true,
      projects: true,
      shop: ["gear", "ammo"],
    };
    expect(stationJobsShown(hub)).toBe(true);
    expect(stationJobsShown(null)).toBe(false);
    expect(stationProjectsShown(hub)).toBe(true);
    expect(stationProjectsShown({ ...hub, projects: false })).toBe(false);
    expect(stationProjectsShown(null)).toBe(false);
  });
});

const strictCleanup: (() => void)[] = [];
// The Station footer's actions in order: each face's button in the page's Kit footer group.
const footerActions = (footer: {
  children: readonly { children: readonly { dataset: Record<string, string> }[] }[];
}) => footer.children.map((face) => face.children[0]!.dataset.action);

afterEach(() => {
  for (const dispose of strictCleanup.splice(0)) {
    dispose();
  }
  vi.unstubAllGlobals();
});

// WORKAROUND: Node's EventTarget ignores a boolean capture flag on removal, which browsers honour,
// so the fixture's DOM nodes pass it as an option. https://github.com/nodejs/node/issues/65244
function removeListener(
  this: EventTarget,
  type: string,
  listener: EventListenerOrEventListenerObject | null,
  options?: boolean | EventListenerOptions,
): void {
  EventTarget.prototype.removeEventListener.call(
    this,
    type,
    listener,
    typeof options === "boolean" ? { capture: options } : options,
  );
}

function strictStation() {
  class Node extends EventTarget {
    readonly tagName: string;
    // The Kit root's binding audit names a failing control by its markup.
    get outerHTML() {
      return `<${this.tagName.toLowerCase()}>`;
    }
    override removeEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | EventListenerOptions,
    ): void {
      removeListener.call(this, type, listener, options);
    }
    connected: boolean;
    constructor(tag = "div", detached = false) {
      super();
      this.tagName = tag.toUpperCase();
      this.button = tag === "button";
      this.connected = !detached;
    }
    nodeType = 1;
    type = "";
    disabled = false;
    className = "";
    private text = "";
    get textContent(): string {
      return this.text + this.children.map((child) => child.textContent).join("");
    }
    set textContent(value: string) {
      this.replaceChildren();
      this.text = value;
    }
    dataset: Record<string, string> = {};
    clientWidth = 400;
    clientHeight = 300;
    readonly properties = new Map<string, string>();
    readonly style = {
      getPropertyValue: (key: string) => this.properties.get(key) ?? "",
      removeProperty: (key: string) => this.properties.delete(key),
      setProperty: (key: string, value: string) => this.properties.set(key, value),
    };
    readonly classList = {
      add: (...names: string[]) => {
        for (const name of names) {
          this.classList.toggle(name, true);
        }
      },
      contains: (name: string) => this.className.split(" ").includes(name),
      remove: (name: string) => this.classList.toggle(name, false),
      toggle: (name: string, on: boolean) => {
        const names = new Set(this.className.split(" ").filter(Boolean));
        if (on) {
          names.add(name);
        } else {
          names.delete(name);
        }
        this.className = [...names].join(" ");
        return on;
      },
    };
    readonly attributes = new Map<string, string>();
    readonly children: Node[] = [];
    parentElement: Node | null = null;
    hidden = false;
    tabIndex = 0;
    button = false;
    get ownerDocument(): Document {
      return doc as unknown as Document;
    }
    get isConnected(): boolean {
      return this.parentElement?.isConnected ?? this.connected;
    }
    append(...nodes: (Node | string)[]) {
      for (const node of nodes) {
        if (typeof node === "string") {
          const text = new Node("#text", true);
          text.nodeType = 3;
          text.text = node;
          this.insertBefore(text, null);
        } else {
          this.insertBefore(node, null);
        }
      }
    }
    insertBefore(node: Node, before: Node | null) {
      if (node === before) {
        return node;
      }
      node.remove();
      node.parentElement = this;
      this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, node);
      return node;
    }
    onAttribute?: (name: string) => void;
    remove() {
      if (this.parentElement) {
        this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1);
      }
      this.parentElement = null;
    }
    replaceChildren(...nodes: (Node | string)[]) {
      this.text = "";
      for (const child of [...this.children]) {
        child.remove();
      }
      this.append(...nodes);
    }
    get parentNode() {
      return this.parentElement;
    }
    get nextSibling(): Node | null {
      return this.parentElement?.children[this.parentElement.children.indexOf(this) + 1] ?? null;
    }
    get nextElementSibling(): Node | null {
      return this.nextSibling;
    }
    get lastElementChild(): Node | null {
      return this.children.at(-1) ?? null;
    }
    getBoundingClientRect() {
      return {
        bottom: 32,
        height:
          this.className.includes("ada-shop-row") || this.className.includes("page-row") ? 32 : 24,
        left: 0,
        right: 180,
        top: 0,
        width: this.className.includes("ada-shop-name")
          ? 84
          : this.className.includes("ada-price")
            ? 24
            : 180,
        x: 0,
        y: 0,
      };
    }
    getClientRects() {
      return this.isConnected && !this.closest("[hidden], [inert]")
        ? [this.getBoundingClientRect()]
        : [];
    }
    contains(node: unknown): boolean {
      return node === this || this.children.some((child) => child.contains(node));
    }
    readonly DOCUMENT_POSITION_FOLLOWING = 4;
    // Document order under the topmost ancestor: other follows this when it comes later.
    compareDocumentPosition(other: Node): number {
      const topOf = (node: Node): Node => (node.parentElement ? topOf(node.parentElement) : node);
      const top = topOf(this);
      const order: Node[] = [];
      const walk = (node: Node) => {
        order.push(node);
        node.children.forEach(walk);
      };
      walk(top);
      return order.indexOf(other) > order.indexOf(this) ? this.DOCUMENT_POSITION_FOLLOWING : 2;
    }
    hasAttribute(name: string) {
      return name === "hidden" ? this.hidden : this.attributes.has(name);
    }
    getAttribute(name: string) {
      return this.attributes.get(name) ?? null;
    }
    setAttribute(name: string, value: string) {
      this.attributes.set(name, value);
      this.onAttribute?.(name);
    }
    removeAttribute(name: string) {
      this.attributes.delete(name);
    }
    toggleAttribute(name: string, enabled: boolean) {
      if (enabled) {
        this.setAttribute(name, "");
      } else {
        this.removeAttribute(name);
      }
    }
    closest(selector: string): Node | null {
      return (selector.includes("hidden") && this.hidden) ||
        (selector.includes("inert") && this.hasAttribute("inert"))
        ? this
        : (this.parentElement?.closest(selector) ?? null);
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
        const data = /^\[data-([a-z-]+)=["']?([^"'\]]+)["']?\]$/.exec(value);
        if (!data) {
          return false;
        }
        const key = data[1]!.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
        return (this.dataset[key] ?? this.getAttribute(`data-${data[1]}`)) === data[2];
      });
    }
    querySelectorAll(selector: string): Node[] {
      return this.children.flatMap((child) => [
        ...(child.matches(selector) ? [child] : []),
        ...child.querySelectorAll(selector),
      ]);
    }
    querySelector(selector: string): Node | null {
      return this.querySelectorAll(selector)[0] ?? null;
    }
    focus() {
      doc.activeElement = this;
    }
  }
  // The clock and the element under the pointer that the list drag guard reads.
  const pointer = { now: 0, under: null as Node | null };
  const doc = Object.assign(new EventTarget(), {
    activeElement: null as Node | null,
    defaultView: Object.assign(new EventTarget(), {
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
      getComputedStyle: (element: Node) =>
        globalThis.getComputedStyle(element as unknown as Element),
      performance: { now: () => pointer.now },
      setTimeout: (callback: () => void, delay: number) => setTimeout(callback, delay),
    }),
    elementFromPoint: () => pointer.under,
    hidden: false,
    removeEventListener: removeListener,
  });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("HTMLElement", Node);
  const parent = new Node(),
    modal = new Node(),
    confirmModal = new Node();
  // A Station page or confirmation is a Kit card inside its layout frame.
  const part = () => {
    const frame = new Node(),
      card = new Node(),
      close = new Node("button");
    frame.className = "ui-modal-frame";
    card.className = "ui-modal-card";
    close.button = true;
    card.append(close);
    frame.append(card);
    return { card, close, frame };
  };
  const stationCard = part(),
    shopCard = part(),
    jobsCard = part(),
    confirmCard = part();
  modal.append(stationCard.frame, shopCard.frame, jobsCard.frame);
  confirmModal.append(confirmCard.frame);
  parent.append(modal, confirmModal);
  shopCard.frame.hidden = jobsCard.frame.hidden = confirmModal.hidden = true;
  const stationLayer = createModalLayer(modal as unknown as HTMLElement),
    confirmationLayer = createModalLayer(confirmModal as unknown as HTMLElement);
  strictCleanup.push(() => {
    stationLayer.dispose();
    confirmationLayer.dispose();
  });
  const back = vi.fn();
  const actions = createAdaActionRoot({}, parent as unknown as HTMLElement);
  strictCleanup.push(actions.dispose);
  for (const parts of [stationCard, shopCard, jobsCard, confirmCard]) {
    strictCleanup.push(
      actions.bind(
        { activate: back, available: () => true },
        parts.close as unknown as HTMLElement,
      ),
    );
  }
  const context = createContext({
    HTMLElement: Node,
    actions,
    back,
    confirm: null,
    confirmCard,
    confirmModal,
    confirmationDialog: undefined,
    confirmationLayer,
    disposed: false,
    document: doc,
    jobsCard,
    leaveConfirmation: undefined,
    leavePress: undefined,
    modal,
    open: true,
    pressDialog: undefined,
    shopCard,
    stationCard,
    stationLayer,
    view: "card",
    views: { card: stationCard, jobs: jobsCard, shop: shopCard },
  });
  const source = ts.createSourceFile(
    "station.ts",
    readFileSync(new URL("./station.ts", import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  let initializer: ts.Expression | undefined;
  let auditInitializer: ts.Expression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === "audit") {
      auditInitializer = node.initializer;
    }
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === "syncPressView") {
      initializer = node.initializer;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!initializer) {
    throw new Error("Missing Station foreground synchronizer");
  }
  if (!auditInitializer) {
    throw new Error("Missing Station construction audit");
  }
  context.audit = runInContext(
    ts.transpileModule(`(${auditInitializer.getText(source)})`, {
      compilerOptions: { target: ts.ScriptTarget.ES2023 },
    }).outputText,
    context,
  );
  const sync = runInContext(
    ts.transpileModule(`(${initializer.getText(source)})`, {
      compilerOptions: { target: ts.ScriptTarget.ES2023 },
    }).outputText,
    context,
  ) as () => void;
  return {
    Node,
    back,
    confirmCard,
    confirmModal,
    context,
    doc,
    jobsCard,
    modal,
    parent: parent as unknown as HTMLElement,
    pointer,
    shopCard,
    stationCard,
    sync,
  };
}

it("isolates the current Station page, invalidates replaced views and releases the closed station", () => {
  const f = strictStation(),
    guard = rootPressGuard(f.parent),
    before = guard.gate.capture();
  f.sync();
  expect(before()).toBe(false);
  expect(currentView(f.parent)).toBe(f.stationCard.card);
  expect(f.stationCard.card.hasAttribute("aria-modal")).toBe(true);
  expect(f.stationCard.card.contains(f.doc.activeElement)).toBe(true);
  const cardPress = guard.gate.capture();
  f.context.view = "shop";
  f.stationCard.frame.hidden = true;
  f.shopCard.frame.hidden = false;
  f.sync();
  expect(cardPress()).toBe(false);
  expect(currentView(f.parent)).toBe(f.shopCard.card);
  const shopPress = guard.gate.capture();
  f.context.open = false;
  f.modal.hidden = true;
  f.sync();
  expect(shopPress()).toBe(false);
  expect(currentView(f.parent)).toBe(f.parent);
  expect(f.back).not.toHaveBeenCalled();
});

it("uses the actual purchase or drop card as the strict dialog rather than its backdrop", () => {
  const f = strictStation();
  f.context.view = "jobs";
  f.stationCard.frame.hidden = true;
  f.jobsCard.frame.hidden = false;
  f.sync();
  f.jobsCard.close.focus();
  const before = rootPressGuard(f.parent).gate.capture();
  f.context.confirm = { key: "offer" };
  f.confirmModal.hidden = false;
  f.sync();
  expect(before()).toBe(false);
  expect(currentView(f.parent)).toBe(f.confirmCard.card);
  expect(currentView(f.parent)).not.toBe(f.confirmModal);
  expect(f.modal.hasAttribute("inert")).toBe(true);
  const purchasePress = rootPressGuard(f.parent).gate.capture();
  f.context.confirm = null;
  f.confirmModal.hidden = true;
  f.sync();
  f.context.confirm = { drop: "held" };
  f.confirmModal.hidden = false;
  f.sync();
  expect(purchasePress()).toBe(false);
  expect(currentView(f.parent)).toBe(f.confirmCard.card);
  expect(f.confirmCard.card.contains(f.doc.activeElement)).toBe(true);
  f.context.confirm = null;
  f.confirmModal.hidden = true;
  f.sync();
  expect(currentView(f.parent)).toBe(f.jobsCard.card);
  expect(f.doc.activeElement).toBe(f.jobsCard.close);
  expect(f.back).not.toHaveBeenCalled();
});

type StationFixtureNode = InstanceType<ReturnType<typeof strictStation>["Node"]>;

const stationSourceFile = ts.createSourceFile(
  "station.ts",
  readFileSync(new URL("./station.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const stationDeclarations = stationSourceFile.statements
  .filter(
    (node) =>
      ts.isFunctionDeclaration(node) &&
      ["jobGlyph", "well", "prose", "createStationView"].includes(node.name?.text ?? ""),
  )
  .map((node) => node.getText(stationSourceFile).replace(/^export /, ""));
const compiledStation = ts.transpileModule(
  `${stationDeclarations.join("\n")}\ncreateStationView(parent,options)`,
  { compilerOptions: { target: ts.ScriptTarget.ES2023 } },
).outputText;

function constructedStation(
  fault = "",
  detached = false,
  orphan = false,
  permits: () => boolean = () => true,
  projects = false,
  beforeCreate?: (parent: StationFixtureNode) => void,
  shopGroups?: () => stationSource.StationShopGroups | undefined,
  talk?: stationSource.StationOptions["talk"],
  services?: stationSource.StationOptions["services"],
  board?: stationSource.StationOptions["jobs"],
) {
  const f = strictStation();
  const { Node } = f;
  const parent = new Node("div", detached);
  if (!orphan) {
    strictCleanup.push(
      createAdaActionRoot(
        { required: { ready: permits, subscribe: () => () => {} } },
        parent as unknown as HTMLElement,
      ).dispose,
    );
  }
  const state = { corruptConfirmation: false, corruptRow: "" };
  const project = { funded: false };
  const native = new Map<string, ReturnType<typeof parts>>();
  const button = (label: string) => Object.assign(new Node("button", true), { textContent: label });
  function unbound() {
    const node = button("Unregistered");
    node.hidden = true;
    node.disabled = true;
    return node;
  }
  function parts({ close, title: heading }: { close: InstanceType<typeof Node>; title: string }) {
    const closeAction = close.dataset.action;
    if (!closeAction) {
      throw new Error("Station fixture requires a named close action");
    }
    const frame = new Node("div", true),
      card = new Node("section", true),
      body = new Node("div", true),
      footer = new Node("div", true),
      header = new Node("header", true),
      title = new Node("h2", true),
      choices = new Node("div", true),
      controls = new Node("div", true),
      skip = button("Skip");
    frame.className = "ui-modal-frame";
    body.className = "ui-modal-content";
    const replace = body.replaceChildren.bind(body);
    body.replaceChildren = (...nodes) => {
      replace(...nodes);
      if (closeAction === "confirm-cancel-x" && state.corruptConfirmation) {
        body.append(unbound());
      }
    };
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-labelledby", "fixture-title");
    title.textContent = heading;
    header.append(title);
    card.append(header, body, footer, close);
    frame.append(card);
    if (closeAction === "station-back") {
      card.append(choices, controls);
    }
    if (fault === closeAction) {
      card.append(unbound());
    }
    if (closeAction === "confirm-cancel-x" && fault === "confirm-actions") {
      footer.append(unbound());
    }
    const result = {
      body,
      card,
      choices,
      close,
      controls,
      dispose: vi.fn(),
      fit: vi.fn(),
      footer,
      frame,
      header,
      showLine: vi.fn(),
      skip,
      title,
    };
    native.set(closeAction, result);
    return result;
  }
  // A Station page's Kit card: the native parts with a footer group, the start content moved
  // into the header on each fit, and the footer's actions read as the Kit card reads them.
  // Each Kit card's id, width family and fill, as the Station created it.
  const cardOptions: { readonly fill?: boolean; readonly id: string; readonly size: string }[] = [];
  function kitCard(
    _document: unknown,
    close: InstanceType<typeof Node>,
    options: {
      readonly fill?: boolean;
      readonly id: string;
      readonly size: string;
      readonly start?: () => InstanceType<typeof Node> | undefined;
      readonly title: string;
    },
    footerActions: () => readonly { button: InstanceType<typeof Node>; role: string }[],
  ) {
    cardOptions.push({
      ...(options.fill === undefined ? {} : { fill: options.fill }),
      id: options.id,
      size: options.size,
    });
    const page = parts({ close, title: options.title });
    const fit = vi.fn(() => {
      const start = options.start?.();
      if (start && start.parentElement !== page.header) {
        page.header.append(start);
      }
      footerActions();
    });
    return Object.assign(page, {
      bodyRoom: () => undefined,
      fit,
      setSize: vi.fn(),
      setTitle: (text: string) => {
        page.title.textContent = text;
      },
    });
  }
  // The Station card's dialogue panel: its line and Talk's choices, without a close X.
  const panels: {
    choices: InstanceType<typeof Node>;
    controls: InstanceType<typeof Node>;
    paging: { next: InstanceType<typeof Node>; previous: InstanceType<typeof Node> };
    setChoices: ReturnType<typeof vi.fn>;
    showLine: ReturnType<typeof vi.fn>;
  }[] = [];
  function dialoguePanel(options: {
    paging: { next: InstanceType<typeof Node>; previous: InstanceType<typeof Node> };
  }) {
    const card = new Node("section", true),
      choices = new Node("div", true),
      controls = new Node("div", true),
      title = new Node("h2", true);
    card.append(choices, controls);
    controls.append(options.paging.previous, options.paging.next);
    const panel = {
      body: card,
      card,
      choices,
      controls,
      dispose: vi.fn(),
      fit: vi.fn(),
      paging: options.paging,
      setChoices: vi.fn((buttons: InstanceType<typeof Node>[]) =>
        choices.replaceChildren(...buttons),
      ),
      showLine: vi.fn(),
      title,
    };
    panels.push(panel);
    return panel;
  }
  const doc = f.doc as typeof f.doc & { createElement: (tag: string) => InstanceType<typeof Node> };
  Object.assign(doc, {
    createRange: () => ({ getClientRects: () => [], selectNodeContents: () => {} }),
  });
  doc.createElement = (tag) => {
    const node = new Node(tag, true);
    node.onAttribute = (name) => {
      if (
        name === "aria-label" &&
        state.corruptRow &&
        (node.dataset.item === state.corruptRow || node.dataset.job === state.corruptRow)
      ) {
        node.append(unbound());
      }
    };
    return node;
  };
  const win = new EventTarget();
  vi.stubGlobal("window", win);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1", height: "0" }));
  const labels = Object.fromEntries(
    [
      "back",
      "close",
      "confirmBuy",
      "jobAccept",
      "jobActive",
      "jobBoard",
      "jobBoardIntro",
      "jobBusy",
      "jobDrop",
      "jobs",
      "continue",
      "owned",
      "projectFunded",
      "projects",
      "repeatable",
      "questReward",
      "communityProjects",
      "shipPaint",
      "shop",
      "station",
      "stationWelcome",
      "undock",
    ].map((key) => [key, key === "back" ? "Back" : key]),
  ) as unknown as stationSource.StationLabels;
  const rows: stationSource.StationRow[] = Array.from({ length: 8 }, (_, index) => ({
    glyph: { kind: "mask", path: uiIconUrl("weapon-laser") },
    group: "items",
    key: `item-${index}`,
    level: "",
    name: `Item ${index}`,
    price: 10,
    state: "forSale",
  }));
  let jobs: stationSource.StationJob[] = [
    {
      brief: "Keeper brief.",
      detail: "Detail",
      id: "job-1",
      kind: "job",
      reward: 10,
      rewardText: "10 Stardust",
      state: "offer",
      title: "Job",
      type: "delivery",
    },
  ];
  const buy = vi.fn(),
    request = vi.fn((): stationSource.StationRequest => ({
      action: "Buy",
      kind: "confirm" as const,
      price: 10,
      title: "Item",
    })),
    undock = vi.fn(),
    acceptJob = vi.fn((id: string) => {
      jobs = jobs.map((job) => (job.id === id ? { ...job, state: "held" } : job));
      return true;
    });
  let trackedJob: string | undefined;
  const toggleJobTracking = vi.fn((id: string) => {
    trackedJob = trackedJob === id ? undefined : id;
  });
  const dropJob = vi.fn(() => {
    jobs = jobs.filter((job) => job.state !== "held");
  });
  const balance = vi.fn(() => ({ ore: 25, stardust: 100 }));
  const options: stationSource.StationOptions = {
    acceptJob,
    balance,
    busyLine: () => "Busy",
    buy,
    dropJob,
    exchange: {
      exchangeImmediately: () => ({ kind: "refused", reason: "unavailable" }),
      preview: () => ({ kind: "refused", reason: "unavailable" }),
    },
    greeting: () => ({
      count: 3,
      displayName: "Slate",
      index: 0,
      keeper: "slate",
      line: "Greeting",
    }),
    isJobTracked: (id) => id === trackedJob,
    jobs: board ?? (() => jobs),
    labels,
    reducedMotion: () => true,
    request,
    rows: () => [
      {
        ...rows[0]!,
        key: "project:orchard",
        name: "Orchard",
        project: true,
        ...(project.funded ? { price: null } : {}),
        projectDetails: "Restore the orchard.",
        projectFriend: {
          line: project.funded ? "Thanks, Ada!" : "Help us plant it!",
          name: "New friend: orchard ship",
          portrait: "clover",
        },
        state: project.funded ? "owned" : balance().stardust >= 10 ? "forSale" : "unaffordable",
      },
    ],
    services:
      services ??
      (() => ({
        exchange: true,
        heldTask: false,
        jobs: true,
        projects,
        shop: ["gear", "ammo"],
      })),
    shopGroups:
      shopGroups ??
      (() => [
        { category: "gear", label: "Gear", offers: rows.slice(0, 4) },
        { category: "ammo", label: "Ammo", offers: rows.slice(4) },
      ]),
    stationTitle: () => "Actual Station",
    ...(talk && { talk }),
    toggleJobTracking,
    undock,
  };
  beforeCreate?.(parent);
  const context = createContext({
    ...stationSource,
    ADA_ACTION_HOLD_MS,
    ADA_FACED_TEXT_BUTTON,
    ADA_LEGACY_CLICK_MS,
    CONFIRM_ITEM,
    CONTENT,
    EXCHANGE_COPY,
    HEART_MARK,
    HTMLElement: Node,
    LEAVE_MARK,
    PROJECT_FRIEND,
    SCROLL,
    SPRITES: "/art/",
    STATION_FOOTER,
    TASK_COLORS,
    VIEW_SCALE_EVENT: "test-view-scale",
    adaActions,
    authoredDialogue,
    bindListDragGuard,
    clampIndex,
    createButton,
    createCardNote,
    createDialoguePaging,
    createDialoguePanel: dialoguePanel,
    createExchangeView: (
      actionRoot: InstanceType<typeof Node>,
      host: InstanceType<typeof Node>,
    ) => {
      expect(actionRoot).toBe(parent);
      const root = new Node("section", true);
      host.append(root);
      return { back: () => false, dispose: () => root.remove(), render: vi.fn(), root };
    },
    createFooterFace: (button: InstanceType<typeof Node>) => {
      const face = new Node("div", true);
      face.className = "ada-footer-face";
      face.append(button);
      return face;
    },
    createFriendFace,
    createItemLevelSubtitle,
    createKitCard: kitCard,
    createLevelPips,
    createModalLayer,
    createProjectFriend,
    createRepeatableMark,
    createStandardCloseAction,
    createStationItemIcon: (glyph: { readonly key?: string }) => {
      const icon = new Node("span", true);
      icon.setAttribute("data-art-key", glyph.key ?? "");
      return icon;
    },
    createStationTalk,
    createTrackedBadge,
    document: doc,
    fill,
    fitStationFooterGap,
    focusDefault: (node: InstanceType<typeof Node>) => node.focus(),
    focusTarget: (node: InstanceType<typeof Node>) => node.focus(),
    getComputedStyle,
    huntsShip,
    inCurrentView,
    itemDetailProse,
    jobArtKind,
    miningContractOreText,
    mountDetailContent,
    mountLayout,
    options,
    parent,
    presentedFooterActions,
    readFrameTurn: () => 0,
    readViewUnit,
    refuse: vi.fn(),
    renderDetailQuantity,
    renderItemDetailHeader,
    renderUpgradeableItemDetail,
    setButtonRole,
    setDialogueText,
    setFocusRingInset: vi.fn(),
    setFooterAction: (intent: string, row: InstanceType<typeof Node>) => {
      row.dataset.footerAction = intent;
    },
    setProseText,
    setStationItemTitle: (_glyph: unknown, text: string, node: InstanceType<typeof Node>) => {
      node.textContent = text;
    },
    stationJobRowTree,
    stationJobTypeLabel,
    stationMenuTree,
    stationShopRowTree,
    syncTrackedTitleBadge,
    trackingLabel,
    upgradeDetailTitle,
    window: win,
  });
  const station = runInContext(compiledStation, context) as ReturnType<
    typeof stationSource.createStationView
  >;
  strictCleanup.push(station.dispose);
  const activate = (node: InstanceType<typeof Node>) =>
    resolveHold(parent as unknown as HTMLElement, node as unknown as HTMLElement)!.activate();
  const action = (name: string) => parent.querySelector(`[data-action="${name}"]`)!;
  return {
    Node,
    acceptJob,
    action,
    activate,
    balance,
    buy,
    cardOptions,
    context,
    doc,
    dropJob,
    jobs: () => jobs,
    labels,
    native,
    panels,
    parent,
    pointer: f.pointer,
    project,
    request,
    rows,
    state,
    station,
    toggleJobTracking,
    undock,
  };
}

it("frames every Station page as a filling Large card and its decisions as Small cards", () => {
  const f = constructedStation();
  expect(f.cardOptions).toEqual([
    { fill: true, id: "ada-station-card", size: "large" },
    { fill: true, id: "ada-station-shop", size: "large" },
    { fill: true, id: "ada-station-exchange", size: "large" },
    { id: "ada-station-confirm", size: "small" },
    { fill: true, id: "ada-station-jobs", size: "large" },
    { fill: true, id: "ada-station-projects", size: "large" },
  ]);
});

it("names the Trade tab and page Trade", () => {
  const f = constructedStation();
  expect(f.action("open-exchange").textContent).toBe("Trade");
  expect(f.native.get("exchange-back")!.title.textContent).toBe("Trade");
});

it("shows the chart sale grant amount with one visible icon and its spoken label", () => {
  const receipt = "You've been busy! Here's 100 Stardust for your 2 new charts.";
  const amount = "100";
  const f = constructedStation();
  const before = "Come on in. ";
  const after = " Trade when you're ready.";
  const [start, end] = chartSalePayoutRange(receipt)!;
  f.context.options.greeting = () => ({
    chartPayout: [before.length + start, before.length + end],
    count: 3,
    displayName: "Slate",
    index: 0,
    keeper: "slate",
    line: before + receipt + after,
  });
  f.station.setOpen(true);
  const [speaker, content] = f.panels[0]!.showLine.mock.lastCall!;
  expect(speaker).toEqual({ displayName: "Slate", portraitName: "Slate" });
  expect(content.text).toBe(before + receipt + after);

  const words = new f.Node("p", false);
  setDialogueText(words as unknown as HTMLElement, content);
  const [prefix, grant, tail] = words.children;
  expect(prefix?.textContent).toBe(before + receipt.slice(0, start));
  expect(tail?.textContent).toBe(receipt.slice(end) + after);
  expect(words.querySelectorAll("img")).toHaveLength(1);
  expect(grant?.className).toBe("ada-dialogue-inline");
  const [icon, visible, spoken] = grant!.children;
  expect(icon).toHaveProperty("src", uiIconUrl("icon-stardust-20"));
  expect(icon?.getAttribute("aria-hidden")).toBe("true");
  expect(visible?.textContent).toBe(amount);
  expect(visible?.getAttribute("aria-hidden")).toBe("true");
  expect(spoken?.textContent).toBe(`${amount} Stardust`);
  expect(spoken?.className).toBe("ada-dialogue-inline-spoken ui-visually-hidden");
  expect(spoken?.getAttribute("aria-hidden")).toBeNull();
});

it("publishes both hidden Station roots with their permanent actions bound", () => {
  const observed = vi.fn();
  const geometry = vi.fn(() => {
    throw Error("Station construction read connected geometry");
  });
  const f = constructedStation("", false, false, undefined, false, (parent) => {
    vi.stubGlobal("getComputedStyle", geometry);
    const append = parent.append.bind(parent);
    vi.spyOn(parent, "append").mockImplementation((...nodes) => {
      append(...nodes);
      observed(
        nodes.map((root) => {
          if (typeof root === "string") {
            throw Error("Station root must be an element");
          }
          const unbound = root.querySelectorAll("button").flatMap((element) => {
            try {
              adaActions(parent as unknown as HTMLElement).assertBound(
                element as unknown as HTMLElement,
              );
              return [];
            } catch {
              return [element.dataset.action ?? element.dataset.tab ?? element.textContent];
            }
          });
          return { connected: root.isConnected, hidden: root.hidden, unbound };
        }),
      );
    });
  });
  try {
    expect(observed).toHaveBeenCalledExactlyOnceWith([
      { connected: true, hidden: true, unbound: [] },
      { connected: true, hidden: true, unbound: [] },
    ]);
    expect(f.parent.children.map(({ dataset }) => Object.keys(dataset))).toEqual([
      ["station"],
      ["stationConfirm"],
    ]);
    expect(geometry).not.toHaveBeenCalled();
  } finally {
    f.station.dispose();
  }
});

it.each(["station-back", "confirm-actions"])(
  "keeps both Station roots private when the %s preflight fails",
  (fault) => {
    const published = vi.fn();
    expect(() =>
      constructedStation(fault, false, false, undefined, false, (parent) => {
        const append = parent.append.bind(parent);
        vi.spyOn(parent, "append").mockImplementation((...nodes) => {
          published();
          append(...nodes);
        });
      }),
    ).toThrow("no action binding");
    expect(published).not.toHaveBeenCalled();
  },
);

it("refuses to build a Station without a live action root and publishes nothing", () => {
  const published = vi.fn();
  let parent: StationFixtureNode | undefined;
  expect(() =>
    constructedStation("", false, true, undefined, false, (root) => {
      parent = root;
      const append = root.append.bind(root);
      vi.spyOn(root, "append").mockImplementation((...nodes) => {
        append(...nodes);
        published(nodes.length);
      });
    }),
  ).toThrow("No live action root");
  expect(published).not.toHaveBeenCalled();
  expect(parent?.children).toEqual([]);
});

it("registers completed Shop rows and preserves confirmation and retry", () => {
  const f = constructedStation();
  f.station.setOpen(true);
  f.activate(f.action("open-shop"));
  const row = f.parent.querySelector('[data-item="item-0"]')!;
  f.request.mockReturnValue({
    action: f.labels.confirmBuy,
    item: upgradeableItemDetail({ id: "tractor", kind: "equipment" }, 3),
    kind: "confirm",
    price: 10,
    title: "Tractor beam [3]",
  });
  expect(
    resolveHold(f.parent as unknown as HTMLElement, row as unknown as HTMLElement),
  ).not.toBeNull();
  f.activate(row);
  expect(f.request).toHaveBeenCalledExactlyOnceWith("item-0");
  const confirmation = f.native.get("confirm-cancel-x")!;
  expect(confirmation.title.textContent).toBe("Tractor beam [3]");
  expect(confirmation.card.getAttribute("aria-label")).toBe("Tractor beam [3]");
  expect(confirmation.card.hasAttribute("aria-labelledby")).toBe(false);
  expect(confirmation.title.children).toHaveLength(2);
  expect(confirmation.title.querySelector(".ada-level-pips")?.children).toHaveLength(3);
  expect(f.doc.activeElement).toBe(f.action("confirm-buy"));
  const detail = confirmation.body;
  expect(detail.textContent).toContain("Each level pulls pickups from farther away");
  expect(f.action("confirm-cancel").textContent).toContain("Back");
  expect(detail.querySelectorAll(".ada-confirm-left")).toEqual([]);
  expect(detail.querySelector(".ada-confirm-price")?.textContent).toBe("10");
  f.activate(f.action("confirm-cancel"));
  expect(f.buy).not.toHaveBeenCalled();
  const retry = f.parent.querySelector('[data-item="item-0"]')!;
  expect(f.doc.activeElement).toBe(retry);
  f.request.mockReturnValueOnce({
    action: f.labels.confirmBuy,
    item: upgradeableItemDetail({ id: "shield", kind: "equipment" }, 5, {
      shieldHealth: { capacity: 15, rechargeDelay: 15, shield: 8 },
    }),
    kind: "confirm",
    price: 10,
    title: "Shield [5]",
  });
  f.activate(retry);
  const [description, status, quantity, price] = detail.children[0]!.children;
  expect(description?.children[0]?.textContent).toContain("Absorbs damage and recharges");
  expect(description?.children[1]?.textContent).toContain("Recharges after");
  expect(description?.children).toHaveLength(2);
  expect(status?.textContent).toBe("Fully upgraded.");
  expect(quantity?.textContent).toBe("8 / 15 HP");
  expect(price?.textContent).toBe("10");
  expect(detail.querySelectorAll(".ada-confirm-left")).toEqual([]);
  expect(detail.querySelector(".ada-confirm-price")?.textContent).toBe("10");
  f.activate(f.action("confirm-buy"));
  expect(f.buy).toHaveBeenCalledExactlyOnceWith("item-0");
});

// The update offer, pinned on the Kit modal stack over a Shop purchase card: the cards beneath it
// paint no dim, and once it closes the purchase card takes back. A later card draws over the
// Station wherever the Station layer sits.
it("keeps a pinned update offer over a Shop purchase card, then draws a job offer over the Station", () => {
  const f = constructedStation();
  f.station.setOpen(true);
  f.activate(f.action("open-shop"));
  const station = f.parent.children.find((node) => node.dataset.station !== undefined)!;
  const confirm = f.parent.children.find((node) => node.dataset.stationConfirm !== undefined)!;
  const update = new f.Node();
  const updateDialog = new f.Node();
  update.append(updateDialog);
  f.parent.insertBefore(update, station);
  const updateLayer = createModalLayer(update as unknown as HTMLElement);
  const covered = () =>
    f.parent.children.filter((node) => node.hasAttribute(MODAL_COVERED_ATTRIBUTE));
  try {
    f.request.mockReturnValue({
      action: f.labels.confirmBuy,
      item: { description: "", level: 3, levelSubtitle: "Level 3 of 5", name: "Shield" },
      kind: "confirm",
      price: 10,
      title: "Shield",
    });
    f.activate(f.parent.querySelector('[data-item="item-0"]')!);
    expect(confirm.hidden).toBe(false);
    expect(f.parent.children.slice(-2)).toEqual([station, confirm]);
    const leaveUpdate = updateLayer.open({ pinned: true }, updateDialog as unknown as HTMLElement);
    expect(f.parent.children.slice(-3)).toEqual([station, confirm, update]);
    expect(covered()).toEqual([station, confirm]);
    leaveUpdate();
    expect(covered()).toEqual([station]);
    f.activate(f.action("confirm-cancel"));
    expect(confirm.hidden).toBe(true);
    f.parent.append(station);
    f.activate(f.action("open-jobs"));
    f.activate(f.parent.querySelector('[data-job="job-1"]')!);
    expect(confirm.hidden).toBe(false);
    expect(f.parent.children.slice(-2)).toEqual([station, confirm]);
  } finally {
    updateLayer.dispose();
  }
});

// Shop stock with a second buyable row and an ammo row locked until Ada owns its weapon: greyed,
// focusable, and refused when pressed.
function shopWithLockedAmmo(): stationSource.StationShopGroups {
  const row: stationSource.StationRow = {
    glyph: { kind: "mask", path: uiIconUrl("weapon-laser") },
    group: "items",
    key: "item-0",
    level: "",
    name: "Item 0",
    price: 10,
    state: "forSale",
  };
  return [
    {
      category: "gear",
      label: "Gear",
      offers: [row, { ...row, key: "item-1", name: "Item 1" }],
    },
    {
      category: "ammo",
      label: "Ammo",
      offers: [
        {
          ...row,
          group: "ammo",
          key: "ammo-0",
          name: "Ammo",
          price: ECONOMY.ammo.packPrice.rapidMissile,
          requiresWeapon: "rapidMissile",
          state: "unaffordable",
        },
      ],
    },
  ];
}

interface ListEvent {
  readonly button?: number;
  readonly detail?: number;
  readonly distance?: number;
  /** The list whose click listeners run before the target's. */
  readonly list?: StationFixtureNode;
  readonly pointerId?: number | null;
  readonly target?: StationFixtureNode;
}

function stationList(kind: "shop" | "jobs") {
  const f = constructedStation(
    "",
    false,
    false,
    undefined,
    false,
    undefined,
    kind === "shop" ? shopWithLockedAmmo : undefined,
  );
  f.station.setOpen(true);
  f.activate(f.action(kind === "shop" ? "open-shop" : "open-jobs"));
  const card = f.native.get(kind === "shop" ? "shop-back" : "jobs-back")!;
  const list = card.body.querySelector(kind === "shop" ? ".ada-station-panes" : ".ada-job-list")!;
  const item = (key: string) =>
    list.querySelector(kind === "shop" ? `[data-item="${key}"]` : `[data-job="${key}"]`)!;
  const id = kind === "shop" ? "item-0" : "job-1";
  const row = item(id);
  const action = resolveHold(f.parent as unknown as HTMLElement, row as unknown as HTMLElement)!;
  const calls = () =>
    kind === "shop"
      ? f.request.mock.calls
      : f.native.get("confirm-cancel-x")!.frame.closest("[hidden]")
        ? []
        : [[id]];
  // Pointer events reach the document's capture listeners. A click reaches the list's listeners,
  // then the target's unless the list prevented it.
  const dispatch = (type: string, options: ListEvent = {}) => {
    const { button = 0, detail = 1, distance = 0, pointerId = 7, target = row } = options;
    const event = Object.assign(new Event(type, { cancelable: true }), {
      button,
      clientX: 1 + distance,
      clientY: 1,
      detail,
      ...(pointerId === null ? {} : { pointerId }),
    });
    Object.defineProperty(event, "target", { value: target });
    if (type !== "click") {
      f.doc.dispatchEvent(event);
      return event;
    }
    const at = options.list ?? list;
    at.dispatchEvent(event);
    if (target !== at && !event.defaultPrevented) {
      target.dispatchEvent(event);
    }
    return event;
  };
  // A primary press on from that travels distance and releases over to.
  const drag = (
    distance: number,
    { from = row, to = from }: { from?: StationFixtureNode; to?: StationFixtureNode } = {},
  ) => {
    f.pointer.under = to;
    dispatch("pointerdown", { target: from });
    dispatch("pointermove", { distance, target: from });
    dispatch("pointerup", { distance, target: to });
  };
  return { ...f, action, calls, card, dispatch, drag, id, item, list, row };
}

it.each(["shop", "jobs"] as const)(
  "paints a %s row press from the action root's shared press state",
  (kind) => {
    const f = stationList(kind);
    expect(f.row.getAttribute("data-ui-press-feedback")).toBe("owned");
    // The root's press dispatcher begins the row's feedback for each admitted press.
    const end = f.action.beginPressFeedback?.();
    expect(f.row.getAttribute("data-ui-pressed")).toBe("");
    end?.();
    expect(f.row.getAttribute("data-ui-pressed")).toBeNull();
  },
);

it("rejects the click of a drag from a locked Shop row on the row under its release", () => {
  const f = stationList("shop");
  const ammo = f.item("ammo-0");
  f.drag(SCROLL.dragThreshold + 1, { from: ammo, to: f.row });
  expect(f.dispatch("click").defaultPrevented).toBe(true);
  f.drag(SCROLL.dragThreshold + 1, { from: ammo, to: f.row });
  f.pointer.now += ADA_LEGACY_CLICK_MS;
  expect(f.dispatch("click", { pointerId: null }).defaultPrevented).toBe(true);
  expect(f.calls()).toEqual([]);

  // A pointerless click after the legacy window is not the drag's.
  f.drag(SCROLL.dragThreshold + 1, { from: ammo, to: f.row });
  f.pointer.now += ADA_LEGACY_CLICK_MS + 1;
  expect(f.dispatch("click", { pointerId: null }).defaultPrevented).toBe(false);
  expect(f.calls()).toEqual([[f.id]]);
});

it.each([
  ["ammo-0", "Requires Rapid Missile", ECONOMY.ammo.packPrice.rapidMissile],
  ["item-0", "You don't have enough Stardust to buy this.", 10],
  ["item-1", "This item is unavailable.", null],
] as const)("opens Shop details for %s and refuses only at Buy", (id, reason, price) => {
  const f = stationList("shop");
  const row = f.item(id);
  expect(row.disabled).toBe(false);
  f.request.mockReturnValue({
    action: f.labels.confirmBuy,
    item: { description: "", name: "Offer", ...(id === "ammo-0" ? { quantity: "×90" } : {}) },
    kind: "inspect",
    price,
    reason,
    title: "Offer",
  });
  f.activate(row);
  expect(f.request).toHaveBeenCalledExactlyOnceWith(id);
  const details = f.native.get("confirm-cancel-x")!;
  expect(details.frame.closest("[hidden]")).toBeNull();
  expect(details.card.getAttribute("aria-label")).toBe("Offer");
  expect(f.parent.querySelector('[data-action="confirm-cancel"]')?.textContent).toBe(f.labels.back);
  expect(details.title.dataset.state).toBe("unaffordable");
  expect(details.body.querySelector('[role="status"]')?.textContent).toBe(reason);
  expect(details.body.querySelector(".ada-confirm-price")?.textContent).toBe(
    price === null ? undefined : String(price),
  );
  if (id === "ammo-0") {
    expect(row.querySelector(".ada-price")?.textContent).toBe(String(price));
    expect(details.title.textContent).toBe("Offer");
    expect(details.body.children.map((node) => node.textContent)).toEqual([
      "×90",
      String(price),
      reason,
    ]);
    expect(details.body.querySelector(".ada-detail-level")).toBeNull();
    expect(details.body.querySelector(".ada-detail-maxed")).toBeNull();
  }
  const buy = f.parent.querySelector('[data-action="confirm-buy"]')!;
  expect(buy.getAttribute("aria-disabled")).toBe("true");
  expect(f.context.refuse).not.toHaveBeenCalled();
  f.activate(buy);
  expect(f.context.refuse.mock.calls[0]?.[0]).toBe(buy);
  expect(details.frame.closest("[hidden]")).toBeNull();
  expect(f.buy).not.toHaveBeenCalled();
  f.activate(f.parent.querySelector('[data-action="confirm-cancel"]')!);
  expect(f.doc.activeElement).toBe(row);
});

it("rejects the click of a cross-row Shop drag on the rows' common ancestor or the release row", () => {
  const f = stationList("shop");
  const next = f.item("item-1");
  let ancestor = f.row.parentElement!;
  while (!ancestor.contains(next)) {
    ancestor = ancestor.parentElement!;
  }
  f.drag(SCROLL.dragThreshold + 1, { to: next });
  expect(f.dispatch("click", { target: ancestor }).defaultPrevented).toBe(true);
  f.drag(SCROLL.dragThreshold + 1, { to: next });
  expect(f.dispatch("click", { pointerId: null, target: next }).defaultPrevented).toBe(true);
  expect(f.calls()).toEqual([]);
});

it("activates a Shop row tap at the scaled drag bound and rejects a press past it", () => {
  const f = stationList("shop");
  vi.stubGlobal("getComputedStyle", () => ({
    getPropertyValue: (name: string) => (name === "--ui-unit" ? "2" : "1"),
    height: "0",
  }));
  const limit = 2 * SCROLL.dragThreshold;
  f.drag(limit + 1);
  expect(f.dispatch("click", { distance: limit + 1 }).defaultPrevented).toBe(true);
  expect(f.calls()).toEqual([]);
  f.drag(limit);
  expect(f.dispatch("click", { distance: limit }).defaultPrevented).toBe(false);
  expect(f.calls()).toEqual([[f.id]]);
});

it("activates a Jobs row from Enter after a drag", () => {
  const f = stationList("jobs");
  f.drag(SCROLL.dragThreshold + 1);
  expect(f.calls()).toEqual([]);
  f.row.focus();
  const enter = f.dispatch("click", { detail: 0, pointerId: -1 });
  expect({ calls: f.calls(), prevented: enter.defaultPrevented }).toEqual({
    calls: [[f.id]],
    prevented: false,
  });
});

it("routes a Shop row hold after a drag", () => {
  const f = stationList("shop");
  f.drag(SCROLL.dragThreshold + 1);
  // The hold's own press ends the drag's witness, so the list passes its release click to the
  // hold binding that consumes it.
  f.drag(0);
  expect(f.dispatch("click", { target: f.list }).defaultPrevented).toBe(false);
  expect(f.action.available()).toBe(true);
  expect(f.action.rule.holdMs).toBe(ADA_ACTION_HOLD_MS);
  f.action.activate();
  expect(f.calls()).toEqual([[f.id]]);
});

it("guards every Station row list only while the Station is open", () => {
  const f = stationList("jobs");
  const lists = [
    f.native.get("shop-back")!.body.querySelector(".ada-station-panes")!,
    f.list,
    f.native.get("projects-back")!.body.querySelector(".ada-station-projects")!,
    f.panels[0]!.choices,
  ];
  const guarded = (list: StationFixtureNode) => {
    f.drag(SCROLL.dragThreshold + 1, { from: list });
    return f.dispatch("click", { list, target: list }).defaultPrevented;
  };
  for (const list of lists) {
    expect(guarded(list)).toBe(true);
  }

  const removed = vi.spyOn(f.doc, "removeEventListener");
  f.station.setOpen(false);
  expect(removed.mock.calls.filter(([type]) => type === "pointerdown")).toHaveLength(lists.length);
  for (const list of lists) {
    expect(guarded(list)).toBe(false);
  }
  f.station.setOpen(true);
  expect(guarded(f.list)).toBe(true);
  f.station.dispose();
  expect(guarded(f.list)).toBe(false);
});

it("audits prepared off-page Shop rows after inert measurement has been removed", () => {
  const f = constructedStation();
  f.state.corruptRow = "item-7";
  f.native.get("shop-back")!.body.clientHeight = 96;
  f.station.setOpen(true);
  expect(() => f.activate(f.action("open-shop"))).toThrow("no action binding");
  expect(f.parent.querySelectorAll(".ada-shop-measure")).toEqual([]);
  expect(f.parent.querySelector('[data-item="item-7"]')).toBeNull();
  expect(f.native.get("shop-back")!.frame.hidden).toBe(true);
  expect(f.buy).not.toHaveBeenCalled();
});

it("audits completed Jobs reconstruction before replacement-row focus", () => {
  const f = constructedStation();
  f.station.setOpen(true);
  f.activate(f.action("open-jobs"));
  const row = f.parent.querySelector('[data-job="job-1"]')!;
  f.activate(row);
  expect(f.acceptJob).not.toHaveBeenCalled();
  f.state.corruptRow = "job-1";
  expect(() => f.activate(f.action("confirm-buy"))).toThrow("no action binding");
  expect(f.acceptJob).toHaveBeenCalledExactlyOnceWith("job-1");
  expect(f.native.get("jobs-back")!.frame.hidden).toBe(true);
});

it("decorates the mining contract's unsigned amount in its offer", () => {
  const detail = "Deliver 100 ore in one load.";
  const job: stationSource.StationJob = {
    detail,
    id: "miningContract",
    kind: "activity",
    name: "Mining contract",
    reward: 100,
    rewardText: "100 Stardust",
    state: "offer",
    title: "Deliver 100 ore in one load",
    type: "activity",
  };
  const f = constructedStation(
    "",
    false,
    false,
    undefined,
    false,
    undefined,
    undefined,
    undefined,
    undefined,
    () => [job],
  );
  const check = (text: StationFixtureNode | null) => {
    expect(text?.textContent).toBe(detail);
    const phrase = text?.querySelector(".ada-dialogue-inline");
    expect(phrase?.textContent).toBe("100 ore");
    expect(phrase?.querySelectorAll("img")).toHaveLength(1);
    expect(phrase?.querySelector("img")?.getAttribute("aria-hidden")).toBe("true");
  };
  f.station.setOpen(true);
  f.activate(f.action("open-jobs"));
  const row = f.parent.querySelector('[data-job="miningContract"]')!;
  expect(row.getAttribute("aria-label")).toBe(
    `${job.title}, Mining contract · ${f.labels.repeatable}, 100 Stardust`,
  );
  expect(row.querySelector(".ada-shop-name")?.children[0]?.textContent).toBe(job.title);
  const line = row.querySelector(".ada-shop-level")!;
  expect(line.textContent).toBe(`Mining contract · ${f.labels.repeatable}`);
  const [type] = line.querySelector(".ada-job-detail-type")!.children;
  expect([type!.tagName, type!.textContent]).toEqual(["STRONG", "Mining contract"]);
  expect(line.querySelectorAll(".ada-repeatable")).toHaveLength(1);
  f.activate(row);
  expect(f.native.get("confirm-cancel-x")!.card.getAttribute("aria-label")).toBe(job.name);
  check(f.native.get("confirm-cancel-x")!.body.querySelector(".ada-confirm-about"));
});

it("opens unmutated Jobs details then accepts and focuses the same active row", () => {
  const f = constructedStation();
  f.station.setOpen(true);
  f.activate(f.action("open-jobs"));
  const row = f.parent.querySelector('[data-job="job-1"]')!;
  expect(
    row.querySelectorAll(".ada-shop-name")[0]!.children.map((part) => part.textContent),
  ).toEqual(["Job", "Delivery · Detail"]);
  const rowLead = row.querySelector(".ada-shop-level")!.children[0]!;
  expect([rowLead.tagName, rowLead.textContent]).toEqual(["STRONG", "Delivery"]);
  expect(row.getAttribute("aria-label")).toBe("Job, Delivery · Detail, 10 Stardust");
  expect(row.querySelector(".ada-tracked-badge")).toBeNull();
  f.activate(row);
  expect(f.acceptJob).not.toHaveBeenCalled();
  expect(f.native.get("confirm-cancel-x")!.title.textContent).toBe("Job");
  expect(f.action("confirm-cancel").textContent).toBe(f.labels.back);
  expect(f.action("confirm-buy").textContent).toBe(f.labels.jobAccept);
  const detail = f.native.get("confirm-cancel-x")!.body;
  expect(detail.children.slice(0, 2).map((part) => part.textContent)).toEqual([
    "Delivery · Detail",
    "Keeper brief.",
  ]);
  const offerLead = detail.children[0]!.children[0]!;
  expect([offerLead.tagName, offerLead.textContent]).toEqual(["STRONG", "Delivery"]);
  const reward = detail.querySelector(".ada-confirm-stardust")!;
  expect(reward).not.toBeNull();
  expect(
    reward.children.map((child) => [child.textContent, child.getAttribute("aria-hidden")]),
  ).toEqual([
    [`${f.labels.questReward}: +10`, "true"],
    [`${f.labels.questReward}: 10 Stardust`, null],
  ]);
  const rewardPart = reward.querySelector(".ada-dialogue-inline")!;
  expect(rewardPart.textContent).toBe("+10");
  expect(rewardPart.querySelectorAll("img")).toHaveLength(1);
  expect(rewardPart.querySelector("img")?.getAttribute("aria-hidden")).toBe("true");
  expect(detail.querySelectorAll(".ada-confirm-left")).toEqual([]);
  const close = f.action("confirm-cancel-x");
  expect(close.classList.contains("ui-standard-button")).toBe(true);
  close.dispatchEvent(new Event("click"));
  expect(f.doc.activeElement).toBe(row);
  f.activate(row);
  f.activate(f.action("confirm-buy"));
  expect(f.acceptJob).toHaveBeenCalledExactlyOnceWith("job-1");
  const held = f.parent.querySelector('[data-state="inUse"]')!;
  expect(held).toBe(f.doc.activeElement);
  expect(held.querySelector(".ada-tracked-badge")).toBeNull();

  const card = f.native.get("confirm-cancel-x")!;
  const offerAction = f.action("confirm-buy");
  f.activate(held);
  const headerIcon = card.title.children[0]!;
  expect(headerIcon.getAttribute("aria-hidden")).toBe("true");
  expect(headerIcon.querySelector('[data-art-key="icon-job-delivery"]')).not.toBeNull();
  expect(card.title.textContent).toBe("Job");
  expect(card.title.querySelector(".ada-tracked-badge")).toBeNull();
  expect(card.card.getAttribute("aria-label")).toBe("Job");
  expect(card.body.children.map((part) => part.textContent)).toEqual([
    "Delivery · Detail",
    "Keeper brief.",
  ]);
  expect(card.body.querySelector(".ada-confirm-stardust")).toBeNull();
  expect(card.body.querySelector(".ada-confirm-price")).toBeNull();
  expect(card.body.querySelectorAll(".ada-well")).toHaveLength(0);
  expect(card.body.contains(offerAction)).toBe(false);
  const drop = f.action("drop-confirm");
  const track = f.action("drop-track-contract");
  expect(card.footer.querySelectorAll("button")).toEqual([f.action("drop-cancel"), track, drop]);
  expect(f.action("drop-cancel").textContent).toBe(f.labels.back);
  expect(f.doc.activeElement).toBe(f.action("drop-cancel"));
  track.focus();
  expect(track.textContent).toBe("Track");
  f.activate(track);
  expect(track.textContent).toBe("Untrack");
  const titleBadge = card.title.querySelector(".ada-tracked-badge")!;
  expect(titleBadge.parentElement?.className).toBe("ada-tracked-title-end");
  expect(titleBadge.className).toBe("ada-tracked-badge");
  expect(titleBadge.getAttribute("aria-label")).toBe("Tracked");
  expect(card.card.getAttribute("aria-label")).toBe("Job");
  const tracked = f.parent.querySelector('[data-state="inUse"]')!;
  const trailing = tracked.querySelector(".ada-shop-slot")!;
  expect(trailing.children[0]!.className).toBe("ada-tracked-badge");
  expect(trailing.children[0]!.getAttribute("aria-hidden")).toBe("true");
  expect(trailing.children[1]!.className).toBe("ada-owned");
  expect(trailing.children[1]!.textContent).toBe(f.labels.jobActive);
  expect(tracked.getAttribute("aria-label")).toBe(
    `Job, Delivery · Detail, ${f.labels.jobActive}, Tracked`,
  );
  expect(f.doc.activeElement).toBe(track);
  f.activate(track);
  expect(track.textContent).toBe("Track");
  expect(card.title.querySelector(".ada-tracked-badge")).toBeNull();
  expect(f.doc.activeElement).toBe(track);
  const untracked = f.parent.querySelector('[data-state="inUse"]')!;
  expect(untracked.querySelector(".ada-tracked-badge")).toBeNull();
  expect(untracked.getAttribute("aria-label")).toBe(
    `Job, Delivery · Detail, ${f.labels.jobActive}`,
  );
  expect(f.toggleJobTracking.mock.calls).toEqual([["job-1"], ["job-1"]]);
  expect(f.parent.children.find((node) => node.dataset.stationConfirm !== undefined)!.hidden).toBe(
    false,
  );
  close.dispatchEvent(new Event("click"));
  expect(f.doc.activeElement).toBe(untracked);
  drop.dispatchEvent(new Event("click"));
  expect(f.dropJob).not.toHaveBeenCalled();
  f.activate(untracked);
  expect(f.action("drop-confirm")).toBe(drop);
  drop.dispatchEvent(new Event("click"));
  expect(f.dropJob).toHaveBeenCalledOnce();
  expect(f.jobs()).toEqual([]);
  expect(f.acceptJob).toHaveBeenCalledOnce();
});

it("shows a payout's notice on the shown page only while there is one", () => {
  const f = constructedStation();
  const chips = () => f.parent.querySelectorAll(".ada-station-notice");
  f.station.setOpen(true);
  f.station.showNotice(null);
  expect(chips()).toHaveLength(0);
  f.station.showNotice({ opacity: 1, text: "Charts sold: +45 Stardust" });
  expect(f.native.get("station-back")!.card.querySelector(".ada-station-notice")!.textContent).toBe(
    "Charts sold: +45 Stardust",
  );
  // It follows Ada to another page and fades there.
  f.activate(f.action("open-jobs"));
  f.station.showNotice({ opacity: 0.5, text: "Charts sold: +45 Stardust" });
  expect(chips()).toHaveLength(1);
  const chip = f.native.get("jobs-back")!.card.querySelector(".ada-station-notice")!;
  expect(chip.style).toMatchObject({ opacity: "0.5" });
  f.station.showNotice(null);
  expect(chips()).toHaveLength(0);
});

it("shows a remote warning in the notice slot and keeps the dropped row non-accepting", () => {
  const active: stationSource.StationJob = {
    detail: "Collect the parcel.",
    dropWarning: "If you drop this job, you can only accept it again at Iris Haven Station.",
    id: "remote-job",
    kind: "job",
    reward: 10,
    rewardText: "10 Stardust",
    state: "held",
    stationNotice: "Accepted at Iris Haven Station",
    title: "Deliver a parcel to Iris Haven Station",
    type: "delivery",
  };
  const didDrop = (): boolean => f.dropJob.mock.calls.length > 0;
  const f = constructedStation(
    "",
    false,
    false,
    undefined,
    false,
    undefined,
    undefined,
    undefined,
    undefined,
    () =>
      didDrop()
        ? [
            {
              ...active,
              state: "dropped",
              stationNotice: "Dropped · Available at Iris Haven Station",
            },
          ]
        : [active],
  );
  f.station.setOpen(true);
  f.activate(f.action("open-jobs"));
  const row = () => f.parent.querySelector('[data-job="remote-job"]')!;
  expect(row().getAttribute("aria-label")).toContain(active.stationNotice);
  expect(row().querySelector(".ada-shop-level")?.textContent).toBe(active.stationNotice);
  f.activate(row());
  const card = f.native.get("confirm-cancel-x")!;
  const warning = card.body.querySelector(".ada-confirm-warning")!;
  expect(warning.textContent).toBe(active.dropWarning);
  expect(warning.getAttribute("role")).toBe("status");
  expect(card.title.textContent).toBe(active.title);
  expect(card.card.getAttribute("aria-label")).toBe(active.title);
  expect(card.body.children.map((part) => part.textContent)).not.toContain(active.title);
  expect(f.action("drop-cancel").textContent).toBe(f.labels.back);
  f.activate(f.action("drop-track-contract"));
  expect(card.title.textContent).toBe(active.title);
  expect(card.title.querySelector(".ada-tracked-title-end")?.textContent).toBe("Station");
  expect(card.title.querySelector(".ada-tracked-badge")).not.toBeNull();
  expect(card.body.querySelector(".ada-confirm-reason")).toBeNull();
  const drop = f.action("drop-confirm");
  expect(card.footer.querySelectorAll("button")).toEqual([
    f.action("drop-cancel"),
    f.action("drop-track-contract"),
    drop,
  ]);
  expect(drop.disabled).toBe(false);
  f.activate(drop);
  expect(f.dropJob).toHaveBeenCalledOnce();
  expect(row().getAttribute("aria-label")).toContain("Dropped · Available at Iris Haven Station");
  expect(row().disabled).toBe(true);
  expect(row().querySelector(".ada-price")).toBeNull();
  row().dispatchEvent(new Event("click"));
  expect(f.acceptJob).not.toHaveBeenCalled();
});

it("shows the held Activity name with Back and Drop", () => {
  const f = constructedStation(
    "",
    false,
    false,
    undefined,
    false,
    undefined,
    undefined,
    undefined,
    undefined,
    () => [
      {
        detail: "Deliver ore.",
        id: "miningContract",
        kind: "activity",
        reward: 10,
        rewardText: "10 Stardust",
        state: "held",
        title: "Mining Contract",
        type: "activity",
      },
    ],
  );
  f.station.setOpen(true);
  f.activate(f.action("open-jobs"));
  f.activate(f.parent.querySelector('[data-job="miningContract"]')!);
  const card = f.native.get("confirm-cancel-x")!;
  expect(card.title.textContent).toBe("Mining Contract");
  expect(card.card.getAttribute("aria-label")).toBe("Mining Contract");
  expect(card.body.children.map((part) => part.textContent)).not.toContain("Mining Contract");
  expect(f.action("drop-cancel").textContent).toBe(f.labels.back);
  expect(card.footer.querySelectorAll("button")).toEqual([
    f.action("drop-cancel"),
    f.action("drop-confirm"),
  ]);
});

it("audits rebuilt purchase confirmation before strict-dialog focus", () => {
  const f = constructedStation();
  f.station.setOpen(true);
  f.activate(f.action("open-shop"));
  f.state.corruptConfirmation = true;
  expect(() => f.activate(f.parent.querySelector('[data-item="item-0"]')!)).toThrow(
    "no action binding",
  );
  expect(f.buy).not.toHaveBeenCalled();
  expect(f.parent.children.find((node) => node.dataset.stationConfirm !== undefined)!.hidden).toBe(
    true,
  );
});

function stationWithTalk(
  readTalk: () => StationTalkVisit | null,
  services?: stationSource.StationOptions["services"],
) {
  const f = constructedStation(
    "",
    false,
    false,
    undefined,
    false,
    undefined,
    undefined,
    readTalk,
    services,
  );
  const panel = f.panels[0]!;
  const press = (button: StationFixtureNode) => button.dispatchEvent(new Event("click"));
  const button = (label: string) =>
    [...panel.controls.children, ...panel.choices.children].find(
      (control) =>
        !control.hidden && control.querySelector(".ui-control-label")?.textContent === label,
    )!;
  return { ...f, button, panel, press };
}

it("opens eligible Talk on the left and preserves the Wick page, history and read topic across all services", () => {
  const arrival: DialogueState = {
    choices: [{ id: "continue", label: "Continue" }],
    context: "andromeda:arrival",
    presentation: { category: "story" },
    text: "Wick",
    title: "Wick",
  };
  const progress: { conversations?: Record<string, ConversationRead>; stage: number } = {
    stage: 0,
  };
  const context = { galaxy: 5, progress };
  let live = arrival;
  const choose = vi.fn(() => {
    live = finishedPanel(context, arrival);
  });
  const readTopics = vi.fn((key: string, topics: readonly string[]) => {
    progress.conversations = { [key]: { topics } };
  });
  const f = stationWithTalk(() => ({
    choose,
    context,
    nextStep: "Go to the beacon",
    panel: live,
    readTopics,
    stationId: "station:0,0",
  }));
  f.station.setOpen(true);
  const talk = f.action("open-talk");
  const footer = (f.native.get("station-back")! as unknown as { footer: StationFixtureNode })
    .footer;
  expect(footerActions(footer)).toEqual([
    "open-talk",
    "open-shop",
    "open-jobs",
    "open-projects",
    "open-exchange",
    "undock",
  ]);
  expect(talk.getAttribute("aria-current")).toBe("page");
  expect(f.doc.activeElement).toBe(talk);
  expect(f.panel.showLine).toHaveBeenLastCalledWith(
    "Wick",
    "A traveler! Be careful. One of our guide beacons has gone dark.",
    "story",
  );
  // The greeting's page offers its topic list in place of Next.
  const next = f.panel.paging.next;
  expect([f.panel.paging.previous.hidden, next.hidden]).toEqual([true, true]);
  expect(f.button("What do beacons do?").getAttribute("data-ui-button-role")).toBe("secondary");
  f.press(f.button("What do beacons do?"));
  expect(f.panel.showLine).toHaveBeenLastCalledWith(
    "Wick",
    "They guide ships between the settlements.",
    undefined,
  );
  // The same Previous and Next show on the topic's page.
  expect(f.button("Previous")).toBe(f.panel.paging.previous);
  expect(f.button("Done")).toBe(next);
  expect(next.getAttribute("data-ui-button-role")).toBe("primary");
  expect([f.panel.paging.previous.hidden, next.hidden]).toEqual([false, false]);
  expect(f.button("Previous").getAttribute("data-ui-button-role")).toBe("secondary");
  expect(f.doc.activeElement).toBe(next);
  f.press(next);
  const completed = f.button("What do beacons do?");
  expect(completed.getAttribute("aria-label")).toBe("What do beacons do?, Topic completed");

  for (const service of ["open-shop", "open-jobs", "open-exchange"]) {
    f.press(f.action(service));
    expect(talk.getAttribute("aria-current")).toBe("false");
    expect(f.action(service).getAttribute("aria-current")).toBe("page");
    f.press(completed);
    f.press(talk);
    expect(f.button("What do beacons do?")).toBe(completed);
    expect(f.button("Previous")).toBeUndefined();
    expect(completed.getAttribute("aria-label")).toBe("What do beacons do?, Topic completed");
    expect(f.doc.activeElement).toBe(talk);
    expect(choose).not.toHaveBeenCalled();
  }

  f.press(f.button("Are the ships all right?"));
  expect(f.panel.showLine).toHaveBeenLastCalledWith(
    "Wick",
    "They keep getting lost. It must be Archie's drones. Everyone's scared to fly.",
    "story",
  );
  expect(next.classList.contains("ada-story-route")).toBe(true);
  f.press(f.button("Next"));
  expect(choose).not.toHaveBeenCalled();
  // The end screen commits the outcome as it shows, and Done returns to the topic list.
  f.press(f.button("Next"));
  expect(choose).toHaveBeenCalledExactlyOnceWith(arrival, "continue");
  expect(f.panel.showLine).toHaveBeenLastCalledWith(
    "Ada",
    "I'll go take a look at that beacon.",
    "story",
  );
  expect(readTopics).toHaveBeenLastCalledWith("andromeda:arrival", ["beacon-purpose"]);
  f.press(f.button("Done"));
  const labels = () => [...f.panel.choices.children].map((row) => row.getAttribute("aria-label"));
  const read = [
    "What do beacons do?, Topic completed",
    "Are the ships all right?, Topic completed",
  ];
  expect(labels()).toEqual(read);
  expect(f.button("Are the ships all right?").classList.contains("ada-story-route")).toBe(false);
  f.press(f.button("Are the ships all right?"));
  f.press(f.button("Next"));
  f.press(f.button("Next"));
  f.press(f.button("Done"));
  expect(choose).toHaveBeenCalledOnce();

  // The finished list's own button closes the conversation onto the keeper's welcome.
  const leave = f.button("Go to the beacon");
  expect(leave).toBe(next);
  expect(["ada-leave", "ada-story-route"].map((name) => leave.classList.contains(name))).toEqual([
    true,
    true,
  ]);
  f.press(leave);
  expect(f.undock).not.toHaveBeenCalled();
  expect(f.panel.choices.children).toHaveLength(0);
  expect(talk.getAttribute("aria-current")).toBe("false");
  expect(f.panel.showLine).toHaveBeenLastCalledWith(
    { displayName: "Slate", portraitName: "Slate" },
    "Greeting",
  );

  // The next docking opens on the keeper and leaves the finished conversation behind Talk.
  f.press(f.action("undock"));
  expect(f.undock).toHaveBeenCalledOnce();
  f.station.setOpen(false);
  f.station.setOpen(true);
  expect(f.panel.showLine).toHaveBeenLastCalledWith(
    { displayName: "Slate", portraitName: "Slate" },
    "Greeting",
  );
  expect(f.doc.activeElement).toBe(f.action("open-shop"));
  expect(talk.getAttribute("aria-current")).toBe("false");
  f.press(talk);
  expect(talk.getAttribute("aria-current")).toBe("page");
  expect(labels()).toEqual(read);
  expect(f.button("Previous")).toBeUndefined();
});

describe("giving ore at the hub", () => {
  /** The card over a real visit to the hub with 45 ore aboard. */
  function hubCard() {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.unlocked = [1, 2];
    model.startGalaxy(2);
    visitCartwheelHubFixture(CONTENT, model);
    completeCartwheelHubIntroductionFixture(model);
    const flight = model.state.flight!;
    flight.cargo = 45;
    model.interact();
    const f = stationWithTalk(() => {
      const visit = model.stationTalk;
      return (
        visit && {
          ...visit,
          choose: (panel, id) => {
            model.chooseStationTalk(panel, id);
            f.station.refreshTalk();
          },
          close: () => model.closeStationTalk(),
          context: 2,
          readTopics: vi.fn(),
        }
      );
    });
    f.station.setOpen(true);
    return { ...f, flight, model };
  }
  const give = "Give 45 ore";
  type Card = ReturnType<typeof hubCard>;

  it("opens on Quartz's list and gives only by its button, then shows the answer", () => {
    const f = hubCard();
    expect(f.action("open-talk").getAttribute("aria-current")).toBe("page");
    expect([...f.panel.choices.children].map((row) => row.textContent)).toEqual([
      "Why keep some ore?",
      "When does recharge start?",
      give,
    ]);
    expect(f.button(give).classList.contains("ada-story-route")).toBe(true);
    expect(f.button(give).getAttribute("aria-label")).toBe(`${give}, Advances the quest`);
    // A repeated press of the key that opened or closed a page lands on Done, never on the gift.
    expect(f.doc.activeElement).not.toBe(f.button(give));
    f.press(f.button(give));
    expect([f.flight.cargo, f.model.state.progress[2].deposited]).toEqual([0, 45]);
    expect(f.panel.showLine).toHaveBeenLastCalledWith(
      "Quartz",
      "Thanks, Ada! That's 45 of 100.",
      "story",
    );
    expect(f.button(give)).toBeUndefined();
    expect(f.button("Previous")).toBeUndefined();
    f.press(f.button("Done"));
    expect(f.action("open-talk").getAttribute("aria-current")).toBe("false");
  });

  it.each<[string, (card: Card) => void]>([
    [
      "Previous and a topic's Done",
      (f) => {
        f.press(f.button("Why keep some ore?"));
        f.press(f.button("Previous"));
        f.press(f.button("When does recharge start?"));
        f.press(f.button("Done"));
        expect(f.doc.activeElement).not.toBe(f.button(give));
      },
    ],
    [
      "Done",
      (f) => {
        f.press(f.button("Done"));
        expect(f.button(give)).toBeUndefined();
        f.press(f.action("open-talk"));
      },
    ],
    [
      "changing tabs",
      (f) => {
        for (const tab of ["open-shop", "open-jobs", "open-exchange"]) {
          f.press(f.action(tab));
          f.press(f.action("open-talk"));
        }
      },
    ],
    [
      "Undock, Back and Close",
      (f) => {
        f.press(f.action("undock"));
        f.model.undock();
        f.station.setOpen(false);
        expect(f.flight.cargo).toBe(45);
        f.model.interact();
        f.station.setOpen(true);
      },
    ],
  ])("keeps the ore and the button through %s", (_, leave) => {
    const f = hubCard();
    leave(f);
    expect([f.flight.cargo, f.model.state.progress[2].deposited]).toEqual([45, 0]);
    expect(f.button(give)).toBeDefined();
  });
});

it("keeps the keeper name on the Talk pane and removes Talk eligibility when the caller withdraws it", () => {
  let eligible = true;
  const f = stationWithTalk(() =>
    eligible
      ? {
          choose: vi.fn(),
          context: 5,
          panel: null,
          readTopics: vi.fn(),
          stationId: "station:0,0",
        }
      : null,
  );
  f.station.setOpen(true);
  const talk = f.action("open-talk");
  expect(talk.hidden).toBe(false);
  expect(f.panel.showLine).toHaveBeenLastCalledWith(
    { displayName: "Slate", portraitName: "Slate" },
    "Greeting",
  );
  eligible = false;
  f.station.refreshTalk();
  expect(talk.hidden).toBe(true);
  f.press(f.action("open-shop"));
  expect(f.action("open-shop").getAttribute("aria-current")).toBe("page");
});

it("requires actual docked services before reading a Talk offer", () => {
  const readTalk = vi.fn(() => ({
    choose: vi.fn(),
    context: 5,
    panel: null,
    readTopics: vi.fn(),
    stationId: "station:0,0",
  }));
  const f = stationWithTalk(readTalk, () => null);
  f.station.setOpen(true);
  expect(f.action("open-talk").hidden).toBe(true);
  expect(readTalk).not.toHaveBeenCalled();
  f.press(f.action("open-talk"));
  expect(readTalk).not.toHaveBeenCalled();
});

it("keeps the standard Station Close scoped to the welcome card", () => {
  const f = constructedStation();
  const close = f.action("station-back");
  const click = () => close.dispatchEvent(new Event("click"));
  expect(close.classList.contains("ui-standard-button")).toBe(true);
  expect(close.getAttribute("aria-label")).toBe(f.labels.close);

  f.station.setOpen(true);
  const held = resolveHold(f.parent as unknown as HTMLElement, close as unknown as EventTarget)!;
  expect(held.available()).toBe(true);
  close.disabled = true;
  expect(held.available()).toBe(false);
  held.activate();
  click();
  close.disabled = false;
  f.activate(f.action("open-shop"));
  expect(held.available()).toBe(false);
  held.activate();
  click();
  expect(f.undock).not.toHaveBeenCalled();

  f.station.layers.inner.back();
  expect(f.doc.activeElement).toBe(f.action("open-shop"));
  click();
  expect(f.undock).toHaveBeenCalledOnce();

  f.station.dispose();
  held.activate();
  click();
  expect(f.undock).toHaveBeenCalledOnce();
});

it.each([
  ["open-shop", "shop-back"],
  ["open-jobs", "jobs-back"],
  ["open-projects", "projects-back"],
  ["open-exchange", "exchange-back"],
])("restores %s when its Kit Close runs %s", (opener, id) => {
  const f = constructedStation("", false, false, undefined, true);
  f.station.setOpen(true);
  f.activate(f.action(opener));
  const close = f.action(id);
  expect(close.classList.contains("ui-standard-button")).toBe(true);
  close.dispatchEvent(new Event("click"));
  expect(f.doc.activeElement).toBe(f.action(opener));
  expect(f.undock).not.toHaveBeenCalled();
});

it("uses one standard native click for footer and confirmation actions", () => {
  const f = constructedStation();
  const click = (node: StationFixtureNode) => node.dispatchEvent(new Event("click"));
  const shop = f.action("open-shop");
  click(shop);
  expect(f.station.isOpen()).toBe(false);
  f.station.setOpen(true);
  for (const action of ["open-shop", "open-jobs", "open-exchange", "undock"]) {
    expect(f.action(action).classList.contains("ui-standard-button")).toBe(true);
  }
  click(shop);
  expect(f.native.get("shop-back")!.frame.hidden).toBe(false);
  const row = f.parent.querySelector('[data-item="item-0"]')!;
  f.activate(row);
  const cancel = f.action("confirm-cancel");
  const buy = f.action("confirm-buy");
  expect(cancel.classList.contains("ui-standard-button")).toBe(true);
  expect(buy.classList.contains("ui-standard-button")).toBe(true);
  click(f.action("undock"));
  expect(f.undock).not.toHaveBeenCalled();
  click(cancel);
  expect(f.doc.activeElement).toBe(row);
  f.activate(row);
  expect(f.action("confirm-buy")).toBe(buy);
  click(buy);
  expect(f.buy).toHaveBeenCalledExactlyOnceWith("item-0");
  expect(f.doc.activeElement?.dataset.item).toBe("item-0");
  f.station.dispose();
  click(buy);
  click(shop);
  expect(f.buy).toHaveBeenCalledOnce();
});

it("identifies earnings and donations in board headings and spoken cues", () => {
  const f = constructedStation("", false, false, undefined, true);
  f.station.setOpen(true);
  const hints = ["jobs", "projects"].flatMap((page) => {
    f.activate(f.action(`open-${page}`));
    return f.native.get(`${page}-back`)!.body.querySelectorAll(".ada-station-pane-hint");
  });
  expect(hints.map((hint) => hint.parentElement?.getAttribute("aria-label"))).toEqual([
    "Jobs, earn Stardust",
    "Community projects, donate Stardust and make a friend",
  ]);
  expect(hints.map((hint) => hint.textContent)).toEqual([
    "Earn Stardust",
    "Donate Stardust, make a friend",
  ]);
  expect(hints.map((hint) => hint.getAttribute("aria-hidden"))).toEqual(["true", "true"]);
});

function expectDonation(detail: StationFixtureNode, visible: number): void {
  const lines = detail.querySelectorAll(".ada-confirm-stardust");
  expect(lines).toHaveLength(1);
  const [amount, spoken] = lines[0]!.children;
  expect(amount?.textContent).toBe(`Donation: −${visible}`);
  expect(amount?.getAttribute("aria-hidden")).toBe("true");
  expect(amount?.querySelector(".ada-dialogue-inline")?.textContent).toBe(`−${visible}`);
  expect(amount?.querySelectorAll("img")).toHaveLength(1);
  expect(spoken?.textContent).toBe(`Donation: ${visible} Stardust`);
  expect(spoken?.getAttribute("aria-hidden")).toBeNull();
}

it("shows the Jobs tab and no Projects tab before projects unlock", () => {
  const f = constructedStation();
  f.station.setOpen(true);
  expect(f.action("open-jobs").textContent).toBe(f.labels.jobs);
  expect(f.action("open-projects").hidden).toBe(true);
  f.activate(f.action("open-jobs"));
  const board = f.native.get("jobs-back")!;
  expect(board.title.textContent).toBe(f.labels.jobs);
  const job = board.body.querySelector('[data-job="job-1"]')!;
  expect(job.closest("[hidden]")).toBeNull();
  expect(board.body.querySelector(".ada-station-projects")).toBeNull();
  expect(f.native.get("projects-back")!.frame.hidden).toBe(true);
  expect(f.parent.querySelectorAll('[data-item="project:orchard"]')).toHaveLength(0);
});

it("fills four Jobs rows apart from unfunded projects and shows the next offer as rows free up", () => {
  const row = (
    id: string,
    state: stationSource.StationJob["state"],
    kind: stationSource.StationJob["kind"] = "job",
  ): stationSource.StationJob => ({
    detail: "Detail",
    id,
    kind,
    reward: 10,
    rewardText: "10 Stardust",
    state,
    title: id,
    type: kind === "activity" ? "activity" : "delivery",
  });
  let board = [
    row("job:held", "held"),
    row("miningContract", "busy", "activity"),
    row("lead:poi:wreck", "busy"),
    row("job:1", "busy"),
    row("job:2", "busy"),
    row("job:3", "busy"),
  ];
  const f = constructedStation(
    "",
    false,
    false,
    undefined,
    false,
    undefined,
    undefined,
    undefined,
    () => ({
      exchange: true,
      heldTask: true,
      jobs: true,
      projects: true,
      shop: ["gear", "ammo"],
    }),
    () => board,
  );
  f.station.setOpen(true);
  const shown = () => {
    f.activate(f.action("open-jobs"));
    const pane = f.native.get("jobs-back")!.body;
    const ids = pane
      .querySelector(".ada-job-list")!
      .querySelectorAll(".ada-job-row")
      .map((node) => node.dataset.job);
    expect(pane.querySelectorAll("[data-item]")).toHaveLength(0);
    f.activate(f.action("jobs-back"));
    return ids;
  };
  expect(shown()).toEqual(["job:held", "miningContract", "lead:poi:wreck", "job:1"]);
  // The held job completes: the hidden offer stays on the board and takes the freed row.
  board = board.slice(1).map((job) => ({ ...job, state: "offer" as const }));
  expect(shown()).toEqual(["miningContract", "lead:poi:wreck", "job:1", "job:2"]);
  // Ada takes the lead, then completes it.
  board = [{ ...board[1]!, state: "held" as const }, board[0]!, ...board.slice(2)].map((job) =>
    job.state === "held" ? job : { ...job, state: "busy" as const },
  );
  expect(shown()).toEqual(["lead:poi:wreck", "miningContract", "job:1", "job:2"]);
  board = board.slice(1).map((job) => ({ ...job, state: "offer" as const }));
  expect(shown()).toEqual(["miningContract", "job:1", "job:2", "job:3"]);
});

it("opens separate Jobs and Projects pages and can donate at a station with Projects", () => {
  const f = constructedStation("", false, false, undefined, true);
  f.station.setOpen(true);
  expect(f.action("open-shop").hidden).toBe(false);
  expect(f.action("open-jobs").hidden).toBe(false);
  expect(f.action("open-jobs").textContent).toBe(f.labels.jobs);
  expect(f.action("open-projects").hidden).toBe(false);
  expect(f.action("open-projects").textContent).toBe(f.labels.projects);
  f.activate(f.action("open-jobs"));
  expect(f.native.get("jobs-back")!.title.textContent).toBe(f.labels.jobs);
  expect(f.native.get("jobs-back")!.body.querySelector(".ada-station-projects")).toBeNull();
  f.activate(f.action("open-projects"));
  expect(f.native.get("jobs-back")!.frame.hidden).toBe(true);
  expect(f.action("open-projects").getAttribute("aria-current")).toBe("page");
  const page = f.native.get("projects-back")!;
  expect(page.frame.hidden).toBe(false);
  expect(page.title.textContent).toBe(f.labels.communityProjects);
  expect(page.body.querySelector(".ada-job-list")).toBeNull();
  f.request.mockReturnValue({
    action: "Donate",
    kind: "confirm",
    price: 10,
    title: "Orchard",
  });
  f.activate(f.parent.querySelector('[data-item="project:orchard"]')!);
  const confirmation = f.native.get("confirm-cancel-x")!;
  expect(confirmation.title.textContent).toBe("Orchard");
  expect(confirmation.title.querySelectorAll(".ada-well")).toHaveLength(1);
  expect(confirmation.body.querySelectorAll(".ada-well")).toHaveLength(0);
  expect(confirmation.body.querySelector(".ada-confirm-about")?.textContent).toBe(
    "Restore the orchard.",
  );
  expect(friendText(confirmation.body)).toEqual([
    "New friend: orchard ship",
    '"Help us plant it!"',
  ]);
  expectDonation(confirmation.body, 10);
  expect(confirmation.body.querySelectorAll(".ada-confirm-left")).toEqual([]);
  const button = f.action("confirm-buy");
  expect(confirmation.footer.querySelectorAll("button")).toEqual([
    f.action("confirm-cancel"),
    button,
  ]);
  expect(button.textContent).toBe("Donate");
  expect(f.action("confirm-cancel").textContent).toBe(f.labels.back);
  expect(confirmation.card.getAttribute("aria-label")).toBe("Orchard");
  expect(button.getAttribute("aria-label")).toBe("Donate 10 Stardust");
  f.activate(button);
  expect(f.buy).toHaveBeenCalledExactlyOnceWith("project:orchard");
  expect(f.doc.activeElement?.dataset.item).toBe("project:orchard");
});

const friendText = (body: StationFixtureNode) =>
  [".ada-friend-name", ".ada-friend-line"].map((name) => body.querySelector(name)?.textContent);

it("opens a funded project's details with its friend's thanks and Back alone", () => {
  const f = constructedStation("", false, false, undefined, true);
  f.project.funded = true;
  f.station.setOpen(true);
  f.activate(f.action("open-projects"));
  const row = f.parent.querySelector('[data-item="project:orchard"]')!;
  expect(row.disabled).toBe(false);
  expect(row.getAttribute("aria-label")).toBe("Orchard, projectFunded");
  expect(row.querySelector(".ada-friend-face")?.getAttribute("aria-hidden")).toBe("true");
  f.activate(row);
  const { body, footer } = f.native.get("confirm-cancel-x")!;
  expect(body.querySelector(".ada-confirm-about")?.textContent).toBe("Restore the orchard.");
  expect(friendText(body)).toEqual(["New friend: orchard ship", '"Thanks, Ada!"']);
  expect(body.querySelectorAll(".ada-confirm-stardust")).toEqual([]);
  expect(footer.querySelectorAll("button")).toEqual([f.action("confirm-cancel")]);
  expect(f.doc.activeElement).toBe(f.action("confirm-cancel"));
  f.activate(f.action("confirm-cancel"));
  expect(f.doc.activeElement).toBe(row);
  expect(f.request).not.toHaveBeenCalled();
});

it("leads Projects and Donate with a heart, the tab pink only while a project is unfunded", () => {
  const f = constructedStation("", false, false, undefined, true);
  const tab = f.action("open-projects");
  const pink = () => tab.classList.contains("ada-project-face");
  f.station.setOpen(true);
  expect([tab.classList.contains(HEART_MARK), pink()]).toEqual([true, true]);
  f.activate(tab);
  expect([tab.classList.contains(HEART_MARK), pink()]).toEqual([true, false]);
  f.activate(f.parent.querySelector('[data-item="project:orchard"]')!);
  expect(f.action("confirm-buy").classList.contains(HEART_MARK)).toBe(true);
  f.activate(f.action("confirm-cancel"));
  f.project.funded = true;
  f.activate(f.action("open-shop"));
  expect(pink()).toBe(false);
  f.activate(f.parent.querySelector('[data-item="item-0"]')!);
  expect(f.action("confirm-buy").classList.contains(HEART_MARK)).toBe(false);
});

it("keeps Donate disabled one Stardust below the full required amount", () => {
  const f = constructedStation("", false, false, undefined, true);
  f.balance.mockReturnValue({ ore: 25, stardust: 9 });
  f.request.mockReturnValue({ kind: "refused" });
  f.station.setOpen(true);
  f.activate(f.action("open-projects"));
  const row = f.parent.querySelector('[data-item="project:orchard"]')!;
  expect(row.dataset.state).toBe("unaffordable");
  expect(row.querySelector(".ada-price")?.textContent).toBe("−10");
  expect(row.getAttribute("aria-label")).toMatch(/, Donation: 10 Stardust$/u);
  f.activate(row);
  const confirmation = f.native.get("confirm-cancel-x")!;
  expectDonation(confirmation.body, 10);
  expect(confirmation.body.querySelectorAll(".ada-confirm-left")).toEqual([]);
  const accept = f.action("confirm-buy");
  expect(accept.textContent).toBe("Donate");
  expect(accept.getAttribute("aria-label")).toBe("Donate 10 Stardust");
  expect(accept.disabled).toBe(true);
  accept.dispatchEvent(new Event("click"));
  expect(f.buy).not.toHaveBeenCalled();
  expect(confirmation.frame.hidden).toBe(false);
  f.activate(f.action("confirm-cancel"));
  expect(f.doc.activeElement).toBe(row);
});

it("rechecks affordability and the amount before a project donation", () => {
  const f = constructedStation("", false, false, undefined, true);
  f.station.setOpen(true);
  f.activate(f.action("open-projects"));
  const row = f.parent.querySelector('[data-item="project:orchard"]')!;
  const accept = f.action("confirm-buy");
  f.activate(row);
  expect(accept.disabled).toBe(false);
  f.request.mockReturnValue({ action: "Donate", kind: "confirm", price: 8, title: "Orchard" });
  f.activate(accept);
  expectDonation(f.native.get("confirm-cancel-x")!.body, 8);
  expect(accept.getAttribute("aria-label")).toBe("Donate 8 Stardust");
  expect(f.buy).not.toHaveBeenCalled();

  f.balance.mockReturnValue({ ore: 25, stardust: 7 });
  f.request.mockReturnValue({ kind: "refused" });
  f.activate(accept);
  expect(accept.disabled).toBe(true);
  expect(f.buy).not.toHaveBeenCalled();
});

it("cancels a guarded project confirmation through its X and returns focus", () => {
  const f = constructedStation("", false, false, undefined, true);
  f.station.setOpen(true);
  f.activate(f.action("open-projects"));
  f.request.mockReturnValue({ kind: "refused" });
  const row = f.parent.querySelector('[data-item="project:orchard"]')!;
  f.activate(row);
  const confirm = f.native.get("confirm-cancel-x")!;
  const cancel = confirm.footer
    .querySelectorAll("button")
    .filter((button) => button.dataset.action === "confirm-cancel");
  expect(cancel).toHaveLength(1);
  expect(confirm.card.contains(f.action("confirm-cancel-x"))).toBe(true);
  expect(confirm.body.contains(cancel[0]!)).toBe(false);
  expect(confirm.body.contains(f.action("confirm-cancel-x"))).toBe(false);
  f.action("confirm-buy").dispatchEvent(new Event("click"));
  expect(confirm.frame.closest("[hidden]")).toBeNull();
  f.activate(f.action("confirm-cancel-x"));
  expect(confirm.frame.closest("[hidden]")).not.toBeNull();
  expect(f.doc.activeElement).toBe(row);
  expect(f.buy).not.toHaveBeenCalled();
  expect(f.acceptJob).not.toHaveBeenCalled();
  expect(f.undock).not.toHaveBeenCalled();
});

it("audits the completed welcome view before strict focus on reopening", () => {
  const f = constructedStation();
  const unbound = new f.Node("button", false);
  unbound.hidden = true;
  f.native.get("station-back")!.card.append(unbound);
  expect(() => f.station.setOpen(true)).toThrow("no action binding");
  expect(f.doc.activeElement).toBeNull();
});

const stockOffer = (key: string, name = key): stationSource.StationRow => ({
  glyph: { kind: "mask", path: uiIconUrl("weapon-laser") },
  group: "items",
  key,
  level: "Offer details",
  name,
  price: 10,
  state: "forSale",
});
const stockFixture = (groups: () => stationSource.StationShopGroups | undefined) =>
  constructedStation("", false, false, undefined, false, undefined, groups);
const approvedGroups = (
  left: readonly stationSource.StationRow[],
  right: readonly stationSource.StationRow[],
): stationSource.StationShopGroups => [
  { category: "gear", label: "Gear", offers: left },
  { category: "ammo", label: "Ammo", offers: right },
];

it("renders all eight ordered fixed Shop offers, using the same guarded Buy and focus path", () => {
  const left = ["ammo0", "ammo1", "ammo2", "ammo3"].map((id) => stockOffer(id));
  const right = ["equipment0", "equipment1", "equipment2", "equipment3"].map((id) =>
    stockOffer(id),
  );
  let groups = approvedGroups(left, right);
  const f = stockFixture(() => groups);
  f.station.setOpen(true);
  f.activate(f.action("open-shop"));
  const body = f.native.get("shop-back")!.body;
  const offers = () => body.querySelectorAll("button");
  expect(offers().map((node) => node.dataset.item)).toEqual(
    [...left, ...right].map(({ key }) => key),
  );
  expect(body.querySelectorAll(".ada-shop-tabs")).toHaveLength(0);
  expect(body.querySelectorAll(".ada-station-pager")).toHaveLength(0);
  const row = offers()[5]!;
  f.activate(row);
  expect(f.buy).not.toHaveBeenCalled();
  const confirmation = f.native.get("confirm-cancel-x")!;
  expect(confirmation.title.querySelectorAll(".ada-well")).toHaveLength(1);
  expect(confirmation.body.querySelectorAll(".ada-well")).toHaveLength(0);
  f.activate(f.action("confirm-cancel"));
  expect(f.doc.activeElement).toBe(row);
  f.activate(row);
  f.activate(f.action("confirm-buy"));
  expect(f.buy).toHaveBeenCalledExactlyOnceWith("equipment1");
  expect(f.doc.activeElement?.dataset.item).toBe("equipment1");

  f.activate(offers()[5]!);
  groups = approvedGroups(left, [right[0]!, right[2]!, right[3]!]);
  f.activate(f.action("confirm-buy"));
  expect(f.buy).toHaveBeenCalledOnce();
  expect(f.doc.activeElement?.dataset.item).toBe("equipment2");
});

it.each(["empty", "all disabled"])("returns Shop focus to its opener when rows are %s", (state) => {
  const f = stockFixture(() => approvedGroups([], [stockOffer("origin"), stockOffer("other")]));
  const clamp = vi.fn(clampIndex);
  f.context.clampIndex = clamp;
  f.station.setOpen(true);
  const openShop = f.action("open-shop");
  f.activate(openShop);
  const [origin, other] = f.native.get("shop-back")!.body.querySelectorAll("button");
  f.activate(origin!);
  origin!.remove();
  if (state === "empty") {
    other!.remove();
  } else {
    other!.disabled = true;
  }

  f.activate(f.action("confirm-cancel"));

  expect(clamp).not.toHaveBeenCalled();
  expect(f.doc.activeElement).toBe(openShop);
});

it("keeps the owned Shop glyph enabled while a reused confirmation still refuses Buy", () => {
  const owned = {
    ...stockOffer("owned"),
    glyph: { key: "icon-shop-engine-tuning", kind: "stateVector" } as const,
    price: null,
    state: "owned" as const,
  };
  const blocked = { ...stockOffer("blocked"), price: null, state: "owned" as const };
  const f = stockFixture(() => approvedGroups([blocked, owned], []));
  f.station.setOpen(true);
  f.activate(f.action("open-shop"));
  const confirmation = f.native.get("confirm-cancel-x")!;
  for (const [offer, reason, iconState] of [
    [blocked, "Unavailable.", "unaffordable"],
    [owned, "You already own this.", undefined],
    [blocked, "Unavailable.", "unaffordable"],
  ] as const) {
    f.request.mockReturnValue({
      action: f.labels.confirmBuy,
      kind: "inspect",
      ...(offer === owned ? { owned: true } : {}),
      price: offer.price,
      reason,
      title: offer.name,
    });
    const row = f.parent.querySelector(`[data-item="${offer.key}"]`)!;
    f.activate(row);
    expect(confirmation.title.dataset.state).toBe(iconState);
    expect(confirmation.body.querySelector('[role="status"]')?.textContent).toBe(reason);
    expect(confirmation.body.querySelector(".ada-confirm-price")).toBeNull();
    const buy = f.action("confirm-buy");
    expect(buy.getAttribute("aria-disabled")).toBe("true");
    f.activate(buy);
    expect(f.buy).not.toHaveBeenCalled();
    f.activate(f.action("confirm-cancel"));
    expect(f.doc.activeElement).toBe(row);
  }
});

it("shows the Ammo and Weapons quote in the same price pill and Buy dialog", () => {
  const ammo = {
    ...stockOffer("ammo"),
    group: "ammo" as const,
    price: ECONOMY.ammo.packPrice.rapidMissile,
  };
  const weapon = { ...stockOffer("weapon"), price: ECONOMY.weaponPrices.rapidMissile };
  const f = stockFixture(() => [
    { category: "gear", label: "Gear", offers: [weapon] },
    { category: "ammo", label: "Ammo", offers: [ammo] },
  ]);
  f.station.setOpen(true);
  f.activate(f.action("open-shop"));
  const body = f.native.get("shop-back")!.body;

  for (const offer of [ammo, weapon]) {
    const row = body.querySelector(`[data-item="${offer.key}"]`)!;
    expect(row.querySelector(".ada-price")?.textContent).toBe(String(offer.price));
    f.request.mockReturnValue({
      action: f.labels.confirmBuy,
      kind: "confirm",
      price: offer.price,
      title: offer.name,
    });
    f.activate(row);
    const detail = f.native.get("confirm-cancel-x")!.body;
    expect(detail.querySelector(".ada-confirm-price")?.textContent).toBe(String(offer.price));
    expect(f.native.get("confirm-cancel-x")!.title.textContent).toBe(offer.name);
    expect(f.action("confirm-cancel").textContent).toBe(f.labels.back);
    expect(f.action("confirm-buy").getAttribute("aria-disabled")).not.toBe("true");
    f.activate(f.action("confirm-cancel"));
  }
  expect(f.buy).not.toHaveBeenCalled();
});

it("keeps sparse panes and hides Shop when its provider has no stock", () => {
  let groups: stationSource.StationShopGroups | undefined = approvedGroups(
    [],
    [stockOffer("equipment0")],
  );
  const f = stockFixture(() => groups);
  f.station.setOpen(true);
  f.activate(f.action("open-shop"));
  const body = f.native.get("shop-back")!.body;
  expect(body.querySelectorAll(".ada-stock-rows").map((list) => list.children.length)).toEqual([
    0, 1,
  ]);
  expect(body.querySelectorAll("button").map((node) => node.dataset.item)).toEqual(["equipment0"]);
  groups = undefined;
  f.station.layers.inner.back();
  expect(f.action("open-shop").hidden).toBe(true);
  expect(f.native.get("shop-back")!.frame.hidden).toBe(true);
  expect(f.action("open-jobs").hidden).toBe(false);
  expect(f.action("open-exchange").hidden).toBe(false);
  expect(body.querySelectorAll(".ada-shop-tabs")).toEqual([]);
  expect(body.querySelectorAll(".ada-station-pager")).toEqual([]);
});

it("rejects a shop whose two groups repeat a category", () => {
  const f = stockFixture(() => {
    const [left, right] = approvedGroups([], []);
    return [left, { ...right, category: left.category }];
  });
  expect(() => f.station.setOpen(true)).toThrow(
    "Shop requires two distinct groups of up to four unique offers",
  );
});

it("rejects an oversized fixed stock batch without silently dropping eligible rows", () => {
  const f = stockFixture(() =>
    approvedGroups(
      Array.from({ length: 5 }, (_, i) => stockOffer(String(i))),
      [],
    ),
  );
  expect(() => f.station.setOpen(true)).toThrow(
    "Shop requires two distinct groups of up to four unique offers",
  );
  expect(f.native.get("shop-back")!.frame.hidden).toBe(true);
  expect(f.buy).not.toHaveBeenCalled();
});

it("keeps an unbound fixed Shop offer out of the mounted pane", () => {
  const f = constructedStation();
  f.station.setOpen(true);
  f.state.corruptRow = "item-0";
  expect(() => f.activate(f.action("open-shop"))).toThrow("no action binding");
  const shop = f.native.get("shop-back")!;
  expect(shop.frame.hidden).toBe(true);
  expect(shop.body.querySelectorAll("[data-item]")).toEqual([]);
  expect(f.request).not.toHaveBeenCalled();
});

it("reopens the Station welcome card after a final contribution undocks from Projects", () => {
  const f = constructedStation("", false, false, undefined, true);
  // A Station page's dialog is its Kit card; the hidden state is its frame's.
  const welcomeCard = f.native.get("station-back")!.card;
  const welcome = f.native.get("station-back")!.frame;
  const projectsCard = f.native.get("projects-back")!.card;
  const projects = f.native.get("projects-back")!.frame;
  const confirmation = f.native.get("confirm-cancel-x")!.card;
  f.station.setOpen(true);
  f.activate(f.action("open-projects"));
  expect(welcome.hidden).toBe(true);
  f.activate(f.parent.querySelector('[data-item="project:orchard"]')!);
  expect(confirmation.getAttribute("aria-modal")).toBe("true");

  f.buy.mockImplementationOnce(() => f.station.setOpen(false));
  f.activate(f.action("confirm-buy"));
  expect(f.buy).toHaveBeenCalledExactlyOnceWith("project:orchard");
  expect(f.station.isOpen()).toBe(false);
  expect(welcome.parentElement?.hidden).toBe(true);
  expect(confirmation.closest("[hidden]")).not.toBeNull();

  f.station.setOpen(true);
  expect(welcome.hidden).toBe(false);
  expect(welcomeCard.getAttribute("aria-modal")).toBe("true");
  expect(projects.hidden).toBe(true);
  expect(confirmation.getAttribute("aria-modal")).toBeNull();
  expect(f.doc.activeElement).toBe(f.action("open-shop"));

  f.activate(f.action("open-projects"));
  expect(projectsCard.getAttribute("aria-modal")).toBe("true");
});
