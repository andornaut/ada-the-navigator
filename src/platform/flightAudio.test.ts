import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import { afterEach, expect, it, vi } from "vitest";

import { FeedbackSound } from "./index.ts";

afterEach(() => vi.unstubAllGlobals());

it("mixes committed releases, collision and one timed wreck group around ordinary damage", () => {
  let now = 0;
  const tones: { at: number; pitch: number }[] = [];
  const bursts: { at: number; duration: number; filter: string; pitch: number }[] = [];
  const disconnect = vi.fn();
  const node = () => ({ connect: (next: object) => next, disconnect });
  const param = () => ({
    exponentialRampToValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
  });
  vi.stubGlobal(
    "AudioContext",
    class {
      readonly destination = {};
      readonly sampleRate = 8000;
      readonly state = "running";
      get currentTime() {
        return now;
      }
      createGain() {
        return { ...node(), gain: param() };
      }
      createBuffer() {
        return { getChannelData: () => new Float32Array(2400) };
      }
      createBiquadFilter() {
        return { ...node(), frequency: param(), type: "" };
      }
      createBufferSource() {
        let filter: ReturnType<typeof this.createBiquadFilter>;
        return {
          ...node(),
          connect: (next: typeof filter) => (filter = next),
          start: (at: number, _offset: number, duration: number) => {
            bursts.push({
              at,
              duration,
              filter: filter.type,
              pitch: filter.frequency.setValueAtTime.mock.calls[0]?.[0] as number,
            });
          },
        };
      }
      createOscillator() {
        const frequency = param();
        return {
          ...node(),
          frequency,
          start: (at: number) =>
            tones.push({ at, pitch: frequency.setValueAtTime.mock.calls[0]?.[0] as number }),
          stop: vi.fn(),
        };
      }
    },
  );
  const sound = new FeedbackSound();
  const gesture = new EventTarget();
  sound.keepRunning(gesture);
  sound.playFlight([], { playerRelease: true });
  expect(tones).toEqual([]);
  gesture.dispatchEvent(new Event(AUDIO_UNLOCK_EVENTS[0]));

  sound.playFlight(["damage", "hit"], {
    collision: true,
    collisionDamage: true,
    playerRelease: true,
  });
  expect(tones.map(({ pitch }) => pitch)).toEqual([84, 850]);
  expect(bursts.map(({ pitch }) => pitch)).toEqual([530, 1800]);
  now = 0.01;
  sound.playFlight(["damage"], { enemyRelease: true, ordinaryDamage: true, playerRelease: true });
  expect(tones.map(({ pitch }) => pitch)).toEqual([84, 850, 110, 245, 350]);
  now = 0.03;
  sound.playFlight([], { enemyRelease: true, playerRelease: true });
  expect(tones).toHaveLength(5);

  now = 1;
  sound.playFlight(["disabled"], { defeats: ["fighter", "retaliator", "frigate"] });
  now = 1.1;
  sound.playFlight(["disabled"], { defeats: ["fighter"] });
  const wreck = bursts.filter(({ filter }) => filter === "lowpass");
  expect(wreck.map(({ at }) => Math.round((at - 1) * 1000))).toEqual([0, 125, 265, 410]);
  expect(wreck.at(-1)?.duration).toBe(0.27);
  expect(tones.map(({ pitch }) => pitch).slice(5)).toEqual([145, 145, 145, 145]);

  sound.enabled = false;
  expect(disconnect).toHaveBeenCalledTimes(2);
  now = 2;
  sound.playFlight([], { defeats: ["fighter"], playerRelease: true });
  expect(tones).toHaveLength(9);
});
