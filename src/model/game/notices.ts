import { isPositive } from "@andornaut/game-kit/runtime/json";
import { randomStream } from "@andornaut/game-kit/runtime/random";

import { ARCHIE_NAMED, type NoticeRank, SPEAKERS } from "../../data/conversations.ts";
import type { DialogueText } from "../../data/dialogueText.ts";
import { visualNoticeTiming } from "../../data/noticeTiming.ts";
import { REFUSAL_LINES, type RefusalCase, refusalVariant } from "../../data/refusalLines.ts";
import type { DialogueCategory } from "../../data/taskCategories.ts";
import type { GameState } from "../types.ts";
import type { ConversationView, RescueHandoff, Screen } from "./gameModel.ts";
import type { HeldFlight } from "./saveSnapshot.ts";

/** What the notices read from the model at each use, so a replaced state is never kept. */
interface NoticeContext {
  readonly heldFlight: () => HeldFlight | null;
  readonly screen: () => Screen;
  readonly state: () => Pick<GameState, "dialogue" | "docked" | "flight" | "notice">;
}

/** The game notice in the conversation box's slot: its text, clock, rank and spoken form. */
export class GameNotices {
  /**
   * The showing notice's speaker, when it is spoken in the conversation box: a job's completion
   * by its giver, or Astra's refusal line.
   */
  spokenNotice:
    | {
        readonly clock: object;
        readonly completionBadge?: true;
        readonly text: string;
        readonly contact: RescueHandoff["contact"];
        readonly sequence: number;
        readonly quest?: DialogueCategory;
      }
    | undefined;
  spokenSequence = 0;
  /** Each refusal case's last variant shown, so the next draw differs. */
  private readonly lastRefusal: Partial<Record<RefusalCase, number>> = {};
  private refusalDraws = 0;
  noticeClock: ReturnType<typeof visualNoticeTiming> & {
    elapsedMs: number;
    /** A payout's notice shows on the Station page while Ada is docked (dockedNotice). */
    readonly payout?: true;
    readonly inlineText?: Exclude<DialogueText, string>;
  } = { elapsedMs: 0, ...visualNoticeTiming("brief", "") };
  /** The showing game notice's rank: a press refusal's, or an ordinary notice's. */
  noticeRank: NoticeRank = "notice";
  private readonly context: NoticeContext;

