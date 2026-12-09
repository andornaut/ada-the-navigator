import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";

import { CONTENT } from "../../data/content.ts";
import { ECONOMY } from "../../data/economy.ts";
import { EQUIPMENT_DESCRIPTIONS } from "../../data/equipmentDetails.ts";
import { RESOURCE_DESCRIPTIONS } from "../../data/resourceDescriptions.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { weaponDetailLines } from "../../data/weaponDetails.ts";
import type { ContextQuestDetails, LocalMap, MapPlace, QuestEntry } from "../../model/index.ts";
import { createActionFooter, createFooterFace, type FooterAction } from "../actionFooter.ts";
import { assertAdaActionBindings, assertAdaActionMetadata } from "../actions/index.ts";
import { itemLevelSubtitle } from "../itemDetailContent.ts";
import { createKitCard } from "../kitCard.ts";
import { SCROLL, SPACING, STACK_BUTTON_GAP } from "../layout/index.ts";
import { readViewUnit, VIEW_SCALE_EVENT } from "../layoutDom/index.ts";
import { createMapScreen, type MapField, type MapScreenLabels } from "../map/index.ts";
import type { MarkerDetailUse } from "../markerDetailUse.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createModalLayer } from "../modalLayer.ts";
import { retainModalUnderlay } from "../modalUnderlay.ts";
import {
  type PauseAction,
  pauseActions,
  pauseActionShown,
  type PauseContext,
  type PausePlace,
} from "../pause.ts";
import { createQuestsScreen, type QuestFlightLogEntry, type QuestOrigin } from "../quests/index.ts";
import { refuse } from "../refusal.ts";
import { createResourceCard } from "../resource/index.ts";
import { shieldDetails } from "../shieldDetails.ts";
import {
  createShipPaintCard,
  disposeShipSections,
  renderShipSections,
  shipIconNode,
  type ShipPaintOptions,
  type ShipRow,
  shipSections,
  type ShipView,
} from "../ship/index.ts";
import { createStandardTextAction } from "../standardTextAction.ts";
import { createWeaponDetailCard } from "../weaponDetail/index.ts";

export interface PauseLabels {
  readonly achievements: string;
  readonly backToTitle: string;
  readonly cheats: string;
  readonly close: string;
  readonly map: string;
  /** The modal's title outside flight, where its entry control is Menu. */
  readonly menuTitle: string;
  /** The full-screen map's own labels. */
  readonly mapScreen: MapScreenLabels;
  readonly resume: string;
  readonly settings: string;
  /** The Ship button and card title. */
  readonly ship: string;
  /** The Ship card's section headings. */
  readonly shipHeadings: {
    readonly ammo: string;
    readonly cargo: string;
    readonly equipment: string;
    readonly weapons: string;
  };
  /** Player copy for the Ship card's rows. */
  readonly shipRows: Readonly<Record<string, string>>;
  readonly title: string;
}

export interface PauseOptions {
  readonly paint?: ShipPaintOptions;
  readonly shipFrame?: (heading: number) => string | undefined;
  readonly labels: PauseLabels;
  readonly onAchievements: () => void;
  readonly onBackToTitle: () => void;
  readonly onCheats: () => void;
  readonly onOpenChange: (open: boolean) => void;
  /** Return to Earth, from the Map. */
  readonly onGalaxies: () => void;
  readonly onSettings: () => void;
  readonly onTravel: (destination: string) => void;
  readonly questTracking?: Parameters<typeof createQuestsScreen>[1]["tracking"];
  readonly mapTracking?: {
    readonly choose: (place: MapPlace, id: string) => boolean;
    readonly label: (place: MapPlace) => string | null;
    readonly toggle: (place: MapPlace) => readonly string[] | undefined;
  };
  // Whether the player chose Reduced motion, which keeps the refusal cue still.
  readonly reducedMotion: () => boolean;
}

