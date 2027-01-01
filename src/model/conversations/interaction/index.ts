import {
  ANDROMEDA_CONVERSATIONS,
  andromedaConversation,
  type AndromedaConversationId,
} from "../../../data/andromeda.ts";
import { CAST } from "../../../data/cast.ts";
import {
  CONVERSATIONS,
  INTERACTION_COPY,
  type InteractionCopy,
  type InteractionLine,
  type InteractionTopic,
  MINER_CARRIER_LINES,
  SALVAGER_HAMMER_LINES,
  SPEAKERS,
  SUNFLOWER_APPROACH_COPY,
} from "../../../data/conversations.ts";
import { friendConversation } from "../../../data/friendStories/index.ts";
import { isStoryCall, storyCallCopy } from "../../../data/storyCalls.ts";
import type { DialogueCategory } from "../../../data/taskCategories.ts";
import { phantomSettlementCopy } from "../../phantom/authored/index.ts";
import { fill } from "../../shop.ts";
import { taskPanelInlineText } from "../../taskDialogue.ts";
import type {
  ConversationRead,
  DialogueChoice,
  DialogueState,
  GalaxyProgress,
} from "../../types.ts";

/** A generic continuation may advance or be skipped without choosing a named action. */
export function linearDialogueContinuation(
  choices: readonly DialogueChoice[],
): "continue" | undefined {
  const visible = choices.filter(({ id }) => id !== "optional");
  const choice = visible[0];
  return visible.length === 1 &&
    choice?.id === "continue" &&
    !choice.refused &&
    (choice.label === "Continue" || choice.label === "Next")
    ? "continue"
    : undefined;
}

// Optional chapter help: changing the Needle approach leaves the route to the quest outcome.
const OFF_ROUTE_CHOICES: ReadonlySet<string> = new Set(["changeApproach"]);
const OFF_ROUTE_PANELS: ReadonlySet<string> = new Set(["needle.learningChange"]);

type InteractionThread = readonly { key: string; topic: InteractionTopic }[];

type InteractionPage =
  | { kind: "main"; index: number }
  | { kind: "topics" }
  | { kind: "answer"; index: number; thread: InteractionThread }
  | { kind: "fork"; thread: InteractionThread };

type ResolvedTopicExit = { readonly index: number; readonly label: string };

interface InteractionFrame {
  readonly copy: InteractionCopy;
  readonly continues: boolean;
  /** The page whose outcome opened this panel, the parent of the panel's opening page. */
  readonly origin: InteractionFrame | undefined;
  readonly page: InteractionPage;
  readonly panel: DialogueState;
  readonly topicExit: ResolvedTopicExit | undefined;
}

/** The nearest page of the chain whose panel has a topic list, where the shown thread began. */
function interactionThreadRoot(
  frame: InteractionFrame | null | undefined,
): InteractionFrame | undefined {
  let root = frame ?? undefined;
  while (root && !root.topicExit) {
    root = root.origin;
  }
  return root;
}

function interactionAtOutcome({ copy, page }: InteractionFrame): boolean {
  return page.kind === "main" && page.index >= copy.lines.length - 1;
}

/** A fork's choices show on the page of its last line, so that line has no answer page. */
function interactionAnswerPages(topic: InteractionTopic): number {
  return topic.lines.length - (topic.choices ? 1 : 0);
}

/** A topic list shows on the page of its introducing line, so that line has no page of its own. */
function interactionFirstPage(
  copy: InteractionCopy,
  topicExit: ResolvedTopicExit | undefined,
  { page }: DialogueState,
): InteractionPage {
  if (page !== undefined) {
    return { index: Math.min(page, copy.lines.length - 1), kind: "main" };
  }
  return topicExit || copy.openList ? { kind: "topics" } : { index: 0, kind: "main" };
}

/** The list a thread's last topic was chosen from. */
function interactionTopicList(thread: InteractionThread): InteractionPage {
  return thread.length > 1 ? { kind: "fork", thread: thread.slice(0, -1) } : { kind: "topics" };
}

/**
 * The page that leads to this one in the panel's conversation tree, or undefined on the panel's
 * opening page. A topic answer's parent is its list; the topic list opens the panel.
 */
