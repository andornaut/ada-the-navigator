import {
  type Achievement,
  ACHIEVEMENTS,
  DEFERRED_FLIGHT_ACHIEVEMENTS,
  type DeferredFlightAchievement,
} from "../../data/achievements.ts";
import {
  type AchievementEvent,
  achievementTotals,
  recordAchievement,
  recordCampaignAchievementFacts,
  recordChapterAchievementFacts,
  unlockAchievements,
} from "../achievements.ts";
import type { ConversationDirector } from "../conversations/flight/index.ts";
import type { GameState } from "../types.ts";

type CelebrationState = Pick<
  GameState,
  "achievements" | "progress" | "prologueSeen" | "seenConversations"
>;
type CelebrationDirector = Pick<ConversationDirector, "pending" | "thank" | "achievementCue">;

/** Queues earned celebrations for flight and acknowledges deferred ones when they show. */
export class AchievementCelebrations {
  private readonly unlocks: {
    readonly achievement: Achievement;
    readonly fundedProject?: string;
  }[] = [];

  private readonly readState: () => CelebrationState;

  constructor(readState: () => CelebrationState) {
    this.readState = readState;
  }

  restore(): void {
    this.unlocks.length = 0;
    for (const id of this.readState().achievements.pendingFlightCelebrations ?? []) {
      const achievement = ACHIEVEMENTS.find((entry) => entry.id === id);
      if (achievement) {
        this.unlocks.push({ achievement });
      }
    }
  }
  /** Unlocks every achievement now reached, queueing its celebration for flight. */
  sync(fundedProject?: string): void {
    const state = this.readState();
    const { achievements, progress } = state;
    recordChapterAchievementFacts(achievements, progress);
    const unlocked = unlockAchievements(
      ACHIEVEMENTS,
      achievementTotals(progress),
      achievements,
      state,
    );
    unlocked.sort((a, b) => Number(b.goal.kind === "builder") - Number(a.goal.kind === "builder"));
    for (const achievement of unlocked) {
      const deferred = DEFERRED_FLIGHT_ACHIEVEMENTS.find((id) => id === achievement.id);
      if (deferred) {
        (achievements.pendingFlightCelebrations ??= []).push(deferred);
      }
      this.unlocks.push({
        achievement,
        ...(fundedProject === undefined ? {} : { fundedProject }),
      });
    }
  }
  offer(talk: CelebrationDirector): void {
    const first = this.unlocks[0];
    if (!first) {
      return;
    }
    const { achievement, fundedProject } = first;
    const id = `achievement:${achievement.id}`;
    if (talk.pending(id)) {
      return;
    }
    const deferred = DEFERRED_FLIGHT_ACHIEVEMENTS.find((candidate) => candidate === achievement.id);
    if (
      deferred !== undefined &&
      !this.readState().achievements.pendingFlightCelebrations?.includes(deferred)
    ) {
      this.unlocks.shift();
      return;
    }
    if (fundedProject !== undefined) {
      const thanks = `funded:${fundedProject}`;
      if (talk.pending(thanks)) {
        return;
      }
      // A flight change can drop the director's queue before the keeper first speaks.
      if (!this.readState().seenConversations.includes(thanks)) {
        talk.thank(fundedProject);
        if (talk.pending(thanks)) {
          return;
        }
      }
    }
    const acknowledge =
      deferred === undefined
        ? undefined
        : () => this.acknowledgeDeferredFlightAchievement(deferred);
    talk.achievementCue(
      id,
      achievement.name,
      achievement.astra,
      () => {
        acknowledge?.();
        this.unlocks.shift();
      },
      acknowledge,
    );
  }
  private acknowledgeDeferredFlightAchievement(id: DeferredFlightAchievement): void {
    const achievements = this.readState().achievements;
    const remaining = achievements.pendingFlightCelebrations?.filter((entry) => entry !== id);
    if (remaining?.length) {
      achievements.pendingFlightCelebrations = remaining;
    } else {
      delete achievements.pendingFlightCelebrations;
    }
  }
  record(event: AchievementEvent): void {
    const { achievements, progress } = this.readState();
    recordAchievement(achievements, event);
    if (event.kind === "activityCompleted" || event.kind === "projectFunded") {
      recordCampaignAchievementFacts(achievements, progress);
    }
    this.sync(event.kind === "projectFunded" ? event.id : undefined);
  }
}
