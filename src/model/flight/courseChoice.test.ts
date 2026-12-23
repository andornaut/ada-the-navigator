import { expect, it } from "vitest";

import { ENEMY_AVOIDANCE } from "../../data/enemyNavigation.ts";
import { courseChoiceDue } from "./enemyStep.ts";

it("gives each ship one course choice an interval and spreads the ships over its steps", () => {
  const dt = 1 / 60;
  const turns = Math.round(ENEMY_AVOIDANCE.courseSeconds / dt);
  const ships = 2 * turns + 1;
  const seconds = 4;
  const chosen = Array.from({ length: ships }, () => 0);
  let busiest = 0;
  for (let step = 1; step <= seconds * 60; step++) {
    const due = chosen.map((_, slot) => courseChoiceDue({ time: step * dt }, dt, slot));
    due.forEach((choice, slot) => (chosen[slot]! += Number(choice)));
    busiest = Math.max(busiest, due.filter(Boolean).length);
  }
  expect(turns).toBeGreaterThan(1);
  expect(chosen).toEqual(chosen.map(() => (seconds * 60) / turns));
  expect(busiest).toBe(Math.ceil(ships / turns));
});