function interactionParentPage({ page, topicExit }: InteractionFrame): InteractionPage | undefined {
  if (page.kind === "main") {
    if (topicExit && page.index <= topicExit.index) {
      return { kind: "topics" };
    }
    return page.index > 0 ? { index: page.index - 1, kind: "main" } : undefined;
  }
  if (page.kind === "answer") {
    return page.index > 0 ? { ...page, index: page.index - 1 } : interactionTopicList(page.thread);
  }
  if (page.kind === "fork") {
    const pages = interactionAnswerPages(page.thread.at(-1)!.topic);
    return pages > 0
      ? { index: pages - 1, kind: "answer", thread: page.thread }
      : interactionTopicList(page.thread);
  }
  return undefined;
}

/** Previous's target: the parent page, or on a panel's opening page the page that opened it. */
function interactionParent(frame: InteractionFrame): InteractionFrame | undefined {
  const page = interactionParentPage(frame);
  return page ? { ...frame, page } : frame.origin;
}

function interactionNextPage(frame: InteractionFrame): InteractionPage | undefined {
  const { page } = frame;
  if (page.kind === "answer") {
    const topic = page.thread.at(-1)!.topic;
    if (page.index + 1 < interactionAnswerPages(topic)) {
      return { ...page, index: page.index + 1 };
    }
    return topic.choices ? { kind: "fork", thread: page.thread } : { kind: topic.returnTo };
  }
  if (page.kind === "main" && !interactionAtOutcome(frame)) {
    return { index: page.index + 1, kind: "main" };
  }
  return page.kind === "main" && frame.panel.finished ? { kind: "topics" } : undefined;
}

function interactionNextAction(frame: InteractionFrame): "page" | "continue" | undefined {
  if (interactionNextPage(frame)) {
    return "page";
  }
  return interactionAtOutcome(frame) ? linearDialogueContinuation(frame.panel.choices) : undefined;
}

/** Reject an ambiguous or incomplete path before offering its topic menu. */
function validInteractionTopics(
  topics: readonly InteractionTopic[],
  ancestors: readonly InteractionTopic[] = [],
): boolean {
  const ids = new Set<string>();
  for (const topic of topics) {
    if (!topic.id?.trim() || ids.has(topic.id) || !topic.label.trim()) {
      return false;
    }
    ids.add(topic.id);
    if (topic.choices) {
      if (
        topic.returnTo !== undefined ||
        !topic.choices.length ||
        ancestors.includes(topic) ||
        !validInteractionTopics(topic.choices, [...ancestors, topic])
      ) {
        return false;
      }
    } else if (topic.returnTo !== "topics" || !topic.lines.length) {
      return false;
    }
  }
  return true;
}

/** Validate the authored edge before displaying or dispatching it. */
function interactionTopicExit(copy: InteractionCopy): ResolvedTopicExit | undefined {
  const edge = copy.topicExit;
  if (copy.topics.length && edge?.label.trim() && edge.target.trim()) {
    const index = copy.lines.findIndex(({ id }) => id === edge.target);
    if (
      index > 0 &&
      copy.lines.findLastIndex(({ id }) => id === edge.target) === index &&
      validInteractionTopics(copy.topics)
    ) {
      return { index, label: edge.label };
    }
  }
  // An invalid edge leaves the main exchange available as ordinary linear pages.
  return undefined;
}

/** Whether a conversation has a topic list, which its story option's thread returns to. */
export function hasTopicList(copy: InteractionCopy): boolean {
  return interactionTopicExit(copy) !== undefined;
}

/**
 * The copy of a conversation whose outcome is committed: its topic list, then every page of the
 * story option's thread in a row. A page that only asked for a choice is passed over, and a
 * holodisk's memory ends the thread.
 */
export function finishedConversation(
  copies: readonly [InteractionCopy, ...InteractionCopy[]],
  memory?: InteractionLine,
): InteractionCopy {
  const [{ party, topicExit, topics }] = copies;
  return {
    lines: [
      ...copies.flatMap(({ end, lines }) => [
        ...lines.filter(({ asks }) => !asks),
        ...(end ? [end] : []),
      ]),
      ...(memory ? [memory] : []),
    ],
    party,
    ...(topicExit && { topicExit }),
    topics,
  };
}

