import type { ComponentNode } from "@andornaut/game-kit/runtime/ui/layoutTree";

import type { StationLabels } from "./station.ts";

export type StationMenuButton =
  "deposit" | "talk" | "shop" | "jobs" | "projects" | "exchange" | "undock";
export type StationMenuLabels = Pick<StationLabels, "jobs" | "projects" | "shop" | "undock"> & {
  readonly deposit?: string;
  readonly exchange: string;
  readonly talk?: string;
};
export type StationMenuSchema = {
  button: {
    props: {
      readonly actionId:
        | "deposit"
        | "open-talk"
        | "open-jobs"
        | "open-projects"
        | "open-shop"
        | "open-exchange"
        | "undock";
      readonly id: StationMenuButton;
      readonly label: string;
      readonly role: "primary" | "secondary";
    };
    slots: never;
  };
  stationMenu: { props: Record<string, never>; slots: "controls" };
};

/** The Station's stable footer buttons travel together between its views. */
export function stationMenuTree(
  labels: StationMenuLabels,
): Extract<ComponentNode<StationMenuSchema>, { component: "stationMenu" }> {
  return {
    component: "stationMenu",
    key: "station-menu",
    kind: "component",
    props: {},
    slots: {
      controls: [
        ...(labels.deposit === undefined
          ? []
          : [
              {
                component: "button",
                key: "deposit",
                kind: "component",
                props: {
                  actionId: "deposit",
                  id: "deposit",
                  label: labels.deposit,
                  role: "secondary",
                },
              } as const,
            ]),
        ...(labels.talk === undefined
          ? []
          : [
              {
                component: "button",
                key: "talk",
                kind: "component",
                props: {
                  actionId: "open-talk",
                  id: "talk",
                  label: labels.talk,
                  role: "secondary",
                },
              } as const,
            ]),
        {
          component: "button",
          key: "shop",
          kind: "component",
          props: { actionId: "open-shop", id: "shop", label: labels.shop, role: "secondary" },
        },
        {
          component: "button",
          key: "jobs",
          kind: "component",
          props: {
            actionId: "open-jobs",
            id: "jobs",
            label: labels.jobs,
            role: "secondary",
          },
        },
        {
          component: "button",
          key: "projects",
          kind: "component",
          props: {
            actionId: "open-projects",
            id: "projects",
            label: labels.projects,
            role: "secondary",
          },
        },
        {
          component: "button",
          key: "exchange",
          kind: "component",
          props: {
            actionId: "open-exchange",
            id: "exchange",
            label: labels.exchange,
            role: "secondary",
          },
        },
        {
          component: "button",
          key: "undock",
          kind: "component",
          props: { actionId: "undock", id: "undock", label: labels.undock, role: "primary" },
        },
      ],
    },
  };
}
