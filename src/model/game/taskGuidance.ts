import type { DialogueCategory } from "../../data/taskCategories.ts";
import { TASK_GUIDANCE_COPY } from "../../data/taskGuidance.ts";
import { fill } from "../shop.ts";
import type { FlightTaskGuidance } from "../types.ts";

export interface TaskGuidance {
  readonly category: DialogueCategory;
  readonly key: string;
  readonly task: string;
  readonly target: string;
  readonly text: string;
}

export function taskGuidance(
  task: string,
  kind: Exclude<keyof typeof TASK_GUIDANCE_COPY, "confirm" | "repeat">,
  target: string,
  fields: Readonly<Record<string, string>> = {},
): TaskGuidance {
  const text = fill(TASK_GUIDANCE_COPY[kind], fields);
  return {
    category: task.startsWith("story:") ? "story" : "job",
    key: JSON.stringify([kind, target, text]),
    target,
    task,
    text,
  };
}

/** A repeat link records deliberate interaction with the completed step of this same task. */
export function commitTaskGuidance(
  guidance: FlightTaskGuidance,
  previous: readonly TaskGuidance[],
  current: readonly TaskGuidance[],
  step: {
    readonly acknowledged: boolean;
    readonly activeTasks: ReadonlySet<string>;
    readonly instruction?: { readonly task: string; readonly target: string };
    readonly object?: string;
  },
): void {
  guidance.completed = guidance.completed.filter(({ task }) => step.activeTasks.has(task));
  guidance.pending = guidance.pending.filter(({ key, task }) =>
    current.some((next) => next.task === task && next.key === key),
  );
  for (const next of current) {
    if (previous.some(({ key, task }) => task === next.task && key === next.key)) {
      continue;
    }
    if (
      step.object !== undefined &&
      !guidance.completed.some(({ object, task }) => object === step.object && task === next.task)
    ) {
      guidance.completed.push({ object: step.object, task: next.task });
    }
    if (step.instruction?.task === next.task && step.instruction.target === next.target) {
      continue;
    }
    if (!guidance.pending.some(({ key, task }) => key === next.key && task === next.task)) {
      guidance.pending.push({
        ...(step.acknowledged ? {} : { confirmation: "pending" }),
        key: next.key,
        task: next.task,
      });
    }
  }
}

export function repeatTaskGuidance(
  current: readonly TaskGuidance[],
  completed: FlightTaskGuidance["completed"],
  object: string,
): TaskGuidance | undefined {
  const linked = current.filter(({ task }) =>
    completed.some((receipt) => receipt.object === object && receipt.task === task),
  );
  return linked.length === 1 ? linked[0] : undefined;
}
