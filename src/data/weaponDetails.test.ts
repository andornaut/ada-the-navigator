import { describe, expect, it } from "vitest";

import { weaponAt } from "./weaponCatalog.ts";
import { weaponDetailLines } from "./weaponDetails.ts";

describe("weapon detail copy", () => {
  it("uses canonical level-dependent projectile counts for both spread weapons", () => {
    for (const weapon of ["multiLaser", "scattershot"] as const) {
      const counts = new Set<number>();
      for (const level of [1, 2, 3, 4, 5]) {
        const count = weaponAt(weapon, level).anglesDegrees.length;
        counts.add(count);
        expect(weaponDetailLines(weapon, level)[0]).toContain(` ${count} `);
      }
      expect(counts.size).toBe(5);
    }
  });
});
