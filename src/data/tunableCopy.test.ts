import { describe, expect, it } from "vitest";

import { fill } from "../model/shop.ts";
import { CONTENT } from "./content.ts";

describe("tunable count copy", () => {
  it("uses the supplied requirement and counts rather than embedded maxima", () => {
    expect(fill(CONTENT.labels.contractObjective!, { have: 12, need: 47 })).toBe(
      "Deposit ore at the hub: 12 of 47.",
    );
    expect(fill(CONTENT.labels.shipLevel!, { max: 9, n: 5 })).toBe("Level 5 of 9");
    expect(fill(CONTENT.labels.shipHolodiskCount!, { n: 8, total: 11 })).toBe("8 of 11");
  });
});
