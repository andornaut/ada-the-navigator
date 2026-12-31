import { pagerState } from "@andornaut/game-kit/runtime/ui/pager";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";
import type { PagerView } from "@andornaut/game-kit/runtime/web/ui/dom/pager";
import { REFUSAL_ATTRIBUTES } from "@andornaut/game-kit/runtime/web/ui/dom/refusalCue";
import { frameBox, readFrameAxes } from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";

import { authoredDialogue } from "../../data/authoredDialogue.ts";
import type { MapSymbol } from "../../data/destinations.ts";
import { STATION_JOB_TYPE_LABELS } from "../../data/jobs.ts";
import { TASK_COLORS, type TaskCategory } from "../../data/taskCategories.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { jobMapGlyph, uiIconUrl } from "../../data/uiIconUrl.ts";
import {
  activityQuestId,
  chartsQuestId,
  type MapPlace,
  type QuestEntry,
  type QuestObjective,
} from "../../model/index.ts";
import { createFooterFace } from "../actionFooter.ts";
import { adaActions, inCurrentView } from "../actions/index.ts";
import { ADA_TEXT_BUTTON } from "../buttonPresentation.ts";
import { createCompletionIndicator } from "../completionIndicator.ts";
import { matchingDialogueText, miningContractOreText, setDialogueText } from "../dialogueText.ts";
import { renderItemDetailHeader } from "../itemDetailContent.ts";
import { createKitCard } from "../kitCard.ts";
import { COLOURS, QUEST_LIST_PAGE_SIZE, QUEST_ROUTE_ARROW, units } from "../layout/index.ts";
import { readViewUnit, VIEW_SCALE_EVENT } from "../layoutDom/index.ts";
import { chipFace, chipGlyph, chipGlyphInkTop, type MapScreenLabels } from "../map/index.ts";
import type { MarkerDetailUse } from "../markerDetailUse.ts";
import { setFooterAction } from "../modal.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createModalLayer } from "../modalLayer.ts";
import { fitPager } from "../pager.ts";
import { createCardNote, setProseText } from "../prose.ts";
import { refuse } from "../refusal.ts";
import { createRepeatableMark } from "../repeatableMark.ts";
import { spriteIconPath } from "../spriteIconPath.ts";
import { CARGO_ICONS } from "../statusPill.ts";
import { createTrackedBadge, syncTrackedTitleBadge } from "../trackedBadge.ts";
import { trackingLabel } from "../trackingLabel.ts";
import {
  type QuestFlightLogEntry,
  type QuestsBodyData,
  type QuestsBodySchema,
  questsBodyTree,
} from "./questsBodyTree.ts";
import {
  type QuestFooterAction,
  type QuestFooterData,
  type QuestsFooterSchema,
  questsTree,
} from "./questsTree.ts";

export type QuestOrigin = "flight" | "list" | "ship";

const questCategory = (entry: QuestEntry) => entry.line.kind;
/** A friend's story takes the story tint. */
const categoryTint = (category: TaskCategory | "friend"): TaskCategory =>
  category === "friend" ? "story" : category;

const PAUSE_QUEST_LIST_PAGE_SIZE = 4;

type QuestList = Extract<QuestsBodyData, { mode: "list" }>;
type QuestPage = (QuestList["groups"][number] & { entries: QuestEntry[] })[];

/** The measured list has a heading then its rows for each group. Repeat the heading whenever
 * its rows continue on a new page. Keep one row even when it alone needs the body scroller. */
function questPages(
  groups: QuestList["groups"],
  maxRows: number,
  body?: HTMLElement,
  room?: number,
) {
  const measure = body !== undefined && room !== undefined;
  const limit = measure ? room * readViewUnit(body) : Infinity;
  const gap = measure ? parseFloat(getComputedStyle(body).rowGap) || 0 : 0;
  const children = measure ? Array.from(body.children) : [];
  const axes = measure ? readFrameAxes(body.ownerDocument) : undefined;
  let index = 0;
  let page: QuestPage = [];
  let rows = 0;
  let height = 0;
  const pages = [page];
  const childHeight = () => {
    const child = children[index++];
    return child && axes ? frameBox(axes, child).height : 0;
  };
  for (const group of groups) {
    const heading = childHeight();
    for (const entry of group.entries) {
      const row = childHeight();
      const continued = page.at(-1)?.category === group.category;
      const extra = gap + row + (continued ? 0 : heading + gap);
      if (rows === maxRows || (rows > 0 && height + extra > limit)) {
        page = [];
        pages.push(page);
        rows = 0;
        height = 0;
      }
      let section = page.at(-1);
      if (section?.category !== group.category) {
        section = { ...group, entries: [] };
        page.push(section);
        height += (rows ? gap : 0) + heading;
      }
      section.entries.push(entry);
      height += gap + row;
      rows++;
    }
  }
  return pages;
}

interface LocatedEndpoint {
  readonly kind: "source" | "target";
  readonly placeId: string;
}

/** Use the current visible map objective when the story has no authored route. */
export function questRoute(entry: QuestEntry, places: readonly MapPlace[]) {
  const { line } = entry;
  const mapObjective =
    line.kind === "story" && line.destination === undefined && line.target === null
      ? places.find(({ objective }) => objective)
      : undefined;
  return [
    ...(line.source === undefined ? [] : [{ id: line.source, kind: "source" as const }]),
    {
      id:
        line.destination === undefined
          ? (line.target ?? mapObjective?.id ?? null)
          : line.destination,
      kind: "target" as const,
    },
  ].map(({ id, kind }) => ({
    kind,
    location:
      mapObjective && kind === "target"
        ? { id: mapObjective.id, label: mapObjective.label, symbol: mapObjective.symbol }
        : (entry.locations.find((location) => location.id === id) ?? null),
    place: places.find((place) => place.id === id) ?? null,
  }));
}