/** Names a read thread: a conversation's story option, or the topic the ids lead to. */
const threadKey = (context: string, ...topics: readonly string[]): string =>
  JSON.stringify([context, ...topics]);

/**
 * Traverses presentation pages, where Previous goes to the current page's parent, and remembers
 * the continuation of outcomes already applied.
 */
export class InteractionConversation {
  private live: InteractionFrame["panel"] | null = null;
  private frame: InteractionFrame | null = null;
  private readonly applied = new Map<
    InteractionFrame["panel"],
    { id: string; next: InteractionFrame }
  >();
  private choosing: string | undefined;
  /** The applying outcome's finished conversation opens on its end screen, not its topic list. */
  private ending = false;
  private readonly completed = new Set<string>();
  /** The read topics the save already holds. */
  private readonly recorded = new Set<string>();
  private docked: string | undefined;

  /** Whether this panel is the live one, for which `show` changes nothing. */
  shows(panel: InteractionFrame["panel"]): boolean {
    return panel === this.live;
  }

  /** `read` is what an earlier visit read of the conversation, which stays checked. */
  show(
    copy: InteractionCopy,
    panel: InteractionFrame["panel"],
    continues = false,
    read?: ConversationRead,
  ): void {
    if (this.shows(panel)) {
      return;
    }
    const topicExit = interactionTopicExit(copy);
    const { finished } = panel;
    // A panel opened by a choice on the live panel's page is that page's child.
    const opener =
      this.choosing && this.live && this.frame?.panel === this.live ? this.frame : undefined;
    // A finished conversation takes the place of the panels it was read on.
    const thread = finished && interactionThreadRoot(this.frame);
    // An open list starts afresh: a choice taken from it cannot be read back.
    const origin = copy.openList
      ? undefined
      : thread?.panel.context === panel.context
        ? thread.origin
        : opener;
    const next: InteractionFrame = {
      continues,
      copy,
      origin,
      page: interactionFirstPage(copy, topicExit, panel),
      panel,
      topicExit,
    };
    const id = origin && (this.applied.get(origin.panel)?.id ?? this.choosing);
    if (origin && id) {
      this.applied.set(origin.panel, { id, next });
    } else {
      this.clearPage();
      this.completed.delete(threadKey(panel.context));
    }
    this.live = panel;
    this.frame =
      finished && this.ending
        ? { ...next, page: { index: copy.lines.length - 1, kind: "main" } }
        : next;
    // A conversation with its own topic list ends the thread that opened it.
    const earlier = topicExit && interactionThreadRoot(origin);
    if (earlier) {
      this.completed.add(threadKey(earlier.panel.context));
    }
    if (finished || read?.story) {
      this.completed.add(threadKey(panel.context));
    }
    for (const topic of read?.topics ?? []) {
      const key = threadKey(panel.context, topic);
      this.completed.add(key);
      this.recorded.add(key);
    }
  }

  private get page(): InteractionPage {
    return this.frame?.page ?? { index: 0, kind: "main" };
  }

  private get copy(): InteractionCopy | null {
    return this.frame?.copy ?? null;
  }

  private get panel(): InteractionFrame["panel"] | null {
    return this.frame?.panel ?? null;
  }

  get afterAppliedOutcome(): boolean {
    return this.panel !== this.live;
  }

  canReplayChoice(id: string): boolean {
    return (
      !this.afterAppliedOutcome || (this.panel && this.applied.get(this.panel)?.id === id) === true
    );
  }

  choose(id: string, apply: () => void): void {
    this.applyChoice(id, this.copy?.end !== undefined, apply);
  }

  private applyChoice(id: string, ending: boolean, apply: () => void): void {
    if (!this.frame) {
      return;
    }
    const past = this.applied.get(this.frame.panel);
    if (past) {
      if (past.id === id) {
        this.frame = { ...past.next };
      }
    } else if (!this.afterAppliedOutcome) {
      this.choosing = id;
      this.ending = ending;
      try {
        apply();
      } finally {
        this.choosing = undefined;
        this.ending = false;
      }
    }
  }

