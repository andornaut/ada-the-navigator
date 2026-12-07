import type { LayoutNode } from "@andornaut/game-kit/runtime/ui/layoutTree";

import { CONTENT } from "../../data/content.ts";
import type { AdaLayoutSchema } from "../layoutTree.ts";

export type ResourceAction =
  "close-resource" | "resource-quests" | "resource-track" | "resource-use" | "dismiss-resource";

export interface ResourceFooterData {
  readonly closeLabel: string;
  readonly questsLabel?: string;
}

/** The optional contextual action precedes the primary dismissal; callbacks remain caller-owned. */
export function resourceFooterTree(
  data: ResourceFooterData,
  trackingLabel: string | null = null,
  useLabel: string | null = null,
): readonly LayoutNode<AdaLayoutSchema<ResourceAction>>[] {
  return [
    ...(data.questsLabel === undefined
      ? []
      : [
          {
            component: "button" as const,
            key: "quests",
            kind: "component" as const,
            props: {
              actionId: "resource-quests" as const,
              label: data.questsLabel,
              role: "secondary" as const,
            },
          },
        ]),
    ...(useLabel === null
      ? []
      : [
          {
            component: "button" as const,
            key: `use:${useLabel}`,
            kind: "component" as const,
            props: {
              actionId: "resource-use" as const,
              label: useLabel,
              role: "secondary" as const,
            },
          },
        ]),
    ...(trackingLabel === null
      ? []
      : [
          {
            component: "button" as const,
            key: "track",
            kind: "component" as const,
            props: {
              actionId: "resource-track" as const,
              label: trackingLabel,
              role: "secondary" as const,
            },
          },
        ]),
    {
      component: "button",
      key: "dismiss",
      kind: "component",
      props: { actionId: "dismiss-resource", label: data.closeLabel, role: "primary" },
    },
  ];
}

export interface ResourceLayoutData extends ResourceFooterData {
  readonly title: string;
  readonly description: string;
  readonly quantity?: string;
  readonly levelSubtitle?: string | undefined;
}

export type ResourceLayoutSchema = AdaLayoutSchema<ResourceAction> & {
  resource: { props: ResourceLayoutData; slots: "footer" };
};

/** The caller's native card/content port keeps its existing nodes and icon ownership. */
export function resourceTree(
  data: ResourceLayoutData,
  trackingLabel: string | null = null,
  useLabel: string | null = null,
): LayoutNode<ResourceLayoutSchema> {
  return {
    component: "resource",
    key: "resource",
    kind: "component",
    props: data,
    slots: {
      // Keep the hidden contextual button keyed across openings, as the native card does.
      footer: resourceFooterTree(
        { ...data, questsLabel: data.questsLabel ?? CONTENT.labels.quests! },
        trackingLabel,
        useLabel,
      ),
    },
  };
}