/** Only supplied, revealed steps are rendered; a legacy quest retains its current action. */
export function questChecklist(entry: QuestEntry): readonly QuestObjective[] {
  const current: QuestObjective = {
    checked: false,
    label: entry.line.nextStep ?? entry.line.text,
    ...(entry.line.currentItemKind ? { itemKind: entry.line.currentItemKind } : {}),
    ...(entry.line.progress ? { count: entry.line.progress } : {}),
  };
  if (entry.line.objectives?.length) {
    return entry.line.objectives.some((row) => !row.checked)
      ? entry.line.objectives
      : [...entry.line.objectives, current];
  }
  return [
    ...(entry.line.requirements ?? []).map((row) => ({ ...row, checked: row.checked === true })),
    current,
  ];
}

/** The known map place an objective names, if any. */
function objectiveLocation(entry: QuestEntry, objective: QuestObjective) {
  return entry.locations.find(
    ({ id }) => id === (objective.location ?? entry.line.destination ?? entry.line.target),
  );
}

/** Existing inventory or known map identity, independent of completion state. */
export function questObjectiveIcon(entry: QuestEntry, objective: QuestObjective): string | null {
  if (objective.itemKind === "holodisk") {
    return spriteIconPath("icon-holodisk-20");
  }
  if (objective.itemKind) {
    return CARGO_ICONS[objective.itemKind];
  }
  const location = objectiveLocation(entry, objective);
  if (location?.symbol) {
    const glyph = chipGlyph({ identified: true, symbol: location.symbol });
    return glyph ? uiIconUrl(glyph) : null;
  }
  if (objective.location === undefined && entry.jobType) {
    return uiIconUrl(jobMapGlyph(entry.jobType));
  }
  return null;
}

/**
 * The face of the chip an objective's map symbol draws on, as the Quests list row's (art/layout.md
 * "Quest detail"); null for an inventory icon, which keeps its own colours.
 */
export function questObjectiveFace(entry: QuestEntry, objective: QuestObjective): string | null {
  if (objective.itemKind || !questObjectiveIcon(entry, objective)) {
    return null;
  }
  const location = objectiveLocation(entry, objective);
  return location?.symbol
    ? chipFace({
        job: false,
        symbol: location.symbol,
        taskCategory: categoryTint(questCategory(entry)),
      })
    : chipFace({ job: true, symbol: "job", taskCategory: "job" });
}

/**
 * Each objective row's icon and chip face. Once any row has an icon, every row keeps the icon slot,
 * so text starts line up down the list.
 */
export function questObjectiveRows(entry: QuestEntry, checklist: readonly QuestObjective[]) {
  const rows = checklist.map((step) => ({
    chipFace: questObjectiveFace(entry, step),
    iconPath: questObjectiveIcon(entry, step),
    step,
  }));
  const slot = rows.some(({ iconPath }) => iconPath !== null);
  return rows.map((row) => ({ ...row, slot }));
}

/** Presentation only: the canonical model has already selected these active quests. */
export function questContextIcon(
  context: { readonly quests: readonly QuestEntry[] } | null,
): string | null {
  if (!context?.quests.length) {
    return null;
  }
  const [entry] = context.quests;
  if (context.quests.length === 1 && entry) {
    if (entry.line.kind === "friend") {
      return uiIconUrl("icon-heart");
    }
    if (entry.jobType) {
      return uiIconUrl(chipGlyph({ identified: true, jobType: entry.jobType, symbol: "job" })!);
    }
    const step = questChecklist(entry).find((row) => !row.checked);
    if (step) {
      const path = questObjectiveIcon(entry, step);
      if (path) {
        return path;
      }
    }
  }
  return uiIconUrl(chipGlyph({ identified: true, symbol: "destination" })!);
}

