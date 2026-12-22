import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import { afterEach, expect, it, vi } from "vitest";

import { FeedbackSound } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("gesture probe: opens audio while sound or music is on, resumes it and leaves each gesture to its owner", () => {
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
  sound.music.enabled = false;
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

  // Turning sound on opens audio at once.
  sound.enabled = true;
  expect(opened).toHaveBeenCalledOnce();
  expect(resume).toHaveBeenCalledOnce();
  resume.mockClear();

  // Every Kit gesture event reaches its owner intact and resumes the stopped context.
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

it("mixes distinct action sweeps only when unlocked and enabled, retaining combat feedback", () => {
  const sweeps: { from: number; to: number; wave: string; volume: number }[] = [];
  const starts: number[] = [];
  const stops: number[] = [];
  let time = 0;
  let state = "running";
  vi.stubGlobal(
    "AudioContext",
    class {
      readonly destination = {};
      get currentTime() {
        return time;
      }
      get state() {
        return state;
      }
      close = () => Promise.resolve();
      createGain() {
        return {
          connect: vi.fn(),
          disconnect: vi.fn(),
          gain: {
            exponentialRampToValueAtTime: vi.fn(),
            linearRampToValueAtTime: (volume: number) => {
              sweeps.at(-1)!.volume = volume;
            },
            setValueAtTime: vi.fn(),
          },
        };
      }
      createOscillator() {
        const sweep = { from: 0, to: 0, volume: 0, wave: "" };
        sweeps.push(sweep);
        return {
          connect: (gain: unknown) => gain,
          frequency: {
            exponentialRampToValueAtTime: (to: number) => {
              sweep.to = to;
            },
            setValueAtTime: (from: number) => {
              sweep.from = from;
            },
          },
          start: (at: number) => starts.push(at),
          stop: (at: number) => stops.push(at),
          set type(wave: string) {
            sweep.wave = wave;
          },
        };
      }
    },
  );
  const sound = new FeedbackSound();
  const page = new EventTarget();
  sound.keepRunning(page);
  sound.playAction("scan");
  page.dispatchEvent(new Event(AUDIO_UNLOCK_EVENTS[0]));
  sound.enabled = false;
  sound.playAction("scan");
  sound.playAction("useRefused");
  sound.enabled = true;
  state = "suspended";
  sound.playAction("scan");
  expect(sweeps).toEqual([]);

  state = "running";
  sound.play(["pickup", "damage"]);
  time = 0.0966;
  sound.playAction("scan");
  sound.playAction("scan");
  sound.play(["damage"]);
  sound.playAction("useRefused");
  expect(sweeps).toEqual([
    { from: 110, to: 70, volume: 0.025, wave: "sine" },
    { from: 910, to: 1250, volume: 0.019, wave: "sine" },
    { from: 560, to: 495, volume: 0.017, wave: "triangle" },
    { from: 415, to: 345, volume: 0.017, wave: "triangle" },
  ]);
  expect(starts[2]).toBeCloseTo(time, 6);
  expect(starts[3]).toBeCloseTo(time + 0.06, 6);
  expect(stops[2]).toBeCloseTo(time + 0.054, 6);
  expect(stops[3]).toBeCloseTo(time + 0.114, 6);

  time = 0.22;
  sound.playAction("useRefused");
  sound.play(["damage"]);
  time = 0.34;
  sound.playAction("useRefused");
  time = 0.35;
  sound.playAction("useRefused");
  sound.playAction("undock");
  expect(sweeps.slice(4)).toEqual([
    { from: 110, to: 70, volume: 0.025, wave: "sine" },
    { from: 560, to: 495, volume: 0.017, wave: "triangle" },
    { from: 415, to: 345, volume: 0.017, wave: "triangle" },
  ]);

  time = 0.5;
  sound.playAction("undock");
  expect(sweeps.at(-1)).toEqual({ from: 180, to: 355, volume: 0.0226, wave: "triangle" });
  time = 1;
  sound.dispose();
  sound.playAction("scan");
  expect(sweeps).toHaveLength(8);
});
