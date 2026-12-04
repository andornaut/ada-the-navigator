import { afterEach, expect, it, vi } from "vitest";

import { FeedbackSound } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("gesture probe: unlock opens one audio context and leaves every gesture to its owner", () => {
  const resume = vi.fn(() => Promise.resolve());
  const opened = vi.fn();
  vi.stubGlobal(
    "AudioContext",
    class {
      readonly resume = resume;
      readonly close = vi.fn(() => Promise.resolve());
      constructor() {
        opened();
      }
    },
  );
  const sound = new FeedbackSound();
  const page = new EventTarget();
  page.addEventListener("pointerdown", sound.unlock);
  page.addEventListener("keydown", sound.unlock);
  const owner = vi.fn();
  page.addEventListener("pointerdown", owner);
  page.addEventListener("keydown", owner);
  const press = (type: "keydown" | "pointerdown") => {
    const event = new Event(type, { cancelable: true });
    const stop = vi.spyOn(event, "stopPropagation");
    const stopNow = vi.spyOn(event, "stopImmediatePropagation");
    page.dispatchEvent(event);
    return {
      prevented: event.defaultPrevented,
      stopped: stop.mock.calls.length + stopNow.mock.calls.length,
    };
  };
  // A tap, a hold (the same press, released later) and a fresh key each reach their owner intact.
  expect([press("pointerdown"), press("pointerdown"), press("keydown")]).toEqual([
    { prevented: false, stopped: 0 },
    { prevented: false, stopped: 0 },
    { prevented: false, stopped: 0 },
  ]);
  expect(owner).toHaveBeenCalledTimes(3);
  expect(opened).toHaveBeenCalledOnce();
  expect(resume).toHaveBeenCalledTimes(3);

  sound.enabled = false;
  press("pointerdown");
  sound.enabled = true;
  sound.dispose();
  press("keydown");
  expect(resume).toHaveBeenCalledTimes(3);
  expect(owner).toHaveBeenCalledTimes(5);
});