  /** Whether the shown page is a story option's end screen with its outcome still to commit. */
  get endDue(): boolean {
    const frame = this.frame;
    return (
      frame !== null &&
      !frame.continues &&
      !this.afterAppliedOutcome &&
      this.linearContinuation !== undefined &&
      interactionThreadRoot(frame) !== undefined
    );
  }

  /** Commits the outcome as the end screen first shows, and stays on that page. */
  commitEnd(apply: () => void): void {
    if (this.endDue) {
      this.applyChoice("continue", true, apply);
    }
  }

  get line(): InteractionLine | null {
    const page = this.page;
    if (page.kind === "answer" || page.kind === "fork") {
      const lines = page.thread.at(-1)?.topic.lines;
      return (page.kind === "answer" ? lines?.[page.index] : lines?.at(-1)) ?? null;
    }
    const lines = this.copy?.lines;
    return (page.kind === "main" ? (lines?.[page.index] ?? lines?.at(-1)) : lines?.[0]) ?? null;
  }

  /** The shown panel's task tint (gameplay/player-copy.md); topic answers keep the plain panel. */
  get category(): DialogueCategory | undefined {
    const { kind } = this.page;
    return kind === "answer" || kind === "fork" ? undefined : this.panel?.presentation?.category;
  }

  /** Whether the live panel is a story call, which only its last page leaves. */
  get isCall(): boolean {
    return this.live?.page !== undefined;
  }

  /** The page a story call shows. */
  get callPage(): number | undefined {
    return this.isCall && this.page.kind === "main" ? this.page.index : undefined;
  }

  get atOutcome(): boolean {
    return this.frame !== null && interactionAtOutcome(this.frame);
  }

  get choices() {
    const panel = this.panel;
    if (!panel || !(this.atOutcome || this.atOpenList)) {
      return [];
    }
    return panel.choices.filter(({ id }) => id !== "optional");
  }

  /** Whether the shown page is a topic list that Done leaves without an outcome. */
  private get atOpenList(): boolean {
    return this.page.kind === "topics" && this.copy?.openList === true;
  }

  get atChoice(): boolean {
    return this.choices.length > 0 && this.linearContinuation === undefined && !this.isCall;
  }

  /** The named action of a story call's last page: its only way on, so it takes Next's place. */
  get callAction() {
    return this.isCall && !this.linearContinuation ? this.choices[0] : undefined;
  }

  get linearContinuation(): "continue" | undefined {
    return linearDialogueContinuation(this.choices);
  }

  get nextAction(): "page" | "continue" | undefined {
    return this.frame ? interactionNextAction(this.frame) : undefined;
  }

  get forwardLabel(): "done" | "next" | undefined {
    return this.frame ? this.labelFor(this.frame) : undefined;
  }

  private labelFor(frame: InteractionFrame): "done" | "next" | undefined {
    const action = interactionNextAction(frame);
    if (action === "page") {
      return interactionNextPage(frame)?.kind === "topics" ? "done" : "next";
    }
    if (action === "continue") {
      return frame.continues || this.applied.get(frame.panel)?.id === "continue" ? "next" : "done";
    }
    return undefined;
  }

  /** An unvisited model continuation has no known successor until the caller commits it. */
  get canSkip(): boolean {
    const frame = this.frame;
    if (!frame || this.forwardLabel !== "next") {
      return false;
    }
    const page = interactionNextPage(frame);
    if (page) {
      return this.labelFor({ ...frame, page }) === "next";
    }
    const applied = this.applied.get(frame.panel);
    return (
      this.nextAction === "continue" &&
      applied?.id === "continue" &&
      this.labelFor(applied.next) === "next"
    );
  }

  get party(): string {
    return this.copy?.party ?? "Astra";
  }

  get topics(): readonly InteractionTopic[] {
    if (this.page.kind === "topics") {
      return this.copy?.topics ?? [];
    }
    if (this.page.kind === "fork") {
      return this.page.thread.at(-1)?.topic.choices ?? [];
    }
    return [];
  }

