import { existsSync, readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import { bindListDragGuard } from "@andornaut/game-kit/runtime/web/input/dom/listDragGuard";
import { createButton } from "@andornaut/game-kit/runtime/web/ui/dom/button";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { EXCHANGE_COPY } from "../../data/exchangeCopy.ts";
import { JOB_TUNING } from "../../data/jobs.ts";
import { TASK_COLORS } from "../../data/taskCategories.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { tierColour } from "../../data/upgradeTiers.ts";
import { dockedJobRows } from "../../model/game/jobBoard.ts";
import { fill } from "../../model/shop.ts";
import type { StationServices } from "../../model/stations/commerce/index.ts";
import type { DialogueState, JobOffer } from "../../model/types.ts";
import {
  ADA_ACTION_HOLD_MS,
  ADA_LEGACY_CLICK_MS,
  assertAdaActionBindings,
  assertAdaActionMetadata,
  bindAdaAction,
  resolveAdaHoldAction,
} from "../actions/actionBinding.ts";
import { registerAdaActionRoot } from "../actions/actionRegistry.ts";
import { currentView, inCurrentView, rootPressGuard } from "../actions/pressScope.ts";
import { itemDetailName, itemDetailProse, renderItemDetailHeader } from "../itemDetailContent.ts";
import { UI_FONT_FACE } from "../layout/core/cardFrame.ts";
import { SCROLL } from "../layout/core/contentCard.ts";
import { BUTTON_SLICE, FRAME_LINE, STORY_HIT, TEXT_BUTTON } from "../layout/core/controls.ts";
import { slice, units } from "../layout/core/css.ts";
import { SPACING } from "../layout/core/tokens.ts";
import { CONFIRM_ITEM, SHOP_ROW } from "../layout/shopCard.ts";
import { STATION_FOOTER } from "../layout/stationCard.ts";
import { STATION_STYLE } from "../layout/stationStyle.ts";
import { readViewUnit } from "../layoutDom/viewScaleBridge.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createModalLayer } from "../modalLayer.ts";
import { createStandardTextAction } from "../standardTextAction.ts";
import { buttonProperty } from "../uiSkin.ts";
import * as stationSource from "./station.ts";
import { jobAction, stationBack, stationJobsRows, stationJobsShown } from "./station.ts";
import { weaponItemGlyph } from "./stationItemIcon.ts";
import { stationJobRowTree } from "./stationJobsTree.ts";
import { stationMenuTree } from "./stationMenuTree.ts";
import { stationShopRowTree } from "./stationShopTree.ts";
import { createStationTalk, type StationTalkVisit } from "./stationTalk.ts";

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

describe("job row taps", () => {
  it("presents Accept for offers and Drop for the held job", () => {
    expect(jobAction("offer")).toBe("accept");
    expect(jobAction("busy")).toBe("accept");
    expect(jobAction("held")).toBe("drop");
  });
});

describe("Jobs pane rows", () => {
  const services: StationServices = {
    exchange: true,
    heldTask: true,
    jobs: true,
    projects: true,
    shop: ["weapons", "ammo"],
  };
  const offer = (id: string): JobOffer => ({
    id,
    item: "a crate",
    reward: 30,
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
      docked = true,
      heldJob = held,
    }: {
      activity?: { held: boolean; id: string; reward: number } | null;
      docked?: boolean;
      heldJob?: JobOffer | null;
    } = {},
  ) =>
    stationJobsRows(
      docked ? services : null,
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

  it("shows a full board's held job, activity, lead and first offer, in that order", () => {
    expect(JOB_TUNING.paneRows).toBe(4);
    expect(pane([...slots, lead, held])).toEqual([
      "job:held:held",
      "miningContract:busy",
      "lead:poi:wreck:busy",
      "job:1:busy",
    ]);
    expect(pane([...slots, lead, held], { activity: null, docked: false })).toEqual([
      "job:held:held",
    ]);
  });

  it("shows the next offer once the held job is completed or dropped", () => {
    expect(pane([...slots, lead], { heldJob: null })).toEqual([
      "miningContract:offer",
      "lead:poi:wreck:offer",
      "job:1:offer",
      "job:2:offer",
    ]);
  });
});

describe("weapon shop glyphs", () => {
  it("draws the canonical 20px mask for every weapon", () => {
    for (const weapon of [
      "laser",
      "rapidMissile",
      "multiLaser",
      "heavyMissile",
      "scattershot",
      "phaser",
    ] as const) {
      expect(weaponItemGlyph(weapon)).toEqual({
        kind: "mask",
        path: uiIconUrl(`weapon-${weapon}`),
      });
    }
    expect(STATION_STYLE).toContain("mask:var(--icon) center / 100% 100% no-repeat");
  });

  it("places an upgrade composite's weapon mask at (0, 4) under its badge", () => {
    expect(STATION_STYLE).toContain(".ada-controls .ada-glyph-upgrade > .ada-glyph{");
    expect(STATION_STYLE).not.toContain(".ada-glyph-upgrade .ada-glyph-weapon{");
  });
});

describe("shop style", () => {
  it("centres each row's content on its frame's face, moving it with the pressed face", () => {
    // art/layout.md "Shop item row": on the 40 row the normal face runs 2 to 38 and the flat face
    // 0 to 40, both centred at 20; the pressed face runs 4 to 40, centred at 22.
    const rule = (selector: string) => {
      const from = STATION_STYLE.indexOf(`${selector}{`);
      expect(from, selector).toBeGreaterThanOrEqual(0);
      return STATION_STYLE.slice(from, STATION_STYLE.indexOf("}", from));
    };
    const { bottom, left, top } = BUTTON_SLICE;
    const { lipHeight, pressedSink, topEdge } = TEXT_BUTTON;
    const height = SHOP_ROW.height - SPACING.gap;
    const side = `calc(${units(8)} - ${slice(left)})`;
    // The content box lies between the frame's slices less its padding; its centre is the face's.
    const centre = (above: number, below: number) => (top + above + height - bottom - below) / 2;
    const normalBelow = lipHeight - topEdge + top - bottom;
    expect(centre(0, normalBelow)).toBe((topEdge + height - lipHeight) / 2);
    expect(centre(0, normalBelow)).toBe(20);
    expect(rule(".ada-controls .ada-shop-row")).toContain(
      `padding:0 ${side} calc(${units(lipHeight - topEdge)} + ${slice(top)} - ${slice(bottom)})`,
    );
    // Pressed: the same box, its content translated down with the sunk face.
    const pressed = ".ada-controls .ada-shop-row:active:not([data-state=unaffordable])";
    expect(rule(pressed)).not.toContain("padding");
    expect(rule(`${pressed} > *`)).toContain(`translate:0 ${units(pressedSink)}`);
    expect(centre(0, normalBelow) + pressedSink).toBe(22);
    // Flat: the face is the whole tile.
    const flatAbove = bottom - top;
    expect(centre(flatAbove, 0)).toBe(height / 2);
    expect(rule(".ada-controls .ada-shop-row[data-state=unaffordable]")).toContain(
      `padding:calc(${slice(bottom)} - ${slice(top)}) ${side} 0`,
    );
    // No part moves on its own: the well, name and trailing slot share the content's centre.
    expect(STATION_STYLE).not.toContain("inset-block-start");
    // The name's lines trim to their ink, cap top to baseline, at their 16 pitch, so the block
    // that centres is the text's ink. Each ends in an ellipsis at the column's edge; its clip box
    // reaches the font's ascent and descent, offset by margins, so no glyph is cut.
    const line = SHOP_ROW.nameLine - SPACING.rowGap;
    const name = ".ada-controls .ada-station-panes .ada-shop-name";
    expect(rule(name)).toContain(`row-gap:calc(${units(line)} - 1cap)`);
    expect(rule(`${name} > span`)).toContain("text-box:trim-both cap alphabetic");
    const span = rule(`${name} > span`);
    expect(span).toContain("overflow:hidden");
    expect(span).toContain("text-overflow:ellipsis");
    const above = `${UI_FONT_FACE.ascent - UI_FONT_FACE.capHeight}em`;
    const below = `${UI_FONT_FACE.descent}em`;
    expect(span).toContain(`padding-block:${above} ${below}`);
    expect(span).toContain(`margin-block:calc(-1 * ${above}) calc(-1 * ${below})`);
  });

  it("masks an unavailable row's paint swatch in its disabled ink, with no element opacity", () => {
    const rule = (selector: string) => {
      const from = STATION_STYLE.indexOf(`${selector}{`);
      expect(from, selector).toBeGreaterThanOrEqual(0);
      return STATION_STYLE.slice(from, STATION_STYLE.indexOf("}", from));
    };
    expect(rule(".ada-controls .ada-glyph-swatch")).toContain(
      "background:var(--icon) 0 0 / 100% 100% no-repeat",
    );
    const greyed = rule(".ada-controls [data-state=unaffordable] .ada-glyph-swatch");
    expect(greyed).toContain("background:currentColor");
    expect(greyed).toContain("mask:var(--icon) 0 0 / 100% 100% no-repeat");
    expect(greyed).not.toContain("opacity");
    // The swatch takes the well's Disabled mark, as every other unavailable row glyph does.
    expect(rule(".ada-controls [data-state=unaffordable] .ada-well")).toContain("color:#9a96ad");
    expect(STATION_STYLE).not.toMatch(
      /\[data-state=(?:owned|inUse|selectable)\][^{]*ada-glyph-swatch/u,
    );
  });

  it("draws rows with the ui-button-tile frames", () => {
    for (const tag of ["normal", "pressed", "disabled"] as const) {
      expect(STATION_STYLE).toContain(`var(${buttonProperty("ui-button-tile", tag)})`);
    }
  });

  it("draws every tile row's second line and Owned in row supporting, and busy rows in row disabled", () => {
    const rule = (selector: string) => {
      const from = STATION_STYLE.indexOf(`${selector}{`);
      expect(from, selector).toBeGreaterThanOrEqual(0);
      return STATION_STYLE.slice(from, STATION_STYLE.indexOf("}", from));
    };
    expect(rule(".ada-controls .ada-shop-level")).toContain("color:#c0bbd0");
    expect(rule(".ada-controls [data-state=unaffordable] .ada-shop-level")).toContain(
      "color:#a6a2b8",
    );
    expect(rule(".ada-controls .ada-owned")).toContain("color:#c0bbd0");
    expect(rule(".ada-controls .ada-shop-row[data-state=unaffordable]")).toContain("color:#a6a2b8");
  });

  it("keeps task and stock focus and current-state cues inside the shared tile", () => {
    const tile = ".ada-controls .ada-shop-row";
    expect(STATION_STYLE).toContain(`${tile}:focus-visible{`);
    expect(STATION_STYLE).toContain("outline:none;\n  box-shadow:none");
    expect(STATION_STYLE).toContain(`${tile}[data-state=inUse]:focus-visible`);
    expect(STATION_STYLE).toContain(`${tile}[data-state=unaffordable]:focus-visible`);
    expect(STATION_STYLE).toContain(`${tile}:is([data-state=inUse],:focus-visible):where(`);
    expect(STATION_STYLE).toContain("background-clip:padding-box");
    expect(STATION_STYLE).not.toMatch(/[.]ada-shop-row[^{}]*::after/u);
    expect(STATION_STYLE).not.toMatch(/[.]ada-shop-row[^{}]*\{[^}]*outline-offset/u);
  });

  it("uses each job type's SVG states and compact board rows", () => {
    for (const type of ["survey", "delivery", "rescue", "hunt", "activity"]) {
      for (const suffix of ["", "-disabled"]) {
        expect(
          existsSync(
            new URL(`../../../public${uiIconUrl(`icon-job-${type}${suffix}`)}`, import.meta.url),
          ),
        ).toBe(true);
      }
    }
    expect(STATION_STYLE).toContain(".ada-controls .ada-station-panes .ada-shop-row{");
    // No row keeps a placeholder flat mark: the activity row takes its sheet too.
    expect(STATION_STYLE).not.toMatch(/ada-job-glyph\[data-type=/u);
  });
});

describe("canonical station service presentation", () => {
  const docked: StationServices = {
    exchange: true,
    heldTask: false,
    jobs: true,
    projects: false,
    shop: ["weapons", "ammo"],
  };

  it.each([[["weapons", "ammo"]], [["equipment", "ammo"]]] as const)(
    "shows the Jobs action at a station selling %s",
    (shop) => {
      expect(stationJobsShown({ ...docked, shop })).toBe(true);
    },
  );

  it("shows the Jobs action with or without a held task or Projects", () => {
    expect(stationJobsShown({ ...docked, heldTask: true, projects: true })).toBe(true);
    expect(stationJobsShown(docked)).toBe(true);
  });

  it("keeps every existing hub capability and exposes nothing off dock", () => {
    const hub: StationServices = {
      exchange: true,
      heldTask: true,
      jobs: true,
      projects: true,
      shop: ["equipment", "ammo"],
    };
    expect(stationJobsShown(hub)).toBe(true);
    expect(stationJobsShown(null)).toBe(false);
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
    override removeEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | EventListenerOptions,
    ): void {
      removeListener.call(this, type, listener, options);
    }
    connected: boolean;
    constructor(tag = "div", connected = true) {
      super();
      this.tagName = tag.toUpperCase();
      this.button = tag === "button";
      this.connected = connected;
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
    append(...nodes: Node[]) {
      for (const node of nodes) {
        this.insertBefore(node, null);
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
    replaceChildren(...nodes: Node[]) {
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
      getComputedStyle: (element: Node) =>
        globalThis.getComputedStyle(element as unknown as Element),
      performance: { now: () => pointer.now },
    }),
    elementFromPoint: () => pointer.under,
    hidden: false,
    removeEventListener: removeListener,
  });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("HTMLElement", Node);
  const parent = new Node(),
    modal = new Node(),
    confirmModal = new Node(),
    dropHost = new Node();
  // A Station page is a Kit card, its dialog the card inside the frame; the confirmation's
  // legacy frame is its own dialog.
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
    confirmCard = part(),
    drop = part();
  modal.append(stationCard.frame, shopCard.frame, jobsCard.frame);
  // Drop is a Kit modal frame card.
  drop.frame.className = "ui-modal-card";
  dropHost.append(drop.frame);
  confirmModal.append(confirmCard.frame, dropHost);
  parent.append(modal, confirmModal);
  shopCard.frame.hidden = jobsCard.frame.hidden = confirmModal.hidden = dropHost.hidden = true;
  const stationLayer = createModalLayer(modal as unknown as HTMLElement),
    confirmationLayer = createModalLayer(confirmModal as unknown as HTMLElement);
  strictCleanup.push(() => {
    stationLayer.dispose();
    confirmationLayer.dispose();
  });
  const back = vi.fn();
  strictCleanup.push(
    registerAdaActionRoot({ permits: () => true }, parent as unknown as HTMLElement),
  );
  for (const parts of [stationCard, shopCard, jobsCard, confirmCard, drop]) {
    strictCleanup.push(
      bindAdaAction(
        {
          click: { availability: () => ({ kind: "available" }), run: back },
          current: () => true,
          slopPx: () => 8,
        },
        parts.close as unknown as HTMLElement,
      ).dispose,
    );
  }
  const context = createContext({
    HTMLElement: Node,
    assertAdaActionBindings,
    assertAdaActionMetadata,
    back,
    confirm: null,
    confirmCard,
    confirmModal,
    confirmationDialog: undefined,
    confirmationLayer,
    disposed: false,
    document: doc,
    dropHost,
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
    drop,
    dropHost,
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
  expect(currentView(f.parent)).toBe(f.confirmCard.frame);
  expect(currentView(f.parent)).not.toBe(f.confirmModal);
  expect(f.modal.hasAttribute("inert")).toBe(true);
  f.context.confirm = { drop: true };
  f.confirmCard.frame.hidden = true;
  f.dropHost.hidden = false;
  f.sync();
  expect(currentView(f.parent)).toBe(f.drop.frame);
  expect(f.drop.frame.contains(f.doc.activeElement)).toBe(true);
  f.context.confirm = null;
  f.confirmModal.hidden = true;
  f.sync();
  expect(currentView(f.parent)).toBe(f.jobsCard.card);
  expect(f.doc.activeElement).toBe(f.jobsCard.close);
  expect(f.back).not.toHaveBeenCalled();
});

type StationFixtureNode = InstanceType<ReturnType<typeof strictStation>["Node"]>;

function constructedStation(
  fault = "",
  connected = true,
  owned = true,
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
  const parent = new Node("div", connected);
  if (owned) {
    strictCleanup.push(registerAdaActionRoot({ permits }, parent as unknown as HTMLElement));
  }
  const state = { corruptConfirmation: false, corruptRow: "" };
  const native = new Map<string, ReturnType<typeof parts>>();
  const button = (label: string) =>
    Object.assign(new Node("button", false), { textContent: label });
  // The action footer's row: arranging needs layout, so fit only counts its calls.
  const actionFooter = (
    _document: unknown,
    _options: unknown,
    actions: () => readonly { button: InstanceType<typeof Node> }[],
  ) => {
    const element = new Node("div", false);
    element.className = "ada-action-footer";
    if (
      fault === "confirm-actions" &&
      actions().some((item) => item.button.dataset.action === "confirm-buy")
    ) {
      element.append(unbound());
    }
    return { dispose: vi.fn(), element, fit: vi.fn() };
  };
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
    const frame = new Node("div", false),
      card = new Node("section", false),
      body = new Node("div", false),
      header = new Node("header", false),
      title = new Node("h2", false),
      choices = new Node("div", false),
      controls = new Node("div", false),
      skip = button("Skip");
    frame.className = closeAction === "station-back" ? "ada-dialogue-frame" : "ada-card-frame";
    body.className = "ada-card-body";
    const replace = body.replaceChildren.bind(body);
    body.replaceChildren = (...nodes) => {
      replace(...nodes);
      if (closeAction === "confirm-cancel-x" && state.corruptConfirmation) {
        body.append(unbound());
      }
    };
    frame.setAttribute("role", "dialog");
    title.textContent = heading;
    header.append(title);
    card.append(header, body);
    frame.append(card, close);
    if (closeAction === "station-back") {
      card.append(choices, controls);
    }
    if (fault === closeAction) {
      frame.append(unbound());
    }
    const result = {
      body,
      card,
      choices,
      close,
      controls,
      dispose: vi.fn(),
      fit: vi.fn(),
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
  function kitCard(
    _document: unknown,
    close: InstanceType<typeof Node>,
    options: {
      readonly start?: () => InstanceType<typeof Node> | undefined;
      readonly title: string;
    },
    footerActions: () => readonly { button: InstanceType<typeof Node>; role: string }[],
  ) {
    const page = parts({ close, title: options.title });
    page.frame.className = "ui-modal-frame";
    const footer = new Node("div", false);
    page.card.append(footer, close);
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
      footer,
      setTitle: (text: string) => {
        page.title.textContent = text;
      },
    });
  }
  // The Station card's dialogue panel: its line and Talk's choices, without a close X.
  const panels: {
    choices: InstanceType<typeof Node>;
    controls: InstanceType<typeof Node>;
    showLine: ReturnType<typeof vi.fn>;
  }[] = [];
  function dialoguePanel() {
    const card = new Node("section", false),
      choices = new Node("div", false),
      controls = new Node("div", false),
      title = new Node("h2", false);
    card.append(choices, controls);
    const panel = {
      body: card,
      card,
      choices,
      controls,
      dispose: vi.fn(),
      fit: vi.fn(),
      setControls: (buttons: InstanceType<typeof Node>[]) => controls.replaceChildren(...buttons),
      showLine: vi.fn(),
      title,
    };
    panels.push(panel);
    return panel;
  }
  const doc = f.doc as typeof f.doc & { createElement: (tag: string) => InstanceType<typeof Node> };
  doc.createElement = (tag) => {
    const node = new Node(tag, false);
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
      "close",
      "confirmBuy",
      "confirmCancel",
      "inUse",
      "jobAccept",
      "jobActive",
      "jobBoard",
      "jobBoardIntro",
      "activityDrop",
      "jobBusy",
      "jobDrop",
      "jobDropCancel",
      "jobDropTitle",
      "jobs",
      "jobsProjects",
      "continue",
      "owned",
      "projectFunded",
      "questReward",
      "communityProjects",
      "shipPaint",
      "shop",
      "shopShip",
      "shopWeapons",
      "station",
      "stationWelcome",
      "undock",
    ].map((key) => [key, key]),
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
      type: "freight",
    },
  ];
  const buy = vi.fn(),
    request = vi.fn((): stationSource.StationRequest => ({
      about: "About",
      action: "Buy",
      kind: "confirm" as const,
      price: 10,
      title: "Item",
    })),
    select = vi.fn(),
    undock = vi.fn(),
    acceptJob = vi.fn((id: string) => {
      jobs = jobs.map((job) => (job.id === id ? { ...job, state: "held" } : job));
      return true;
    });
  const balance = vi.fn(() => ({ ore: 25, stardust: 100 }));
  const options: stationSource.StationOptions = {
    acceptJob,
    balance,
    busyLine: () => "Busy",
    buy,
    dropJob: vi.fn(),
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
    jobs: board ?? (() => jobs),
    labels,
    reducedMotion: () => true,
    request,
    rows: () => [{ ...rows[0]!, key: "project:orchard", project: true }],
    select,
    services:
      services ??
      (() => ({
        exchange: true,
        heldTask: false,
        jobs: true,
        projects,
        shop: ["weapons", "ammo"],
      })),
    shopGroups:
      shopGroups ??
      (() => [
        { category: "weapons", label: "Weapons", offers: rows.slice(0, 4) },
        { category: "equipment", label: "Equipment", offers: rows.slice(4) },
      ]),
    stationTitle: () => "Actual Station",
    ...(talk && { talk }),
    undock,
  };
  beforeCreate?.(parent);
  const context = createContext({
    ...stationSource,
    ADA_ACTION_HOLD_MS,
    ADA_LEGACY_CLICK_MS,
    CONFIRM_ITEM,
    CONTENT,
    EXCHANGE_COPY,
    HTMLElement: Node,
    SCROLL,
    SPRITES: "/art/",
    STATION_FOOTER,
    TASK_COLORS,
    assertAdaActionBindings,
    assertAdaActionMetadata,
    bindAdaAction,
    bindListDragGuard,
    createActionFooter: actionFooter,
    createButton,
    createCard: parts,
    createDialoguePanel: dialoguePanel,
    createExchangeView: (
      actionRoot: InstanceType<typeof Node>,
      host: InstanceType<typeof Node>,
    ) => {
      expect(actionRoot).toBe(parent);
      const root = new Node("section", false);
      host.append(root);
      return { back: () => false, dispose: () => root.remove(), render: vi.fn(), root };
    },
    createFooterFace: (button: InstanceType<typeof Node>) => {
      const face = new Node("div", false);
      face.className = "ada-footer-face";
      face.append(button);
      return face;
    },
    createKitCard: kitCard,
    createModalLayer,
    createStandardCloseAction,
    createStandardTextAction,
    createStationItemIcon: () => new Node("span", false),
    createStationTalk,
    document: doc,
    fill,
    focusTarget: (node: InstanceType<typeof Node>) => node.focus(),
    getComputedStyle,
    inCurrentView,
    itemDetailName,
    itemDetailProse,
    mountLayout,
    options,
    parent,
    readViewUnit,
    refuse: vi.fn(),
    renderItemDetailHeader,
    setButtonRole,
    setFooterAction: (intent: string, row: InstanceType<typeof Node>) => {
      row.dataset.footerAction = intent;
    },
    setStationItemTitle: (_glyph: unknown, text: string, node: InstanceType<typeof Node>) => {
      node.textContent = text;
    },
    stationJobRowTree,
    stationMenuTree,
    stationShopRowTree,
    tierColour,
    window: win,
  });
  const source = ts.createSourceFile(
    "station.ts",
    readFileSync(new URL("./station.ts", import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const declarations = source.statements
    .filter(
      (node) =>
        ts.isFunctionDeclaration(node) &&
        ["well", "prose", "createStationView"].includes(node.name?.text ?? ""),
    )
    .map((node) => node.getText(source).replace(/^export /, ""));
  const station = runInContext(
    ts.transpileModule(`${declarations.join("\n")}\ncreateStationView(parent,options)`, {
      compilerOptions: { target: ts.ScriptTarget.ES2023 },
    }).outputText,
    context,
  ) as ReturnType<typeof stationSource.createStationView>;
  strictCleanup.push(station.dispose);
  const activate = (node: InstanceType<typeof Node>) =>
    resolveAdaHoldAction(
      parent as unknown as HTMLElement,
      node as unknown as HTMLElement,
    )!.activate();
  const action = (name: string) => parent.querySelector(`[data-action="${name}"]`)!;
  return {
    Node,
    acceptJob,
    action,
    activate,
    balance,
    buy,
    context,
    doc,
    jobs: () => jobs,
    labels,
    native,
    panels,
    parent,
    pointer: f.pointer,
    request,
    rows,
    select,
    state,
    station,
    undock,
  };
}

it.each(["station-back", "shop-back", "jobs-back", "confirm-cancel-x", "confirm-actions"])(
  "rejects incomplete completed Station factory scope %s",
  (fault) => {
    expect(() => constructedStation(fault)).toThrow("no registered action binding");
  },
);

it("requires connected Station construction ownership without evaluating the live policy", () => {
  expect(() => constructedStation("", true, false)).toThrow("no live action root");
  const f = constructedStation("", false, false);
  expect(f.station.isOpen()).toBe(false);
  expect(f.buy).not.toHaveBeenCalled();
  f.station.dispose();
  const permits = vi.fn(() => {
    throw new Error("Construction must not evaluate root policy");
  });
  const active = constructedStation("", true, true, permits);
  expect(permits).not.toHaveBeenCalled();
  active.station.dispose();
});

it("publishes both hidden Station roots with their permanent actions bound", () => {
  const observed = vi.fn();
  const geometry = vi.fn(() => {
    throw Error("Station construction read connected geometry");
  });
  const f = constructedStation("", true, true, undefined, false, (parent) => {
    vi.stubGlobal("getComputedStyle", geometry);
    const append = parent.append.bind(parent);
    vi.spyOn(parent, "append").mockImplementation((...nodes) => {
      append(...nodes);
      observed(
        nodes.map((root) => {
          const unbound = root.querySelectorAll("button").flatMap((element) => {
            try {
              assertAdaActionMetadata(element as unknown as HTMLElement);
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
      constructedStation(fault, true, true, undefined, false, (parent) => {
        const append = parent.append.bind(parent);
        vi.spyOn(parent, "append").mockImplementation((...nodes) => {
          published();
          append(...nodes);
        });
      }),
    ).toThrow("no registered action binding");
    expect(published).not.toHaveBeenCalled();
  },
);

it("releases both Station roots and permanent bindings after a failed live-root audit", () => {
  const published = vi.fn();
  let parent: StationFixtureNode | undefined;
  let controls: HTMLElement[] = [];
  expect(() =>
    constructedStation("", true, false, undefined, false, (root) => {
      parent = root;
      const append = root.append.bind(root);
      vi.spyOn(root, "append").mockImplementation((...nodes) => {
        append(...nodes);
        published(nodes.length);
        controls = nodes.flatMap((node) =>
          node.querySelectorAll("button"),
        ) as unknown as HTMLElement[];
      });
    }),
  ).toThrow("no live action root");
  expect(published).toHaveBeenCalledExactlyOnceWith(2);
  expect(parent?.children).toEqual([]);
  expect(controls.length).toBeGreaterThan(1);
  for (const control of controls) {
    expect(() => assertAdaActionMetadata(control)).toThrow("no registered action binding");
  }
});

it("registers completed Shop rows and preserves confirmation and retry", () => {
  const f = constructedStation();
  f.station.setOpen(true);
  f.activate(f.action("open-shop"));
  const row = f.parent.querySelector('[data-item="item-0"]')!;
  f.request.mockReturnValue({
    action: f.labels.confirmBuy,
    item: { description: "Absorbs damage.", level: 3, name: "Shield" },
    kind: "confirm",
    price: 10,
    title: "Buy Shield [3]?",
  });
  expect(
    resolveAdaHoldAction(f.parent as unknown as HTMLElement, row as unknown as HTMLElement),
  ).not.toBeNull();
  f.activate(row);
  expect(f.request).toHaveBeenCalledExactlyOnceWith("item-0");
  const confirmation = f.native.get("confirm-cancel-x")!;
  expect(confirmation.title.textContent).toBe("Shield [3]");
  expect(confirmation.title.children).toHaveLength(2);
  expect(confirmation.title.querySelector(".ada-shop-tier-pips")?.children).toHaveLength(3);
  expect(f.doc.activeElement).toBe(f.action("confirm-buy"));
  const detail = confirmation.body;
  expect(detail.querySelector(".ada-prose")?.textContent).toBe("Absorbs damage.");
  expect(detail.querySelectorAll(".ada-confirm-left")).toEqual([]);
  expect(detail.querySelector(".ada-confirm-price")?.textContent).toBe("10");
  f.activate(f.action("confirm-cancel"));
  expect(f.buy).not.toHaveBeenCalled();
  const retry = f.parent.querySelector('[data-item="item-0"]')!;
  expect(f.doc.activeElement).toBe(retry);
  f.activate(retry);
  expect(detail.querySelectorAll(".ada-confirm-left")).toEqual([]);
  expect(detail.querySelector(".ada-confirm-price")?.textContent).toBe("10");
  f.activate(f.action("confirm-buy"));
  expect(f.buy).toHaveBeenCalledExactlyOnceWith("item-0");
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
      category: "weapons",
      label: "Weapons",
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
          price: null,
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
    true,
    true,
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
  const action = resolveAdaHoldAction(
    f.parent as unknown as HTMLElement,
    row as unknown as HTMLElement,
  )!;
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
  ["ammo-0", "Requires Rapid Missile"],
  ["item-0", "You don't have enough Stardust to buy this."],
  ["item-1", "You already own this."],
])("opens Shop details for %s and refuses only at Buy", (id, reason) => {
  const f = stationList("shop");
  const row = f.item(id);
  expect(row.disabled).toBe(false);
  f.request.mockReturnValue({
    action: f.labels.confirmBuy,
    kind: "inspect",
    price: id === "item-0" ? 10 : null,
    reason,
    title: "Offer",
  });
  f.activate(row);
  expect(f.request).toHaveBeenCalledExactlyOnceWith(id);
  const details = f.native.get("confirm-cancel-x")!;
  expect(details.frame.closest("[hidden]")).toBeNull();
  expect(details.body.querySelector('[role="status"]')?.textContent).toBe(reason);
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

it.each(["shop", "jobs"] as const)(
  "activates a %s row tap at the scaled drag bound and rejects a press past it",
  (kind) => {
    const f = stationList(kind);
    expect(f.list.style.getPropertyValue("--ui-unit")).toBe("var(--ada-unit, 1)");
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
  },
);

it.each(["shop", "jobs"] as const)("activates a %s row from Enter after a drag", (kind) => {
  const f = stationList(kind);
  f.drag(SCROLL.dragThreshold + 1);
  expect(f.calls()).toEqual([]);
  f.row.focus();
  const enter = f.dispatch("click", { detail: 0, pointerId: -1 });
  expect({ calls: f.calls(), prevented: enter.defaultPrevented }).toEqual({
    calls: [[f.id]],
    prevented: false,
  });
});

it.each(["shop", "jobs"] as const)("routes a %s row hold after a drag", (kind) => {
  const f = stationList(kind);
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
    f.card.body.querySelector(".ada-station-projects")!,
    f.panels[0]!.choices,
  ];
  const guarded = (list: StationFixtureNode) => {
    f.drag(SCROLL.dragThreshold + 1, { from: list });
    return f.dispatch("click", { list, target: list }).defaultPrevented;
  };
  for (const list of lists) {
    expect(list.style.getPropertyValue("--ui-unit")).toBe("var(--ada-unit, 1)");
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
  expect(() => f.activate(f.action("open-shop"))).toThrow("no registered action binding");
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
  expect(() => f.activate(f.action("confirm-buy"))).toThrow("no registered action binding");
  expect(f.acceptJob).toHaveBeenCalledExactlyOnceWith("job-1");
  expect(f.native.get("jobs-back")!.frame.hidden).toBe(true);
});

it("opens unmutated Jobs details then accepts and focuses the same active row", () => {
  const f = constructedStation();
  f.station.setOpen(true);
  f.activate(f.action("open-jobs"));
  const row = f.parent.querySelector('[data-job="job-1"]')!;
  expect(
    row.querySelectorAll(".ada-shop-name")[0]!.children.map((part) => part.textContent),
  ).toEqual(["Job", "Detail"]);
  f.activate(row);
  expect(f.acceptJob).not.toHaveBeenCalled();
  expect(f.native.get("confirm-cancel-x")!.title.textContent).toBe("Job");
  expect(f.action("confirm-buy").textContent).toBe(f.labels.jobAccept);
  const detail = f.native.get("confirm-cancel-x")!.body;
  expect(detail.children.slice(0, 2).map((part) => part.textContent)).toEqual([
    "Detail",
    "Keeper brief.",
  ]);
  const reward = detail.querySelector(".ada-confirm-stardust")!;
  expect(reward).not.toBeNull();
  expect(
    reward.children.map((child) => [child.textContent, child.getAttribute("aria-hidden")]),
  ).toEqual([
    [`${f.labels.questReward}: 10`, "true"],
    [`${f.labels.questReward}: 10 Stardust`, null],
  ]);
  expect(detail.querySelectorAll(".ada-confirm-left")).toEqual([]);
  const close = f.action("confirm-cancel-x");
  expect(close.classList.contains("ui-standard-button")).toBe(true);
  close.dispatchEvent(new Event("click"));
  expect(f.doc.activeElement).toBe(row);
  f.activate(row);
  f.activate(f.action("confirm-buy"));
  expect(f.acceptJob).toHaveBeenCalledExactlyOnceWith("job-1");
  expect(f.parent.querySelector('[data-state="inUse"]')).toBe(f.doc.activeElement);
});

it("audits rebuilt purchase confirmation before strict-dialog focus", () => {
  const f = constructedStation();
  f.station.setOpen(true);
  f.activate(f.action("open-shop"));
  f.native.get("confirm-cancel-x")!.body.className = "ada-card-body";
  f.state.corruptConfirmation = true;
  expect(() => f.activate(f.parent.querySelector('[data-item="item-0"]')!)).toThrow(
    "no registered action binding",
  );
  expect(f.buy).not.toHaveBeenCalled();
  expect(f.parent.children.find((node) => node.dataset.stationConfirm !== undefined)!.hidden).toBe(
    true,
  );
});

it("keeps the same services and balances in the shown Station page's Kit footer and header", () => {
  const f = constructedStation();
  f.station.setOpen(true);
  const balances = f.parent.querySelector(".ada-station-balances")!;
  // The shown page's Kit footer group and header.
  const shown = (card: string) => {
    const page = f.native.get(card)! as ReturnType<typeof f.native.get> & {
      footer: StationFixtureNode;
    };
    return { footer: page.footer, header: page.header };
  };
  const welcome = shown("station-back");
  expect(f.native.get("station-back")!.title.textContent).toBe("Actual Station");
  expect(welcome.footer.className).toContain("ada-station-footer");
  expect(welcome.header.contains(balances)).toBe(true);
  expect(f.native.get("station-back")!.frame.contains(f.native.get("station-back")!.skip)).toBe(
    false,
  );
  expect(
    f.parent.querySelectorAll("button").some((button) => button.textContent === f.labels.continue),
  ).toBe(false);
  expect(footerActions(welcome.footer)).toEqual([
    "open-shop",
    "open-jobs",
    "open-exchange",
    "undock",
  ]);
  for (const [action, card] of [
    ["open-shop", "shop-back"],
    ["open-jobs", "jobs-back"],
    ["open-exchange", "exchange-back"],
  ] as const) {
    f.activate(f.action(action));
    const page = shown(card);
    expect(footerActions(page.footer)).toEqual([
      "open-shop",
      "open-jobs",
      "open-exchange",
      "undock",
    ]);
    expect(welcome.footer.children).toEqual([]);
    expect(page.header.contains(balances)).toBe(true);
    expect(f.parent.querySelectorAll(".ada-station-balances")).toEqual([balances]);
    expect(f.doc.activeElement).toBe(f.action(action));
  }
  f.station.layers.inner.back();
  expect(f.doc.activeElement).toBe(f.action("open-exchange"));
  expect(footerActions(welcome.footer)).toHaveLength(4);
  expect(welcome.header.contains(balances)).toBe(true);
});

function stationWithTalk(
  readTalk: () => StationTalkVisit | null,
  services?: stationSource.StationOptions["services"],
) {
  const f = constructedStation(
    "",
    true,
    true,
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
      (control) => control.querySelector(".ui-control-label")?.textContent === label,
    )!;
  return { ...f, button, panel, press };
}

it("opens eligible Talk on the left and preserves the Wick page, history and read topic across all services", () => {
  const arrival: DialogueState = {
    choices: [{ id: "continue", label: "Continue" }],
    context: "andromeda:arrival",
    text: "Wick",
    title: "Wick",
  };
  const dent: DialogueState = { ...arrival, context: "andromeda:dent" };
  let live: DialogueState | null = arrival;
  const choose = vi.fn((panel: DialogueState) => {
    live = panel === arrival ? dent : null;
  });
  const f = stationWithTalk(() => ({
    choose,
    context: { galaxy: 5, progress: { stage: 0 } },
    panel: live,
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
    "open-exchange",
    "undock",
  ]);
  expect(talk.getAttribute("aria-current")).toBe("page");
  expect(f.doc.activeElement).toBe(talk);
  expect(f.panel.showLine).toHaveBeenLastCalledWith(
    "Wick",
    "A traveler! Be careful. One of our guide beacons has gone dark.",
  );
  f.press(f.button("Next"));
  f.press(f.button("What do beacons do?"));
  f.press(f.button("Next"));
  const completed = f.button("What do beacons do?");
  expect(completed.getAttribute("aria-label")).toBe("What do beacons do?, Topic completed");

  for (const service of ["open-shop", "open-jobs", "open-exchange"]) {
    f.press(f.action(service));
    expect(talk.getAttribute("aria-current")).toBe("false");
    expect(f.action(service).getAttribute("aria-current")).toBe("page");
    f.press(completed);
    f.press(talk);
    expect(f.button("What do beacons do?")).toBe(completed);
    expect(f.button("Previous")).toBeDefined();
    expect(completed.getAttribute("aria-label")).toBe("What do beacons do?, Topic completed");
    expect(f.doc.activeElement).toBe(talk);
    expect(choose).not.toHaveBeenCalled();
  }

  f.press(f.button("What's happening to the ships?"));
  expect(f.panel.showLine).toHaveBeenLastCalledWith(
    "Wick",
    "They keep getting lost. It must be Archie's drones. Everyone is scared to fly.",
  );
  f.press(f.button("Next"));
  f.press(f.button("Next"));
  f.press(f.button("Next"));
  expect(choose).toHaveBeenCalledExactlyOnceWith(arrival, "continue");
  expect(f.panel.showLine).toHaveBeenLastCalledWith(
    "Ada",
    "This beacon isn't shot. It's dented, like something bumped into it.",
  );
  f.press(f.button("Previous"));
  expect(f.panel.showLine).toHaveBeenLastCalledWith("Ada", "I'll look at the beacon.");
  f.press(f.button("Next"));
  expect(choose).toHaveBeenCalledOnce();

  const previousVisit = f.button("Next");
  f.press(f.action("undock"));
  expect(f.undock).toHaveBeenCalledOnce();
  f.station.setOpen(false);
  live = arrival;
  f.station.setOpen(true);
  f.press(previousVisit);
  expect(choose).toHaveBeenCalledOnce();
  expect(f.button("Previous")).toBeUndefined();
  f.press(f.button("Next"));
  expect(f.button("What do beacons do?").getAttribute("aria-label")).toBeNull();
});

it("keeps the keeper name on the Talk pane and removes Talk eligibility when the caller withdraws it", () => {
  let eligible = true;
  const f = stationWithTalk(() =>
    eligible ? { choose: vi.fn(), context: 5, panel: null, stationId: "station:0,0" } : null,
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
  const held = resolveAdaHoldAction(
    f.parent as unknown as HTMLElement,
    close as unknown as EventTarget,
  )!;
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
  ["open-exchange", "exchange-back"],
])("restores %s when its Kit Close runs %s", (opener, id) => {
  const f = constructedStation();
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

it("gives each board heading one spoken Stardust hint", () => {
  const f = constructedStation("", true, true, undefined, true);
  f.station.setOpen(true);
  f.activate(f.action("open-jobs"));
  const hints = f.native.get("jobs-back")!.body.querySelectorAll(".ada-station-pane-hint");
  expect(hints.map((hint) => hint.parentElement?.getAttribute("aria-label"))).toEqual([
    `${f.labels.jobs} (Rewards Stardust)`,
    `${f.labels.communityProjects} (Contributions Stardust)`,
  ]);
  expect(hints.map((hint) => hint.textContent)).toEqual(["Rewards", "Contributions"]);
  expect(hints.map((hint) => hint.getAttribute("aria-hidden"))).toEqual(["true", "true"]);
});

function expectContribution(detail: StationFixtureNode, visible: number): void {
  const lines = detail.querySelectorAll(".ada-confirm-stardust");
  expect(lines).toHaveLength(1);
  const [amount, spoken] = lines[0]!.children;
  expect(amount?.textContent).toBe(`Contribution: ${visible}`);
  expect(amount?.getAttribute("aria-hidden")).toBe("true");
  expect(spoken?.textContent).toBe(`Contribution: ${visible} Stardust`);
  expect(spoken?.getAttribute("aria-hidden")).toBeNull();
}

it("labels the route Jobs and shows no Community projects pane before projects unlock", () => {
  const f = constructedStation();
  f.station.setOpen(true);
  expect(f.action("open-jobs").textContent).toBe(f.labels.jobs);
  f.activate(f.action("open-jobs"));
  const board = f.native.get("jobs-back")!;
  expect(board.title.textContent).toBe(f.labels.jobs);
  const job = board.body.querySelector('[data-job="job-1"]')!;
  expect(job.closest("[hidden]")).toBeNull();
  const projects = board.body.querySelector(".ada-station-projects")!;
  expect(projects.parentElement?.hidden).toBe(true);
  expect(projects.children).toHaveLength(0);
});

it("fills four Jobs rows beside unfunded projects and shows the next offer as rows free up", () => {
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
    true,
    true,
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
      shop: ["equipment", "ammo"],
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
    expect(pane.querySelector(".ada-station-projects")!.parentElement?.hidden).toBe(false);
    expect(pane.querySelectorAll('[data-item="project:orchard"]')).toHaveLength(1);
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

it("renames the Jobs button and page Jobs & Projects once the galaxy's projects unlock", () => {
  let projects = false;
  const f = constructedStation(
    "",
    true,
    true,
    undefined,
    false,
    undefined,
    undefined,
    undefined,
    () => ({ exchange: true, heldTask: false, jobs: true, projects, shop: ["weapons", "ammo"] }),
  );
  f.station.setOpen(true);
  expect(f.action("open-jobs").textContent).toBe(f.labels.jobs);
  f.activate(f.action("open-jobs"));
  expect(f.native.get("jobs-back")!.title.textContent).toBe(f.labels.jobs);
  f.station.setOpen(false);
  projects = true;
  f.station.setOpen(true);
  expect(f.action("open-jobs").textContent).toBe(f.labels.jobsProjects);
  f.activate(f.action("open-jobs"));
  expect(f.native.get("jobs-back")!.title.textContent).toBe(f.labels.jobsProjects);
});

it("opens Jobs and Projects and can donate at a station with Projects", () => {
  const f = constructedStation("", true, true, undefined, true);
  f.station.setOpen(true);
  expect(f.action("open-shop").hidden).toBe(false);
  expect(f.action("open-jobs").hidden).toBe(false);
  expect(f.action("open-jobs").textContent).toBe(f.labels.jobsProjects);
  f.activate(f.action("open-jobs"));
  expect(f.native.get("jobs-back")!.title.textContent).toBe(f.labels.jobsProjects);
  const projects = f.native.get("jobs-back")!.body.querySelector(".ada-station-projects")!;
  expect(projects.parentElement?.hidden).toBe(false);
  f.request.mockReturnValue({
    about: "Restore the orchard.",
    action: f.labels.jobAccept,
    kind: "confirm",
    price: 10,
    title: "Orchard",
  });
  f.activate(f.parent.querySelector('[data-item="project:orchard"]')!);
  const confirmation = f.native.get("confirm-cancel-x")!;
  expect(confirmation.title.textContent).toBe("Orchard");
  expect(confirmation.body.querySelector(".ada-confirm-about")?.textContent).toBe(
    "Restore the orchard.",
  );
  expectContribution(confirmation.body, 10);
  expect(confirmation.body.querySelectorAll(".ada-confirm-left")).toEqual([]);
  expect(f.action("confirm-buy").textContent).toBe(f.labels.jobAccept);
  f.activate(f.action("confirm-buy"));
  expect(f.buy).toHaveBeenCalledExactlyOnceWith("project:orchard");
  expect(f.doc.activeElement?.dataset.item).toBe("project:orchard");
});

it("labels a guarded project contribution without authorizing its purchase", () => {
  const f = constructedStation("", true, true, undefined, true);
  f.station.setOpen(true);
  f.activate(f.action("open-jobs"));
  const row = f.parent.querySelector('[data-item="project:orchard"]')!;
  f.request.mockReturnValue({ kind: "refused" });
  f.activate(row);
  const confirmation = f.native.get("confirm-cancel-x")!;
  expectContribution(confirmation.body, 10);
  expect(confirmation.body.querySelectorAll(".ada-confirm-left")).toEqual([]);
  const accept = f.action("confirm-buy");
  expect(accept.getAttribute("aria-disabled")).toBe("true");
  f.activate(accept);
  expect(f.context.refuse.mock.calls[0]?.[0]).toBe(accept);
  expect(f.buy).not.toHaveBeenCalled();
  expect(confirmation.frame.hidden).toBe(false);
  f.activate(f.action("confirm-cancel"));
  expect(f.doc.activeElement).toBe(row);
});

it("explains an unfunded project when Ada has zero Stardust", () => {
  const f = constructedStation("", true, true, undefined, true);
  f.balance.mockReturnValue({ ore: 25, stardust: 0 });
  f.request.mockReturnValue({ kind: "refused" });
  f.station.setOpen(true);
  f.activate(f.action("open-jobs"));
  const row = f.parent.querySelector('[data-item="project:orchard"]')!;
  f.activate(row);
  const confirmation = f.native.get("confirm-cancel-x")!;
  expectContribution(confirmation.body, 0);
  expect(confirmation.body.querySelector('[role="status"]')?.textContent).toBe(
    "You have 0 Stardust. Any amount helps when you return.",
  );
  f.activate(f.action("confirm-buy"));
  expect(f.buy).not.toHaveBeenCalled();
  f.activate(f.action("confirm-cancel"));
  expect(f.doc.activeElement).toBe(row);
});

it.each(["shop", "job", "project", "guarded project"] as const)(
  "cancels the %s confirmation once with its top-right X and returns focus",
  (kind) => {
    const project = kind === "project" || kind === "guarded project";
    const f = constructedStation("", true, true, undefined, project);
    f.station.setOpen(true);
    f.activate(f.action(kind === "shop" ? "open-shop" : "open-jobs"));
    if (kind === "guarded project") {
      f.request.mockReturnValue({ kind: "refused" });
    }
    const selector =
      kind === "shop"
        ? '[data-item="item-0"]'
        : project
          ? '[data-item="project:orchard"]'
          : '[data-job="job-1"]';
    const row = f.parent.querySelector(selector)!;
    f.activate(row);
    const confirm = f.native.get("confirm-cancel-x")!;
    const cancel = confirm.body
      .querySelectorAll("button")
      .filter((button) => button.dataset.action === "confirm-cancel");
    expect(cancel).toHaveLength(1);
    expect(confirm.frame.contains(f.action("confirm-cancel-x"))).toBe(true);
    expect(confirm.body.contains(f.action("confirm-cancel-x"))).toBe(false);
    if (kind === "guarded project") {
      f.activate(f.action("confirm-buy"));
      expect(confirm.frame.closest("[hidden]")).toBeNull();
    }
    f.activate(f.action("confirm-cancel-x"));
    expect(confirm.frame.closest("[hidden]")).not.toBeNull();
    expect(f.doc.activeElement).toBe(row);
    expect(f.buy).not.toHaveBeenCalled();
    expect(f.acceptJob).not.toHaveBeenCalled();
    expect(f.undock).not.toHaveBeenCalled();
  },
);

it("audits the completed welcome view before strict focus on reopening", () => {
  const f = constructedStation();
  const unbound = new f.Node("button", false);
  unbound.hidden = true;
  f.native.get("station-back")!.card.append(unbound);
  expect(() => f.station.setOpen(true)).toThrow("no registered action binding");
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
  constructedStation("", true, true, undefined, false, undefined, groups);
const approvedGroups = (
  left: readonly stationSource.StationRow[],
  right: readonly stationSource.StationRow[],
): stationSource.StationShopGroups => [
  { category: "ammo", label: "Ammo", offers: left },
  { category: "equipment", label: "Equipment", offers: right },
];

it("renders all eight ordered fixed Shop offers, using the same guarded Buy and focus path", () => {
  const left = ["ammo0", "ammo1", "ammo2", "ammo3"].map((id) => stockOffer(id));
  const right = ["equipment0", "equipment1", "equipment2", "holodisk"].map((id) => stockOffer(id));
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
  expect(f.native.get("confirm-cancel-x")!.body.querySelectorAll(".ada-well")).toHaveLength(1);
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

it("keeps sparse panes and hides Shop when its provider has no stock", () => {
  let groups: stationSource.StationShopGroups | undefined = approvedGroups(
    [],
    [stockOffer("holodisk")],
  );
  const f = stockFixture(() => groups);
  f.station.setOpen(true);
  f.activate(f.action("open-shop"));
  const body = f.native.get("shop-back")!.body;
  expect(body.querySelectorAll(".ada-stock-rows").map((list) => list.children.length)).toEqual([
    0, 1,
  ]);
  expect(body.querySelectorAll("button").map((node) => node.dataset.item)).toEqual(["holodisk"]);
  groups = undefined;
  f.station.layers.inner.back();
  expect(f.action("open-shop").hidden).toBe(true);
  expect(f.native.get("shop-back")!.frame.hidden).toBe(true);
  expect(f.action("open-jobs").hidden).toBe(false);
  expect(f.action("open-exchange").hidden).toBe(false);
  expect(body.querySelectorAll(".ada-shop-tabs")).toEqual([]);
  expect(body.querySelectorAll(".ada-station-pager")).toEqual([]);
});

it.each([
  [false, "1"],
  [true, "2"],
])("lays out Jobs & Projects with Projects %s as %s pane", (projects, count) => {
  expect(STATION_STYLE).toMatch(
    /\[data-panes="1"\]\{\s*grid-template-columns:minmax\(0,1fr\);\s*gap:0\s*\}/u,
  );
  expect(STATION_STYLE).not.toContain('[data-panes="1"] > section');
  const f = constructedStation("", true, true, undefined, projects);
  f.station.setOpen(true);
  f.activate(f.action("open-jobs"));
  const panes = f.native.get("jobs-back")!.body.querySelector(".ada-station-panes")!;
  expect(panes.dataset.panes).toBe(count);
  expect(panes.children.filter((section) => !section.hidden)).toHaveLength(Number(count));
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
  expect(() => f.activate(f.action("open-shop"))).toThrow("no registered action binding");
  const shop = f.native.get("shop-back")!;
  expect(shop.frame.hidden).toBe(true);
  expect(shop.body.querySelectorAll("[data-item]")).toEqual([]);
  expect(f.request).not.toHaveBeenCalled();
});

it("reopens the Station welcome card after a final contribution undocks from Jobs", () => {
  const f = constructedStation("", true, true, undefined, true);
  // A Station page's dialog is its Kit card; the hidden state is its frame's.
  const welcomeCard = f.native.get("station-back")!.card;
  const welcome = f.native.get("station-back")!.frame;
  const jobsCard = f.native.get("jobs-back")!.card;
  const jobs = f.native.get("jobs-back")!.frame;
  const confirmation = f.native.get("confirm-cancel-x")!.frame;
  f.station.setOpen(true);
  f.activate(f.action("open-jobs"));
  expect(welcome.hidden).toBe(true);
  f.activate(f.parent.querySelector('[data-item="project:orchard"]')!);
  expect(confirmation.getAttribute("aria-modal")).toBe("true");

  f.buy.mockImplementationOnce(() => f.station.setOpen(false));
  f.activate(f.action("confirm-buy"));
  expect(f.buy).toHaveBeenCalledExactlyOnceWith("project:orchard");
  expect(f.station.isOpen()).toBe(false);
  expect(welcome.parentElement?.hidden).toBe(true);
  expect(confirmation.parentElement?.hidden).toBe(true);

  f.station.setOpen(true);
  expect(welcome.hidden).toBe(false);
  expect(welcomeCard.getAttribute("aria-modal")).toBe("true");
  expect(jobs.hidden).toBe(true);
  expect(confirmation.getAttribute("aria-modal")).toBeNull();
  expect(f.doc.activeElement).toBe(f.action("open-shop"));

  f.activate(f.action("open-jobs"));
  expect(jobsCard.getAttribute("aria-modal")).toBe("true");
});

// A ruleset's body by its whole selector.
function footerRule(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return new RegExp(`(?:^|\\n)${escaped}\\{([^}]+)\\}`, "u").exec(css)?.[1] ?? "";
}

it("keeps the station dialogue column visible when Talk mounts actions", () => {
  const content =
    ".ada-controls [data-station] .ada-card.ada-station-page > .ui-modal-body > .ui-modal-content";
  const panel = `${content} > .ada-station-talk`;
  const actions = `${panel} > .ada-story-choice-column`;
  const fork = `${panel}:has(> .ada-story-choice-column > .ada-story-choices:not([hidden]))`;
  expect(footerRule(STATION_STYLE, `${actions}:not(:has(> :not([hidden])))`).trim()).toBe(
    "display:none",
  );
  expect(footerRule(STATION_STYLE, actions)).toContain("flex:none");
  // The Kit card's footer is outside the panel, so a fork has one row.
  expect(footerRule(STATION_STYLE, fork)).toContain("grid-template-rows:minmax(0,1fr);");
  // The panel fills the page's body; the header holds the balances, so it has no top room.
  // Below, it keeps the bottom-anchored action's press area inside the body, which never
  // scrolls for it.
  expect(footerRule(STATION_STYLE, panel)).toContain(`padding:0 0 ${units(STORY_HIT)};`);
  expect(
    footerRule(STATION_STYLE, `${content} > :is(.ada-station-talk,.ada-station-panes)`),
  ).toContain("flex:1 1 0");
  expect(footerRule(STATION_STYLE, content)).toContain("align-items:stretch");
});

it("pins the station footer's services left and Undock right in each page's Kit footer", () => {
  // art/layout.md "Station" and art/shop.md: the footer pattern, placed by the Kit card's footer
  // group with the standard gap, under a 1 px separator at the body's bottom edge.
  const separator = footerRule(
    STATION_STYLE,
    ".ada-controls [data-station] .ada-station-page > .ui-modal-footer::before",
  );
  expect(separator).toContain(`top:calc(-1 * ${units(STATION_FOOTER.gap)})`);
  expect(separator).toContain(`border-top:${units(FRAME_LINE)} solid`);
  expect(STATION_STYLE).not.toContain("[data-action=undock]{");
  expect(footerRule(STATION_STYLE, ".ada-controls .ada-station-footer")).toBe("");
  const source = readFileSync(new URL("./station.ts", import.meta.url), "utf8");
  expect(source).toContain(
    '.map(([key, button]) => ({ button, role: key === "undock" ? "primary" : "secondary" }))',
  );
  expect(source).toContain("insets: { bottom: STATION_FOOTER.bottom },");
  // The services are a navigation row: one service and Undock stay at the edges, not a pair.
  expect(source).toContain('footerAlign: "edges",');
});

it("arranges Cancel and Buy on the Kit action footer under the purchase confirmation", () => {
  const source = readFileSync(new URL("./station.ts", import.meta.url), "utf8");
  expect(source).toContain(
    "confirmActions.append(createFooterFace(cancel), createFooterFace(buy));",
  );
  expect(source).not.toContain("createActions(");
});
