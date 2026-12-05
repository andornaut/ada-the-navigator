import { pagerState } from "@andornaut/game-kit/runtime/ui/pager";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";
import { focusTargets } from "@andornaut/game-kit/runtime/web/ui/dom/modalLayer";

import { SCREEN } from "../../data/screen.ts";
import { createFooterFace } from "../actionFooter.ts";
import {
  assertAdaActionBindings,
  assertAdaActionMetadata,
  enterPressView,
} from "../actions/index.ts";
import { COMPLETION_INDICATOR, createCompletionIndicator } from "../completionIndicator.ts";
import { registerForegroundSurface } from "../foregroundInput.ts";
import { createKitCard } from "../kitCard.ts";
import {
  CARD_CONTENT,
  CARD_WIDTH_CAPS,
  cardWidth,
  listCardHeader,
  SCROLL,
  SPACING,
  TYPE,
  units,
} from "../layout/index.ts";
import { readViewUnit, TEXT_BUTTON, VIEW_SCALE_EVENT } from "../layoutDom/index.ts";
import { setFooterAction, TEXT_TOKENS, UI_SCOPE } from "../modal.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createAdaPager } from "../pager.ts";
import { createStandardTextAction } from "../standardTextAction.ts";
import {
  ACHIEVEMENT_COLUMNS,
  type AchievementsLayoutSchema,
  achievementsTree,
} from "./achievementsTree.ts";

// The Achievements card (gameplay/quests.md "Achievements"), in Chibi's shape and spacing: every
// entry in Gameplay's order, two columns of a badge beside the name, a locked counted entry's
// count at the name's right end and the condition below; Previous, the page count and Next page
// the list.
// CLEANUP (added 2026-11-11): Art has not designed this card. It uses the shared card tokens and
// entry styles; replace the entry styles once Art's design lands.

export interface AchievementEntry {
  readonly checklist?: readonly { readonly label: string; readonly checked: boolean }[];
  readonly condition: string;
  readonly id: string;
  readonly name: string;
  readonly progress?: { readonly have: number; readonly need: number };
  readonly unlocked: boolean;
}

export interface AchievementsLabels {
  readonly close: string;
  readonly next: string;
  /** `{page}/{pages}`. */
  readonly page: string;
  readonly previous: string;
  /** `{have} of {need}`. */
  readonly progress: string;
  /** `{percent}% mapped`. */
  readonly mapped: string;
  /** `{percent}% unlocked`. */
  readonly summary: string;
  readonly title: string;
}

/**
 * The entry list's geometry, as Chibi's Achievements card spaces it: two columns sharing the
 * Large card's inner width, icon included, a panel padding apart; each entry a 16 badge a gap from its text, centred on
 * its name's line, the name and a counted entry's count a gap apart, and the condition below
 * in at most two body lines, so every entry is three body lines tall; entries a gap apart. The
 * list starts Chibi's list header below the card's top (listCardHeader), the pager a gap below
 * it.
 */
export const ACHIEVEMENTS_CARD = {
  badge: COMPLETION_INDICATOR.size,
  badgeGap: SPACING.gap,
  conditionLines: 2,
  ...ACHIEVEMENT_COLUMNS,
} as const;

const { badge, badgeGap, columnGap, columns, conditionLines, rowGap } = ACHIEVEMENTS_CARD;
/** One entry's height: its name's line and its condition's lines, each a body line. */
const ENTRY_HEIGHT = TYPE.label.lineHeight + conditionLines * TYPE.body.lineHeight;
const SUMMARY_HEIGHT = TYPE.body.lineHeight + SPACING.gap;
// A checklist has two paired rows and one full-width row in the condition slot.
const CHECKLIST_EXTRA_HEIGHT = TYPE.body.lineHeight;
/**
 * The list's top below the card's top: the Kit header, the title's line box with the card
 * padding above and below it, or the close X's clearance where that is taller.
 */
