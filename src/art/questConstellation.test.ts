import { expect, it } from "vitest";

import { QUEST_CONSTELLATION, questConstellation } from "./questConstellation.ts";

it("draws outward to five stars and clears before the label expires", () => {
  const pivot = { x: 360, y: 180 };
  const start = questConstellation(0, pivot)!;
  expect(start.path).toHaveLength(1);
  expect(start.stars).toHaveLength(0);
  expect(questConstellation(300, pivot)?.path).toHaveLength(3);
  const complete = questConstellation(600, pivot)!;
  expect(complete.path).toHaveLength(5);
  expect(complete.stars).toHaveLength(5);
  expect(complete.alpha).toBe(1);
  const starX = complete.stars.flat().map(({ x }) => x);
  const strokeRadius = QUEST_CONSTELLATION.stroke.starKeyline / 2;
  const left = Math.min(...starX) - strokeRadius;
  const right = Math.max(...starX) + strokeRadius;
  expect((left + right) / 2).toBeCloseTo(pivot.x, 10);
  expect(right - left).toBeCloseTo(211.55, 10);
  expect(complete.path[0]?.y).toBe(209.5);
  expect(complete.path.at(-1)?.y).toBe(143.95);
  expect(complete.stars[4]?.[0]?.y).toBeCloseTo(132.85);
  expect(QUEST_CONSTELLATION.labelMs).toBe(3600);
  expect(QUEST_CONSTELLATION.reducedLabelMs).toBe(2400);
  expect(questConstellation(1650, pivot)?.alpha).toBeCloseTo(1 / 3);
  expect(questConstellation(1875, pivot)).toBeNull();
});
