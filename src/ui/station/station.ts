import { clampIndex } from "@andornaut/game-kit/runtime/arrays";
import { bindListDragGuard } from "@andornaut/game-kit/runtime/web/input/dom/listDragGuard";
import type { ButtonState } from "@andornaut/game-kit/runtime/web/ui/dom/button";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { focusDefault, focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";
import { setFocusRingInset } from "@andornaut/game-kit/runtime/web/ui/dom/uiTheme";
import { readFrameTurn } from "@andornaut/game-kit/runtime/web/view/dom/watchFrameTurn";

import { authoredDialogue } from "../../data/authoredDialogue.ts";
import { CONTENT } from "../../data/content.ts";
import type { DialogueText } from "../../data/dialogueText.ts";
import type { UpgradeWeapon } from "../../data/economy.ts";
import { EXCHANGE_COPY } from "../../data/exchangeCopy.ts";
import { huntsShip, JOB_TUNING, type JobType } from "../../data/jobs.ts";
import { TASK_COLORS } from "../../data/taskCategories.ts";
import { BOUNTY_GLYPH, jobArtKind, uiIconUrl } from "../../data/uiIconUrl.ts";
import { fill, type StationGreeting } from "../../model/index.ts";
import type { StationServices } from "../../model/stations/commerce/index.ts";
import { createFooterFace, type FooterAction } from "../actionFooter.ts";
import { ADA_LEGACY_CLICK_MS, adaActions, inCurrentView } from "../actions/index.ts";
import { HEART_MARK, LEAVE_MARK } from "../buttonMarks.ts";
import { ADA_FACED_TEXT_BUTTON } from "../buttonPresentation.ts";
import { mountDetailContent } from "../detailCardFrame.ts";
import { renderDetailQuantity } from "../detailQuantity.ts";
import {
  createDialoguePaging,
  createDialoguePanel,
  type DialogueSpeaker,
} from "../dialoguePanel.ts";
import { miningContractOreText, setDialogueText } from "../dialogueText.ts";
import { createExchangeView, type ExchangePort } from "../exchange/index.ts";
import {
  createItemLevelSubtitle,
  type ItemDetail,
  itemDetailProse,
  renderItemDetailHeader,
} from "../itemDetailContent.ts";
import { keeperName } from "../keeperBlock.ts";
import { createKitCard, type KitCard, presentedFooterActions } from "../kitCard.ts";
import {
  cardHeaderLayout,
  CONFIRM_ITEM,
  fitStationFooterGap,
  PROJECT_FRIEND,
  SCROLL,
  STATION_FOOTER,
  units,
} from "../layout/index.ts";
import { readViewUnit, VIEW_SCALE_EVENT } from "../layoutDom/index.ts";
import { createLevelPips } from "../levelPips.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createModalLayer } from "../modalLayer.ts";
import { createCardNote, setProseText } from "../prose.ts";
import { refuse } from "../refusal.ts";
import { createRepeatableMark } from "../repeatableMark.ts";
import { createTrackedBadge, syncTrackedTitleBadge } from "../trackedBadge.ts";
import { trackingLabel } from "../trackingLabel.ts";
import {
  renderUpgradeableItemDetail,
  type UpgradeableItemDetail,
  upgradeDetailTitle,
} from "../upgradeableItemDetail.ts";
import { createFriendFace, createProjectFriend, type ProjectFriendView } from "./projectFriend.ts";
import { createStationItemIcon, type ItemGlyph } from "./stationItemIcon.ts";
import {
  type StationJobRowSchema,
  stationJobRowTree,
  stationJobTypeLabel,
} from "./stationJobsTree.ts";
import {
  type StationMenuButton,
  type StationMenuSchema,
  stationMenuTree,
} from "./stationMenuTree.ts";
import { type StationShopRowSchema, stationShopRowTree } from "./stationShopTree.ts";
import { createStationTalk, type StationTalkVisit } from "./stationTalk.ts";

// The station card, the shop, the Jobs and Projects pages and their confirms (art/shop.md,
// gameplay/quests.md "Job board") on the shared card builder; every size comes from src/ui/layout
// (layout.md "Shop item row").

export interface StationLabels {
  readonly back: string;
  readonly close: string;
  readonly communityProjects: string;
  readonly confirmBuy: string;
  readonly jobAccept: string;
  readonly jobActive: string;
  readonly jobBoard: string;
  readonly jobBoardIntro: string;
  readonly jobBusy: string;
  readonly jobDrop: string;
  readonly jobs: string;
  /** The keeper block's name while it shows the next line. */
  readonly continue: string;
  readonly owned: string;
  readonly projectFunded: string;
  /** The Projects footer tab; its page is titled communityProjects. */
  readonly projects: string;
  readonly questReward: string;
  /** The Repeatable mark's word on an activity's row. */
  readonly repeatable: string;
  readonly shipPaint: string;
  readonly shop: string;
  readonly station: string;
  readonly stationWelcome: string;
  readonly undock: string;
}

type RowCatalogue = "projects" | "shop";

type StationConfirmation =
  | {
      readonly catalog: RowCatalogue;
      readonly key: string;
      readonly origin: HTMLElement;
      readonly projectAmount?: number;
    }
  | { readonly job: string; readonly origin: HTMLElement }
  | { readonly drop: string; readonly origin: HTMLElement; readonly trackable: boolean };

type StationDetailAmount =
  | { readonly kind: "price"; readonly value: number }
  | {
      readonly kind: "stardust";
      readonly label: string;
      /** The list's sign: a job pays Ada, a donation costs her. It is shown, not spoken. */
      readonly sign: "+" | "−";
      readonly value: number;
      readonly spoken: string;
    };

interface StationDetail {
  readonly title: string;
  readonly glyph: ItemGlyph;
  readonly iconDisabled?: boolean;
  readonly tier?: number | undefined;
  readonly upgrade?: UpgradeableItemDetail;
  readonly levelSubtitle?: string | undefined;
  readonly description?:
    | { readonly item: ItemDetail["description"] }
    | {
        readonly text: DialogueText;
        readonly lead?: string | undefined;
        readonly emphasis?: boolean;
      };
  readonly brief?: string | undefined;
  readonly friend?: ProjectFriendView | undefined;
  readonly quantity?: string;
  readonly amount?: StationDetailAmount;
  readonly reason?: string | undefined;
  readonly warning?: string | undefined;
  /** The primary action's label; without one the card offers Back alone. */
  readonly action?: string;
}

export interface StationShopGroup {
  readonly category: "gear" | "ammo";
  readonly label: string;
  readonly offers: readonly StationRow[];
}

export type StationShopGroups = readonly [StationShopGroup, StationShopGroup];

/** Every docked station shows Jobs, with any held task's Drop. */
export function stationJobsShown(services: StationServices | null): boolean {
  return services !== null;
}

/** A docked station shows Projects once its galaxy's projects unlock (economy.md "Donations"). */
export function stationProjectsShown(services: StationServices | null): boolean {
  return services?.projects === true;
}

/** The station's pages: the station card, the shop, Jobs, Projects and the exchange. */
export type StationView = "card" | "shop" | "jobs" | "projects" | "exchange";

/**
 * One job board row as shown: the held job (Active, with Drop) or an offer, which refuses while
 * Ada holds a job.
 */
export interface StationJob {
  readonly brief?: string;
  readonly detail: string;
  readonly id: string;
  /** A station job, or the galaxy's active activity, whose Drop names it. */
  readonly kind: "activity" | "job";
  /** An activity's name: its row's type and its offer's heading. */
  readonly name?: string;
  readonly reward: number;
  /** The reward's words for assistive technology, such as "15 Stardust". */
  readonly rewardText: string;
  readonly state: "held" | "offer" | "busy" | "dropped";
  readonly stationNotice?: string;
  readonly dropWarning?: string;
  readonly title: string;
  readonly type: JobType | "activity";
}

/** A shop row's state. Every row opens its details. */
export type StationRowState = "forSale" | "unaffordable" | "owned";

/** One shop row as shown; `key` names the item to the caller. */
export interface StationRow {
  /** A community project's row, whose owned state reads Funded (art/projects.md). */
  readonly project?: boolean;
  readonly projectDetails?: string;
  readonly projectFriend?: ProjectFriendView;
  readonly glyph: ItemGlyph;
  /** The source row group, independent of the station’s pane assignment. */
  readonly group: "ammo" | "items" | "paint";
  readonly key: string;
  readonly level: string;
  readonly name: string;
  readonly price: number | null;
  readonly requiresWeapon?: UpgradeWeapon;
  readonly reason?: string;
  readonly state: StationRowState;
  readonly tier?: number;
}

export type StationRequest =
  | ({
      /** The primary action's label: Buy or Donate. */
      readonly action: string;
      readonly item?: ItemDetail | UpgradeableItemDetail;
      readonly title: string;
    } & (
      | { readonly kind: "confirm"; readonly price: number }
      | {
          readonly kind: "inspect";
          /** This item is owned or its stock slot has already been purchased. */
          readonly owned?: true;
          readonly price: number | null;
          readonly reason: string;
        }
    ))
  | { readonly kind: "refused" };

/** A station without an authored keeper offers its menu without attributed speech. */
export function stationWelcome(
  title: string,
  greeting: StationGreeting | null,
): {
  readonly speaker: DialogueSpeaker | undefined;
  readonly text: DialogueText;
  readonly title: string;
} {
  const line = greeting?.line ?? "";
  const payout = greeting?.chartPayout;
  return {
    speaker: greeting
      ? {
          displayName: greeting.displayName,
          portraitName: keeperName(greeting.keeper),
        }
      : undefined,
    text: payout
      ? {
          icons: [
            {
              end: payout[1],
              icon: "stardust",
              start: payout[0],
              visibleText: line.slice(...payout).replace(/ Stardust$/u, ""),
            },
          ],
          text: line,
        }
      : line,
    title,
  };
}

export interface StationOptions {
  /** Accept takes an offer at once; false refuses it while Ada holds a job. */
  readonly acceptJob: (id: string) => boolean;
  /** Why Accept refuses while the galaxy's slot is taken: a job or an activity holds it. */
  readonly busyLine: () => string;
  readonly balance: () => { readonly ore: number; readonly stardust: number };
  readonly buy: (key: string) => void;
  readonly exchange: ExchangePort;
  readonly dropJob: () => void;
  /** The docked station keeper's line on show, or null for the generic welcome. */
  readonly greeting: () => StationGreeting | null;
  readonly isJobTracked: (id: string) => boolean;
  readonly jobs: () => readonly StationJob[];
  readonly labels: StationLabels;
  readonly reducedMotion: () => boolean;
  readonly request: (key: string) => StationRequest;
  readonly rows: (catalog: "projects") => readonly StationRow[];
  readonly services: () => StationServices | null;
  /** Approved groups in display order, including any independently eligible story offer in its pane. */
  /** The docked station’s ordered Shop panes, or undefined when it offers no Shop. */
  readonly shopGroups: () => StationShopGroups | undefined;
  readonly stationTitle: () => string | undefined;
  /** Supplies the eligible current dock visit, including any due dialogue. */
  readonly talk?: () => StationTalkVisit | null;
  readonly toggleJobTracking: (id: string) => void;
  readonly undock: () => void;
}

/**
 * One step back: a confirm returns to the card under it, the service pages return to the station
 * card, and only the station card's exits undock.
 */
export function stationBack(view: StationView, confirming: boolean): StationView | "undock" {
  if (confirming) {
    return view;
  }
  return view === "card" ? "undock" : "card";
}

/**
 * The Jobs pane's rows: the board's first JOB_TUNING.paneRows rows in its order (quests.md "Job
 * board"), or only the held row while undocked. Projects use their own page and take no rows; an
 * offer beyond the cap stays on the board.
 */
export function stationJobsRows(
  services: StationServices | null,
  jobs: readonly StationJob[],
): StationJob[] {
  const shown = services ? jobs : jobs.filter((job) => job.state === "held");
  return shown.slice(0, JOB_TUNING.paneRows);
}

function jobGlyph(type: string): ItemGlyph {
  return huntsShip(type)
    ? { kind: "mask", path: uiIconUrl(BOUNTY_GLYPH) }
    : { key: `icon-job-${jobArtKind(type)}`, kind: "stateVector" };
}

function well(glyph: ItemGlyph, { tier }: { tier?: number | undefined } = {}): HTMLElement {
  const node = document.createElement("span");
  node.className = "ada-well";
  node.append(createStationItemIcon(glyph));
  if (tier !== undefined) {
    const pips = createLevelPips(document, "regular", tier);
    if (!pips.hidden) {
      pips.classList.add("ada-shop-tier-pips");
      node.append(pips);
    }
  }
  return node;
}

function prose(className: string, text: DialogueText, lead?: string): HTMLParagraphElement {
  const node = createCardNote();
  node.classList.add(...className.split(" "));
  setProseText(node, text, lead);
  return node;
}

/**
 * The docked station card, its shop and the buy confirm, following Archie's Pet shop on
 * the shared card builder: Gear and Ammo panes, Owned rows, a confirm naming the item and the
 * balance left after, and the shared refusal for an item Ada cannot afford. Back (the X,
 * an outside tap or Escape) cancels the confirm, leaves the shop, and on the station card
 * undocks.
 */
export function createStationView(parent: HTMLElement, options: StationOptions) {
  const { labels } = options;
  const actions = adaActions(parent);
  function rowTrailing(
    { className, text }: { className: string; text: string },
    badge?: HTMLElement,
  ): HTMLSpanElement {
    const slot = document.createElement("span");
    slot.className = "ada-shop-slot";
    const trailing = document.createElement("span");
    trailing.className = className;
    const label = document.createElement("span");
    label.textContent = text;
    trailing.append(label);
    if (badge) {
      slot.append(badge);
    }
    slot.append(trailing);
    return slot;
  }
  let disposed = false;
  const audit = (scope: HTMLElement) => {
    try {
      actions.assertBound(scope);
    } catch (error) {
      scope.hidden = true;
      throw error;
    }
  };
  const bindings: { dispose(): void }[] = [];
  const shopBindings: typeof bindings = [];
  const jobBindings: typeof bindings = [];
  const projectBindings: typeof bindings = [];
  const clearBindings = (group: typeof bindings) => {
    for (const binding of group.splice(0)) {
      binding.dispose();
    }
  };
  const canUse = (element: HTMLButtonElement): boolean =>
    !disposed &&
    open &&
    parent.contains(element) &&
    inCurrentView(parent, element) &&
    !element.hidden &&
    !element.closest("[hidden], [inert]");
  const createRowButton = (run: (button: HTMLButtonElement) => void) => {
    const kit = actions.button({
      appearance: { layout: "caller" },
      content: { kind: "text", label: labels.shop },
      getAction: (button) =>
        !button.disabled && canUse(button) ? { activate: () => run(button) } : null,
      getState: (button) => ({
        availability: button.hidden
          ? { kind: "omitted" }
          : button.disabled
            ? { kind: "disabled" }
            : { kind: "available" },
      }),
    });
    const button = kit.element;
    // The row layout provides its own name, face and direct children.
    button.replaceChildren();
    return { button, dispose: kit.dispose };
  };
  const textAction = (
    label: string,
    role: "primary" | "secondary",
    run: () => void,
    actionId?: string,
    blockedReason?: () => string | undefined,
  ) => {
    const availability = (button: HTMLButtonElement): NonNullable<ButtonState["availability"]> => {
      if (button.disabled) {
        return { kind: "disabled" };
      }
      if (button.hidden) {
        return { kind: "omitted" };
      }
      const reason = blockedReason?.();
      return reason === undefined ? { kind: "available" } : { kind: "unavailable", reason };
    };
    const action = actions.button({
      appearance: ADA_FACED_TEXT_BUTTON,
      content: { kind: "text", label },
      getAction: (button) => (canUse(button) ? { activate: run } : null),
      getState: (button) => ({ availability: availability(button) }),
      ...(blockedReason
        ? {
            onUnavailable: (): void => {
              refuse(action.element, options.reducedMotion());
            },
          }
        : {}),
    });
    const button = action.element;
    if (actionId !== undefined) {
      button.dataset.action = actionId;
    }
    button.classList.toggle(LEAVE_MARK, actionId === "undock");
    button.classList.toggle(HEART_MARK, actionId === "open-projects");
    bindings.push(action);
    setButtonRole(role, button);
    return action;
  };
  const modal = document.createElement("div");
  modal.className = "ada-modal";
  modal.dataset.station = "";
  modal.hidden = true;
  const confirmModal = document.createElement("div");
  confirmModal.className = "ada-modal";
  confirmModal.dataset.stationConfirm = "";
  confirmModal.hidden = true;

  const closeControl = (action: string) => {
    const close = createStandardCloseAction(parent, action, labels.close, {
      current: canUse,
      run: () => back(),
    });
    bindings.push(close);
    return close.element;
  };
  // Every Station page is a Large Kit card that fills the content rect's height: the balances in
  // its header's start slot, the title centred, and the services and Undock in its pinned footer.
  // Only the shown page lays out, so the balances and the footer's faces move to it.
  const menuButtons = new Map<StationMenuButton, HTMLButtonElement>();
  const pageCard = (
    id: string,
    dialog: string,
    title: string,
    close: HTMLButtonElement,
  ): KitCard => {
    const page: KitCard = createKitCard(
      document,
      close,
      {
        fill: true,
        // The services are a navigation row: they stay at the left edge and Undock at the right
        // whatever the count, so the footer never shifts between pages.
        footerAlign: "edges",
        footerRowGap: fitStationFooterGap,
        id,
        insets: { bottom: STATION_FOOTER.bottom },
        size: "large",
        start: () => balances,
        title,
      },
      (): readonly FooterAction[] =>
        [...menuButtons]
          .filter(([, button]) => button.parentElement?.parentElement === page.footer)
          .map(([key, button]) => ({ button, role: key === "undock" ? "primary" : "secondary" })),
    );
    page.card.dataset.dialog = dialog;
    page.card.classList.add("ada-station-page");
    page.footer.classList.add("ada-station-footer");
    return page;
  };
  const stationCard = pageCard(
    "ada-station-card",
    "station",
    labels.station,
    closeControl("station-back"),
  );
  // The keeper's line and Talk's choices: the dialogue panel's content in the Station card's
  // body, which owns its close X.
  const talkPaging = createDialoguePaging(
    { appearance: ADA_FACED_TEXT_BUTTON, next: "primary" },
    parent,
  );
  const panel = createDialoguePanel({ paging: talkPaging, title: labels.station });
  panel.card.className = "ada-story-panel ada-dialogue-panel ada-station-talk";
  stationCard.body.append(panel.card);
  const showWelcome = () => {
    const welcome = stationWelcome(options.stationTitle() ?? labels.station, options.greeting());
    panel.showLine(welcome.speaker, welcome.text);
  };
  const readTalk = () => (options.talk && options.services() ? options.talk() : null);
  const talk =
    options.talk &&
    createStationTalk(parent, panel, talkPaging, readTalk, canUse, audit, showWelcome, () =>
      finishTalk(),
    );
  const balances = document.createElement("div");
  balances.className = "ada-station-balances";
  const balanceParts = {
    ore: document.createElement("span"),
    stardust: document.createElement("span"),
  };
  for (const key of ["stardust", "ore"] as const) {
    const part = balanceParts[key];
    part.dataset.balance = key;
    balances.append(part);
  }
  // The payout notice over the shown page's top edge; it takes no input.
  const notice = document.createElement("div");
  notice.className = "ada-station-notice";
  notice.setAttribute("role", "status");
  let noticeText = "";
  // The services and Undock; the shown page's Kit footer holds their faces in screen order.
  const menuFaces = document.createElement("div");
  const menuActions: Record<StationMenuButton, () => void> = {
    exchange: () => showExchange(),
    jobs: () => showJobs(),
    projects: () => showProjects(),
    shop: () => showShop(),
    talk: () => showTalk(),
    undock: options.undock,
  };
  // A hidden service hides its face, so the footer leaves it no room; the faces move to the shown
  // page's footer, which arranges them in screen order.
  const placeMenu = (page: KitCard) => {
    for (const button of menuButtons.values()) {
      const face = button.parentElement!;
      face.hidden = button.hidden;
      if (face.parentElement !== page.footer) {
        page.footer.append(face);
      }
    }
  };
  const menuLayout = mountLayout<StationMenuSchema>(
    {
      components: {
        button: {
          create(initial) {
            const action = textAction(
              initial.label,
              initial.role,
              menuActions[initial.id],
              initial.actionId,
            );
            const button = action.element;
            menuButtons.set(initial.id, button);
            return {
              dispose() {},
              element: createFooterFace(button),
              slots: {},
              update(data) {
                action.setContent({ kind: "text", label: data.label });
              },
            };
          },
          slots: [],
        },
        stationMenu: {
          create() {
            return {
              dispose() {},
              element: menuFaces,
              slots: { controls: menuFaces },
              update() {},
            };
          },
          slots: ["controls"],
        },
      },
      host: document.createElement("div"),
    },
    stationMenuTree({
      ...labels,
      exchange: EXCHANGE_COPY.title,
      ...(talk && { talk: CONTENT.labels.talk }),
    }),
  );
  const undock = menuButtons.get("undock")!;
  const openShop = menuButtons.get("shop")!;
  const openJobs = menuButtons.get("jobs")!;
  const openProjects = menuButtons.get("projects")!;
  const openExchange = menuButtons.get("exchange")!;
  const openTalk = menuButtons.get("talk");
  // Talk opens on the conversation due there. A finished one it keeps waits for a press, so the
  // keeper's welcome shows on docking.
  let talkOpen = false;
  /** The conversation Done closed in this visit, which then waits for a press too. */
  let talkLeft: string | undefined;
  const talkDue = (): boolean => {
    const panel = readTalk()?.panel;
    return Boolean(panel && !panel.finished && panel.context !== talkLeft);
  };
  const focusWelcome = () =>
    focusDefault(
      openTalk && !openTalk.hidden && talkDue()
        ? openTalk
        : !openShop.hidden
          ? openShop
          : !openJobs.hidden
            ? openJobs
            : !openProjects.hidden
              ? openProjects
              : openExchange,
    );

  const shopCard = pageCard("ada-station-shop", "shop", labels.shop, closeControl("shop-back"));
  shopCard.frame.hidden = true;
  const shopStock = document.createElement("div");
  shopStock.className = "ada-station-panes";
  shopStock.setAttribute("data-card-contents", "");
  shopCard.body.setAttribute("data-shop-stock", "");
  // The stock clips its overflow, so the focus ring draws inside each row's edge.
  setFocusRingInset(true, shopCard.body);
  shopCard.body.append(shopStock);
  const exchangeCard = pageCard(
    "ada-station-exchange",
    "exchange",
    EXCHANGE_COPY.title,
    closeControl("exchange-back"),
  );
  exchangeCard.frame.hidden = true;
  const exchange = createExchangeView(
    parent,
    exchangeCard.body,
    options.exchange,
    options.reducedMotion,
    () => render(),
  );

  let confirm: StationConfirmation | null = null;
  const confirmClose = closeControl("confirm-cancel-x");
  let confirmationRefusal: string | undefined;
  const cancelAction = textAction(labels.back, "secondary", () => back(), "confirm-cancel");
  const cancel = cancelAction.element;
  const buyAction = textAction(
    labels.confirmBuy,
    "primary",
    () => buyConfirmed(),
    "confirm-buy",
    () => confirmationRefusal,
  );
  const buy = buyAction.element;
  const dropCancel = textAction(labels.back, "secondary", () => back(), "drop-cancel").element;
  const dropAction = textAction(
    labels.jobDrop,
    "primary",
    () => dropConfirmed(),
    "drop-confirm",
    () => {
      const pending = confirm;
      return pending && "drop" in pending && canDrop(pending.drop) ? undefined : options.busyLine();
    },
  );
  const trackContract = textAction(
    trackingLabel(false),
    "secondary",
    () => toggleContractTracking(),
    "drop-track-contract",
  );
  const cancelFace = createFooterFace(cancel);
  const buyFace = createFooterFace(buy);
  const buyFaces = [cancelFace, buyFace];
  const fundedFaces = [cancelFace];
  const dropCancelFace = createFooterFace(dropCancel);
  const dropFace = createFooterFace(dropAction.element);
  const dropFaces = [dropCancelFace, dropFace];
  const contractDropFaces = [dropCancelFace, createFooterFace(trackContract.element), dropFace];
  let confirmationFaces = buyFaces;
  const confirmCard = createKitCard(
    document,
    confirmClose,
    {
      footerRowGap: (context, visible) =>
        confirm && "drop" in confirm && confirm.trackable
          ? fitStationFooterGap(context, visible)
          : undefined,
      id: "ada-station-confirm",
      size: "small",
      title: "",
      titlePlacement: ({ firstInkTop, titleHeight }) => {
        const { bodyTop, titleTop } = cardHeaderLayout(true, firstInkTop, titleHeight);
        const inset = Math.max(0, Math.floor((bodyTop - titleHeight) / 2));
        return { inkOffset: Math.round(titleTop) - inset, inset };
      },
    },
    () => presentedFooterActions(confirmCard.footer),
  );
  confirmCard.card.dataset.dialog = "confirm";
  confirmCard.card.removeAttribute("aria-labelledby");
  const confirmActions = confirmCard.footer;
  confirmActions.append(...buyFaces);

  const fitConfirmation = (): void => {
    const title = confirmCard.title.children[1];
    if (confirmModal.hidden || !(title instanceof HTMLElement)) {
      return;
    }
    // A wrapped label normally takes all available room in the flex heading. Fit it to
    // its longest drawn line so that the visible glyph and title stay centred together.
    title.style.removeProperty("max-inline-size");
    confirmCard.fit();
    const axis = readFrameTurn(title.ownerDocument.documentElement) === 0 ? "width" : "height";
    const range = document.createRange();
    range.selectNodeContents(title);
    const width = Math.max(0, ...Array.from(range.getClientRects(), (line) => line[axis]));
    if (width > 0) {
      title.style.setProperty("max-inline-size", units(Math.ceil(width / readViewUnit(title))));
      confirmCard.fit();
    }
  };

  // The Jobs and Projects pages each hold one full-width pane: its heading with the Stardust
  // direction hint, then its rows (art/layout.md "Job board row").
  const boardPage = (
    page: KitCard,
    list: HTMLElement,
    label: string,
    hintText: string,
    spoken: string | undefined,
    category: "job" | "project",
  ): HTMLElement => {
    page.frame.hidden = true;
    const board = document.createElement("div");
    board.className = "ada-station-board";
    board.setAttribute("data-card-contents", "");
    const pane = document.createElement("section");
    pane.setAttribute("data-card-contents", "");
    const heading = document.createElement("h3");
    heading.textContent = label;
    heading.style.color = TASK_COLORS[category];
    heading.setAttribute("aria-label", spoken ?? label);
    const hint = document.createElement("span");
    hint.className = "ada-station-pane-hint";
    hint.setAttribute("aria-hidden", "true");
    hint.textContent = hintText;
    heading.append(hint);
    pane.append(heading, list);
    board.append(pane);
    page.body.append(board);
    return board;
  };
  const jobsCard = pageCard("ada-station-jobs", "jobs", labels.jobs, closeControl("jobs-back"));
  const jobList = document.createElement("div");
  jobList.className = "ada-job-list";
  const jobsBoard = boardPage(
    jobsCard,
    jobList,
    labels.jobs,
    CONTENT.labels.jobsEarnStardustHint,
    CONTENT.labels.jobsEarnStardust,
    "job",
  );
  const projectsCard = pageCard(
    "ada-station-projects",
    "projects",
    labels.communityProjects,
    closeControl("projects-back"),
  );
  const projectList = document.createElement("div");
  projectList.className = "ada-station-projects";
  const projectsBoard = boardPage(
    projectsCard,
    projectList,
    labels.communityProjects,
    CONTENT.labels.projectsDonateStardustHint,
    CONTENT.labels.projectsDonateStardust,
    "project",
  );

  const views = {
    card: stationCard,
    exchange: exchangeCard,
    jobs: jobsCard,
    projects: projectsCard,
    shop: shopCard,
  };
  for (const parts of Object.values(views)) {
    modal.append(parts.frame);
  }
  placeMenu(stationCard);
  confirmModal.append(confirmCard.frame);
  let stationLayer: ReturnType<typeof createModalLayer>;
  let confirmationLayer: ReturnType<typeof createModalLayer>;

  let open = false;
  let view: StationView = "card";
  const configuredStock = () => {
    const groups = options.services() ? options.shopGroups() : undefined;
    if (groups) {
      const offers = groups.flatMap((group) => group.offers);
      if (
        groups.length !== 2 ||
        groups[0].category === groups[1].category ||
        groups.some((group) => group.offers.length > 4) ||
        offers.some((offer) => offer.project) ||
        new Set(offers.map((offer) => offer.key)).size !== offers.length
      ) {
        throw new Error("Shop requires two distinct groups of up to four unique offers");
      }
    }
    return groups?.some((group) => group.offers.length > 0) ? groups : undefined;
  };
  const liveRows = (catalog: RowCatalogue): readonly StationRow[] => {
    if (catalog === "projects") {
      return options.services()?.projects ? options.rows(catalog) : [];
    }
    return configuredStock()?.flatMap((group) => group.offers) ?? [];
  };
  const focusShop = (key: string, index = 0): void => {
    const rows = [...shopStock.querySelectorAll<HTMLButtonElement>("button")].filter(
      (row) => !row.disabled,
    );
    if (rows.length === 0) {
      focusTarget(openShop);
      return;
    }
    const next =
      rows.find((row) => row.dataset.item === key) ?? rows[clampIndex(rows.length, index)];
    focusTarget(next ?? openShop);
  };

  let pressDialog: HTMLElement | undefined;
  let confirmationDialog: HTMLElement | undefined;
  let leavePress: (() => void) | undefined;
  let leaveConfirmation: (() => void) | undefined;
  const syncPressView = () => {
    const next = open && !disposed ? views[view].card : undefined;
    const nextConfirmation = open && !disposed && confirm ? confirmCard.card : undefined;
    if (next !== pressDialog) {
      if (next) {
        audit(next);
      }
      leaveConfirmation?.();
      leaveConfirmation = undefined;
      confirmationDialog = undefined;
      leavePress?.();
      pressDialog = next;
      leavePress = next
        ? stationLayer.open(
            { backdrop: modal, besidePlay: true, close: () => back(), isolation: "dialog" },
            next,
          )
        : undefined;
    }
    if (nextConfirmation !== confirmationDialog) {
      if (nextConfirmation === confirmCard.card) {
        audit(nextConfirmation);
      }
      leaveConfirmation?.();
      confirmationDialog = nextConfirmation;
      leaveConfirmation = nextConfirmation
        ? confirmationLayer.open(
            {
              backdrop: confirmModal,
              besidePlay: true,
              close: () => back(),
              isolation: "dialog",
            },
            nextConfirmation,
          )
        : undefined;
    }
  };

  const renderBalances = (): void => {
    const balance = options.balance();
    for (const key of ["stardust", "ore"] as const) {
      const part = balanceParts[key];
      part.textContent = String(balance[key]);
      part.setAttribute("aria-label", `${balance[key]} ${CONTENT.labels[key]}`);
    }
  };

  const shopLayouts: { dispose(): void }[] = [];
  const rowElement = (row: StationRow, catalog: RowCatalogue): HTMLButtonElement => {
    const control = createRowButton((node) => {
      const liveRow = liveRows(catalog).find((item) => item.key === row.key);
      if (!liveRow) {
        render();
        return;
      }
      if (liveRow.project) {
        openProject(liveRow, node);
        return;
      }
      const request = options.request(row.key);
      if (request.kind === "refused") {
        refuse(node, options.reducedMotion());
        return;
      }
      openConfirm(liveRow, request, node);
    });
    const node = control.button;
    (row.project ? projectBindings : shopBindings).push(control);
    const host = document.createElement("div");
    const layout = mountLayout<StationShopRowSchema>(
      {
        components: {
          friend: {
            create: ({ portrait }) => ({
              dispose() {},
              element: createFriendFace(portrait, PROJECT_FRIEND.row.art),
              slots: {},
              update() {},
            }),
            slots: [],
          },
          name: {
            create(initial) {
              const name = document.createElement("span");
              name.className = "ada-shop-name";
              const title = document.createElement("span");
              title.textContent = initial.title;
              name.append(title);
              if (initial.level) {
                const level = document.createElement("span");
                level.className = "ada-shop-level";
                level.textContent = initial.level;
                name.append(level);
              }
              if (initial.reason) {
                const reason = document.createElement("span");
                reason.className = "ada-shop-level ada-shop-reason";
                reason.textContent = initial.reason;
                name.append(reason);
              }
              return { dispose() {}, element: name, slots: {}, update() {} };
            },
            slots: [],
          },
          row: {
            create(initial) {
              node.classList.add("ada-shop-row");
              node.dataset.item = initial.id;
              node.dataset.state = initial.state;
              // Unaffordable projects open an inspection with Donate disabled.
              if (initial.requiresWeapon !== undefined) {
                node.dataset.requiresWeapon = initial.requiresWeapon;
              }
              node.setAttribute("aria-label", initial.ariaLabel);
              return { dispose() {}, element: node, slots: { parts: node }, update() {} };
            },
            slots: ["parts"],
          },
          trailing: {
            create(initial) {
              return { dispose() {}, element: rowTrailing(initial), slots: {}, update() {} };
            },
            slots: [],
          },
          well: {
            create(initial) {
              const element = well(initial.glyph, { tier: initial.tier });
              return { dispose() {}, element, slots: {}, update() {} };
            },
            slots: [],
          },
        },
        host,
      },
      stationShopRowTree(
        {
          ...labels,
          projectContribution: CONTENT.labels.projectContribution,
          stardust: CONTENT.labels.stardust,
        },
        row,
      ),
    );
    (row.project ? projectLayouts : shopLayouts).push(layout);
    if (row.project) {
      node.style.setProperty("--station-task-accent", TASK_COLORS.project);
    }
    return node;
  };

  const renderShop = (groups: StationShopGroups): void => {
    const previousBindings = shopBindings.splice(0);
    const previousLayouts = shopLayouts.splice(0);
    try {
      const sections = groups.map((group) => {
        const section = document.createElement("section");
        section.setAttribute("data-card-contents", "");
        section.dataset.stockGroup = group.category;
        const heading = document.createElement("h3");
        heading.textContent = group.label;
        const rows = document.createElement("div");
        rows.className = "ada-stock-rows";
        rows.append(...group.offers.map((offer) => rowElement(offer, "shop")));
        section.append(heading, rows);
        audit(section);
        return section;
      });
      shopStock.style.setProperty(
        "--ada-station-row-count",
        String(Math.max(...groups.map(({ offers }) => offers.length))),
      );
      shopStock.replaceChildren(...sections);
      audit(shopCard.frame);
    } catch (error) {
      shopCard.frame.hidden = true;
      clearBindings(shopBindings);
      for (const layout of shopLayouts.splice(0)) {
        layout.dispose();
      }
      throw error;
    } finally {
      clearBindings(previousBindings);
      for (const layout of previousLayouts) {
        layout.dispose();
      }
    }
  };

  const jobLayouts: { dispose(): void }[] = [];
  const projectLayouts: { dispose(): void }[] = [];
  const jobElement = (job: StationJob): HTMLButtonElement => {
    const control = createRowButton((node) => {
      const services = options.services();
      const liveJob = options.jobs().find((item) => item.id === job.id);
      if (!liveJob || !stationJobsShown(services)) {
        render();
        return;
      }
      if (liveJob.state === "held") {
        openDrop(liveJob, node);
      } else if (liveJob.state !== "dropped") {
        openJob(liveJob, node);
      }
    });
    const node = control.button;
    node.disabled = job.state === "dropped";
    jobBindings.push(control);
    const host = document.createElement("div");
    jobLayouts.push(
      mountLayout<StationJobRowSchema>(
        {
          components: {
            mark: {
              create(initial) {
                const badge = initial.tracked
                  ? createTrackedBadge(document, TASK_COLORS.job, true)
                  : undefined;
                return {
                  dispose() {},
                  element: rowTrailing(initial, badge),
                  slots: {},
                  update() {},
                };
              },
              slots: [],
            },
            name: {
              create(initial) {
                const name = document.createElement("span");
                name.className = "ada-shop-name";
                const title = document.createElement("span");
                const detail = document.createElement("span");
                title.textContent = initial.title;
                detail.className = "ada-shop-level";
                if (initial.repeatable) {
                  const type = document.createElement("span");
                  type.className = "ada-job-detail-type";
                  setProseText(type, "", initial.lead);
                  type.append(" · ");
                  const mark = createRepeatableMark(document, initial.repeatable);
                  const markLabel = document.createElement("span");
                  markLabel.textContent = initial.repeatable;
                  mark.replaceChildren(markLabel);
                  mark.setAttribute("aria-hidden", "true");
                  detail.classList.add("ada-job-detail");
                  detail.append(type, mark);
                } else {
                  setProseText(detail, initial.detail, initial.lead);
                }
                name.append(title, detail);
                return { dispose() {}, element: name, slots: {}, update() {} };
              },
              slots: [],
            },
            row: {
              create(initial) {
                node.classList.add("ada-shop-row", "ada-job-row");
                node.dataset.job = initial.id;
                node.style.setProperty("--station-task-accent", TASK_COLORS.job);
                node.dataset.state = initial.state;
                node.setAttribute("aria-label", initial.ariaLabel);
                return { dispose() {}, element: node, slots: { parts: node }, update() {} };
              },
              slots: ["parts"],
            },
            well: {
              create(initial) {
                const glyph = createStationItemIcon(jobGlyph(initial.glyphType));
                glyph.classList.add("ada-job-glyph");
                glyph.dataset.type = initial.glyphType;
                const jobWell = document.createElement("span");
                jobWell.className = "ada-well";
                jobWell.append(glyph);
                return { dispose() {}, element: jobWell, slots: {}, update() {} };
              },
              slots: [],
            },
          },
          host,
        },
        stationJobRowTree(
          labels,
          job,
          job.state === "held" && job.kind === "job" && options.isJobTracked(job.id),
        ),
      ),
    );
    return node;
  };

  // Replaces a board page's rows, disposing the replaced rows' bindings and layouts once the new
  // rows are audited, or the new ones and the page on a failed audit.
  const renderBoard = (
    page: KitCard,
    board: HTMLElement,
    list: HTMLElement,
    rowBindings: typeof bindings,
    layouts: { dispose(): void }[],
    rows: () => HTMLButtonElement[],
  ): void => {
    const previousBindings = rowBindings.splice(0);
    const previousLayouts = layouts.splice(0);
    try {
      const shown = rows();
      board.style.setProperty("--ada-station-row-count", String(shown.length));
      for (const row of shown) {
        audit(row);
      }
      list.replaceChildren(...shown);
      audit(page.frame);
    } catch (error) {
      page.frame.hidden = true;
      clearBindings(rowBindings);
      for (const layout of layouts.splice(0)) {
        layout.dispose();
      }
      throw error;
    } finally {
      clearBindings(previousBindings);
      for (const layout of previousLayouts) {
        layout.dispose();
      }
    }
  };
  const renderJobs = (): void =>
    renderBoard(jobsCard, jobsBoard, jobList, jobBindings, jobLayouts, () =>
      stationJobsRows(options.services(), options.jobs()).map(jobElement),
    );
  const renderProjects = (): void =>
    renderBoard(projectsCard, projectsBoard, projectList, projectBindings, projectLayouts, () =>
      liveRows("projects").map((row) => rowElement(row, "projects")),
    );

  const focusRow = (list: HTMLElement, fallback: HTMLButtonElement, id?: string): void => {
    const rows = [...list.querySelectorAll<HTMLButtonElement>("button")].filter(
      (row) => !row.matches(":disabled"),
    );
    focusTarget(
      rows.find((row) => (row.dataset.job ?? row.dataset.item) === id) ?? rows[0] ?? fallback,
    );
  };
  const focusJobs = (id?: string): void => focusRow(jobList, openJobs, id);
  const focusProjects = (id?: string): void => focusRow(projectList, openProjects, id);

  const refreshTalk = (): void => {
    const visit = readTalk();
    if (openTalk) {
      openTalk.hidden = visit === null;
    }
    talkOpen ||= talkDue();
    if (view === "card" && !(talkOpen && talk?.render(visit))) {
      showWelcome();
    }
  };
  const render = (): void => {
    const groups = configuredStock();
    stationCard.setTitle(options.stationTitle() ?? labels.station);
    openShop.hidden = !groups;
    openJobs.hidden = !stationJobsShown(options.services());
    openProjects.hidden = !stationProjectsShown(options.services());
    if (view !== "card" && view !== "exchange" && menuButtons.get(view)!.hidden) {
      closeConfirm();
      view = "card";
    }
    refreshTalk();
    renderBalances();
    for (const [id, parts] of Object.entries(views)) {
      parts.frame.hidden = id !== view;
    }
    for (const [id, button] of menuButtons) {
      // The keeper's welcome shares the card with Talk and belongs to no service.
      const current = id === "talk" ? view === "card" && talkOpen : id === view;
      button.setAttribute("aria-current", current ? "page" : "false");
    }
    // Pink while a project here is unfunded, except as the current tab (art/controls.md "Project
    // face").
    openProjects.classList.toggle(
      "ada-project-face",
      view !== "projects" && liveRows("projects").some(({ state }) => state !== "owned"),
    );
    const parts = views[view];
    if (noticeText) {
      parts.card.append(notice);
    }
    placeMenu(parts);
    if (view === "shop" && groups) {
      renderShop(groups);
    } else if (view === "jobs") {
      renderJobs();
    } else if (view === "projects") {
      renderProjects();
    } else if (view === "exchange") {
      exchange.render();
    }
    parts.fit();
    if (view === "card") {
      panel.fit();
    }
    syncPressView();
  };

  const stardustLine = (amount: Extract<StationDetailAmount, { kind: "stardust" }>) => {
    const line = document.createElement("div");
    line.className = "ada-confirm-stardust";
    line.dataset.inkTop = "0";
    const visible = document.createElement("span");
    visible.className = "ada-confirm-stardust-amount";
    visible.setAttribute("aria-hidden", "true");
    setDialogueText(
      visible,
      authoredDialogue(`${amount.label}: `, {
        icon: "stardust",
        text: `${amount.sign}${amount.value}`,
      }).inlineText,
    );
    const spoken = document.createElement("span");
    spoken.className = "ada-confirm-stardust-spoken ui-visually-hidden";
    spoken.textContent = `${amount.label}: ${amount.spoken}`;
    line.append(visible, spoken);
    return line;
  };

  let upgradeContent: ReturnType<typeof mountDetailContent> | undefined;
  const showConfirmation = (pending: StationConfirmation, detail: StationDetail): void => {
    const drop = "drop" in pending;
    const faces = drop
      ? pending.trackable
        ? contractDropFaces
        : dropFaces
      : detail.action === undefined
        ? fundedFaces
        : buyFaces;
    if (faces !== confirmationFaces) {
      confirmActions.replaceChildren(...faces);
      confirmationFaces = faces;
    }
    confirm = pending;
    if ("job" in pending) {
      confirmCard.card.dataset.job = pending.job;
    } else if ("drop" in pending) {
      confirmCard.card.dataset.job = pending.drop;
    } else {
      delete confirmCard.card.dataset.job;
    }
    syncTrackedTitleBadge(confirmCard.title, null);
    confirmationRefusal = detail.reason;
    buy.disabled =
      "catalog" in pending && pending.catalog === "projects" && pending.projectAmount === undefined;
    confirmCard.frame.hidden = false;
    confirmCard.body.classList.toggle("ada-detail-body", detail.upgrade !== undefined);
    if (!detail.upgrade) {
      const icon = well(detail.glyph, { tier: detail.tier });
      icon.setAttribute("aria-hidden", "true");
      renderItemDetailHeader(confirmCard.title, detail.title, icon);
    }
    if (detail.iconDisabled ?? detail.reason !== undefined) {
      confirmCard.title.dataset.state = "unaffordable";
    } else {
      delete confirmCard.title.dataset.state;
    }
    confirmCard.card.setAttribute("aria-label", detail.title);
    if ("drop" in pending && pending.trackable) {
      refreshContractLabel(pending.drop);
    }

    const content: HTMLElement[] = [];
    if (detail.levelSubtitle) {
      content.push(createItemLevelSubtitle(detail.levelSubtitle));
    }
    if (detail.upgrade) {
      const description = prose("ada-card-note", "");
      const maxed = prose("ada-detail-maxed", "");
      const quantity = document.createElement("div");
      renderUpgradeableItemDetail(
        { description, maxed, quantity, title: confirmCard.title },
        detail.upgrade,
      );
      content.push(description, maxed, quantity);
    }
    if (detail.description) {
      const description = detail.description;
      content.push(
        "item" in description
          ? itemDetailProse(description.item)
          : prose(
              description.emphasis ? "ada-confirm-about ada-confirm-emphasis" : "ada-confirm-about",
              description.text,
              description.lead,
            ),
      );
    }
    if (detail.brief) {
      content.push(prose("ada-confirm-about", detail.brief));
    }
    if (detail.friend) {
      content.push(createProjectFriend(detail.friend));
    }
    if (detail.quantity) {
      const quantity = document.createElement("div");
      renderDetailQuantity(quantity, undefined, detail.quantity);
      content.push(quantity);
    }
    if (detail.amount) {
      if (detail.amount.kind === "stardust") {
        content.push(stardustLine(detail.amount));
      } else {
        const price = document.createElement("div");
        price.className = "ada-confirm-price";
        const { icon, text } = CONFIRM_ITEM.price;
        price.dataset.inkTop = String((text.lineHeight - icon) / 2);
        price.textContent = String(detail.amount.value);
        content.push(price);
      }
    }
    const actionNotice = detail.reason ?? detail.warning;
    if (actionNotice) {
      const notice = prose(
        detail.reason
          ? "ada-confirm-about ada-confirm-reason"
          : "ada-confirm-about ada-confirm-warning",
        actionNotice,
      );
      notice.setAttribute("role", "status");
      content.push(notice);
    }
    const action = drop ? dropAction : buyAction;
    buy.classList.toggle(HEART_MARK, "catalog" in pending && pending.catalog === "projects");
    const project = "catalog" in pending && pending.catalog === "projects";
    if (detail.action !== undefined) {
      action.setContent({ kind: "text", label: detail.action });
    }
    if (project && detail.amount?.kind === "stardust") {
      buy.setAttribute(
        "aria-label",
        fill(CONTENT.labels.donateAmount, { amount: detail.amount.value }),
      );
    }
    upgradeContent?.dispose();
    upgradeContent = undefined;
    if (detail.upgrade) {
      confirmCard.body.replaceChildren();
      upgradeContent = mountDetailContent(confirmCard.body, content);
    } else {
      confirmCard.body.replaceChildren(...content);
    }
    action.refresh();
    cancelAction.refresh();
    audit(confirmCard.card);
    confirmModal.hidden = false;
    syncPressView();
    fitConfirmation();
    focusTarget(drop ? dropCancel : buy.disabled ? cancel : buy);
  };

  const donationAmount = (value: number): StationDetailAmount => ({
    kind: "stardust",
    label: CONTENT.labels.projectContribution,
    sign: "−",
    spoken: fill(CONTENT.labels.stardustAmount, { amount: value }),
    value,
  });

  const openConfirm = (
    row: StationRow,
    request: Exclude<StationRequest, { kind: "refused" }>,
    origin: HTMLElement,
  ) => {
    const requested = request.item;
    const upgrade = requested && "identity" in requested ? requested : undefined;
    const item = requested && !("identity" in requested) ? requested : undefined;
    const title = upgrade ? upgradeDetailTitle(upgrade) : (item?.name ?? request.title);
    showConfirmation(
      { catalog: "shop", key: row.key, origin },
      {
        action: request.action,
        glyph: row.glyph,
        ...(request.kind === "inspect" && request.owned ? { iconDisabled: false } : {}),
        title,
        ...(upgrade ? { upgrade } : {}),
        ...(item?.quantity ? { quantity: item.quantity } : {}),
        levelSubtitle: item?.levelSubtitle,
        tier: row.tier ?? item?.level,
        ...(item?.description.length ? { description: { item: item.description } } : {}),
        ...(request.price === null ? {} : { amount: { kind: "price", value: request.price } }),
        ...(request.kind === "inspect" ? { reason: request.reason } : {}),
      },
    );
  };

  const jobDescription = (job: StationJob): NonNullable<StationDetail["description"]> => ({
    lead: stationJobTypeLabel(job),
    text:
      job.kind === "activity" && job.id === "miningContract"
        ? miningContractOreText(job.detail)
        : job.detail,
  });

  const openJob = (job: StationJob, origin: HTMLElement): void => {
    showConfirmation(
      { job: job.id, origin },
      {
        action: labels.jobAccept,
        amount: {
          kind: "stardust",
          label: labels.questReward,
          sign: "+",
          spoken: job.rewardText,
          value: job.reward,
        },
        brief: job.brief,
        description: jobDescription(job),
        glyph: jobGlyph(job.kind === "activity" ? "activity" : job.type),
        reason: job.state === "busy" ? options.busyLine() : undefined,
        title: job.name ?? job.title,
      },
    );
  };

  const openProject = (row: StationRow, origin: HTMLElement): void => {
    const about = {
      description: { emphasis: true, text: row.projectDetails ?? row.level },
      friend: row.projectFriend,
      glyph: row.glyph,
      title: row.name,
    };
    const pending = { catalog: "projects", key: row.key, origin } as const;
    if (row.state === "owned") {
      showConfirmation(pending, about);
      return;
    }
    const request = options.request(row.key);
    const donation = request.kind === "confirm" ? request.price : undefined;
    const price = donation ?? row.price;
    showConfirmation(
      { ...pending, ...(donation === undefined ? {} : { projectAmount: donation }) },
      {
        ...about,
        action: CONTENT.labels.donate,
        ...(price === null ? {} : { amount: donationAmount(price) }),
        ...(donation === undefined
          ? {
              reason:
                row.state === "unaffordable"
                  ? CONTENT.labels.projectNotEnoughStardust
                  : CONTENT.labels.projectUnavailable,
            }
          : {}),
      },
    );
  };

  const canDrop = (id: string): boolean =>
    stationJobsShown(options.services()) &&
    options.jobs().some((job) => job.id === id && job.state === "held");

  const refreshContractLabel = (id: string): void => {
    const tracked = options.isJobTracked(id);
    trackContract.setContent({ kind: "text", label: trackingLabel(tracked) });
    trackContract.refresh();
    syncTrackedTitleBadge(confirmCard.title, tracked ? TASK_COLORS.job : null);
  };

  const toggleContractTracking = (): void => {
    const pending = confirm;
    if (!pending || !("drop" in pending) || !pending.trackable || !canDrop(pending.drop)) {
      return;
    }
    options.toggleJobTracking(pending.drop);
    if (confirm === pending) {
      refreshContractLabel(pending.drop);
      renderJobs();
      fitConfirmation();
    }
  };

  const openDrop = (job: StationJob, origin: HTMLElement): void => {
    showConfirmation(
      { drop: job.id, origin, trackable: job.kind === "job" },
      {
        action: labels.jobDrop,
        brief: job.brief,
        description: jobDescription(job),
        glyph: jobGlyph(job.kind === "activity" ? "activity" : job.type),
        title: job.name ?? job.title,
        warning: job.dropWarning,
      },
    );
  };

  const closeConfirm = (): void => {
    confirm = null;
    delete confirmCard.card.dataset.job;
    confirmModal.hidden = true;
    syncPressView();
  };

  const dropConfirmed = (): void => {
    const pending = confirm;
    if (!pending || !("drop" in pending) || !canDrop(pending.drop)) {
      return;
    }
    closeConfirm();
    if (!canDrop(pending.drop)) {
      render();
      return;
    }
    options.dropJob();
    if (open) {
      render();
      if (view === "jobs") {
        focusJobs(pending.drop);
      } else {
        focusTarget(openShop.hidden ? undock : openShop);
      }
    }
  };

  const back = (): void => {
    const step = stationBack(view, confirm !== null);
    if (step === "undock") {
      options.undock();
      return;
    }
    if (confirm) {
      const origin = confirm.origin;
      closeConfirm();
      if (origin?.isConnected && !origin.closest("[hidden], [inert]")) {
        focusTarget(origin);
      } else if (view === "jobs") {
        focusJobs(origin?.dataset.job);
      } else if (view === "projects") {
        focusProjects(origin?.dataset.item);
      } else if (view === "shop") {
        focusShop(origin?.dataset.item ?? "");
      }
      return;
    }
    const left = view;
    view = step;
    render();
    const target = left !== "card" ? menuButtons.get(left) : undock;
    if (target) {
      focusTarget(target);
    }
  };

  const showTalk = (): void => {
    if (!openTalk || !readTalk()) {
      return;
    }
    talkOpen = true;
    view = "card";
    render();
    focusTarget(openTalk);
  };
  const finishTalk = (): void => {
    const visit = readTalk();
    talkLeft = visit?.panel?.context;
    visit?.close?.();
    talk?.reset();
    talkOpen = false;
    render();
    focusWelcome();
  };
  const showJobs = (): void => {
    if (!stationJobsShown(options.services())) {
      return;
    }
    view = "jobs";
    render();
    focusTarget(openJobs);
  };
  const showProjects = (): void => {
    if (!stationProjectsShown(options.services())) {
      return;
    }
    view = "projects";
    render();
    focusTarget(openProjects);
  };
  const showExchange = (): void => {
    view = "exchange";
    render();
    focusTarget(openExchange);
  };
  const showShop = (): void => {
    if (!configuredStock()) {
      return;
    }
    view = "shop";
    render();
    focusTarget(openShop);
  };
  const buyConfirmed = (): void => {
    const pending = confirm;
    if (!pending || "drop" in pending) {
      return;
    }
    if ("job" in pending) {
      const live = stationJobsRows(options.services(), options.jobs()).find(
        (row) => row.id === pending.job && (row.state === "offer" || row.state === "busy"),
      );
      if (live && (live.state === "busy" || !options.acceptJob(live.id))) {
        if (open && view === "jobs") {
          openJob({ ...live, state: "busy" }, pending.origin);
          refuse(buy, options.reducedMotion());
        }
        return;
      }
      closeConfirm();
      if (open) {
        render();
        if (view === "jobs") {
          focusJobs(pending.job);
        }
      }
      return;
    }
    const { catalog, key } = pending;
    if (catalog === "projects") {
      const live =
        options.services()?.projects && options.rows("projects").find((row) => row.key === key);
      const request = live && options.request(key);
      if (!request || request.kind !== "confirm") {
        if (live && live.state !== "owned") {
          openProject(live, pending.origin);
        } else {
          back();
          render();
        }
        return;
      }
      if (live && request.price !== pending.projectAmount) {
        openProject(live, pending.origin);
        return;
      }
    } else {
      const row = liveRows("shop").find((offer) => offer.key === key);
      if (row) {
        const request = options.request(key);
        if (request.kind !== "confirm") {
          if (request.kind === "inspect") {
            openConfirm(row, request, pending.origin);
          }
          refuse(buy, options.reducedMotion());
          return;
        }
      }
    }
    const shopIndex = [...shopStock.querySelectorAll<HTMLButtonElement>("button")]
      .filter((row) => !row.disabled)
      .indexOf(pending.origin as HTMLButtonElement);
    closeConfirm();
    if (liveRows(catalog).some((row) => row.key === key && row.requiresWeapon === undefined)) {
      options.buy(key);
    }
    if (open) {
      render();
      if (view === "projects") {
        focusProjects(key);
      } else if (view === "shop") {
        focusShop(key, shopIndex);
      }
    }
  };

  // A drag inside a row list, from any row, must not activate the row or list under its release.
  // The guards hold document listeners, so they exist only while the station is open. They
  // measure the drag in the inherited view unit.
  const dragLists = [shopStock, jobList, projectList, panel.choices];
  const listGuards: (() => void)[] = [];
  const releaseListGuards = () => {
    for (const release of listGuards.splice(0)) {
      release();
    }
  };

  const station = {
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      releaseListGuards();
      stationLayer?.dispose();
      confirmationLayer?.dispose();
      leavePress = undefined;
      leaveConfirmation = undefined;
      clearBindings(bindings);
      clearBindings(shopBindings);
      clearBindings(jobBindings);
      clearBindings(projectBindings);
      talk?.reset();
      exchange.dispose();
      for (const layout of [...jobLayouts, ...projectLayouts]) {
        layout.dispose();
      }
      for (const layout of shopLayouts) {
        layout.dispose();
      }
      menuLayout.dispose();
      window.removeEventListener("resize", fitConfirmation);
      window.removeEventListener(VIEW_SCALE_EVENT, fitConfirmation);
      panel.dispose();
      talkPaging.dispose();
      stationCard.dispose();
      shopCard.dispose();
      jobsCard.dispose();
      projectsCard.dispose();
      exchangeCard.dispose();
      upgradeContent?.dispose();
      confirmCard.dispose();
      modal.remove();
      confirmModal.remove();
    },
    isOpen: () => open,
    /**
     * Back-stack layers: a confirm and the service pages step back toward the station card, and
     * the card undocks. Register the card first so the inner cards are innermost.
     */
    layers: {
      card: { back, isOpen: () => open && view === "card" && confirm === null },
      inner: { back, isOpen: () => open && (view !== "card" || confirm !== null) },
    },
    /** Refreshes station actions and the current page after a Talk choice. */
    refreshTalk(): void {
      if (open && !disposed) {
        render();
      }
    },
    /** Opens on the station card when docking and closes on undocking. */
    setOpen(value: boolean): void {
      if (value === open) {
        return;
      }
      open = value;
      modal.hidden = !open;
      view = "card";
      if (open) {
        listGuards.push(
          ...dragLists.map((list) =>
            bindListDragGuard(
              { legacyMs: ADA_LEGACY_CLICK_MS, tapMaxDistance: SCROLL.dragThreshold },
              list,
            ),
          ),
        );
        render();
        focusWelcome();
      } else {
        releaseListGuards();
        talk?.reset();
        talkOpen = false;
        talkLeft = undefined;
        closeConfirm();
      }
    },
    /** Shows a payout's notice above the balances, or none. Called every frame. */
    showNotice(shown: { readonly opacity: number; readonly text: DialogueText } | null): void {
      const content = shown?.text ?? "";
      const text = typeof content === "string" ? content : content.text;
      if (text !== noticeText) {
        noticeText = text;
        if (text) {
          setDialogueText(notice, content);
          views[view].card.append(notice);
        } else {
          notice.remove();
        }
      }
      const opacity = String(shown?.opacity ?? 1);
      if (notice.style.opacity !== opacity) {
        notice.style.opacity = opacity;
      }
    },
  };
  try {
    const scopes = [
      stationCard.frame,
      shopCard.frame,
      jobsCard.frame,
      projectsCard.frame,
      exchangeCard.frame,
      confirmCard.frame,
      confirmActions,
    ];
    for (const scope of scopes) {
      actions.assertBound(scope);
    }
    parent.append(modal, confirmModal);
    window.addEventListener("resize", fitConfirmation);
    window.addEventListener(VIEW_SCALE_EVENT, fitConfirmation);
    stationLayer = createModalLayer(modal);
    confirmationLayer = createModalLayer(confirmModal);
    for (const scope of scopes) {
      actions.assertBound(scope);
    }
  } catch (error) {
    station.dispose();
    throw error;
  }
  return station;
}
