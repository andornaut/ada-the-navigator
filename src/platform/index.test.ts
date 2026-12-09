import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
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
  const owner = vi.fn();
  for (const type of AUDIO_UNLOCK_EVENTS) {
    page.addEventListener(type, sound.unlock);
    page.addEventListener(type, owner);
  }
  const press = (type: string) => {
    const event = new Event(type, { cancelable: true });
    const stop = vi.spyOn(event, "stopPropagation");
    const stopNow = vi.spyOn(event, "stopImmediatePropagation");
    page.dispatchEvent(event);
    return {
      prevented: event.defaultPrevented,
      stopped: stop.mock.calls.length + stopNow.mock.calls.length,
    };
  };
  // Every Kit gesture event reaches its owner intact.
  expect(AUDIO_UNLOCK_EVENTS.map(press)).toEqual(
    AUDIO_UNLOCK_EVENTS.map(() => ({ prevented: false, stopped: 0 })),
  );
  expect(owner).toHaveBeenCalledTimes(AUDIO_UNLOCK_EVENTS.length);
  expect(opened).toHaveBeenCalledOnce();
  expect(resume).toHaveBeenCalledTimes(AUDIO_UNLOCK_EVENTS.length);

  sound.enabled = false;
  press(AUDIO_UNLOCK_EVENTS[0]);
  sound.enabled = true;
  sound.dispose();
  press(AUDIO_UNLOCK_EVENTS[1]);
  expect(resume).toHaveBeenCalledTimes(AUDIO_UNLOCK_EVENTS.length);
  expect(owner).toHaveBeenCalledTimes(AUDIO_UNLOCK_EVENTS.length + 2);
});
