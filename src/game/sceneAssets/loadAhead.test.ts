import { expect, it } from "vitest";

import { LOAD_AHEAD, LoadAhead } from "./loadAhead.ts";

/** A page that draws a frame each 16 ms over destinations of ten pieces each. */
function fixture() {
  const page = { cost: 1, files: 0, fine: true, more: true, now: 1000 };
  const taken: string[] = [];
  const ahead = new LoadAhead<string>({
    files: () => page.files,
    now: () => page.now,
    *pieces(destination) {
      for (let piece = 0; piece < 10; piece++) {
        taken.push(`${destination}${piece}`);
        page.now += page.cost;
        yield page.more;
      }
      return page.fine;
    },
  });
  const frame = (destination: string | null, elapsed = 16) => {
    page.now += elapsed;
    ahead.frame(destination);
  };
  const settle = (destination: string) => {
    for (let time = 0; time <= LOAD_AHEAD.settleMs; time += 16) {
      frame(destination);
    }
  };
  return { ahead, frame, page, settle, taken };
}

it("starts once the destination has settled, up to a slice of pieces a frame", () => {
  const { ahead, frame, settle, taken } = fixture();
  settle("a");
  expect(taken).toEqual([]);
  expect(ahead.waiting).toBe(true);
  frame("a");
  expect(taken).toEqual(["a0", "a1", "a2"]);
});

it("starts nothing for destinations that are stepped through", () => {
  const { frame, taken } = fixture();
  for (let step = 0; step < 100; step++) {
    frame(["a", "b", "c"][Math.floor(step / 10) % 3]!);
  }
  expect(taken).toEqual([]);
});

it("drops what has not started for another destination, and for none", () => {
  const { ahead, frame, page, settle, taken } = fixture();
  settle("a");
  frame("a");
  page.files = 5;
  frame("b");
  expect(ahead.sliceMs).toBe(LOAD_AHEAD.sliceMs);
  page.files = 0;
  settle("b");
  frame(null);
  settle("b");
  expect(ahead.waiting).toBe(true);
  expect(taken).toEqual(["a0", "a1", "a2", "b0", "b1", "b2"]);
  frame(null);
  expect(ahead.waiting).toBe(false);
  expect(ahead.sliceMs).toBeUndefined();
});

it("waits for the page's own files, then for room in the loader", () => {
  const { frame, page, settle, taken } = fixture();
  page.files = 1;
  settle("a");
  frame("a");
  expect(taken).toEqual([]);
  page.files = 0;
  frame("a");
  page.files = LOAD_AHEAD.files;
  frame("a");
  expect(taken).toHaveLength(3);
  page.files -= 1;
  frame("a");
  expect(taken).toHaveLength(6);
});

it("starts nothing in a late frame, but keeps pace with a page of slow frames", () => {
  const { ahead, frame, settle, taken } = fixture();
  settle("a");
  frame("a", 33);
  expect(ahead.sliceMs).toBe(0);
  expect(taken).toEqual([]);
  frame("a");
  expect(taken).toHaveLength(3);
  frame("b");
  for (let time = 0; time <= LOAD_AHEAD.settleMs; time += 33) {
    frame("b", 33);
  }
  frame("b", 33);
  expect(taken).toContain("b0");
});

it("ends a frame at a piece that takes the rest of it, and does each destination once", () => {
  const { ahead, frame, page, settle, taken } = fixture();
  page.more = false;
  settle("a");
  frame("a");
  frame("a");
  expect(taken).toEqual(["a0", "a1"]);
  for (let step = 0; step < 50; step++) {
    frame("a");
  }
  expect(taken).toHaveLength(10);
  expect(ahead.waiting).toBe(false);
});

it("stops while the player touches the page, and goes on once it has settled", () => {
  const { ahead, frame, page, settle, taken } = fixture();
  settle("a");
  frame("a");
  ahead.touched();
  const touched = page.now;
  while (page.now + 16 < touched + LOAD_AHEAD.settleMs) {
    frame("a");
  }
  expect(taken).toHaveLength(3);
  frame("a");
  expect(taken).toHaveLength(6);
});

it("tries a destination that gave up again only after a touch or another choice", () => {
  const { ahead, frame, page, settle, taken } = fixture();
  page.fine = false;
  const rest = (destination: string) => {
    settle(destination);
    for (let step = 0; step < 50; step++) {
      frame(destination);
    }
  };
  rest("a");
  rest("a");
  expect(taken).toHaveLength(10);
  expect(ahead.waiting).toBe(false);
  ahead.touched();
  rest("a");
  expect(taken).toHaveLength(20);
  page.fine = true;
  rest("b");
  ahead.touched();
  rest("b");
  expect(taken).toHaveLength(30);
});