export function createQuestsScreen(
  root: HTMLElement,
  options: {
    readonly labels: MapScreenLabels;
    readonly onClose: () => void;
    readonly onLocate: (id: string) => void;
    readonly reducedMotion: () => boolean;
    /** Each track's quest in the current galaxy (gameplay/quests.md "Tracked quest objective"). */
    readonly tracking?: {
      readonly canTrack: (questId: string) => boolean;
      readonly isTracked: (questId: string) => boolean;
      readonly stop: (questId: string) => boolean;
      readonly track: (questId: string) => boolean;
    };
  },
) {
  const { labels, tracking } = options;
  const modal = document.createElement("div");
  modal.className = "ada-modal ada-quests-screen";
  modal.hidden = true;
  let disposed = false;
  const headerClose = createStandardCloseAction(root, "close-quests", labels.close, {
    current: (button) => !disposed && !modal.hidden && inCurrentView(root, button),
    run: () => back(),
  });
  // The rendered list's pager, centred in the pinned footer between its pinned actions.
  let renderedPager: PagerView | undefined;
  const card = createKitCard(
    document,
    headerClose.element,
    {
      id: "ada-card-quests",
      middle: () => {
        const size = renderedPager && fitPager(renderedPager);
        return size && renderedPager && { element: renderedPager.element, size };
      },
      size: "large",
      title: labels.quests,
    },
    () =>
      [...card.footer.children]
        .filter((face) => face !== renderedPager?.element)
        .map((face) => {
          const button = face.querySelector<HTMLButtonElement>("button")!;
          const primary = button.getAttribute("data-ui-button-role") === "primary";
          return { button, role: primary ? ("primary" as const) : ("secondary" as const) };
        }),
  );
  card.card.dataset.dialog = "quests";
  card.footer.classList.add("ada-quest-footer");
  // Each render's footer layout takes the Kit footer group as its root, and disposing it
  // detaches that root, so the group returns to its slot before the next layout mounts.
  const footerSlot = card.footer.parentElement!;
  modal.append(card.frame);
  const renderedBindings: { dispose(): void }[] = [];
  let bodyLayout: ReturnType<typeof mountLayout<QuestsBodySchema>> | undefined;
  let footerLayout: ReturnType<typeof mountLayout<QuestsFooterSchema>> | undefined;
  let entries: readonly QuestEntry[] = [];
  let flightLog: readonly QuestFlightLogEntry[] = [];
  let showingFlightLog = false;
  let contextEntries: readonly QuestEntry[] | null = null;
  let contextUse: MarkerDetailUse | undefined;
  let refreshContextUse: (() => void) | undefined;
  let places: readonly MapPlace[] = [];
  let selected: string | null = null;
  let renderedTrack: string | null = null;
  let renderedTrackButton: HTMLButtonElement | undefined;
  let galaxy: GalaxyNumber | undefined;
  let origin: QuestOrigin = "list";
  let rootDismissal: Pick<QuestFooterData["dismiss"], "intent" | "label"> = {
    intent: "close",
    label: labels.close,
  };
  let signature = "";
  const stateSignature = () =>
    JSON.stringify([
      entries,
      places,
      galaxy,
      flightLog,
      entries.map(({ id }) => tracking?.isTracked(id) === true),
    ]);
  let listPage = 0;
  let listLayout: "pause" | "standard" = "standard";
  // The tallest page of the paged list since the card opened, in logical px.
  let pagedListHeight = 0;
  let suspended: LocatedEndpoint | undefined;
  let layer: ReturnType<typeof createModalLayer> | undefined;
  let leave: (() => void) | undefined;
  const release = () => {
    leave?.();
    leave = undefined;
    layer?.dispose();
    layer = undefined;
  };
  const hide = () => {
    release();
    contextEntries = null;
    contextUse = undefined;
    refreshContextUse = undefined;
    showingFlightLog = false;
    suspended = undefined;
    pagedListHeight = 0;
    modal.hidden = true;
  };
  const icon = (entry: QuestEntry, symbol?: MapSymbol, category?: TaskCategory) => {
    const image = document.createElement("img");
    // A list row's or route endpoint's symbol, on its face-colour chip.
    image.className = "ada-quest-icon ada-quest-chip";
    image.alt = "";
    const job = symbol === undefined && Boolean(entry.jobType);
    const taskCategory = symbol === undefined ? categoryTint(questCategory(entry)) : category;
    const shape = {
      job,
      ...(job && entry.jobType ? { jobType: entry.jobType } : {}),
      ...(taskCategory ? { taskCategory } : {}),
      symbol: symbol ?? (job ? "job" : "destination"),
    };
    image.style.background = chipFace(shape);
    const glyph = symbol === undefined ? null : chipGlyph({ ...shape, identified: true });
    const path =
      symbol === undefined
        ? questContextIcon({ quests: [entry] })
        : glyph
          ? uiIconUrl(glyph)
          : null;
    if (path) {
      image.src = path;
      image.style.setProperty(
        "--ada-chip-glyph-ink-top",
        units(chipGlyphInkTop(path.split("#")[1] ?? "")),
      );
    }
    return image;
  };
  const trackAction = (): {
    readonly id: string;
    readonly label: string;
    readonly stop: boolean;
  } | null => {
    if (!tracking || selected === null || showingFlightLog) {
      return null;
    }
    const entry = (contextEntries ?? entries).find((quest) => quest.id === selected);
    if (!entry || entry.galaxy !== galaxy) {
      return null;
    }
    const stop = tracking.isTracked(entry.id);
    return stop || tracking.canTrack(entry.id)
      ? { id: entry.id, label: trackingLabel(stop), stop }
      : null;
  };
  const trackKey = (action: ReturnType<typeof trackAction>) =>
    action && `${action.stop ? "stop" : "track"}:${action.id}`;
  /** A tracked quest's badge, in its task tint (gameplay/quests.md "Tracked quest objective"). */
  const trackedFace = (entry: QuestEntry): string | null =>
    tracking?.isTracked(entry.id) ? TASK_COLORS[categoryTint(questCategory(entry))] : null;
  const back = () => {
    if (showingFlightLog) {
      showingFlightLog = false;
      render({ flightLog: true });
    } else if (selected !== null && origin === "list") {
      const focusQuestId = selected;
      selected = null;
      render({ questId: focusQuestId });
    } else {
      hide();
      options.onClose();
    }
  };
  function render(
    focus: {
      close?: boolean;
      questId?: string;
      endpoint?: LocatedEndpoint;
      flightLog?: boolean;
      track?: boolean;
      /** The pager step that changed the page, which keeps focus while it can still step. */
      pager?: -1 | 1;
    } = {},
  ): void {
    let questFocus: HTMLButtonElement | undefined;
    let updateTrackButton: ((label: string) => void) | undefined;
    let stepPage: (direction: -1 | 1) => void = () => {};
    const scrollTop = focus.track ? card.body.scrollTop : 0;
    renderedTrackButton = undefined;
    refreshContextUse = undefined;
    for (const binding of renderedBindings.splice(0)) {
      binding.dispose();
    }
    if (!focus.track) {
      release();
    }
    footerLayout?.dispose();
    bodyLayout?.dispose();
    const visibleEntries =
      contextEntries ??
      (listLayout === "pause"
        ? entries.filter(
            (entry) =>
              entry.galaxy === galaxy &&
              (entry.line.kind === "story" ||
                entry.line.kind === "friend" ||
                entry.id.startsWith("job:") ||
                entry.id === chartsQuestId(galaxy) ||
                activityQuestId(entry.id)),
          )
        : entries);
    const entry = visibleEntries.find((entry) => entry.id === selected);
    const miningContract = entry?.id === "activity:2:miningContract";
    if (!entry) {
      selected = null;
    }
    const detail = !showingFlightLog && entry;
    if (detail) {
      const title = detail.line.text;
      card.setTitle(title);
      renderItemDetailHeader(card.title, title, icon(detail));
      // The named badge describes tracking without extending the Kit dialog's title.
      card.title.setAttribute("aria-label", title);
      syncTrackedTitleBadge(card.title, trackedFace(detail));
    } else {
      const listTitle = listLayout === "pause" ? labels.questsJobs : labels.quests;
      card.setTitle(showingFlightLog ? labels.flightLog : listTitle);
      card.title.classList.remove("ada-detail-header");
      card.title.removeAttribute("aria-label");
    }
    const body = document.createElement("div");
    if (detail && detail.line.kind === "job") {
      body.dataset.jobQuest = detail.id;
    }
    body.className = entry ? "ada-quest-content" : "ada-quest-list";
    const fitList = !entry && !showingFlightLog && listLayout === "pause";
    if (fitList) {
      body.dataset.pauseList = "";
    }
    // The Kit's modal body is the scroller: it takes the tab stop while the log overflows it.
    if (showingFlightLog) {
      body.setAttribute("role", "region");
      body.setAttribute("aria-label", labels.flightLog);
    }
    footerSlot.append(card.footer);
    const footer = card.footer;
    const footerActions = new Map<QuestFooterAction, () => void>();
    let other: QuestFooterData["other"];
    let pager: QuestFooterData["pager"];
    let bodyData: QuestsBodyData;
    const selectPage = (pages: readonly QuestPage[]) => {
      const returnPage =
        fitList && focus.questId
          ? pages.findIndex((groups) =>
              groups.some(({ entries }) => entries.some(({ id }) => id === focus.questId)),
            )
          : -1;
      listPage = returnPage < 0 ? Math.min(listPage, pages.length - 1) : returnPage;
      if (pages.length > 1) {
        stepPage = (direction) => {
          const target = listPage + direction;
          if (target >= 0 && target < pages.length) {
            listPage = target;
            render({ pager: direction });
          }
        };
        pager = { page: listPage, pages: pages.length };
      }
      return pages[listPage]!;
    };
    const offersFlightLog =
      !showingFlightLog &&
      !entry &&
      contextEntries === null &&
      origin !== "ship" &&
      flightLog.length > 0;
    if (showingFlightLog) {
      bodyData = { entries: flightLog, mode: "flightLog" };
    } else if (entry) {
      const line = entry.line;
      const endpoints = questRoute(entry, entry.galaxy === galaxy ? places : []);
      // The synthesized current row repeats the detail title unless it names a next step or a
      // count; the title already states it, whatever the row's icon.
      const checklist = [...questChecklist(entry)];
      if (
        (!line.objectives?.length || line.objectives.every(({ checked }) => checked)) &&
        line.nextStep === undefined &&
        !line.progress
      ) {
        checklist.pop();
      }
      const category =
        entry.id.startsWith("job:") && entry.jobType
          ? STATION_JOB_TYPE_LABELS[entry.jobType]
          : undefined;
      bodyData = {
        ...(category ? { category } : {}),
        mode: "detail",
        objectivesName: labels.objectives,
        ...(line.description && line.description !== line.text
          ? {
              description: miningContract
                ? miningContractOreText(line.description)
                : matchingDialogueText(line.description, line.inlineDescription),
            }
          : {}),
        objectives: questObjectiveRows(entry, checklist),
        ...(line.source !== undefined ||
        line.destination !== undefined ||
        line.target !== null ||
        endpoints.some(({ place }) => place !== null)
          ? { route: endpoints.map((endpoint) => ({ endpoint, entry })) }
          : {}),
        reward: {
          name: line.outcome && !line.reward ? labels.questOutcome : labels.questReward,
          text:
            line.reward && /^\d+ Stardust$/u.test(line.reward)
              ? authoredDialogue({ icon: "stardust", text: line.reward }).inlineText
              : (line.reward ?? line.outcome ?? labels.questStoryProgress),
        },
      };
      if (origin === "flight" && contextEntries === null) {
        other = { label: labels.questOtherQuests ?? "" };
        footerActions.set("other", () => {
          selected = null;
          render();
        });
      }
    } else {
      if (offersFlightLog) {
        footerActions.set("flightLog", () => {
          showingFlightLog = true;
          render();
        });
      }
      const categories = ["story", "friend", "job"] as const;
      const groups: QuestList["groups"][number][] = [];
      const headings = {
        friend: labels.questsFriendsHeading,
        job: labels.questsJobsHeading,
        story: labels.questsStoryHeading,
      };
      for (const category of categories) {
        const group = visibleEntries.filter((entry) => questCategory(entry) === category);
        if (group.length) {
          groups.push({ category, entries: group, heading: headings[category] ?? "" });
        }
      }
      const rows = groups.reduce((count, group) => count + group.entries.length, 0);
      if (fitList && rows > PAUSE_QUEST_LIST_PAGE_SIZE) {
        pager = { page: 0, pages: Math.ceil(rows / PAUSE_QUEST_LIST_PAGE_SIZE) };
      }
      bodyData = {
        groups: fitList ? groups : selectPage(questPages(groups, QUEST_LIST_PAGE_SIZE)),
        mode: "list",
        ...(!rows ? { emptyText: labels.questsEmpty } : {}),
      };
    }
    // Each route's stacking check, which reports whether it moved To to or from its own row.
    const routeFits: (() => boolean)[] = [];
    bodyLayout = mountLayout<QuestsBodySchema>(
      {
        components: {
          body: {
            create() {
              return { dispose() {}, element: body, slots: { content: body }, update() {} };
            },
            slots: ["content"],
          },
          heading: {
            create(initial) {
              const heading = document.createElement("h3");
              heading.textContent = initial.text;
              heading.style.color = TASK_COLORS[categoryTint(initial.category)];
              return { dispose() {}, element: heading, slots: {}, update() {} };
            },
            slots: [],
          },
          log: {
            create() {
              const list = document.createElement("ul");
              list.className = "ada-flight-log-entries";
              list.setAttribute("role", "list");
              return { dispose() {}, element: list, slots: { entries: list }, update() {} };
            },
            slots: ["entries"],
          },
          logEntry: {
            create(initial) {
              const row = document.createElement("li");
              row.dataset.flightLogId = initial.id;
              row.textContent = initial.text;
              return { dispose() {}, element: row, slots: {}, update() {} };
            },
            slots: [],
          },
          objective: {
            create(initial) {
              const { chipFace: face, iconPath, slot, step } = initial;
              const row = document.createElement("div");
              row.className = "ada-quest-requirement";
              row.append(createCompletionIndicator(step.label, step.checked));
              if (iconPath) {
                const image = document.createElement("img");
                // Every kind takes the row's one icon slot: a map symbol on its face-colour chip,
                // an inventory icon bare.
                image.className = `ada-quest-icon ada-quest-slot${face ? " ada-quest-chip" : ""}`;
                if (face) {
                  image.style.background = face;
                }
                image.alt = "";
                image.src = iconPath;
                image.setAttribute("aria-hidden", "true");
                row.append(image);
              } else if (slot) {
                const empty = document.createElement("div");
                empty.className = "ada-quest-slot";
                empty.setAttribute("aria-hidden", "true");
                row.append(empty);
              }
              const text = document.createElement("span");
              setDialogueText(
                text,
                miningContract ? miningContractOreText(step.label) : step.label,
              );
              row.append(text);
              if (step.count) {
                const count = document.createElement("strong");
                count.textContent = step.count;
                row.append(count);
              }

              return { dispose() {}, element: row, slots: {}, update() {} };
            },
            slots: [],
          },
          paragraph: {
            create(initial) {
              const text = document.createElement("p");
              if (initial.className) {
                text.className = initial.className;
              }
              setProseText(text, initial.text, initial.category);
              return { dispose() {}, element: text, slots: {}, update() {} };
            },
            slots: [],
          },
          quest: {
            create(initial) {
              const item = initial.entry;
              const action = adaActions(root).button({
                appearance: ADA_TEXT_BUTTON,
                content: { kind: "text", label: item.line.text },
                getAction: (button) =>
                  !disposed && !modal.hidden && inCurrentView(root, button)
                    ? {
                        activate: () => {
                          selected = item.id;
                          origin = "list";
                          render();
                        },
                      }
                    : null,
                getState: (button) => ({
                  availability: button.disabled ? { kind: "disabled" } : { kind: "available" },
                }),
              });
              const button = action.element;
              button.dataset.questId = item.id;
              setButtonRole("secondary", button);
              if (item.id === focus.questId) {
                questFocus = button;
              }
              button.prepend(icon(item));
              // A tracked quest's badge stands at the row's right end.
              const face = trackedFace(item);
              if (face) {
                button.append(createTrackedBadge(document, face));
              }
              // An activity's row adds the Repeatable mark on its own line under the title.
              const text = button.querySelector(".ui-control-label");
              if (activityQuestId(item.id) && labels.repeatable && text) {
                const mark = createRepeatableMark(document, labels.repeatable);
                mark.setAttribute("aria-hidden", "true");
                button.dataset.repeatable = "";
                text.append(mark);
              }
              return { dispose: action.dispose, element: button, slots: {}, update() {} };
            },
            slots: [],
          },
          route: {
            create(initial) {
              const route = document.createElement("div");
              route.className = "ada-quest-route";
              let arrow: Element | undefined;
              const faces: HTMLElement[] = [];
              for (const { endpoint, entry } of initial.endpoints) {
                // The arrow leads the destination, after From when the route has one.
                if (endpoint.kind === "target") {
                  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
                  svg.setAttribute("viewBox", QUEST_ROUTE_ARROW.viewBox);
                  svg.setAttribute("class", "ada-quest-arrow");
                  svg.setAttribute("aria-hidden", "true");
                  for (const d of [QUEST_ROUTE_ARROW.shaft, QUEST_ROUTE_ARROW.head]) {
                    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
                    path.setAttribute("d", d);
                    path.setAttribute("fill", COLOURS.supporting);
                    svg.append(path);
                  }
                  route.append(svg);
                  arrow = svg;
                }
                const placeId = endpoint.place?.id;
                const disabled =
                  origin === "ship" || endpoint.location === null || placeId === undefined;
                const direction =
                  (endpoint.kind === "source" ? labels.questFrom : labels.questTo) ?? "";
                const location = endpoint.location?.label ?? labels.questExplore ?? "";
                const name = `${direction} ${location}`.trim();
                // Ship shows route context without offering Map navigation.
                const pointerRefusal = disabled && origin !== "ship" && name !== "";
                let stopRefusal: (() => void) | undefined;
                const action = adaActions(root).button({
                  appearance: ADA_TEXT_BUTTON,
                  content: { kind: "text", label: name || labels.quests },
                  getAction: (element) =>
                    !disposed && !modal.hidden && inCurrentView(root, element)
                      ? {
                          activate: () => {
                            if (disabled || placeId === undefined) {
                              return;
                            }
                            suspended = { kind: endpoint.kind, placeId };
                            release();
                            modal.hidden = true;
                            options.onLocate(placeId);
                          },
                        }
                      : null,
                  // A located endpoint off the Ship refuses a tap with the cue, not a key.
                  getState: (element) => ({
                    availability: pointerRefusal
                      ? { kind: "pointer-refusal" }
                      : { kind: disabled || element.disabled ? "disabled" : "available" },
                  }),
                  ...(pointerRefusal
                    ? {
                        onPointerRefusal: () => {
                          focusTarget(card.card);
                          if (
                            !button.hasAttribute(REFUSAL_ATTRIBUTES.red) &&
                            !button.hasAttribute(REFUSAL_ATTRIBUTES.shake)
                          ) {
                            stopRefusal = refuse(button, options.reducedMotion());
                          }
                        },
                      }
                    : {}),
                });
                const button = action.element;
                // Keep the route's compound content and layout on the Kit-owned button.
                button.classList.add("ada-quest-endpoint");
                button.replaceChildren();
                renderedBindings.push({
                  dispose() {
                    action.dispose();
                    stopRefusal?.();
                  },
                });
                if (endpoint.location?.symbol) {
                  const image = icon(entry, endpoint.location.symbol, endpoint.place?.taskCategory);
                  if (image) {
                    button.append(image);
                  }
                }
                // The arrow shows the direction; From and To are in the accessible name only.
                const text = document.createElement("span");
                text.textContent = location;
                button.append(text);
                button.setAttribute(
                  "aria-label",
                  origin !== "ship" && endpoint.location && endpoint.place
                    ? `${labels.questLocate ?? ""}: ${name}`
                    : name,
                );
                if (
                  !disabled &&
                  focus.endpoint?.kind === endpoint.kind &&
                  focus.endpoint.placeId === placeId
                ) {
                  questFocus = button;
                }
                route.append(button);
                faces.push(button);
              }
              // From, the arrow and To share one row when they fit with BUTTON_GAP each side of
              // the arrow; otherwise To drops to a second row (data-stacked). True when that
              // changed the route's height, so the card fits its body again.
              const view = document.defaultView;
              const fit = () => {
                const [from, to] = faces;
                if (!view || !from || !to || !arrow) {
                  return false;
                }
                // Layout widths, untransformed by the play frame's scale or turn.
                const width = (element: Element) =>
                  parseFloat(view.getComputedStyle(element).width);
                const style = view.getComputedStyle(route);
                const needed =
                  width(from) + width(arrow) + width(to) + 2 * parseFloat(style.columnGap);
                const room =
                  route.clientWidth -
                  parseFloat(style.paddingLeft) -
                  parseFloat(style.paddingRight);
                const stacked = needed > room + 0.5;
                if (stacked === route.hasAttribute("data-stacked")) {
                  return false;
                }
                route.toggleAttribute("data-stacked", stacked);
                return true;
              };
              routeFits.push(fit);
              // A later width change, such as a view resize, restacks the route and refits the card.
              const resized =
                faces.length > 1 && view?.ResizeObserver
                  ? new view.ResizeObserver(() => {
                      if (fit()) {
                        card.fit();
                      }
                    })
                  : undefined;
              resized?.observe(route);

              return {
                dispose() {
                  resized?.disconnect();
                },
                element: route,
                slots: {},
                update() {},
              };
            },
            slots: [],
          },
          section: {
            create(initial) {
              const section = document.createElement("section");
              section.className = initial.className;
              if (initial.name) {
                const heading = document.createElement("h3");
                heading.textContent = initial.name;
                section.append(heading);
              }
              if (initial.text) {
                const p = document.createElement("p");
                setDialogueText(p, initial.text);
                section.append(p);
              }
              return { dispose() {}, element: section, slots: { content: section }, update() {} };
            },
            slots: ["content"],
          },
        },
        host: card.body,
      },
      questsBodyTree(bodyData),
    );
    const track = trackAction();
    renderedTrack = trackKey(track);
    if (tracking && track !== null) {
      footerActions.set("track", () => {
        const current = trackAction();
        if (
          !current ||
          current.id !== track.id ||
          trackKey(current) !== renderedTrack ||
          !(current.stop ? tracking.stop(current.id) : tracking.track(current.id)) ||
          modal.hidden ||
          selected !== track.id
        ) {
          return;
        }
        const next = trackAction();
        if (!next || !updateTrackButton || !renderedTrackButton) {
          render({ track: true });
          return;
        }
        // Keep the same registered button under the touch's native follow-up click.
        // The root can then suppress that click for the gesture it already handled.
        renderedTrack = trackKey(next);
        updateTrackButton(next.label);
        syncTrackedTitleBadge(card.title, entry ? trackedFace(entry) : null);
        card.fit();
        focusTarget(renderedTrackButton);
        signature = stateSignature();
      });
    }
    const detailBack = showingFlightLog || (entry && origin === "list");
    const footerData: QuestFooterData = {
      dismiss: detailBack
        ? { actionId: "quest-back", intent: "back", label: labels.questBack ?? labels.close }
        : { actionId: "quest-close", ...rootDismissal },
      ...(offersFlightLog ? { flightLog: { label: labels.flightLog } } : {}),
      ...(other === undefined ? {} : { other }),
      ...(track === null
        ? {}
        : {
            track: {
              actionId: "quest-track",
              label: track.label,
            },
          }),
    };
    const use = entry ? contextUse : undefined;
    let useLabel = use?.label() ?? null;
    const useReason = use && createCardNote();
    if (useReason) {
      useReason.id = "ada-quest-use-reason";
      useReason.classList.add("ada-marker-use-reason");
      useReason.textContent = (useLabel && use?.reason?.()) || "";
      useReason.hidden = !useReason.textContent;
      body.append(useReason);
    }
    const footerTree = () => questsTree({ ...footerData, ...(pager && { pager }), useLabel });
    let useButton: HTMLButtonElement | undefined;
    if (use && useReason) {
      const updateUse = (label: string | null) => {
        const reason = (label && use.reason?.()) || "";
        if (label === useLabel && useReason.textContent === reason) {
          return;
        }
        const focused = document.activeElement === useButton;
        useLabel = label;
        useReason.textContent = reason;
        useReason.hidden = !reason;
        footerLayout?.update(footerTree());
        card.fit();
        if (focused) {
          focusTarget(close);
        }
      };
      refreshContextUse = () => updateUse(use.label());
      footerActions.set("use", () => {
        const label = use.label();
        if (modal.hidden || contextUse !== use || selected !== entry?.id) {
          return;
        }
        if (label !== useLabel || label === null || use.reason?.()) {
          updateUse(label);
          return;
        }
        hide();
        options.onClose();
        use.run();
      });
    }
    footerActions.set("dismiss", back);
    const footerRun = (action: QuestFooterAction) => {
      const run = footerActions.get(action);
      if (!run) {
        throw new Error("Unregistered Quest footer action");
      }
      return run;
    };
    let close!: HTMLButtonElement;
    footerLayout = mountLayout<QuestsFooterSchema>(
      {
        components: {
          button: {
            create: (initial) => {
              const run = footerRun(initial.action);
              let props = initial;
              const action = adaActions(root).button({
                appearance: ADA_TEXT_BUTTON,
                content: { kind: "text", label: initial.label },
                getAction: (button) =>
                  !disposed && !modal.hidden && inCurrentView(root, button)
                    ? { activate: run }
                    : null,
                getState: () => ({
                  availability:
                    (initial.action === "track" && trackKey(trackAction()) !== renderedTrack) ||
                    (initial.action === "use" && Boolean(use?.reason?.()))
                      ? { kind: "disabled" }
                      : { kind: "available" },
                }),
              });
              const button = action.element;
              if (initial.actionId !== undefined) {
                button.dataset.action = initial.actionId;
              }
              if (initial.action === "use") {
                useButton = button;
              }
              if (initial.action === "dismiss") {
                close = button;
                if (focus.close) {
                  questFocus = button;
                }
              }
              if (initial.action === "flightLog" && focus.flightLog) {
                questFocus = button;
              }
              if (initial.action === "track") {
                renderedTrackButton = button;
                updateTrackButton = (label) => {
                  action.setContent({ kind: "text", label });
                  action.refresh();
                };
                if (focus.track) {
                  questFocus = button;
                }
              }
              const update = (data: QuestsFooterSchema["button"]["props"]) => {
                if (data.label !== props.label) {
                  action.setContent({ kind: "text", label: data.label });
                }
                props = data;
                if (data.action === "use" && useReason && !useReason.hidden) {
                  button.setAttribute("aria-describedby", useReason.id);
                } else {
                  button.removeAttribute("aria-describedby");
                }
                setButtonRole(data.role, button);
                action.refresh();
              };
              update(initial);
              return {
                dispose: action.dispose,
                element: createFooterFace(button),
                slots: {},
                update,
              };
            },
            slots: [],
          },
          footer: {
            create(initial) {
              const update = (data: QuestsFooterSchema["footer"]["props"]) => {
                setFooterAction(data.intent, footer);
              };
              update(initial);
              return { dispose() {}, element: footer, slots: { controls: footer }, update };
            },
            slots: ["controls"],
          },
          pager: {
            create(initial) {
              let props = initial;
              const pager = adaActions(root).pager({
                active: () => !disposed && !modal.hidden && inCurrentView(root, pager.element),
                appearance: ADA_TEXT_BUTTON,
                className: "ada-pager",
                countText: (state) =>
                  labels.page
                    .replace("{page}", String(state.page + 1))
                    .replace("{pages}", String(state.pages)),
                labels: { next: labels.next, previous: labels.previous },
                state: () => pagerState(props.page, props.pages),
                step: (direction) => stepPage(direction),
              });
              pager.previous.element.dataset.action = "quest-previous";
              pager.next.element.dataset.action = "quest-next";
              renderedPager = pager;
              const update = (data: QuestsFooterSchema["pager"]["props"]) => {
                props = data;
                pager.refresh();
              };
              // Each render disposes the last footer layout, and with it the last pager.
              const dispose = () => {
                pager.dispose();
                renderedPager = undefined;
              };
              return { dispose, element: pager.element, slots: {}, update };
            },
            slots: [],
          },
        },
        host: footerSlot,
      },
      footerTree(),
    );
    adaActions(root).assertBound(body);
    adaActions(root).assertBound(footer);
    // The body scrolls alone; the footer stays pinned below it when prose or a route wraps.
    card.body.replaceChildren(body);
    adaActions(root).assertBound(card.frame);
    modal.hidden = false;
    card.fit();
    // The route stacks at the card's laid-out width; the card then fits the body it makes, so the
    // body scrolls only past the content rect (art/layout.md "Quest detail").
    if (routeFits.map((fit) => fit()).includes(true)) {
      card.fit();
    }
    if (fitList && bodyData.mode === "list") {
      const measurePages = () =>
        questPages(bodyData.groups, PAUSE_QUEST_LIST_PAGE_SIZE, body, card.bodyRoom());
      let pages = measurePages();
      if (!pager && pages.length > 1) {
        // Fitting the real pager can reduce the room left for the list.
        pager = { page: 0, pages: pages.length };
        footerLayout.update(footerTree());
        card.fit();
        pages = measurePages();
      }
      const groups = selectPage(pages);
      if (pages.length > 1) {
        bodyLayout.update(questsBodyTree({ ...bodyData, groups }));
        footerLayout.update(footerTree());
        card.fit();
      }
    }
    if (renderedPager) {
      // A paged list keeps its tallest page's height, so a shorter last page leaves the card's
      // size, and the footer's place, as they were.
      const height = (parseFloat(getComputedStyle(body).height) || 0) / readViewUnit(body);
      const heldHeight = fitList
        ? Math.min(pagedListHeight, card.bodyRoom() ?? Infinity)
        : pagedListHeight;
      if (height < heldHeight) {
        body.style.minHeight = units(heldHeight);
        card.fit();
      }
      pagedListHeight = Math.max(pagedListHeight, height);
    } else {
      pagedListHeight = 0;
    }
    if (renderedPager && focus.pager !== undefined) {
      // Paging keeps focus on the step that paged, or the other step once it reaches its end.
      const [next, previous] = [renderedPager.next.element, renderedPager.previous.element];
      const [same, other] = focus.pager < 0 ? [previous, next] : [next, previous];
      questFocus = !same.disabled ? same : !other.disabled ? other : questFocus;
    }
    if (layer) {
      focusTarget(questFocus ?? close);
      card.body.scrollTop = scrollTop;
    } else {
      layer = createModalLayer(modal);
      leave = layer.open({ close: back, focus: questFocus ?? close }, card.card);
    }
    signature = stateSignature();
  }
  const refitList = () => {
    if (modal.hidden || selected !== null || showingFlightLog || listLayout !== "pause") {
      return;
    }
    const active = document.activeElement as HTMLElement | null;
    const action = active?.dataset.action;
    pagedListHeight = 0;
    render({
      close: action === "quest-close",
      flightLog: action === "quest-flight-log",
      ...(action === "quest-next" || action === "quest-previous"
        ? { pager: action === "quest-next" ? 1 : -1 }
        : {}),
      ...(active?.dataset.questId ? { questId: active.dataset.questId } : {}),
    });
  };
  const view = root.ownerDocument.defaultView;
  function dispose(): void {
    disposed = true;
    headerClose.dispose();
    for (const binding of renderedBindings) {
      binding.dispose();
    }
    renderedBindings.length = 0;
    hide();
    footerLayout?.dispose();
    bodyLayout?.dispose();
    view?.removeEventListener("resize", refitList);
    view?.removeEventListener(VIEW_SCALE_EVENT, refitList);
    card.dispose();
    modal.remove();
  }
  try {
    adaActions(root).assertBound(card.frame);
    root.append(modal);
    view?.addEventListener("resize", refitList);
    view?.addEventListener(VIEW_SCALE_EVENT, refitList);
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    back,
    close: hide,
    dispose,
    focus(): void {
      focusTarget(
        card.card.querySelector<HTMLButtonElement>('[data-ui-button-role="primary"]') ??
          headerClose.element,
      );
    },
    isOpen: () => !modal.hidden,
    isSuspended: () => suspended !== undefined,
    open(
      id: string | null = null,
      from: QuestOrigin = "list",
      dismissal?: Pick<QuestFooterData["dismiss"], "intent" | "label">,
      nextListLayout: "pause" | "standard" = "standard",
    ): void {
      if (listLayout !== nextListLayout) {
        listPage = 0;
      }
      listLayout = nextListLayout;
      rootDismissal = dismissal ?? { intent: "close", label: labels.close };
      contextEntries = null;
      contextUse = undefined;
      showingFlightLog = false;
      suspended = undefined;
      selected = id;
      origin = from;
      render();
    },
    /** Entries come from the canonical model getter; no object association is inferred here. */
    openContext(
      context: {
        readonly targetId: string;
        readonly quests: readonly QuestEntry[];
        readonly use?: MarkerDetailUse;
      } | null,
      dismissal?: Pick<QuestFooterData["dismiss"], "intent" | "label">,
    ): boolean {
      if (!context?.quests.length) {
        return false;
      }
      rootDismissal = dismissal ?? { intent: "close", label: labels.close };
      suspended = undefined;
      contextEntries = [...context.quests];
      listLayout = "standard";
      contextUse = context.use;
      showingFlightLog = false;
      selected = contextEntries.length === 1 ? contextEntries[0]!.id : null;
      origin = contextEntries.length === 1 ? "flight" : "list";
      listPage = 0;
      render();
      return true;
    },
    resume(): void {
      if (!suspended || disposed) {
        return;
      }
      const endpoint = suspended;
      suspended = undefined;
      if (contextEntries?.length === 0) {
        hide();
        options.onClose();
      } else {
        render({ endpoint });
      }
    },
    setState(
      next: readonly QuestEntry[],
      knownPlaces: readonly MapPlace[],
      currentGalaxy?: GalaxyNumber,
      nextFlightLog: readonly QuestFlightLogEntry[] = [],
    ): void {
      flightLog = nextFlightLog;
      if (!flightLog.length) {
        showingFlightLog = false;
      }
      if (listLayout === "pause" && galaxy !== currentGalaxy) {
        listPage = 0;
        pagedListHeight = 0;
      }
      galaxy = currentGalaxy;
      entries = next;
      places = knownPlaces;
      const revision = stateSignature();
      if (contextEntries) {
        const ids = new Set(contextEntries.map(({ id }) => id));
        contextEntries = next.filter(({ id }) => ids.has(id));
        if (contextEntries.length === 0 && !modal.hidden) {
          hide();
          signature = revision;
          options.onClose();
          return;
        }
      }
      if (!modal.hidden && (signature !== revision || renderedTrack !== trackKey(trackAction()))) {
        render({
          track:
            renderedTrackButton !== undefined && renderedTrackButton === document.activeElement,
        });
      } else if (!modal.hidden) {
        refreshContextUse?.();
      }
      signature = revision;
    },
  };
}