  get topicExitLabel(): string | undefined {
    return this.currentTopicExit?.label;
  }

  private get currentTopicExit() {
    return this.page.kind === "topics" ? this.frame?.topicExit : undefined;
  }

  get hasPrevious(): boolean {
    return this.frame !== null && interactionParent(this.frame) !== undefined;
  }

  previous(): void {
    const parent = this.frame && interactionParent(this.frame);
    if (parent) {
      this.frame = { ...parent };
    }
  }

  private showPage(page: InteractionPage): void {
    if (this.frame) {
      this.frame = { ...this.frame, page };
    }
  }

  private topicKey(id: string): string {
    const ancestors =
      this.page.kind === "fork" ? this.page.thread.map(({ topic }) => topic.id) : [];
    return threadKey(this.panel?.context ?? "", ...ancestors, id);
  }

  /** The topic list's topics read to their end, once whenever one is newly read. */
  takeReadTopics(): { readonly context: string; readonly topics: readonly string[] } | undefined {
    const { context } = this.panel ?? {};
    if (context === undefined) {
      return undefined;
    }
    const topics = (this.copy?.topics ?? [])
      .map(({ id }) => id)
      .filter((id) => this.completed.has(threadKey(context, id)));
    const fresh = topics
      .map((id) => threadKey(context, id))
      .filter((key) => !this.recorded.has(key));
    for (const key of fresh) {
      this.recorded.add(key);
    }
    return fresh.length ? { context, topics } : undefined;
  }

  /** Whether the shown topic list's story option has been read to its end screen. */
  get completedTopicExit(): boolean {
    return (
      this.topicExitLabel !== undefined && this.completed.has(threadKey(this.panel?.context ?? ""))
    );
  }

  completedTopic(id: string): boolean {
    return this.topics.some((topic) => topic.id === id) && this.completed.has(this.topicKey(id));
  }

  /** A control's selection is valid only on the page that offered it. */
  private onCurrentPage(run: () => void): () => void {
    const frame = this.frame;
    return () => {
      if (frame && this.frame === frame) {
        run();
      }
    };
  }

  topicAction(id: string): () => void {
    return this.onCurrentPage(() => {
      const topic = this.topics.find((option) => option.id === id);
      if (topic) {
        const parents = this.page.kind === "fork" ? this.page.thread : [];
        const thread = [...parents, { key: this.topicKey(id), topic }];
        this.showPage(
          interactionAnswerPages(topic) > 0
            ? { index: 0, kind: "answer", thread }
            : { kind: "fork", thread },
        );
      }
    });
  }

  topicExitAction(): () => void {
    return this.onCurrentPage(() => {
      const exit = this.currentTopicExit;
      if (exit) {
        this.showPage({ index: exit.index, kind: "main" });
      }
    });
  }

  advance(): void {
    const frame = this.frame;
    const next = frame && interactionNextPage(frame);
    if (!frame || !next) {
      return;
    }
    if (frame.page.kind === "answer" && next.kind === "topics") {
      for (const { key } of frame.page.thread) {
        this.completed.add(key);
      }
    }
    this.showPage(next);
  }

  /**
   * Goes to the thread's last page, where a story call waits for its Done, or to the topic list a
   * named action already opened, and takes a generic continuation there. Leaves material outcomes
   * for explicit selection and never marks a topic as read.
   */
  skip(apply: () => void = () => {}): void {
    if (this.copy?.openList) {
      this.showPage({ kind: "topics" });
      return;
    }
    const from = this.frame;
    let next = from && this.applied.get(from.panel);
    while (next) {
      this.frame = { ...next.next };
      if (this.page.kind === "topics") {
        return;
      }
      next = this.applied.get(this.frame.panel);
    }
    if (this.copy && !this.atOutcome) {
      this.showPage({
        index: Math.max(0, this.copy.lines.length - 1),
        kind: "main",
      });
    }
    if (this.linearContinuation && !this.isCall) {
      this.applyChoice("continue", true, apply);
    }
  }

