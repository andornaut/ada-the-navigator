import { expect, it } from "vitest";

import { questConstellation } from "./questConstellation.ts";

it("draws outward to five stars and clears before the label expires", () => {
  const pivot = { x: 360, y: 180 };
  const start = questConstellation(0, pivot)!;
  expect(start.path).toHaveLength(1);
  expect(start.stars).toHaveLength(0);
  expect(questConstellation(200, pivot)?.path).toHaveLength(3);
  const complete = questConstellation(400, pivot)!;
  expect(complete.path).toHaveLength(5);
  expect(complete.stars).toHaveLength(5);
  expect(complete.alpha).toBe(1);
  expect(questConstellation(1100, pivot)?.alpha).toBeCloseTo(1 / 3);
  expect(questConstellation(1250, pivot)).toBeNull();
});
