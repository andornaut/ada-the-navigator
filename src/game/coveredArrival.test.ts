import { expect, it } from "vitest";

import { ARRIVAL_FULL_MS, CoveredArrival } from "./coveredArrival.ts";

function fixture() {
  const clock = { now: 1000 };
  return { arrival: new CoveredArrival(() => clock.now), clock };
}

it("draws everything at once for a flight with no cover", () => {
  const { arrival } = fixture();
  arrival.opensIn(500);
  arrival.frame();
  expect(arrival.draws(3)).toBe(true);
  expect([arrival.makes(), arrival.makes()]).toEqual([true, true]);
});

it("draws a part from its frame on and makes one piece a frame under the cover", () => {
  const { arrival } = fixture();
  arrival.begin();
  arrival.frame();
  expect([arrival.draws(1), arrival.draws(2)]).toEqual([true, false]);
  expect([arrival.makes(), arrival.makes()]).toEqual([true, false]);
  arrival.frame();
  expect([arrival.draws(2), arrival.makes(), arrival.makes()]).toEqual([true, true, false]);
});

it("draws in full just before the cover opens, whatever is left", () => {
  const { arrival, clock } = fixture();
  arrival.begin();
  arrival.frame();
  arrival.opensIn(460);
  clock.now += 460 - ARRIVAL_FULL_MS - 1;
  expect(arrival.draws(2)).toBe(false);
  clock.now += 1;
  expect(arrival.draws(2)).toBe(true);
  expect([arrival.makes(), arrival.makes()]).toEqual([true, true]);
});

it("tells once that a flight that began draws in full", () => {
  const { arrival, clock } = fixture();
  expect(arrival.fills()).toBe(false);
  arrival.begin();
  arrival.opensIn(460);
  expect(arrival.fills()).toBe(false);
  clock.now += 460;
  expect([arrival.fills(), arrival.fills()]).toEqual([true, false]);
});

it("limits a frame's share of work only under the cover", () => {
  const { arrival, clock } = fixture();
  arrival.begin();
  const covered = arrival.spends(8);
  clock.now += 7;
  expect(covered()).toBe(false);
  clock.now += 1;
  expect(covered()).toBe(true);
  arrival.end();
  const open = arrival.spends(8);
  clock.now += 100;
  expect(open()).toBe(false);
});

it("draws in full once the jump ends", () => {
  const { arrival } = fixture();
  arrival.begin();
  arrival.end();
  expect(arrival.draws(9)).toBe(true);
});
