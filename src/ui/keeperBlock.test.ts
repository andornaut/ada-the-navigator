import { expect, it } from "vitest";

import { ARCHIE_NAMED } from "../data/conversations.ts";
import { keeperName } from "./keeperBlock.ts";
import { UI_STYLESHEET } from "./stylesheet.ts";

it("uses the existing display names for keepers and named Archie", () => {
  expect(keeperName("saffron")).toBe("Saffron");
  expect(keeperName("bramble")).toBe("Bramble");
  expect(keeperName("archie")).toBe(ARCHIE_NAMED.name);
});

it("carries no style for the keeper block, which nothing renders", () => {
  expect(UI_STYLESHEET).not.toContain("ada-keeper");
});
