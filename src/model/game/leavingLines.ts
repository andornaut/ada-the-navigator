import type { ConversationLine } from "../../data/conversations.ts";
import { LEAVING_LINES, LEAVING_STORY_LINES, LEAVING_TUNING } from "../../data/leavingLines.ts";
import type { DialogueCategory } from "../../data/taskCategories.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { finishedFriendStory } from "../friendStories/index.ts";
import { talkedWithMarlo } from "../progress.ts";
import { taskQuestId } from "../questDetails.ts";
import { dueCaptain } from "../requiredCaptains.ts";
import { fill } from "../shop.ts";
import type { FlightState, GalaxyProgress, GameState, OptionalTask } from "../types.ts";

type VisitState = Pick<GameState, "jobs" | "progress" | "tasks">;

/** What a visit can change, as it was when Ada left flight. */
interface VisitFacts {
  readonly begun: boolean;
  readonly deposited: number;
  readonly donated: number;
  readonly friendDone: boolean;
  readonly stage: number;
  readonly task: OptionalTask | undefined;
}

/** Ada's time away from flight, in dialogue pages and at stations, until flight resumes. */
export interface Visit {
  readonly before: VisitFacts;
  /** Whether Ada dropped an activity, which leaves the same state as completing it. */
  droppedActivity: boolean;
  readonly flight: FlightState;
  readonly id: number;
  /** Ore a mining contract took, which no saved total counts. */
  shipped: number;
}

/** What Ada gave during a visit; settled once flight has resumed. */
export interface VisitCost {
  readonly id: number;
  readonly ore: number;
  readonly settled: boolean;
  readonly stardust: number;
}

export interface LeavingLine {
  readonly category: DialogueCategory;
  readonly line: ConversationLine;
  readonly relevant: () => boolean;
  /** The task whose waiting instruction the line replaces. */
  readonly task?: string;
}

/** Whether Ada has had the first talk that starts the galaxy's quest. */
function begun(galaxy: GalaxyNumber, progress: GalaxyProgress): boolean {
  switch (galaxy) {
    case 1:
      return progress.questItem !== null || progress.stage > 1;
    case 3:
      return talkedWithMarlo(progress);
    case 4:
      return progress.needle?.met ?? false;
    default:
      return progress.introduced;
  }
}

function visitFacts(galaxy: GalaxyNumber, state: VisitState): VisitFacts {
  const progress = state.progress[galaxy];
  return {
    begun: begun(galaxy, progress),
    deposited: progress.deposited,
    donated: Object.values(progress.donated).reduce((sum, amount) => sum + amount, 0),
    friendDone: finishedFriendStory(galaxy, progress) !== undefined,
    stage: progress.stage,
    task: state.tasks[galaxy],
  };
}

export function beginVisit(id: number, state: VisitState, flight: FlightState): Visit {
  return {
    before: visitFacts(flight.galaxy, state),
    droppedActivity: false,
    flight,
    id,
    shipped: 0,
  };
}

export function visitCost(state: VisitState, visit: Visit, settled: boolean): VisitCost {
  const { before, flight, id, shipped } = visit;
  const now = visitFacts(flight.galaxy, state);
  return {
    id,
    ore: now.deposited - before.deposited + shipped,
    settled,
    stardust: now.donated - before.donated,
  };
}

/** The story step's own line, if the visit's talk reached one. */
function storyLine(
  galaxy: GalaxyNumber,
  captainDue: boolean,
  before: VisitFacts,
  now: VisitFacts,
): ConversationLine | undefined {
  const lines = LEAVING_STORY_LINES[galaxy];
  for (let stage = now.stage; stage > before.stage; stage--) {
    const line = (captainDue && lines?.captain?.[stage]) || lines?.stages?.[stage];
    if (line) {
      return line;
    }
  }
  return !before.begun && now.begun && now.stage <= 1 ? lines?.begun : undefined;
}

/** The lines a finished visit leaves to say in flight, the story's first. */
export function leavingLines(
  context: {
    /** The next-step line of a story step without a line of its own. */
    readonly nextStep: () => LeavingLine | undefined;
    readonly oreGoals: readonly number[];
    /** Astra's route guidance, which follows the story line. */
    readonly route: () => LeavingLine | undefined;
    readonly state: VisitState;
    readonly storyStep: () => string;
    readonly taskTitle: (task: OptionalTask) => string;
  },
  { before, droppedActivity, flight: { galaxy }, shipped }: Visit,
): readonly LeavingLine[] {
  const { oreGoals, state, storyStep, taskTitle } = context;
  const now = visitFacts(galaxy, state);
  const friend = finishedFriendStory(galaxy, state.progress[galaxy]);
  const lines: (LeavingLine | undefined)[] = [
    friend?.leaving && !before.friendDone
      ? { category: "story", line: friend.leaving, relevant: () => true }
      : undefined,
  ];

  const own = storyLine(
    galaxy,
    dueCaptain(galaxy, state.progress[galaxy]) !== undefined,
    before,
    now,
  );
  if (own) {
    const step = storyStep();
    lines.push(
      {
        category: "story",
        line: own,
        relevant: () => storyStep() === step,
        task: `story:${galaxy}`,
      },
      context.route(),
    );
  } else {
    lines.push(context.nextStep());
  }

  const amount = now.deposited - before.deposited;
  if (amount > 0) {
    const goal = oreGoals.find((ore) => ore > before.deposited) ?? 0;
    const left = goal - now.deposited;
    const { speaker, text } = left > 0 ? LEAVING_LINES.oreMore : LEAVING_LINES.oreEnough;
    lines.push({
      category: "story",
      line: { speaker, text: fill(text, { amount, left }) },
      relevant: () => state.progress[galaxy].deposited === now.deposited,
    });
  }

  if (shipped > 0) {
    const { speaker, text } = LEAVING_LINES.contract;
    lines.push({
      category: "job",
      line: { speaker, text: fill(text, { amount: shipped }) },
      relevant: () => true,
    });
  }

  const { task } = now;
  if (task && (task.id !== before.task?.id || shipped > 0)) {
    const { speaker, text } = LEAVING_LINES.jobAccepted;
    lines.push({
      category: "job",
      line: { speaker, text: fill(text, { title: taskTitle(task) }) },
      relevant: () => state.tasks[galaxy] === task,
      task: taskQuestId(galaxy, task),
    });
  } else if (!task && before.task && shipped === 0) {
    const listed = onBoard(galaxy, before.task, state);
    if (listed || droppedActivity) {
      lines.push({
        category: "job",
        line: listed ? LEAVING_LINES.jobDropped : LEAVING_LINES.jobDroppedNoBoard,
        relevant: () => !state.tasks[galaxy],
      });
    }
  }
  return lines.filter((line) => line !== undefined).slice(0, LEAVING_TUNING.maxLines);
}

/** Whether a station's board offers a task Ada no longer holds, so she dropped it. */
function onBoard(galaxy: GalaxyNumber, task: OptionalTask, { jobs }: VisitState): boolean {
  return task.kind === "activity"
    ? task.id === "miningContract"
    : (jobs.boards[galaxy]?.[task.station] ?? []).some(({ id }) => id === task.id);
}
