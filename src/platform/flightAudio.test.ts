import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import { afterEach, expect, it, vi } from "vitest";

import { FeedbackSound } from "./index.ts";

afterEach(() => vi.unstubAllGlobals());

function soundFixture() {
  let now = 0;
  const tones: { at: number; pitch: number }[] = [];
  const bursts: { at: number; duration: number; filter: string; pitch: number }[] = [];
  const disconnect = vi.fn();
  const node = () => ({
    connect: vi.fn((next: object) => next),
    disconnect: vi.fn(() => disconnect()),
  });
  const param = () => ({
    exponentialRampToValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
  });
  const gains: (ReturnType<typeof node> & { gain: ReturnType<typeof param> })[] = [];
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
        const gain = { ...node(), gain: param() };
        gains.push(gain);
        return gain;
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
  return {
    advance: (at: number) => {
      now = at;
    },
    bursts,
    disconnect,
    gains,
    sound,
    tones,
    unlock: () => gesture.dispatchEvent(new Event(AUDIO_UNLOCK_EVENTS[0])),
  };
}

it("mixes committed releases, collision and one timed wreck group around ordinary damage", () => {
  const { advance, bursts, disconnect, sound, tones, unlock } = soundFixture();
  sound.playFlight([], { playerRelease: true });
  expect(tones).toEqual([]);
  unlock();

  sound.playFlight(["damage", "hit"], {
    collision: true,
    collisionDamage: true,
    playerRelease: true,
  });
  expect(tones.map(({ pitch }) => pitch)).toEqual([84, 850]);
  expect(bursts.map(({ pitch }) => pitch)).toEqual([530, 1800]);
  advance(0.01);
  sound.playFlight(["damage"], { enemyRelease: true, ordinaryDamage: true, playerRelease: true });
  expect(tones.map(({ pitch }) => pitch)).toEqual([84, 850, 110, 245, 350]);
  advance(0.03);
  sound.playFlight([], { enemyRelease: true, playerRelease: true });
  expect(tones).toHaveLength(5);

  advance(1);
  sound.playFlight(["disabled"], { defeats: ["fighter", "retaliator", "frigate"] });
  advance(1.1);
  sound.playFlight(["disabled"], { defeats: ["fighter"] });
  const wreck = bursts.filter(({ filter }) => filter === "lowpass");
  expect(wreck.map(({ at }) => Math.round((at - 1) * 1000))).toEqual([0, 125, 265, 410]);
  expect(wreck.at(-1)?.duration).toBe(0.27);
  expect(tones.map(({ pitch }) => pitch).slice(5)).toEqual([145, 145, 145, 145]);

  sound.enabled = false;
  expect(disconnect).toHaveBeenCalledTimes(2);
  advance(2);
  sound.playFlight([], { defeats: ["fighter"], playerRelease: true });
  expect(tones).toHaveLength(9);
});

it("admits a new wreck when either an active defeat or the whole flight mix is cancelled", () => {
  const { advance, bursts, gains, sound, unlock } = soundFixture();
  const beatTimes = () => bursts.filter(({ filter }) => filter === "lowpass").map(({ at }) => at);
  unlock();
  sound.playFlight([], { defeats: ["frigate"] });
  const output = gains[0]!;
  const oldGroup = gains[1]!;
  expect(beatTimes()).toEqual([0, 0.125, 0.265, 0.41]);
  expect(oldGroup.connect).toHaveBeenCalledExactlyOnceWith(output);

  advance(0.05);
  sound.stopDefeat();
  expect(oldGroup.disconnect).toHaveBeenCalledOnce();
  advance(0.075);
  sound.playFlight([], { playerRelease: true });
  expect(gains.at(-2)?.gain.linearRampToValueAtTime.mock.calls[0]?.[0]).toBe(0.015);

  advance(0.1);
  sound.playFlight([], { defeats: ["fighter"] });
  const newGroup = gains.at(-3)!;
  expect(beatTimes()).toEqual([0, 0.125, 0.265, 0.41, 0.1]);
  expect(newGroup.connect).toHaveBeenCalledExactlyOnceWith(output);
  expect(oldGroup.connect).toHaveBeenCalledOnce();
  expect(oldGroup.disconnect).toHaveBeenCalledOnce();

  advance(0.15);
  sound.playFlight([], { defeats: ["retaliator"] });
  expect(beatTimes()).toHaveLength(5);
  expect(newGroup.disconnect).not.toHaveBeenCalled();

  advance(0.16);
  sound.stopFlightSounds();
  expect(output.disconnect).toHaveBeenCalledOnce();
  expect(newGroup.disconnect).toHaveBeenCalledOnce();
  advance(0.17);
  sound.playFlight([], { defeats: ["fighter"] });
  expect(beatTimes()).toEqual([0, 0.125, 0.265, 0.41, 0.1, 0.17]);
  expect(oldGroup.connect).toHaveBeenCalledOnce();
});

it("keeps the enemy answer quieter than player fire and the shield tone at its own level", () => {
  const { advance, gains, sound, tones, unlock } = soundFixture();
  const peak = (index: number) => gains.at(index)?.gain.linearRampToValueAtTime.mock.calls[0]?.[0];
  unlock();
  sound.playFlight([], { enemyRelease: true, playerRelease: true });
  expect(peak(-4)).toBe(0.015);
  expect(peak(-2)).toBe(0.0113);
  expect(peak(-1)).toBe(0.0063);

  advance(0.119);
  sound.playFlight([], { enemyRelease: true });
  expect(tones.map(({ pitch }) => pitch)).toEqual([850, 245, 350]);
  advance(0.12);
  sound.playFlight(["damage"], { enemyRelease: true, ordinaryDamage: true });
  expect(tones.map(({ pitch }) => pitch)).toEqual([850, 245, 350, 110, 245, 350]);
  expect(peak(-3)).toBe(0.025);
  expect(peak(-2)).toBeCloseTo(0.0113 * 0.55, 8);
  expect(peak(-1)).toBeCloseTo(0.0063 * 0.55, 8);
});
