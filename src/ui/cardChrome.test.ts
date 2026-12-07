import { expect, it } from "vitest";

import { INTERACTION_STYLE } from "./conversation/conversation.ts";
import { STATION_STYLE } from "./layout/stationStyle.ts";
import { MAP_SCREEN_STYLE } from "./map/index.ts";

it("keeps local layouts from overriding shared card chrome with important rules", () => {
  for (const css of [STATION_STYLE, INTERACTION_STYLE, MAP_SCREEN_STYLE]) {
    expect(css).not.toMatch(/\.ada-card\{[^}]*!important/u);
  }
});