export interface PauseState {
  readonly navigation?: "pause" | "menu";
  readonly menuContext?: "start" | "nonplay";
  readonly galaxy?: GalaxyNumber;
  /** Live model-owned quests from every galaxy, with no UI or save-state duplication. */
  readonly questEntries?: readonly QuestEntry[];
  readonly flightLog?: readonly QuestFlightLogEntry[];
  /** The current galaxy's map field: its name, background and fog. */
  readonly field: MapField | null;
  readonly inDanger: boolean;
  /** The held station job's objective for the Map, or null without one. */
  readonly job: string | null;
  /** The current galaxy's map, or null outside a flight. */
  readonly map: LocalMap | null;
  /** Where the card opens now: in flight, or nowhere. */
  readonly place: PausePlace | null;
  /** The Ship card's facts, or null outside a flight. */
  readonly ship: ShipView | null;
  readonly stardust: number | null;
  /** A rescue's tow line is attached: Travel here refuses. */
  readonly towing: boolean;
  /** A delivery's or a supply run's item is aboard: Travel here refuses. */
  readonly carrying: boolean;
}

const NO_MAP: LocalMap = {
  explored: [],
  facing: { x: 0, y: -1 },
  mapped: 0,
  places: [],
  player: { x: 0, y: 0 },
  quests: [],
  searchArea: null,
  surveyed: 0,
};

