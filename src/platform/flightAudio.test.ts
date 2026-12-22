import { readFileSync } from "node:fs";

import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import { afterEach, expect, it, vi } from "vitest";

import type { FlightAudio } from "../model/flight/index.ts";
import { FeedbackSound } from "./index.ts";

afterEach(() => vi.unstubAllGlobals());

function soundFixture() {
  let now = 0;
  let state = "running";
  const tones: { at: number; pitch: number }[] = [];
  const bursts: { at: number; duration: number; filter: string; pitch: number }[] = [];
  // Each voice as a row of the "Event cue voices" table, without its cue.
  const rows: string[][] = [];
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
  const ms = (seconds: number) => String(Number((seconds * 1000).toFixed(6)));
  const ramp = (
    method: "exponentialRampToValueAtTime" | "linearRampToValueAtTime",
    from: ReturnType<typeof param>,
  ) => from[method].mock.calls[0] as [number, number];
  // A voice creates its gain last, so the newest gain belongs to the source that starts.
  const voiceGain = () => String(ramp("linearRampToValueAtTime", gains.at(-1)!.gain)[0]);
  const gains: (ReturnType<typeof node> & { gain: ReturnType<typeof param> })[] = [];
  vi.stubGlobal(
    "AudioContext",
    class {
      readonly destination = {};
      readonly sampleRate = 8000;
      get state() {
        return state;
      }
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
            rows.push([
              `Noise, ${filter.type}`,
              ms(at),
              String(bursts.at(-1)!.pitch),
              voiceGain(),
              "",
              ms(duration),
            ]);
          },
        };
      }
      createOscillator() {
        const frequency = param();
        return {
          ...node(),
          frequency,
          start(at: number) {
            const pitch = frequency.setValueAtTime.mock.calls[0]?.[0] as number;
            tones.push({ at, pitch });
            const [end, glide] = ramp("exponentialRampToValueAtTime", frequency);
            const [, fade] = ramp("exponentialRampToValueAtTime", gains.at(-1)!.gain);
            rows.push([
              `Sweep, ${this.type}`,
              ms(at),
              end === pitch ? String(pitch) : `${pitch} to ${end}`,
              voiceGain(),
              ms(glide - at),
              ms(fade - at),
            ]);
          },
          stop: vi.fn(),
          type: "",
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
    rows,
    setState: (next: string) => {
      state = next;
    },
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

const peakOf = (gain: { gain: { linearRampToValueAtTime: { mock: { calls: unknown[][] } } } }) =>
  gain.gain.linearRampToValueAtTime.mock.calls[0]?.[0] as number | undefined;

it("limits each rock break, blast and mine pop to 120 ms and lowers them during combat", () => {
  const { advance, bursts, gains, sound, unlock } = soundFixture();
  const rock = [1250, 820, 520];
  unlock();
  sound.playFlight([], { rockBreaks: ["one", "two"] });
  expect(bursts.map(({ pitch }) => pitch)).toEqual(rock);
  expect(bursts.map(({ at }) => at)).toEqual([0, 0.045, 0.105]);
  expect(gains.slice(1).map(peakOf)).toEqual([0.034, 0.03, 0.027]);

  advance(0.119);
  sound.playFlight([], { blast: true, minePop: true, rockBreaks: ["three"] });
  expect(bursts.map(({ pitch }) => pitch)).toEqual([...rock, 1900, 420, 950]);
  advance(0.12);
  const before = gains.length;
  sound.playFlight([], { collision: true, rockBreaks: ["four"] });
  expect(bursts.slice(6).map(({ pitch }) => pitch)).toEqual([530, ...rock]);
  expect(gains.slice(before).map(peakOf).slice(-3)).toEqual([
    0.034 * 0.55,
    0.03 * 0.55,
    0.027 * 0.55,
  ]);
  advance(0.25);
  sound.playFlight(["damage"], { blast: true, minePop: true, ordinaryDamage: true });
  expect(gains.slice(-5).map(peakOf)).toEqual(
    [0.03, 0.034, 0.014, 0.017, 0.012].map((peak) => peak * 0.55),
  );
});

it("sounds critical shield beside damage and cancels it, not later cues, on emergency return", () => {
  const { advance, gains, setState, sound, tones, unlock } = soundFixture();
  unlock();
  sound.playFlight(["damage"], { criticalShield: true, ordinaryDamage: true });
  expect(tones.map(({ pitch }) => pitch)).toEqual([110, 392, 392, 392]);
  const flightOutput = gains[1]!;
  advance(0.1);
  sound.playCue("emergencyReturn");
  expect(flightOutput.disconnect).toHaveBeenCalledOnce();
  expect(tones.slice(4)).toEqual([
    { at: 0.25, pitch: 587 },
    { at: expect.closeTo(0.43) as number, pitch: 440 },
    { at: 0.61, pitch: 294 },
  ]);
  const cueOutput = gains.find(
    (gain) => gain !== flightOutput && gain.connect.mock.calls.length && peakOf(gain) === undefined,
  )!;
  expect(cueOutput.disconnect).not.toHaveBeenCalled();

  sound.enabled = false;
  expect(cueOutput.disconnect).toHaveBeenCalledOnce();
  sound.playCue("achievement");
  sound.enabled = true;
  setState("suspended");
  sound.playCue("achievement");
  sound.playFlight([], { blast: true, criticalShield: true });
  expect(tones).toHaveLength(7);
});

it("plays step cues beside the tone lane and gives a transaction the lane", () => {
  const { advance, bursts, sound, tones, unlock } = soundFixture();
  sound.playCue("jumpDeparture");
  expect(tones).toEqual([]);
  unlock();
  sound.play(["upgrade", "damage", "outOfAmmo"]);
  expect(tones.map(({ pitch }) => pitch)).toEqual([520, 780, 294, 110]);
  expect(bursts).toHaveLength(2);
  advance(0.05);
  sound.play(["dock"]);
  sound.playCue("achievement");
  expect(tones.slice(4).map(({ pitch }) => pitch)).toEqual([355, 120, 523, 659, 784, 1047]);

  advance(1);
  sound.playCue("transaction");
  sound.play(["deposit"]);
  expect(tones.slice(10).map(({ pitch }) => pitch)).toEqual([660, 990]);
});

it("plays every voice in the event cue table at its documented values", () => {
  const spec = readFileSync(new URL("../../art/flight-sound.md", import.meta.url), "utf8");
  const [, section] = spec.split("### Event cue voices");
  const table = section!
    .split("### ")[0]!
    .split("\n")
    .filter((line) => line.startsWith("| ") && !/^\| (?:Cue|-)/u.test(line))
    .map((line) => {
      const [cue, voice, start, pitch, gain, ...times] = line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim());
      return [cue, voice, start, pitch, String(Number(gain)), ...times];
    });
  const flight = {
    Blast: { blast: true },
    "Critical shield": { criticalShield: true },
    "Mine pop": { minePop: true },
    "Rock break": { rockBreaks: ["rock"] },
  } satisfies Record<string, FlightAudio>;
  const others = {
    Achievement: "achievement",
    Dock: "dock",
    "Emergency return": "emergencyReturn",
    "Jump arrival": "jumpArrival",
    "Jump departure": "jumpDeparture",
    "Out of ammo": "outOfAmmo",
    Transaction: "transaction",
    "Upgrade pickup": "upgrade",
    "Weapon change": "weaponChange",
  } as const;
  const { rows, sound, unlock } = soundFixture();
  unlock();
  const played = [
    ...Object.entries(flight).map(
      ([cue, audio]) => [cue, () => sound.playFlight([], audio)] as const,
    ),
    ...Object.entries(others).map(([cue, key]) => [cue, () => sound.playCue(key)] as const),
  ].flatMap(([cue, play]) => {
    rows.length = 0;
    play();
    return rows.map((row) => [cue, ...row]);
  });
  expect(played.sort()).toEqual(table.sort());
});