export const ACHIEVEMENTS_LIST_TOP = Math.max(
  TYPE.heading.lineHeight + 2 * CARD_CONTENT.padding,
  listCardHeader(TYPE.label).bodyTop,
);

/** How many rows fit a list `room` logical px high, as in Chibi: entries and row gaps. */
export function achievementRowsIn(room: number, hasChecklist = false): number {
  const remaining = room - SUMMARY_HEIGHT - (hasChecklist ? CHECKLIST_EXTRA_HEIGHT : 0);
  return Math.max(1, Math.floor((remaining + rowGap) / (ENTRY_HEIGHT + rowGap)));
}

/**
 * How many rows fit a card in `available` logical px of height, the page safe rect's: as many
 * as fit between the list's top and the pager, a gap and a text button above the card's bottom
 * padding.
 */
export function achievementRows(available: number, hasChecklist = false): number {
  return achievementRowsIn(
    available - ACHIEVEMENTS_LIST_TOP - SPACING.gap - TEXT_BUTTON.height - SPACING.panelPadding,
    hasChecklist,
  );
}

/** Initial entries per page before the Kit card measures its safe area. */
export const ACHIEVEMENTS_PER_PAGE =
  columns * achievementRows(SCREEN.height - 2 * SPACING.pageInset);

/**
 * Each column's width in the Large card for `available` logical px, the modal rect's width: the
 * card's inner width less the column gap, shared by the columns (320 at 688, 293 at 634), so the
 * card narrows instead of scaling and its labels keep their size.
 */
export function achievementColumnWidth(available: number): number {
  const card = cardWidth({ availableWidth: available, size: "large" });
  return (card - 2 * SPACING.panelPadding - (columns - 1) * columnGap) / columns;
}

export function achievementPages(count: number, perPage = ACHIEVEMENTS_PER_PAGE): number {
  return Math.max(1, Math.ceil(count / perPage));
}

/** The entries page `page` shows, in order, filling down each column then across. */
export function achievementPage<T>(
  entries: readonly T[],
  page: number,
  perPage = ACHIEVEMENTS_PER_PAGE,
): T[] {
  const start = page * perPage;
  return entries.slice(start, start + perPage);
}

export function fillCount(template: string, have: number, need: number): string {
  return template.replace("{have}", String(have)).replace("{need}", String(need));
}

export function fillPage(template: string, page: number, pages: number): string {
  return template.replace("{page}", String(page)).replace("{pages}", String(pages));
}

/** The columns' width in the full Large card, until the card measures its modal rect. */
const LARGE_COLUMN_WIDTH = achievementColumnWidth(CARD_WIDTH_CAPS.large);

export const ACHIEVEMENTS_STYLE = `
${UI_SCOPE} .ada-achievement-summary{
  margin:0;
  padding-bottom:${units(SPACING.gap)};
  text-align:center;
  color:${TEXT_TOKENS.supporting};
  font-size:${units(TYPE.body.size)};
  line-height:${units(TYPE.body.lineHeight)}
}
${UI_SCOPE} .ada-achievement-list > .ui-layout-columns > .ui-layout-stack{
  grid-template-columns:minmax(0,1fr);
  grid-template-rows:repeat(var(--ada-achievement-rows,1),minmax(${units(ENTRY_HEIGHT)},max-content));
  align-content:start;
  align-items:stretch
}
${UI_SCOPE} .ada-achievement{
  display:grid;
  grid-template-columns:${units(badge)} 1fr auto;
  grid-template-rows:${units(TYPE.label.lineHeight)} auto;
  column-gap:${units(badgeGap)};
  align-items:center;
  align-content:start;
  color:${TEXT_TOKENS.disabledLabel}
}
${UI_SCOPE} .ada-achievement-name{
  font-size:${units(TYPE.label.size)};
  line-height:${units(TYPE.label.lineHeight)};
  font-weight:${TYPE.label.weight}
}
${UI_SCOPE} .ada-achievement[data-unlocked="true"] .ada-achievement-name{
  color:${TEXT_TOKENS.title}
}
${UI_SCOPE} .ada-achievement-condition{
  grid-column:2 / 4;
  align-self:start;
  font-size:${units(TYPE.body.size)};
  line-height:${units(TYPE.body.lineHeight)}
}
${UI_SCOPE} .ada-achievement-checklist{
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  column-gap:${units(SPACING.markGap)}
}
${UI_SCOPE} .ada-achievement-checklist > :last-child{
  grid-column:1 / -1
}
${UI_SCOPE} .ada-achievement-checklist-item{
  display:flex;
  align-items:center;
  gap:${units(SPACING.markGap)}
}
${UI_SCOPE} .ada-achievement[data-unlocked="true"] .ada-achievement-condition{
  color:${TEXT_TOKENS.supporting}
}
${UI_SCOPE} .ada-achievement-pager > .ui-pager-count{
  color:${TEXT_TOKENS.supporting}
}
`;