  questChoice(id: string, context: InteractionContext): boolean {
    return (
      !this.afterAppliedOutcome &&
      (this.atOpenList ||
        (this.panel?.context === "needle.learning" &&
          ["show", "feedback", "independent"].includes(id) &&
          (typeof context === "number" ||
            (context.progress.needle?.met === true && !context.progress.needle.briefed))))
    );
  }

  /**
   * A choice on the route to the shown story panel's quest outcome, which takes the story face
   * (gameplay/rules.md). Optional topics and optional help stay off the route.
   */
  routeChoice(id: string): boolean {
    return (
      this.category === "story" &&
      !OFF_ROUTE_CHOICES.has(id) &&
      !OFF_ROUTE_PANELS.has(this.panel?.context ?? "")
    );
  }

  /** The topic list's story option leads to its quest outcome, until the list can be left. */
  get routeTopicExit(): boolean {
    return this.topicExitLabel !== undefined && this.category === "story" && !this.canFinish;
  }

  /** Whether the page's Next or Done leads on through a story panel or out of it. */
  get routeForward(): boolean {
    return this.category === "story" && !OFF_ROUTE_PANELS.has(this.panel?.context ?? "");
  }

  /** Whether the shown topic list belongs to the live panel and is open or has its story read. */
  get canFinish(): boolean {
    return (this.atOpenList || this.completedTopicExit) && !this.afterAppliedOutcome;
  }

  setDocked(docked: string | undefined): void {
    if (docked !== this.docked) {
      this.docked = docked;
      this.reset();
    }
  }

  hide(): void {
    this.clearPage();
    if (!this.docked) {
      this.completed.clear();
      this.recorded.clear();
    }
  }

  reset(): void {
    this.clearPage();
    this.completed.clear();
    this.recorded.clear();
  }

  private clearPage(): void {
    this.live = null;
    this.frame = null;
    this.applied.clear();
  }
}

export type InteractionContext =
  | number
  | {
      readonly galaxy: number;
      readonly docked?: string;
      readonly progress: Pick<
        GalaxyProgress,
        "capitalBoss" | "claim" | "conversations" | "needle" | "phantom" | "stage"
      >;
    };

/** Marlo's repeated calls open the conversations of his first ones under other contexts. */
const SAME_CONVERSATION: Readonly<Record<string, string>> = {
  freedReply: "freed",
  trapped: "whale",
};

/** The key a conversation's checkmarks are kept under. */
export const conversationKey = (context: string): string => SAME_CONVERSATION[context] ?? context;

/**
 * What Ada has read of the conversation a dialogue context names. Its outcome also proves the
 * story option read, which covers saves from before the record.
 */
export function conversationRead(
  context: InteractionContext,
  dialogue: string,
): ConversationRead | undefined {
  if (typeof context === "number") {
    return undefined;
  }
  const { conversations, needle, phantom } = context.progress;
  const read = conversations?.[conversationKey(dialogue)];
  const proven =
    (dialogue === "needle.practice" && needle?.briefed === true) ||
    phantom?.freed.some((id) => dialogue === `phantom.${id}`) === true;
  return proven ? { story: true, topics: read?.topics ?? [] } : read;
}

