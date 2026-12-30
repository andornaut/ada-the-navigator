import type { LayoutNode } from "@andornaut/game-kit/runtime/ui/layoutTree";

import type { DeviceSetting } from "../deviceSettings.ts";
import { settingsColumnArrangement } from "../layout/index.ts";

export type SettingsSwitch = DeviceSetting;
export type SettingsNative = "left" | "right" | "actions" | "difficulty" | "divider" | "info";
export type SettingsLayoutSchema = {
  settings: { props: Record<string, never>; slots: "body" | "footer" };
  native: { props: SettingsNative; slots: never };
};
interface SettingsLayoutData {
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
          children: [
            native("difficulty"),
            {
              ...settingsColumnArrangement(data.columns),
              children: [native("left"), native("divider"), native("right")],
              key: "columns",
              padding: 0,
            },
          ],
          gap: 0,
          key: "rows",
          kind: "stack",
          padding: 0,
        },
        native("info"),
      ],
      // Back is always present. Optional Install joins it in the Kit footer.
      footer: [native("actions")],
    },
  };
}
