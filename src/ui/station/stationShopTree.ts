import type { ComponentNode } from "@andornaut/game-kit/runtime/ui/layoutTree";

import type { ProjectFriendView } from "./projectFriend.ts";
import type { StationLabels, StationRow } from "./station.ts";

export type StationShopRowSchema = {
  row: {
    props: {
      readonly id: string;
      readonly state: string;
      readonly ariaLabel: string;
      readonly requiresWeapon?: StationRow["requiresWeapon"];
    };
    slots: "parts";
  };
  well: { props: { readonly glyph: StationRow["glyph"]; readonly tier?: number }; slots: never };
  friend: { props: Pick<ProjectFriendView, "portrait">; slots: never };
  name: {
    props: { readonly title: string; readonly level: string; readonly reason?: string };
    slots: never;
  };
  trailing: { props: { readonly className: string; readonly text: string }; slots: never };
};
export function stationShopRowTree(
  labels: Pick<StationLabels, "projectFunded" | "owned"> & {
    readonly projectContribution: string;
    readonly stardust: string;
  },
  row: StationRow,
): Extract<ComponentNode<StationShopRowSchema>, { component: "row" }> {
  const owned = row.state === "owned";
  const price = row.price === null ? "" : String(row.price);
  const donation = !owned && row.project && price !== "";
  const text = owned
    ? row.project
      ? labels.projectFunded
      : labels.owned
    : donation
      ? `−${price}`
      : price;
  const spoken = donation ? `${labels.projectContribution}: ${price} ${labels.stardust}` : text;
  return {
    component: "row",
    key: row.key,
    kind: "component",
    props: {
      ariaLabel: [row.name, row.level, row.reason, spoken].filter(Boolean).join(", "),
      id: row.key,
      state: row.state,
      ...(row.requiresWeapon === undefined ? {} : { requiresWeapon: row.requiresWeapon }),
    },
    slots: {
      parts: [
        {
          component: "well",
          key: "well",
          kind: "component",
          props: {
            glyph: row.glyph,
            ...(row.tier === undefined ? {} : { tier: row.tier }),
          },
        },
        ...(row.projectFriend
          ? [
              {
                component: "friend",
                key: "friend",
                kind: "component",
                props: { portrait: row.projectFriend.portrait },
              } as const,
            ]
          : []),
        {
          component: "name",
          key: "name",
          kind: "component",
          props: {
            level: row.level,
            title: row.name,
            ...(row.reason === undefined ? {} : { reason: row.reason }),
          },
        },
        {
          component: "trailing",
          key: "trailing",
          kind: "component",
          props: {
            className: owned ? "ada-owned" : price ? "ada-price" : "",
            text,
          },
        },
      ],
    },
  };
}