function entryNode(
  labels: AchievementsLabels,
  entry: AchievementEntry,
  node: HTMLElement = document.createElement("div"),
): HTMLElement {
  node.className = "ada-achievement";
  node.setAttribute("role", "listitem");
  node.dataset.unlocked = String(entry.unlocked);
  const badge = createCompletionIndicator(entry.name, entry.unlocked);
  const name = document.createElement("span");
  name.className = "ada-achievement-name";
  name.textContent = entry.name;
  const count = document.createElement("span");
  count.className = "ada-achievement-progress";
  const checklist = entry.unlocked ? undefined : entry.checklist;
  if (!entry.unlocked && !checklist?.length && entry.progress) {
    const { have, need } = entry.progress;
    count.textContent =
      entry.id === "fullCircle"
        ? labels.mapped.replace("{percent}", String(have))
        : fillCount(labels.progress, have, need);
  }
  const condition = document.createElement("span");
  condition.className = "ada-achievement-condition";
  if (checklist?.length) {
    condition.classList.add("ada-achievement-checklist");
    for (const check of checklist) {
      const row = document.createElement("span");
      row.className = "ada-achievement-checklist-item";
      const label = document.createElement("span");
      label.textContent = check.label;
      label.setAttribute("aria-hidden", "true");
      row.append(createCompletionIndicator(check.label, check.checked), label);
      condition.append(row);
    }
  } else {
    condition.textContent = entry.condition;
  }
  node.replaceChildren(badge, name, count, condition);
  return node;
}

/**
 * The card over a dimmed layer: the close X, an outside tap and back (through the caller's back
 * stack) close it. Opening shows page one.
 */
