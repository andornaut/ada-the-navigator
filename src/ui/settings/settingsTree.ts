import type { LayoutNode } from "@andornaut/game-kit/runtime/ui/layoutTree";

import type { DeviceSetting } from "../deviceSettings.ts";
import { settingsColumnArrangement } from "../layout/index.ts";

export type SettingsSwitch = DeviceSetting;
export type SettingsNative = "left" | "right" | "actions" | "build" | "divider";
export type SettingsLayoutSchema = {
  settings: { props: Record<string, never>; slots: "body" | "footer" };
  native: { props: SettingsNative; slots: never };
};
export interface SettingsLayoutData {
  readonly columns: 1 | 2;
}

const native = (id: SettingsNative): LayoutNode<SettingsLayoutSchema> => ({
  component: "native",
  key: id,
  kind: "component",
  props: id,
});

/** Native widgets retain their state and handlers; configuration owns their actual arrangement. */
export function settingsTree(data: SettingsLayoutData): LayoutNode<SettingsLayoutSchema> {
  return {
    component: "settings",
    key: "settings",
    kind: "component",
    props: {},
    slots: {
      body: [
        {
          ...settingsColumnArrangement(data.columns),
          children: [native("left"), native("divider"), native("right")],
          key: "rows",
          padding: 0,
        },
        native("build"),
      ],
      // Back is always present. Optional Install joins it in the Kit footer.
      footer: [native("actions")],
    },
  };
}
