import type { ComponentNode } from "@andornaut/game-kit/runtime/ui/layoutTree";

import type { DialogueText } from "../../data/dialogueText.ts";
import type { TaskCategory } from "../../data/taskCategories.ts";
import type { QuestEntry, QuestObjective } from "../../model/index.ts";
import type { questRoute } from "./questsScreen.ts";

interface QuestEndpointBody {
  readonly endpoint: ReturnType<typeof questRoute>[number];
  readonly entry: QuestEntry;
}
/** Display-ready entries from the model. Attribution is already resolved in the text. */
export interface QuestFlightLogEntry {
  readonly id: string;
  readonly text: string;
}

/** A Quests list group, which also tints its heading. */
type QuestGroupCategory = Exclude<TaskCategory, "generic"> | "friend";

export type QuestsBodyData =
  | {
      readonly mode: "detail";
      readonly category?: string;
      readonly description?: DialogueText;
      readonly objectives: readonly {
        /** The face of the chip a map symbol draws on; null for a bare inventory icon. */
        readonly chipFace: string | null;
        readonly iconPath: string | null;
        /** Whether the list has an icon, so every row keeps the icon slot. */
        readonly slot: boolean;
        readonly step: QuestObjective;
      }[];
      /** The objective list's accessible name. */
      readonly objectivesName: string;
      readonly route?: readonly QuestEndpointBody[];
      readonly reward?: {
        readonly name: string | undefined;
        readonly text: DialogueText | undefined;
      };
    }
  | {
      readonly mode: "list";
      readonly groups: readonly {
        readonly category: QuestGroupCategory;
        readonly heading: string;
        readonly entries: readonly QuestEntry[];
      }[];
      readonly emptyText?: string;
    }
  | { readonly mode: "flightLog"; readonly entries: readonly QuestFlightLogEntry[] };
export type QuestsBodySchema = {
  body: { props: Record<string, never>; slots: "content" };
  heading: {
    props: { readonly text: string; readonly category: QuestGroupCategory };
    slots: never;
  };
  log: { props: Record<string, never>; slots: "entries" };
  logEntry: { props: QuestFlightLogEntry; slots: never };
  objective: {
    props: {
      readonly chipFace: string | null;
      readonly iconPath: string | null;
      readonly slot: boolean;
      readonly step: QuestObjective;
    };
    slots: never;
  };
  paragraph: {
    props: {
      readonly category?: string;
      readonly className?: string;
      readonly text: DialogueText;
    };
    slots: never;
  };
  quest: { props: { readonly entry: QuestEntry }; slots: never };
  route: { props: { readonly endpoints: readonly QuestEndpointBody[] }; slots: never };
  section: {
    props: {
      readonly className: string;
      readonly name?: string | undefined;
      readonly text?: DialogueText | undefined;
    };
    slots: "content";
  };
};

/** Supplied presentation facts only; filtering, state, icon resolution and actions stay in the caller. */
export function questsBodyTree(
  data: QuestsBodyData,
): Extract<ComponentNode<QuestsBodySchema>, { component: "body" }> {
  const content: ComponentNode<QuestsBodySchema>[] = [];
  if (data.mode === "detail") {
    const objective: ComponentNode<QuestsBodySchema>[] = [];
    if (data.description) {
      objective.push({
        component: "paragraph",
        key: "description",
        kind: "component",
        props: {
          ...(data.category ? { category: data.category } : {}),
          className: "ada-quest-description",
          text: data.description,
        },
      });
    }
    if (data.route !== undefined) {
      objective.push({
        component: "route",
        key: "route",
        kind: "component",
        props: { endpoints: data.route },
      });
    }
    content.push({
      component: "section",
      key: "objective",
      kind: "component",
      props: { className: "ada-quest-objective" },
      slots: { content: objective },
    });
    if (data.objectives.length) {
      content.push({
        component: "section",
        key: "objectives",
        kind: "component",
        props: { className: "ada-quest-objectives", name: data.objectivesName },
        slots: {
          content: data.objectives.map((props, index) => ({
            component: "objective",
            key: `step:${index}`,
            kind: "component",
            props,
          })),
        },
      });
    }
    if (data.reward) {
      content.push({
        component: "section",
        key: "reward",
        kind: "component",
        props: { className: "ada-quest-reward", ...data.reward },
        slots: { content: [] },
      });
    }
  } else if (data.mode === "flightLog") {
    content.push({
      component: "log",
      key: "flight-log",
      kind: "component",
      props: {},
      slots: {
        entries: data.entries.map(({ id, text }) => ({
          component: "logEntry",
          key: id,
          kind: "component",
          props: { id, text },
        })),
      },
    });
  } else {
    for (const group of data.groups) {
      content.push({
        component: "heading",
        key: `heading:${group.category}`,
        kind: "component",
        props: { category: group.category, text: group.heading },
      });
      content.push(
        ...group.entries.map((entry) => ({
          component: "quest" as const,
          key: entry.id,
          kind: "component" as const,
          props: { entry },
        })),
      );
    }
    if (data.emptyText !== undefined) {
      content.push({
        component: "paragraph",
        key: "empty",
        kind: "component",
        props: { text: data.emptyText },
      });
    }
  }
  return {
    component: "body",
    key: "quests-body",
    kind: "component",
    props: {},
    slots: { content },
  };
}