export function createAchievementsCard(
  root: HTMLElement,
  options: {
    readonly labels: AchievementsLabels;
    readonly onOpenChange: (open: boolean) => void;
  },
) {
  const { labels } = options;
  let disposed = false;
  let leavePressView: (() => void) | undefined;
  const bindings: { dispose(): void }[] = [];
  const textAction = (id: "achievements-close-footer", label: string, run: () => void) => {
    const action = createStandardTextAction(root, label, {
      availability: (button) =>
        button?.disabled
          ? { kind: "disabled" }
          : button?.hidden
            ? { kind: "omitted" }
            : { kind: "available" },
      current: () => !disposed,
      run,
      separateFace: true,
    });
    bindings.push(action);
    const button = action.element;
    button.dataset.action = id;
    const primary = id === "achievements-close-footer";
    button.classList.toggle("ada-primary", primary);
    setButtonRole(primary ? "primary" : "secondary", button);
    return action;
  };
  const modal = document.createElement("div");
  modal.className = "ada-modal";
  modal.hidden = true;
  const audit = () => {
    assertAdaActionMetadata(modal);
    if (modal.isConnected) {
      assertAdaActionBindings(modal);
    }
  };
  const initialTree = achievementsTree({
    columnWidth: LARGE_COLUMN_WIDTH,
    entries: [],
    entryOffset: 0,
    labels,
    pagerHidden: true,
    rows: 0,
  });
  const { closeAction, closeLabel, size, title } = initialTree.props.card;
  const headerClose = createStandardCloseAction(root, closeAction, closeLabel, {
    current: () => !disposed,
    run: () => close(),
    slopPx: (button) => SCROLL.dragThreshold * readViewUnit(button),
    slopThreshold: SCROLL.dragThreshold,
  });
  bindings.push(headerClose);
  const cardClose = headerClose.element;
  // Previous, the count and Next centred on the Kit card's full footer, the primary Close at its
  // right edge; with one page Close alone, centred.
  const card = createKitCard(
    document,
    cardClose,
    {
      id: "ada-card-achievements",
      middle: () => {
        const size = pager.element.hidden ? undefined : pager.fit();
        return size && { element: pager.element, size };
      },
      size,
      title,
    },
    () => [{ button: dismiss, role: "primary" }],
  );
  card.card.dataset.dialog = "achievements";
  const list = document.createElement("div");
  list.className = "ada-achievement-list";
  list.setAttribute("role", "list");
  list.dataset.inkTop = "0";
  const summary = document.createElement("p");
  summary.className = "ada-achievement-summary";
  let entries: readonly AchievementEntry[] = [];
  let unlockedPercent = 0;
  let hasChecklist = false;
  let page = 0;
  let perPage = ACHIEVEMENTS_PER_PAGE;
  const dismissAction = textAction("achievements-close-footer", labels.close, () => close());
  const dismiss = dismissAction.element;
  const pager = createAdaPager(document, {
    actionIds: { next: "achievements-next", previous: "achievements-previous" },
    className: "ada-achievement-pager",
    countText: (state) => fillPage(labels.page, state.page + 1, state.pages),
    current: () => !disposed && !modal.hidden,
    labels: { next: labels.next, previous: labels.previous },
    separateFace: true,
    state: () => pagerState(page, achievementPages(entries.length, perPage)),
    step: (direction) => {
      page = Math.max(0, Math.min(achievementPages(entries.length, perPage) - 1, page + direction));
      render();
    },
  });
  bindings.push(pager);
  const footer = card.footer;
  footer.append(pager.element, createFooterFace(dismiss));
  setFooterAction("close", footer);
  card.body.append(summary, list);
  modal.append(card.frame);
  const mount = () =>
    mountLayout<AchievementsLayoutSchema>(
      {
        components: {
          achievements: {
            create(initial) {
              const update = (data: AchievementsLayoutSchema["achievements"]["props"]) => {
                pager.element.hidden = data.pagerHidden;
              };
              update(initial);
              return { dispose() {}, element: card.frame, slots: { entries: list }, update };
            },
            slots: ["entries"],
          },
          entry: {
            create(initial) {
              const node = entryNode(initial.labels, initial.entry);
              return {
                dispose() {},
                element: node,
                slots: {},
                update: (data) => {
                  entryNode(data.labels, data.entry, node);
                },
              };
            },
            slots: [],
          },
        },
        host: modal,
      },
      initialTree,
    );
  let mounted: ReturnType<typeof mount> | undefined;
  let columnWidth = LARGE_COLUMN_WIDTH;
  // The page safe rect, measured as the card measures it: the columns narrow to its width and
  // the rows fit the body the Kit card's last layout left between its header and footer, or,
  // before one, the safe rect's height. Every page keeps the first page's rows.
  const measure = () => {
    const unit = readViewUnit(modal);
    const styles = getComputedStyle(modal);
    const across = parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
    const down = parseFloat(styles.paddingTop) + parseFloat(styles.paddingBottom);
    const width = (modal.clientWidth - across) / unit;
    columnWidth = Math.max(0, achievementColumnWidth(width));
    const room = card.bodyRoom();
    perPage =
      columns *
      (room === undefined
        ? achievementRows((modal.clientHeight - down) / unit, hasChecklist)
        : achievementRowsIn(room, hasChecklist));
  };
  const render = () => {
    if (!mounted) {
      return;
    }
    const focused = document.activeElement;
    if (!modal.hidden) {
      measure();
    }
    const subtitle = labels.summary.replace("{percent}", String(unlockedPercent));
    if (summary.textContent !== subtitle) {
      summary.textContent = subtitle;
    }
    const pages = achievementPages(entries.length, perPage);
    page = Math.min(page, pages - 1);
    const rows = Math.ceil(Math.min(perPage, entries.length) / columns);
    list.style.setProperty("--ada-achievement-rows", String(rows));
    mounted.update(
      achievementsTree({
        columnWidth,
        entries: achievementPage(entries, page, perPage),
        entryOffset: page * perPage,
        labels,
        pagerHidden: pages === 1,
        rows,
      }),
    );
    try {
      audit();
    } catch (error) {
      modal.hidden = true;
      leavePressView?.();
      leavePressView = undefined;
      throw error;
    }
    pager.refresh();
    if (!modal.hidden) {
      card.fit();
      // The first layout, or a resized view, can leave the body a room for other rows: lay the
      // page out again at that room's rows, which the same room keeps.
      const room = card.bodyRoom();
      if (room !== undefined && columns * achievementRowsIn(room, hasChecklist) !== perPage) {
        render();
        return;
      }
      // A step that reaches its end is disabled in place: focus moves to the other step.
      const { next, previous } = pager;
      if ((focused === previous && previous.disabled) || (focused === next && next.disabled)) {
        focusTarget(
          !previous.disabled && !pager.element.hidden
            ? previous
            : !next.disabled && !pager.element.hidden
              ? next
              : cardClose,
        );
      }
    }
  };
  const setOpen = (open: boolean) => {
    if (open === !modal.hidden) {
      return;
    }
    leavePressView?.();
    leavePressView = undefined;
    modal.hidden = !open;
    if (open) {
      const close = () => setOpen(false);
      const releasePress = enterPressView(root, card.card, [], { backdrop: modal, close });
      const releaseForeground = registerForegroundSurface({
        dismiss: () => ({ activate: close, available: () => !modal.hidden, element: card.card }),
        layer: "modal",
        root: card.card,
        // Tab and the arrow keys both step the card's controls in screen order.
        tabTargets: () => focusTargets(card.card),
        targets: () => focusTargets(card.card),
      });
      leavePressView = () => {
        releaseForeground();
        releasePress();
      };
    }
    if (open) {
      page = 0;
      render();
      focusTarget(cardClose);
    }
    options.onOpenChange(open);
  };
  const close = () => setOpen(false);
  const dispose = () => {
    disposed = true;
    leavePressView?.();
    leavePressView = undefined;
    for (const binding of bindings) {
      binding.dispose();
    }
    window.removeEventListener(VIEW_SCALE_EVENT, render);
    mounted?.dispose();
    card.dispose();
    modal.remove();
  };
  try {
    mounted = mount();
    assertAdaActionMetadata(modal);
    root.append(modal);
    if (modal.isConnected) {
      assertAdaActionBindings(modal);
    }
    window.addEventListener(VIEW_SCALE_EVENT, render);
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    close,
    dispose,
    isOpen: () => !modal.hidden,
    open(dismissal?: { readonly intent: "back" | "close"; readonly label: string }): void {
      if (!modal.hidden) {
        return;
      }
      dismissAction.setLabel(dismissal?.label ?? labels.close);
      setFooterAction(dismissal?.intent ?? "close", footer);
      setOpen(true);
    },
    /** The entries to list; an open card redraws its page. */
    setEntries(next: readonly AchievementEntry[], percent: number): void {
      if (percent === unlockedPercent && JSON.stringify(next) === JSON.stringify(entries)) {
        return;
      }
      entries = next;
      unlockedPercent = percent;
      hasChecklist = entries.some((entry) => !entry.unlocked && entry.checklist?.length);
      render();
    },
  };
}