// The Pause and Menu modal (art/layout.md), its Ship card and its full-screen map (art/map.md),
// as in Chibi: one shows at a time, the cards over the dimmed game and the map in the dim's
// place. The X, an outside tap, back and Escape take the modal's bottom action, Resume in flight
// and Close as Menu; from the Ship card and the map they return to the Paused card.
export function createPauseCards(root: HTMLElement, options: PauseOptions) {
  const { labels } = options;
  let disposed = false;
  const actionBindings: { dispose(): void }[] = [];
  const closeControl = (action: string, label: string, run: () => void) => {
    const close = createStandardCloseAction(root, action, label, {
      current: () => !disposed,
      run,
      slopPx: (button) => SCROLL.dragThreshold * readViewUnit(button),
      slopThreshold: SCROLL.dragThreshold,
    });
    actionBindings.push(close);
    return close.element;
  };
  const modal = document.createElement("div");
  modal.className = "ada-modal";
  modal.hidden = true;
  const text: Record<PauseAction, string> = {
    achievements: labels.achievements,
    backToTitle: labels.backToTitle,
    cheats: labels.cheats,
    close: labels.close,
    map: labels.map,
    quests: labels.mapScreen.quests,
    resume: labels.resume,
    settings: labels.settings,
    ship: labels.ship,
  };
  const ordered = pauseActions(text);
  let context: PauseContext = "pause";
  // The X, an outside tap, back and Escape take the bottom action: Resume in flight, else Close.
  const pausedClose = closeControl("close-pause", labels.close, dismiss);
  // The Paused card's actions fill its body as one Kit stack; it has no footer.
  const paused = createKitCard(
    document,
    pausedClose,
    { id: "ada-card-pause", size: "small", title: labels.title },
    () => [],
  );
  paused.card.dataset.dialog = "pause";
  const buttons = new Map<PauseAction, HTMLButtonElement>();
  const refreshers: (() => void)[] = [];
  // Every action is built once, in stack order; each context shows its own (pauseActionShown).
  const footerActions: FooterAction[] = ordered.map((view) => {
    const standard = createStandardTextAction(root, text[view.id], {
      availability: (element) =>
        element?.disabled
          ? { kind: "disabled" }
          : element?.hidden
            ? { kind: "omitted" }
            : view.available
              ? { kind: "available" }
              : { kind: "unavailable", reason: "Action unavailable." },
      current: () => !disposed,
      refuse: () => refuse(button, options.reducedMotion()),
      run: () => act(view.id),
      separateFace: true,
    });
    actionBindings.push(standard);
    refreshers.push(standard.refresh);
    const button = standard.element;
    button.dataset.action = `pause-${view.id}`;
    button.classList.toggle("ada-primary", view.role === "primary");
    setButtonRole(view.role, button);
    buttons.set(view.id, button);
    createFooterFace(button);
    return { button, role: view.role };
  });
  // The stack's gap: the standard one, compacted toward SPACING.rowGap where the card overflows.
  let stackGap = STACK_BUTTON_GAP;
  const actions = createActionFooter(
    document,
    {
      arrange: () => ({
        axis: "stack",
        ...(stackGap < STACK_BUTTON_GAP && {
          gap: { name: "pause-compact", row: STACK_BUTTON_GAP, stack: stackGap },
        }),
      }),
      className: "ada-pause-actions",
      // The stack is as wide as its widest face, so the card body centres it.
      room: (shownSizes) => Math.max(0, ...shownSizes.map(({ width }) => width)),
      shown: () => !modal.hidden && !paused.frame.hidden,
    },
    () => footerActions,
  );
  actions.element.append(...footerActions.map(({ button }) => button.parentElement!));
  paused.body.append(actions.element);
  // The card gives the stack its room, then takes its height. Where the card's scroll body still
  // overflows, the gaps shrink toward SPACING.rowGap so more whole faces show.
  const fitPaused = () => {
    if (modal.hidden || paused.frame.hidden) {
      return;
    }
    stackGap = STACK_BUTTON_GAP;
    paused.fit();
    actions.fit();
    paused.fit();
    const scroll = paused.body.parentElement!;
    const overflow = scroll.scrollHeight - scroll.clientHeight;
    const gaps = [...buttons.values()].filter((button) => !button.hidden).length - 1;
    if (!(overflow > 0) || gaps <= 0) {
      return;
    }
    const shortage = Math.ceil(overflow / readViewUnit(actions.element));
    stackGap =
      STACK_BUTTON_GAP - Math.min(STACK_BUTTON_GAP - SPACING.rowGap, Math.ceil(shortage / gaps));
    actions.fit();
    paused.fit();
  };
  const showContext = (next: PauseContext) => {
    context = next;
    for (const { id } of ordered) {
      const button = buttons.get(id)!;
      button.hidden = !pauseActionShown(next, id);
      button.parentElement!.hidden = button.hidden;
    }
    for (const refresh of refreshers) {
      refresh();
    }
    paused.setTitle(next === "pause" ? labels.title : labels.menuTitle);
    paused.card.dataset.navigation = next === "pause" ? "pause" : "menu";
    paused.card.dataset.menuContext = next;
  };
  showContext("pause");
  const backLabel = labels.mapScreen.questBack ?? CONTENT.labels.questBack!;
  const ship = createKitCard(
    document,
    closeControl("close-ship", labels.close, closeShip),
    { id: "ada-card-ship", size: "large", title: labels.ship },
    () => [{ button: shipBack, role: "primary" }],
  );
  ship.card.dataset.dialog = "ship";
  ship.frame.hidden = true;
  const shipBackAction = createStandardTextAction(root, backLabel, {
    availability: () => ({ kind: "available" }),
    current: () => !disposed,
    run: closeShip,
    separateFace: true,
  });
  actionBindings.push(shipBackAction);
  const shipBack = shipBackAction.element;
  shipBack.classList.add("ada-primary");
  setButtonRole("primary", shipBack);
  shipBack.dataset.action = "back-ship";
  // Back is the Ship card's pinned footer's sole action.
  ship.footer.classList.add("ada-ship-back");
  ship.footer.append(createFooterFace(shipBack));
  modal.append(paused.frame, ship.frame);
  try {
    assertAdaActionMetadata(paused.frame);
    assertAdaActionMetadata(ship.frame);
    root.append(modal);
  } catch (error) {
    disposed = true;
    for (const binding of actionBindings) {
      binding.dispose();
    }
    actions.dispose();
    paused.dispose();
    ship.dispose();
    modal.remove();
    throw error;
  }
  // A view resize refits the card around its stack once the stack has refit.
  const pageView = root.ownerDocument.defaultView;
  pageView?.addEventListener("resize", fitPaused);
  pageView?.addEventListener(VIEW_SCALE_EVENT, fitPaused);
  const mapScreen = createMapScreen(root, {
    closeLabel: backLabel,
    labels: labels.mapScreen,
    onClose: () => closeMap(),
    // The galaxy map opens over the local map, which stays open beneath it.
    onGalaxies: () => options.onGalaxies(),
    onPlaceQuest: openPlaceQuest,
    ...(options.mapTracking && {
      placeTracking: {
        label: options.mapTracking.label,
        toggle: (place) => {
          const choices = options.mapTracking?.toggle(place);
          if (choices?.length) {
            openPlaceQuest(place, choices);
          }
        },
      },
    }),
    onQuests: () => openQuests(),
    onTravel: (id) => {
      setOpen(false);
      options.onTravel(id);
    },
    reducedMotion: options.reducedMotion,
    shipFrame: (heading) => options.shipFrame?.(heading),
  });
  let questRoot: "map" | "flight" | "pause" | "ship" = "map";
  let returnToPlace: (() => void) | undefined;
  let shipDetailOrigin: HTMLElement | undefined;
  const questParentDismissal = {
    intent: "back" as const,
    label: backLabel,
  };
  const quests = createQuestsScreen(root, {
    labels: labels.mapScreen,
    onClose: () => {
      if (questRoot === "ship") {
        restoreShip();
      } else if (questRoot === "flight") {
        setOpen(false);
      } else if (questRoot === "map") {
        const restore = returnToPlace;
        returnToPlace = undefined;
        if (restore) {
          restore();
        } else {
          mapScreen.focusQuests();
        }
      } else {
        show("paused");
        const button = buttons.get("quests");
        if (button) {
          focusTarget(button);
        }
      }
    },
    onLocate: (id) => {
      if (!mapScreen.isOpen()) {
        show("map");
      }
      mapScreen.locate(id);
    },
    reducedMotion: options.reducedMotion,
    ...(options.questTracking ? { tracking: options.questTracking } : {}),
  });
  let open = false;
  let mapOpener: "map" | "quests" = "map";
  let state: PauseState = {
    carrying: false,
    field: null,
    inDanger: false,
    job: null,
    map: null,
    place: null,
    ship: null,
    stardust: null,
    towing: false,
  };
  let layer: ReturnType<typeof createModalLayer> | undefined;
  let leaveLayer: (() => void) | undefined;
  let releaseUnderlay: (() => void) | undefined;
  const mapOpen = () => open && mapScreen.isOpen();
  const shipOpen = () => open && !ship.frame.hidden;
  // The map shows in the cards' and the dim's place; the Ship card in the Paused card's.
  const show = (view: "map" | "paused" | "ship", retainPause = false) => {
    releaseUnderlay?.();
    releaseUnderlay = undefined;
    leaveLayer?.();
    leaveLayer = undefined;
    layer?.dispose();
    layer = undefined;
    modal.hidden = view === "map";
    paused.frame.hidden = view !== "paused";
    ship.frame.hidden = view !== "ship";
    for (const frame of [paused.frame, ship.frame]) {
      if (frame.hidden) {
        frame.setAttribute("inert", "");
      } else {
        frame.removeAttribute("inert");
      }
    }
    if (view === "map") {
      mapScreen.open();
      return;
    }
    mapScreen.close();
    if (view === "ship") {
      renderShip();
      assertAdaActionBindings(ship.frame);
      layer = createModalLayer(modal);
      leaveLayer = layer.open({ close: closeShip, focus: shipBack }, ship.card);
      return;
    }
    assertAdaActionBindings(paused.frame);
    fitPaused();
    if (retainPause) {
      hidePause(true);
      return;
    }
    // Focus starts on the primary Resume or Close, else the first action shown.
    const shown = ordered.map(({ id }) => buttons.get(id)!).filter((button) => !button.hidden);
    const focus =
      shown.find((button) => button.classList.contains("ada-primary")) ?? shown[0] ?? pausedClose;
    layer = createModalLayer(modal);
    leaveLayer = layer.open({ close: dismiss, focus }, paused.card);
  };
  const restoreShip = () => {
    if (open && shipOpen()) {
      show("ship");
      if (shipDetailOrigin?.isConnected) {
        focusTarget(shipDetailOrigin);
      }
    }
  };
  const detailOptions = {
    backLabel,
    closeLabel: labels.close,
    onOpenChange: (visible: boolean) => {
      if (!visible) {
        restoreShip();
      }
    },
  };
  const shipResource = createResourceCard(root, detailOptions);
  const shipWeapon = createWeaponDetailCard(root, detailOptions);
  const openShipItem = (row: ShipRow, origin: HTMLButtonElement) => {
    const view = state.ship;
    if (!view || !shipOpen()) {
      return;
    }
    shipDetailOrigin = origin;
    hidePause(true);
    if (row.item.kind === "weapon") {
      const id = row.item.id;
      const weapon = view.weapons.find((weapon) => weapon.id === id);
      if (!weapon) {
        restoreShip();
        return;
      }
      shipWeapon.open(row.label, weaponDetailLines(weapon.id, weapon.level), origin, {
        ammo: weapon.ammo,
        ammoLabel: labels.shipHeadings.ammo,
        id: weapon.id,
        level: weapon.level,
        levelSubtitle: itemLevelSubtitle(
          labels.shipRows.level,
          weapon.level,
          ECONOMY.weaponUpgradePrices[weapon.id].length + 1,
        ),
      });
    } else if (
      row.item.kind === "cargo" &&
      row.questId &&
      state.questEntries?.some(({ id }) => id === row.questId)
    ) {
      questRoot = "ship";
      quests.open(row.questId, "ship", questParentDismissal);
    } else {
      let title = row.label;
      let levelSubtitle: string | undefined;
      let text = row.level ?? "";
      let quantity = row.count;
      if (row.item.kind === "resource") {
        text = RESOURCE_DESCRIPTIONS[row.item.id];
      } else if (row.item.kind === "cargo") {
        if (row.item.id === "holodisks") {
          text = labels.shipRows.holodiskAbout ?? "";
        } else {
          title = row.count ?? row.label;
          quantity = undefined;
        }
      } else if (row.item.kind === "equipment" && row.item.id !== "paint") {
        text = EQUIPMENT_DESCRIPTIONS[row.item.id];
        levelSubtitle = itemLevelSubtitle(
          labels.shipRows.level,
          row.tier,
          ECONOMY.trackPrices[row.item.id].length + 1,
        );
        if (row.item.id === "shield" && view.shieldHealth) {
          const shield = shieldDetails(row.label, { ...view.shieldHealth, level: view.shield });
          text = `${text} ${shield.text}`;
          quantity = shield.quantity;
        }
      }
      shipResource.open(title, text, origin, {
        icon: shipIconNode(row.icon),
        level: row.tier,
        levelSubtitle,
        ...(quantity ? { quantity } : {}),
      });
    }
  };
  // What the Ship card last showed, so its rows rebuild only on a change.
  let shipShown: string | undefined;
  let shipRows: HTMLElement | undefined;
  const renderShip = () => {
    const sections = state.ship ? shipSections(labels.shipRows, state.ship) : null;
    const signature = JSON.stringify(sections);
    if (signature !== shipShown) {
      shipShown = signature;
      if (shipRows) {
        disposeShipSections(shipRows);
      }
      shipRows = sections
        ? renderShipSections(labels.shipHeadings, sections, openShipRow)
        : undefined;
      ship.body.replaceChildren(...(shipRows ? [shipRows] : []));
      if (shipRows) {
        assertAdaActionBindings(shipRows);
      }
    }
    ship.fit();
  };
  const shipPaint = options.paint
    ? createShipPaintCard(root, {
        ...options.paint,
        backLabel,
        closeLabel: labels.close,
        onClose: () => {
          if (shipOpen()) {
            show("ship");
            const opener = shipRows?.querySelector<HTMLButtonElement>(
              '[data-item="equipment:paint"]',
            );
            if (opener) {
              focusTarget(opener);
            }
          }
        },
      })
    : undefined;
  const openShipRow = (row: ShipRow, origin: HTMLButtonElement) => {
    if (shipPaint && row.item.kind === "equipment" && row.item.id === "paint" && shipOpen()) {
      hidePause(true);
      shipPaint.open();
    } else {
      openShipItem(row, origin);
    }
  };
  // Opening shows the context's actions: Pause unless Menu opens the modal.
  const setOpen = (value: boolean, next: PauseContext = "pause") => {
    if (value === open) {
      return;
    }
    open = value;
    if (value) {
      showContext(next);
    }
    if (!value) {
      releaseUnderlay?.();
      releaseUnderlay = undefined;
      paused.frame.removeAttribute("inert");
      ship.frame.removeAttribute("inert");
    }
    modal.hidden = !value;
    shipShown = undefined;
    if (value) {
      render();
      show("paused");
    } else {
      leaveLayer?.();
      leaveLayer = undefined;
      layer?.dispose();
      layer = undefined;
      quests.close();
      returnToPlace = undefined;
      shipResource.close();
      shipWeapon.close();
      shipPaint?.close();
      mapScreen.close();
    }
    options.onOpenChange(value);
  };
  function resume(): void {
    setOpen(false);
  }
  // The control that opened Menu, which takes focus again as Menu closes.
  let origin: HTMLElement | undefined;
  // The bottom action: Resume returns to play; Close leaves Menu for the view under it.
  function dismiss(): void {
    if (context === "pause") {
      resume();
      return;
    }
    setOpen(false);
    if (origin?.isConnected) {
      focusTarget(origin);
    }
  }
  const render = () => {
    quests.setState(
      state.questEntries ?? [],
      state.map?.places ?? [],
      state.galaxy,
      state.flightLog,
    );
    mapScreen.setState({
      carrying: state.carrying,
      field: state.field,
      inDanger: state.inDanger,
      job: state.job,
      map: state.map ?? NO_MAP,
      stardust: state.stardust,
      towing: state.towing,
    });
  };
  const renderAll = () => {
    render();
    if (shipOpen()) {
      renderShip();
    }
  };
  function hidePause(retain = false): void {
    if (retain && !modal.hidden) {
      releaseUnderlay?.();
      releaseUnderlay = retainModalUnderlay(modal);
    }
    leaveLayer?.();
    leaveLayer = undefined;
    layer?.dispose();
    layer = undefined;
    modal.hidden = true;
    mapScreen.close();
  }
  function openPlaceQuest(place: MapPlace, questIds?: readonly string[]): void {
    if (quests.isSuspended()) {
      closeMap();
      return;
    }
    const linked = (state.questEntries ?? []).filter(
      ({ id }) => questIds?.includes(id) ?? place.questLinks?.some((quest) => quest.id === id),
    );
    if (linked.length) {
      questRoot = "map";
      returnToPlace = mapScreen.questReturn();
      const choose = questIds ? options.mapTracking?.choose : undefined;
      quests.openContext(
        {
          quests: linked,
          targetId: place.id,
          ...(choose && { toggleTracking: (id) => choose(place, id) }),
        },
        questParentDismissal,
      );
    }
  }
  function openQuests(opener: "map" | "quests" = "map"): void {
    if (opener === "map" && quests.isSuspended()) {
      closeMap();
      return;
    }
    mapOpener = opener;
    questRoot = opener === "quests" ? "pause" : "map";
    setOpen(true);
    if (questRoot === "map") {
      if (!mapScreen.isOpen()) {
        show("map");
      }
    } else {
      hidePause(true);
    }
    quests.open(null, "list", questParentDismissal);
  }
  function openQuest(id: string, origin: QuestOrigin): void {
    questRoot = origin === "flight" ? "flight" : "map";
    setOpen(true);
    if (questRoot === "flight") {
      hidePause();
    } else if (!mapScreen.isOpen()) {
      show("map");
    }
    quests.open(id, origin, questRoot === "flight" ? undefined : questParentDismissal);
  }
  const act = (id: PauseAction) => {
    const button = buttons.get(id)!;
    if (!ordered.find((view) => view.id === id)?.available) {
      refuse(button, options.reducedMotion());
      return;
    }
    if (id === "resume" || id === "close") {
      dismiss();
    } else if (id === "map") {
      mapOpener = "map";
      show("map");
    } else if (id === "quests") {
      openQuests("quests");
    } else if (id === "ship") {
      show("ship");
    } else if (id === "achievements") {
      hidePause(true);
      options.onAchievements();
    } else if (id === "cheats") {
      hidePause(true);
      options.onCheats();
    } else if (id === "settings") {
      // Settings opens in the Paused card's place; closing it returns here (reopen).
      hidePause(true);
      options.onSettings();
    } else {
      setOpen(false);
      options.onBackToTitle();
    }
  };
  // The Ship card's X, back and Escape return to the Paused card, on its Ship button.
  function closeShip(): void {
    if (shipPaint?.isOpen()) {
      shipPaint.close();
      return;
    }
    if (shipResource.isOpen()) {
      shipResource.close();
      return;
    }
    if (shipWeapon.isOpen()) {
      shipWeapon.close();
      return;
    }
    if (questRoot === "ship" && quests.isOpen()) {
      quests.back();
      return;
    }
    if (shipOpen()) {
      show("paused");
      const shipButton = buttons.get("ship");
      if (shipButton) {
        focusTarget(shipButton);
      }
    }
  }
  // Back and Escape close the Quests modal first, then the map.
  function closeMap(): void {
    if (quests.isOpen()) {
      quests.back();
      return;
    }
    if (mapOpen()) {
      if (quests.isSuspended()) {
        if (questRoot === "pause") {
          show("paused", true);
        } else if (questRoot !== "map") {
          mapScreen.close();
        }
        quests.resume();
        return;
      }
      show("paused");
      const mapButton = buttons.get(mapOpener);
      if (mapButton && !mapButton.hidden) {
        focusTarget(mapButton);
      }
    }
  }
  return {
    close: () => {
      if (quests.isOpen()) {
        quests.back();
      } else {
        dismiss();
      }
    },
    closeMap,
    closeShip,
    dispose(): void {
      releaseUnderlay?.();
      releaseUnderlay = undefined;
      disposed = true;
      for (const binding of actionBindings) {
        binding.dispose();
      }
      if (shipRows) {
        disposeShipSections(shipRows);
      }
      layer?.dispose();
      pageView?.removeEventListener("resize", fitPaused);
      pageView?.removeEventListener(VIEW_SCALE_EVENT, fitPaused);
      actions.dispose();
      paused.dispose();
      shipResource.dispose();
      shipWeapon.dispose();
      shipPaint?.dispose();
      ship.dispose();
      quests.dispose();
      mapScreen.dispose();
      modal.remove();
    },
    /** The local map's Galaxies takes focus again once the galaxy map over it closes. */
    focusGalaxies(): void {
      if (mapOpen()) {
        mapScreen.focusGalaxies();
      }
    },
    isOpen: () => open,
    mapOpen,
    /** Whether the modal is open as Menu, outside flight. */
    menuOpen: () => open && context !== "pause",
    open: () => setOpen(true),
    openContextQuests(context: ContextQuestDetails, use?: MarkerDetailUse): boolean {
      if (!context.quests.length) {
        return false;
      }
      questRoot = "flight";
      setOpen(true);
      hidePause();
      return quests.openContext({ ...context, ...(use && { use }) });
    },
    /** Opens the modal as Menu in the state's context; Close returns focus to opener. */
    openMenu(opener?: HTMLElement): void {
      if (opener) {
        origin = opener;
      }
      setOpen(true, state.menuContext ?? "nonplay");
    },
    openQuest,
    openQuests,
    restorePaused: (opener: PauseAction) => {
      if (open) {
        show("paused");
      } else {
        setOpen(true);
      }
      const target = buttons.get(opener);
      if (target && !target.hidden) {
        focusTarget(target);
      }
    },
    setState(next: PauseState): void {
      state = next;
      renderAll();
    },
    shipOpen,
  };
}
