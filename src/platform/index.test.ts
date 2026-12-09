import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import { afterEach, expect, it, vi } from "vitest";

import { FeedbackSound } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("gesture probe: keepRunning opens audio while sound is on, resumes it and leaves each gesture to its owner", () => {
  const resume = vi.fn(() => Promise.resolve());
  const close = vi.fn(() => Promise.resolve());
  const opened = vi.fn();
  let state = "suspended";
  vi.stubGlobal(
    "AudioContext",
    class {
      readonly resume = resume;
      readonly close = close;
      get state() {
        return state;
      }
      constructor() {
        opened();
      }
    },
  );
  const sound = new FeedbackSound();
  const page = new EventTarget();
  const owner = vi.fn();
  sound.enabled = false;
  sound.keepRunning(page);
  for (const type of AUDIO_UNLOCK_EVENTS) {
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
  // Muted, a gesture opens nothing.
  press(AUDIO_UNLOCK_EVENTS[0]);
  expect(opened).not.toHaveBeenCalled();

  // Every Kit gesture event reaches its owner intact and resumes the stopped context.
  sound.enabled = true;
  expect(AUDIO_UNLOCK_EVENTS.map(press)).toEqual(
    AUDIO_UNLOCK_EVENTS.map(() => ({ prevented: false, stopped: 0 })),
  );
  expect(opened).toHaveBeenCalledOnce();
  expect(resume).toHaveBeenCalledTimes(AUDIO_UNLOCK_EVENTS.length);

  state = "running";
  press(AUDIO_UNLOCK_EVENTS[1]);
  expect(resume).toHaveBeenCalledTimes(AUDIO_UNLOCK_EVENTS.length);
  state = "interrupted";
  press(AUDIO_UNLOCK_EVENTS[2]);
  expect(resume).toHaveBeenCalledTimes(AUDIO_UNLOCK_EVENTS.length + 1);

  sound.dispose();
  expect(close).toHaveBeenCalledOnce();
  press(AUDIO_UNLOCK_EVENTS[3]);
  expect(resume).toHaveBeenCalledTimes(AUDIO_UNLOCK_EVENTS.length + 1);
  expect(owner).toHaveBeenCalledTimes(AUDIO_UNLOCK_EVENTS.length + 4);
});
