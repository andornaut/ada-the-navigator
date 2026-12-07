import type { ComponentNode } from "@andornaut/game-kit/runtime/ui/layoutTree";

export type QuestFooterAction = "dismiss" | "flightLog" | "other" | "track" | "use";
export interface QuestFooterData {
  readonly dismiss: {
    readonly actionId: "quest-back" | "quest-close";
    readonly intent: "back" | "close";
    readonly label: string;
  };
  readonly flightLog?: { readonly label: string };
  readonly other?: { readonly label: string };
  /** The list page, from 0, of pages; the caller's Kit pager pages it. */
  readonly pager?: { readonly page: number; readonly pages: number };
  /** Track or Untrack, depending on current tracking. */
  readonly useLabel?: string | null;
  readonly track?: {
    readonly actionId: "quest-track";
    readonly label: string;
  };
}
export type QuestsFooterSchema = {
  button: {
    props: {
      readonly action: QuestFooterAction;
      readonly actionId?: string;
      readonly label: string;
      readonly role: "primary" | "secondary";
    };
    slots: never;
  };
  footer: { props: { readonly intent: "back" | "close" }; slots: "controls" };
  pager: { props: { readonly page: number; readonly pages: number }; slots: never };
};

/** Ordered native controls only; origin, page state and callbacks remain caller-owned. */
export function questsTree(
  data: QuestFooterData,
): Extract<ComponentNode<QuestsFooterSchema>, { component: "footer" }> {
  return {
    component: "footer",
    key: "quests-footer",
    kind: "component",
    props: { intent: data.dismiss.intent },
    slots: {
      controls: [
        ...(data.other === undefined
          ? []
          : [
              {
                component: "button" as const,
                key: "other",
                kind: "component" as const,
                props: {
                  action: "other" as const,
                  actionId: "quest-other",
                  label: data.other.label,
                  role: "secondary" as const,
                },
              },
            ]),
        ...(data.pager === undefined
          ? []
          : [
              {
                component: "pager" as const,
                key: "pager",
                kind: "component" as const,
                props: data.pager,
              },
            ]),
        ...(data.flightLog === undefined
          ? []
          : [
              {
                component: "button" as const,
                key: "flight-log",
                kind: "component" as const,
                props: {
                  action: "flightLog" as const,
                  actionId: "quest-flight-log",
                  label: data.flightLog.label,
                  role: "secondary" as const,
                },
              },
            ]),
        ...(data.useLabel == null
          ? []
          : [
              {
                component: "button" as const,
                key: `use:${data.useLabel}`,
                kind: "component" as const,
                props: {
                  action: "use" as const,
                  actionId: "quest-use",
                  label: data.useLabel,
                  role: "secondary" as const,
                },
              },
            ]),
        ...(data.track === undefined
          ? []
          : [
              {
                component: "button" as const,
                key: "track",
                kind: "component" as const,
                props: {
                  action: "track" as const,
                  actionId: data.track.actionId,
                  label: data.track.label,
                  role: "secondary" as const,
                },
              },
            ]),
        {
          component: "button",
          key: "dismiss",
          kind: "component",
          props: {
            action: "dismiss",
            actionId: data.dismiss.actionId,
            label: data.dismiss.label,
            role: "primary",
          },
        },
      ],
    },
  };
}
