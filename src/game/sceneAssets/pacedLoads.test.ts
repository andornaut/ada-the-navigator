import { expect, it } from "vitest";

import { flightSliceMs, paceInlineLoads } from "./pacedLoads.ts";

function harness(sliceMs = 3) {
  const pace = { sliceMs };
  const listeners = new Set<(...args: never[]) => void>();
  const slices: (() => void)[] = [];
  let time = 0;
  const started: string[] = [];
  const { run, stop } = paceInlineLoads(
    {
      off: (_event, listener) => listeners.delete(listener),
      on: (_event, listener) => listeners.add(listener),
    },
    () => pace.sliceMs,
    { next: (slice) => slices.push(slice), now: () => time },
  );
  /** Adds a file to the loader, which starts it at once, as Phaser's load queue does. */
  const add = (key: string, file: { base64?: boolean; type: string }, cost = 1): void => {
    const added = {
      ...file,
      load: () => {
        started.push(key);
        time += cost;
      },
    };
    for (const listener of listeners) {
      (listener as (key: string, type: string, loader: unknown, file: unknown) => void)(
        key,
        file.type,
        null,
        added,
      );
    }
    added.load();
  };
  return { add, frame: () => slices.shift()?.(), listeners, pace, run, slices, started, stop };
}

it("starts inline SVGs in later slices, each within the slice's time", () => {
  const { add, frame, slices, started } = harness(3);
  for (const key of ["a", "b", "c", "d", "e"]) {
    add(key, { base64: true, type: "svg" });
  }
  expect(started).toEqual([]);
  expect(slices).toHaveLength(1);
  frame();
  expect(started).toEqual(["a", "b", "c"]);
  frame();
  expect(started).toEqual(["a", "b", "c", "d", "e"]);
  expect(slices).toHaveLength(0);
});

it("starts nothing in a slice of no time, and goes on in the next", () => {
  const { add, frame, pace, started } = harness(0);
  add("a", { base64: true, type: "svg" });
  frame();
  expect(started).toEqual([]);
  pace.sliceMs = 3;
  frame();
  expect(started).toEqual(["a"]);
});

it("starts one file a slice even when it alone outlasts the slice", () => {
  const { add, frame, started } = harness(3);
  add("slow", { base64: true, type: "svg" }, 20);
  add("next", { base64: true, type: "svg" }, 20);
  frame();
  expect(started).toEqual(["slow"]);
  frame();
  expect(started).toEqual(["slow", "next"]);
});

it("gives a slice the time since the last one, and a flight a bounded share of it", () => {
  const listeners = new Set<(...args: never[]) => void>();
  const slices: (() => void)[] = [];
  const elapsed: number[] = [];
  let time = 100;
  paceInlineLoads(
    { off: () => undefined, on: (_event, listener) => listeners.add(listener) },
    (ms) => {
      elapsed.push(ms);
      return 0;
    },
    { next: (slice) => slices.push(slice), now: () => time },
  );
  const add = (): void => {
    const file = { base64: true, load: () => undefined, type: "svg" };
    for (const listener of listeners) {
      (listener as (key: string, type: string, loader: unknown, file: unknown) => void)(
        "key",
        "svg",
        null,
        file,
      );
    }
    file.load();
  };
  add();
  add();
  time = 116;
  slices.shift()!();
  time = 316;
  slices.shift()!();
  expect(elapsed).toEqual([16, 200]);
  expect([0, 16, 50, 200].map(flightSliceMs)).toEqual([3, 3, 9, 12]);
});

it("leaves fetched files and other types to the loader", () => {
  const { add, slices, started } = harness();
  add("fetched", { base64: false, type: "svg" });
  add("data", { base64: true, type: "json" });
  expect(started).toEqual(["fetched", "data"]);
  expect(slices).toHaveLength(0);
});

it("keeps pacing after a file fails to start", () => {
  const listeners = new Set<(...args: never[]) => void>();
  const slices: (() => void)[] = [];
  const started: string[] = [];
  paceInlineLoads(
    { off: () => undefined, on: (_event, listener) => listeners.add(listener) },
    () => 100,
    { next: (slice) => slices.push(slice), now: () => 0 },
  );
  const add = (key: string, fails: boolean): void => {
    const file = {
      base64: true,
      load: () => {
        if (fails) {
          throw new Error(key);
        }
        started.push(key);
      },
      type: "svg",
    };
    for (const listener of listeners) {
      (listener as (key: string, type: string, loader: unknown, file: unknown) => void)(
        key,
        "svg",
        null,
        file,
      );
    }
    file.load();
  };
  add("bad", true);
  add("good", false);
  expect(() => slices.shift()!()).toThrow("bad");
  slices.shift()!();
  expect(started).toEqual(["good"]);
});

it("drops the files not yet started once stopped, and paces no later file", () => {
  const { add, frame, listeners, started, stop } = harness();
  add("waiting", { base64: true, type: "svg" });
  stop();
  frame();
  expect(started).toEqual([]);
  expect(listeners.size).toBe(0);
});

it("runs other steps in the same slices, after the files already waiting", () => {
  const { add, frame, run, started, stop } = harness(2);
  add("first", { base64: true, type: "svg" });
  add("second", { base64: true, type: "svg" });
  run(() => {
    started.push("step");
    run(() => started.push("later step"));
  });
  expect(started).toEqual([]);
  frame();
  expect(started).toEqual(["first", "second"]);
  frame();
  expect(started).toEqual(["first", "second", "step", "later step"]);
  run(() => started.push("dropped"));
  stop();
  frame();
  run(() => started.push("after stop"));
  expect(started).toHaveLength(4);
});