  constructor(context: NoticeContext) {
    this.context = context;
  }
  private get state() {
    return this.context.state();
  }
  private get heldFlight() {
    return this.context.heldFlight();
  }
  private get screen() {
    return this.context.screen();
  }
  /**
   * A notice shows at once in the conversation box's slot, ahead of every line but a warning's or
   * a scan receipt's (BOX_PRIORITIES); lower lines wait under it and resume after. A warning or
   * receipt interrupts a notice, which resumes at the same point in its hold or fade.
   */
  notify(
    line: DialogueText,
    timing: "brief" | "reading" = "brief",
    rank: NoticeRank = "notice",
  ): void {
    const text = typeof line === "string" ? line : line.text;
    this.state.notice = text;
    this.noticeRank = rank;
    this.noticeClock = {
      elapsedMs: 0,
      ...visualNoticeTiming(timing, text),
      ...(typeof line === "string" ? {} : { inlineText: line }),
    };
  }
  /** A payout's receipt: an ordinary notice in flight, and the Station page's chip while docked. */
  notifyPayout(line: DialogueText, timing: "brief" | "reading" = "brief"): void {
    this.notify(line, timing);
    this.noticeClock = { ...this.noticeClock, payout: true };
  }
  /**
   * The notice answering Ada's own refused press (Dock, Travel here, Galaxies or any other
   * refused action): it takes the slot at once, over a warning too, and the line it interrupts
   * resumes after it if still relevant (BOX_PRIORITIES).
   */
  refuse(text: string, timing: "brief" | "reading" = "brief"): void {
    this.notify(text, timing, "refusal");
  }
  /**
   * Astra's answer to a refused press in flight or on the maps (gameplay/player-copy.md "Refusal
   * lines"): a press refusal spoken in the conversation box, a variant other than the case's last.
   */
  refuseAs(refusal: RefusalCase): void {
    const lines = REFUSAL_LINES[refusal];
    const seed = this.state.flight?.seed ?? this.heldFlight?.flight?.seed ?? 1;
    const roll = randomStream(seed, `refusal:${refusal}:${this.refusalDraws++}`)();
    const index = refusalVariant(lines.length, this.lastRefusal[refusal], roll);
    this.lastRefusal[refusal] = index;
    this.refuse(lines[index]!, "reading");
    this.spokenNotice = {
      clock: this.noticeClock,
      contact: { name: SPEAKERS.astra.name, speaker: "astra" },
      sequence: ++this.spokenSequence,
      text: this.state.notice,
    };
  }
  /**
   * The clock of a notice that shows while flight does not step: a press refusal's, under the maps
   * or at boarding, and a payout's on the Station page.
   */
  tickHeldFlight(seconds: number): void {
    if (!(this.refusalShowing || this.dockedPayout) || !isPositive(seconds)) {
      return;
    }
    const clock = this.noticeClock;
    clock.elapsedMs += seconds * 1000;
    if (clock.elapsedMs >= clock.holdMs + clock.fadeMs - 1e-6) {
      this.dismissNotice();
    }
  }
  /** A tap on a game notice dismisses it at once; lines waiting under it resume. */
  dismissNotice(): void {
    this.spokenNotice = undefined;
    this.state.notice = "";
  }
  /**
   * Opacity at the notice's current phase. A notice other than a press refusal, raised or showing
   * under a dialogue card, a station or a story moment, waits hidden with its clock held and
   * shows once that surface closes.
   */
  get noticeOpacity(): number {
    return !this.noticeShowing || this.noticeCovered ? 0 : this.phaseOpacity;
  }
  private get phaseOpacity(): number {
    const { elapsedMs, fadeMs, holdMs } = this.noticeClock;
    return Math.max(0, 1 - Math.max(0, elapsedMs - holdMs) / fadeMs);
  }
  /** Whether a payout's notice shows on the Station page, with no dialogue card over it. */
  private get dockedPayout(): boolean {
    return (
      this.noticeShowing &&
      this.noticeClock.payout === true &&
      Boolean(this.state.docked) &&
      !this.state.dialogue &&
      this.screen === "space"
    );
  }
  /** The payout notice on the Station page (gameplay/quests.md "Chart sales"), or null. */
  get dockedNotice(): { readonly opacity: number; readonly text: DialogueText } | null {
    return this.dockedPayout
      ? { opacity: this.phaseOpacity, text: this.noticeInlineText ?? this.state.notice }
      : null;
  }
  /** Undocking ends a payout notice the Station page was showing, so flight never repeats it. */
  endDockedPayout(): void {
    if (this.noticeShowing && this.noticeClock.payout) {
      this.dismissNotice();
    }
  }
  /** The showing notice's speaker, while that notice is unchanged. */
  get spokenNoticeShowing() {
    const spoken = this.spokenNotice;
    return spoken?.clock === this.noticeClock && spoken.text === this.state.notice
      ? spoken
      : undefined;
  }
  get completionNotice() {
    const spoken = this.spokenNoticeShowing;
    return spoken?.quest === "job" ? spoken : undefined;
  }
  /** The live notice's decoration belongs to its current clock and unchanged text. */
  get noticeInlineText(): DialogueText | undefined {
    const marked = this.noticeClock.inlineText;
    return marked?.text === this.state.notice ? marked : undefined;
  }
  get textNoticeOpacity(): number {
    return this.spokenNoticeShowing ? 0 : this.noticeOpacity;
  }
  /** Badge-backed payouts leave the conversation slot free for other lines. */
  get foregroundNoticeShowing(): boolean {
    return this.noticeShowing && !this.spokenNoticeShowing?.completionBadge;
  }
  get noticeShowing(): boolean {
    return this.state.notice !== "";
  }
  /**
   * Whether a dialogue card, a station or a story moment covers the notice's slot. A press
   * refusal answers Ada's own press on that surface, so it shows over it.
   */
  get noticeCovered(): boolean {
    return (
      this.noticeRank !== "refusal" &&
      (Boolean(this.state.dialogue || this.state.docked) || this.screen === "story")
    );
  }
  get refusalShowing(): boolean {
    return this.noticeShowing && this.noticeRank === "refusal";
  }
  spokenNoticeView(spoken: NonNullable<GameNotices["spokenNoticeShowing"]>): ConversationView {
    const { name, portrait, speaker } = spoken.contact;
    const inlineText = this.noticeInlineText;
    return {
      ...(inlineText ? { inlineText } : {}),
      ...(portrait === undefined ? {} : { portrait }),
      elapsed: this.noticeClock.elapsedMs / 1000,
      key: `spoken-notice:${spoken.sequence}`,
      mood: "neutral",
      name,
      named: speaker === "archie" && name === ARCHIE_NAMED.name,
      opacity: this.noticeOpacity,
      ...(spoken.quest ? { quest: { category: spoken.quest } } : {}),
      ...(this.noticeRank === "refusal" ? { refusal: true as const } : {}),
      side: SPEAKERS[speaker].side,
      speaker,
      text: spoken.text,
    };
  }
  /**
   * Astra's answer to a refused press while it shows. It shows over every surface, the maps and
   * cards included, as it answers Ada's own press there.
   */
  get refusalLine(): ConversationView | null {
    const spoken = this.spokenNoticeShowing;
    return spoken && this.refusalShowing ? this.spokenNoticeView(spoken) : null;
  }
}