/** Resolves authored chapter lines and legacy role labels through the existing cast. */
export function interactionCopy(
  context: InteractionContext,
  panel: DialogueState,
): InteractionCopy {
  if (panel.finished) {
    return panel.finished.copy;
  }
  if (isStoryCall(panel.context)) {
    return storyCallCopy(panel.context);
  }
  const friend = friendConversation(panel.context);
  if (friend) {
    return friend;
  }
  const galaxy = typeof context === "number" ? context : context.galaxy;
  const chapter = /^andromeda:([A-Za-z]+)$/u.exec(panel.context)?.[1];
  if (
    galaxy === 5 &&
    typeof context !== "number" &&
    chapter &&
    Object.hasOwn(ANDROMEDA_CONVERSATIONS, chapter)
  ) {
    const copy = andromedaConversation(context.progress, chapter as AndromedaConversationId);
    return {
      lines: copy.lines.map(({ speaker, ...line }) => ({ ...line, speaker: speaker ?? "" })),
      party: copy.party,
      ...(copy.topicExit && { topicExit: copy.topicExit }),
      topics: (copy.questions ?? []).map(({ id, label, returnTo, speaker, text }) => ({
        id,
        label,
        lines: [{ speaker: speaker ?? "", text }],
        returnTo,
      })),
    };
  }
  const roles: Readonly<Record<string, string>> = {
    Grower: "Clover",
    Miner: "Mica",
    "Regular visitor": panel.context === "approach" ? "Jasper" : "Opal",
    Salvager: "Patch",
    Station: "Quartz",
    // Panels in earlier saves.
    Whale: "Marlo",
    Workshop: "Rivet",
  };
  const name = roles[panel.title] ?? panel.title;
  if (panel.context === "tow") {
    const tow = CONVERSATIONS.find(
      ({ trigger }) => trigger.kind === "job" && trigger.moment === "towAttached",
    );
    return {
      lines:
        tow?.lines.map(({ speaker, text }) => ({ speaker: SPEAKERS[speaker].name, text })) ?? [],
      party: "Astra",
      topics: [],
    };
  }
  let copyContext: string | null = panel.context;
  const settlement = /^phantom\.(phantomSettlement[123])$/u.exec(panel.context)?.[1];
  if (galaxy === 6 && typeof context !== "number" && context.progress.phantom && settlement) {
    const key = phantomSettlementCopy(context.progress.phantom.freed, settlement);
    copyContext = key === null ? null : `phantom.${key}`;
  }
  const authored =
    copyContext === null
      ? undefined
      : (INTERACTION_COPY[`${galaxy}.${copyContext}`] ?? INTERACTION_COPY[copyContext]);
  if (authored) {
    if (authored.openList) {
      const values = panel.topicValues ?? {};
      return {
        ...authored,
        lines: [{ speaker: authored.party, text: panel.text }],
        topics: authored.topics.map((topic) => ({
          ...topic,
          lines: topic.lines.map((line) => ({ ...line, text: fill(line.text, values) })),
        })),
      };
    }
    if (galaxy === 1 && panel.context === "salvager") {
      const lines =
        typeof context !== "number" && context.progress.capitalBoss?.phase === "active"
          ? [...authored.lines, ...SALVAGER_HAMMER_LINES]
          : authored.lines;
      if (panel.choices.some(({ id }) => id === "viaGrowers")) {
        const question: InteractionLine = {
          asks: true,
          speaker: "Patch",
          text: SUNFLOWER_APPROACH_COPY.question,
        };
        return { ...authored, lines: [...lines, question] };
      }
      const { end, ...copy } = authored;
      return { ...copy, lines: end ? [...lines, end] : lines };
    }
    // Mica's talk is over before anything else can chart the carrier, so a claim is this talk's.
    if (
      galaxy === 2 &&
      panel.context === "miner" &&
      typeof context !== "number" &&
      context.progress.claim
    ) {
      return { ...authored, lines: [...authored.lines, ...MINER_CARRIER_LINES] };
    }
    if (authored.end) {
      const { end, ...copy } = authored;
      return { ...copy, lines: [...copy.lines, end] };
    }
    if (panel.context === "holodiskLead") {
      return { ...authored, lines: authored.lines.slice(0, 2), topics: [] };
    }
    if (panel.context === "holodiskLeadSong") {
      return { ...authored, lines: authored.lines.slice(2) };
    }
    return authored;
  }
  const narration = ["reunionDeparture", "approachDocking"].includes(panel.context);
  const known = ["Ada", "Astra", "Penny", ...Object.values(CAST).map(({ name }) => name)].includes(
    name,
  );
  const inlineText = taskPanelInlineText(galaxy, panel);
  return {
    lines: [
      {
        ...(panel.choices.length > 1 ? { asks: true as const } : {}),
        ...(inlineText ? { inlineText } : {}),
        speaker: narration ? "" : known ? name : "Astra",
        text: panel.text,
      },
    ],
    party: narration ? (galaxy === 3 ? "Marlo" : "Jasper") : known ? name : "Astra",
    topics: [],
  };
}
