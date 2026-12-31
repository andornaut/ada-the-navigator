import { readFileSync } from "node:fs";

import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import { afterEach, expect, it, vi } from "vitest";

import type { FeedbackKind } from "../art/index.ts";
import type { FlightAudio } from "../model/flight/index.ts";
import { FakeAudio } from "../testing/fakeAudio.ts";
import { markdownSection, markdownTable, tableRecords } from "../testing/markdownTable.ts";
import { FeedbackSound } from "./index.ts";
import { PHASER_RATE, PHASER_SECONDS, phaserSamples } from "./phaserSamples.ts";
import { STEPPED_NOISES, steppedNoise } from "./steppedNoise.ts";

afterEach(() => vi.unstubAllGlobals());

const SPEC = readFileSync(new URL("../../art/flight-sound.md", import.meta.url), "utf8");
const ADA_HEAVY = { missile: "heavyMissile", owner: "player" } as const;

/** The gains of the Scattershot's tone and click. */
const scattershotGains = () => {
  const cues = tableRecords(markdownTable(markdownSection(SPEC, "## Cue set"), "Cue"));
  const shape = cues.find(({ Cue }) => Cue === "Ada's Scattershot")!["Audible shape"]!;
  return Array.from(shape.matchAll(/gain (0\.\d+)/gu), ([, gain]) => Number(gain));
};

/** Expects a bus to fade out over 20 ms from a time. */
function expectCut({ gain }: ReturnType<typeof soundFixture>["gains"][number], at: number) {
  expect(gain.setValueAtTime).toHaveBeenLastCalledWith(1, at);
  expect(gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, expect.closeTo(at + 0.02));
}

function soundFixture() {
  let now = 0;
  let state = "running";
  const tones: { at: number; pitch: number }[] = [];
  const bursts: { at: number; duration: number; filter: string; pitch: number }[] = [];
  // Each voice as a row of the "Event cue voices" table, without its cue.
  const rows: string[][] = [];
  const node = () => ({
    connect: vi.fn((next: object) => next),
    disconnect: vi.fn(),
  });
  const param = () => ({
    exponentialRampToValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
    value: 0,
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
      createWaveShaper() {
        // The output stage's gain comes right before its shaper, and is no voice.
        gains.pop();
        return { ...node(), curve: null };
      }
      createBuffer() {
        return { getChannelData: () => new Float32Array(2400) };
      }
      createBiquadFilter() {
        return { ...node(), Q: param(), frequency: param(), type: "" };
      }
      createBufferSource() {
        let filter: ReturnType<typeof this.createBiquadFilter>;
        return {
          ...node(),
          connect: (next: typeof filter) => (filter = next),
          start: (at: number, _offset: number, duration: number) => {
            // A rock break's buffer needs no filter.
            if (!("frequency" in filter)) {
              return;
            }
            bursts.push({
              at,
              duration,
              filter: filter.type,
              pitch:
                (filter.frequency.setValueAtTime.mock.calls[0]?.[0] as number | undefined) ??
                filter.frequency.value,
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
            // Only the sweeps in the table glide exponentially.
            if (!frequency.exponentialRampToValueAtTime.mock.calls.length) {
              return;
            }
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
    gains,
    rows,
    setState: (next: string) => {
      state = next;
    },
    sound,
    /** When each thud of this pitch starts. */
    thuds: (from: number) => tones.filter(({ pitch }) => pitch === from).map(({ at }) => at),
    tones,
    unlock: () => gesture.dispatchEvent(new Event(AUDIO_UNLOCK_EVENTS[0])),
  };
}

it("mixes committed releases, collision and one timed wreck group around ordinary damage", () => {
  const { advance, bursts, sound, thuds, tones, unlock } = soundFixture();
  sound.playFlight([], { playerRelease: "scattershot" });
  expect(tones).toEqual([]);
  unlock();

  sound.playFlight(["damage", "hit"], {
    collision: true,
    collisionDamage: true,
    playerRelease: "scattershot",
  });
  expect(tones.map(({ pitch }) => pitch)).toEqual([160, 320, 480, 850]);
  expect(bursts.map(({ pitch }) => pitch)).toEqual([530, 1800]);
  advance(0.01);
  sound.playFlight(["damage"], {
    enemyRelease: "other",
    ordinaryDamage: true,
    playerRelease: "scattershot",
  });
  expect(tones.map(({ pitch }) => pitch)).toEqual([160, 320, 480, 850, 500, 390, 830]);
  advance(0.03);
  sound.playFlight([], { enemyRelease: "other", playerRelease: "scattershot" });
  expect(tones).toHaveLength(7);

  advance(1);
  sound.playFlight(["disabled"], { defeats: ["fighter", "retaliator", "frigate"] });
  advance(1.1);
  sound.playFlight(["disabled"], { defeats: ["fighter"] });
  // The largest wreck sounds, and its window holds the second one back.
  expect(thuds(130).map((at) => Math.round((at - 1) * 1000))).toEqual([0, 125, 265, 410]);
  expect(tones).toHaveLength(19);

  sound.enabled = false;
  advance(2);
  sound.playFlight([], { defeats: ["fighter"], playerRelease: "scattershot" });
  expect(tones).toHaveLength(19);
});

it("admits a new wreck when either an active defeat or the whole flight mix is cancelled", () => {
  const { advance, gains, sound, thuds, unlock } = soundFixture();
  unlock();
  sound.playFlight([], { defeats: ["frigate"] });
  const output = gains[0]!;
  const oldGroup = gains[1]!;
  expect(thuds(130)).toEqual([0, 0.125, 0.265, 0.41]);
  expect(oldGroup.connect).toHaveBeenCalledExactlyOnceWith(output);

  advance(0.05);
  sound.stopDefeat();
  expectCut(oldGroup, 0.05);
  advance(0.075);
  sound.playFlight([], { playerRelease: "scattershot" });
  expect(gains.at(-2)?.gain.linearRampToValueAtTime.mock.calls[0]?.[0]).toBe(scattershotGains()[0]);

  advance(0.1);
  sound.playFlight([], { defeats: ["fighter"] });
  // The noise, the thud and its three harmonics each take a gain after the group's.
  const newGroup = gains.at(-6)!;
  expect(thuds(190)).toEqual([0.1]);
  expect(newGroup.connect).toHaveBeenCalledExactlyOnceWith(output);
  expect(oldGroup.connect).toHaveBeenCalledOnce();

  advance(0.15);
  sound.playFlight([], { defeats: ["retaliator"] });
  expect(thuds(160)).toEqual([]);
  expect(newGroup.gain.linearRampToValueAtTime).not.toHaveBeenCalled();

  advance(0.16);
  sound.stopFlightSounds();
  expectCut(output, 0.16);
  expectCut(newGroup, 0.16);
  advance(0.17);
  sound.playFlight([], { defeats: ["fighter"] });
  expect(thuds(190)).toEqual([0.1, 0.17]);
  expect(oldGroup.connect).toHaveBeenCalledOnce();
});

/** The context after one step's sounds, with its nodes and levels. */
function played(audio: FlightAudio, kinds: FeedbackKind[] = []): FakeAudio {
  const contexts: FakeAudio[] = [];
  vi.stubGlobal(
    "AudioContext",
    class extends FakeAudio {
      constructor() {
        super();
        contexts.push(this);
      }
    },
  );
  const sound = new FeedbackSound();
  const page = new EventTarget();
  sound.keepRunning(page);
  page.dispatchEvent(new Event(AUDIO_UNLOCK_EVENTS[0]));
  sound.playFlight(kinds, audio);
  return contexts[0]!;
}

it("plays the documented zap for lasers and enemies, and the triangle for the Scattershot", () => {
  const rows = tableRecords(markdownTable(markdownSection(SPEC, "## Laser voices"), "Cue"));
  const [player, enemy] = ["Ada's lasers", "Enemy fires"].map((name) => {
    const row = rows.find(({ Cue }) => Cue === name)!;
    const [from, to] = row.Pitch!.split(" to ").map(Number);
    return {
      decay: parseFloat(row["Decay time constant"]!) / 1000,
      fall: parseFloat(row.Fall!) / 1000,
      from,
      gain: Number(row["Peak gain"]),
      to,
    };
  });
  for (const [audio, voice] of [
    [{ playerRelease: "laser" }, player!],
    [{ playerRelease: "multiLaser" }, player!],
    [{ enemyRelease: "other" }, enemy!],
  ] as const) {
    const context = played(audio);
    expect(context.sources).toHaveLength(1);
    const [source] = context.sources;
    const { decay, fall, from, gain, to } = voice;
    expect([source!.type, source!.startAt]).toEqual(["square", 0]);
    expect(source!.frequency.at(0)).toBe(from);
    expect(source!.frequency.at(fall / 2)).toBeCloseTo((from! + to!) / 2);
    expect(source!.frequency.at(fall)).toBe(to);
    const [filter] = source!.outputs;
    expect([filter!.type, filter!.frequency.value]).toEqual(["lowpass", 1800]);
    expect(filter!.Q.value).toBeCloseTo(-3.01, 2);
    const level = (at: number) => context.level(source!, at) / gain;
    expect(level(0)).toBe(0);
    expect(level(0.001)).toBeCloseTo(0.5);
    expect(level(0.002)).toBeCloseTo(1);
    expect(level(0.002 + decay / 2)).toBeCloseTo(0.13 + 0.87 * Math.exp(-0.5));
    const reached = 0.13 + 0.87 * Math.exp((0.002 - fall) / decay);
    expect(level(fall - 1e-9)).toBeCloseTo(reached, 6);
    expect(level(fall + 0.004)).toBeCloseTo(reached / 2, 6);
    expect(level(fall + 0.008)).toBeCloseTo(0, 6);
    expect(source!.stopAt).toBeCloseTo(fall + 0.008);
    for (const [mixed, share] of [
      [played({ ...audio, collision: true }), 0.55],
      [played(audio, ["damage"]), 1],
    ] as const) {
      expect(mixed.level(mixed.sources.at(-1)!, 0.002)).toBeCloseTo(gain * share, 8);
    }
    context.advanceTo(1);
    expect([source, filter].map((node) => node!.outputs)).toEqual([[], []]);
  }
  const context = played({ playerRelease: "scattershot" });
  const { sources } = context;
  // The tone peaks 8 ms after its start and the click 4 ms after.
  expect([context.level(sources[0]!, 0.008), context.level(sources[1]!, 0.004)]).toEqual(
    scattershotGains(),
  );
  expect(sources.map(({ frequency, kind, type }) => [kind, type, frequency.at(0)])).toEqual([
    ["wave", "triangle", 850],
    ["buffer", "sine", 350],
  ]);
});

it("plays one rendered dive for a Phaser, an enemy's slower than Ada's", () => {
  const section = markdownSection(SPEC, "## Phaser voice");
  const sides = tableRecords(markdownTable(section, "Cue"));
  for (const [name, audio] of [
    ["Ada's Phaser", { playerRelease: "phaser" }],
    ["Enemy Phaser", { enemyRelease: "phaser" }],
  ] as const) {
    const speed = Number(sides.find(({ Cue }) => Cue === name)!.Speed);
    const context = played(audio);
    expect(context.sources).toHaveLength(1);
    const [source] = context.sources;
    expect(source!.playbackRate.value).toBe(speed);
    expect(source!.buffer).toMatchObject({
      length: PHASER_SECONDS * PHASER_RATE,
      sampleRate: PHASER_RATE,
    });
    expect(context.level(source!, 0)).toBe(1);
    const lowered = played({ ...audio, collision: true });
    expect(lowered.level(lowered.sources.at(-1)!, 0)).toBe(0.55);
    source!.onended!();
    expect(source!.outputs).toEqual([]);
  }
});

it("renders the Phaser's dive alike in any slices, from silence to silence", () => {
  const whole = phaserSamples();
  whole.render(whole.samples.length);
  const sliced = phaserSamples();
  for (let end = 0; end < sliced.samples.length; end += 7001) {
    sliced.render(end);
  }
  sliced.render(sliced.samples.length);
  expect(sliced.samples).toEqual(whole.samples);
  const peak = (from: number, to: number) =>
    whole.samples
      .subarray(from * PHASER_RATE, to * PHASER_RATE)
      .reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  expect(whole.samples[0]).toBeCloseTo(0, 6);
  expect(peak(0, 0.1)).toBeGreaterThan(0.004);
  expect(peak(0, 1.5)).toBeLessThan(0.02);
  // The room still rings once the dive has ended.
  expect(peak(0.75, 0.9)).toBeGreaterThan(0.00005);
  expect(peak(0.75, 0.9)).toBeLessThan(peak(0, 0.1) / 10);
  expect(peak(1.499, 1.5)).toBeLessThan(0.00001);
});

it("holds every decaying level at its peak, so one processed late is not at full scale", () => {
  const { gains, sound, unlock } = soundFixture();
  unlock();
  sound.playFlight(["damage", "enemyHit"], { playerRelease: "laser" });
  sound.playFlight([], { collision: true, defeats: ["fighter"], enemyRelease: "other" });
  const decaying = gains.filter(({ gain }) => gain.setTargetAtTime.mock.calls.length > 0);
  expect(decaying.length).toBeGreaterThan(5);
  for (const { gain } of decaying) {
    expect(gain.value).toBe(gain.linearRampToValueAtTime.mock.calls[0]![0]);
  }
});

it("plays each defeat's beats as documented and fades its tail under the next defeat", () => {
  const section = markdownSection(SPEC, "## Defeat voice");
  const [timing, pitches] = [
    ["Ship size", "Beat starts (ms)"],
    ["Ship size", "Noise rate"],
  ].map((columns) => tableRecords(markdownTable(section, ...columns)));
  const list = (cell: string) => cell.split(", ").map(Number);
  for (const [archetype, size] of [
    ["fighter", "Small"],
    ["retaliator", "Medium"],
    ["frigate", "Large"],
    ["hostileStation", "Large"],
  ] as const) {
    const row = timing!.find((entry) => entry["Ship size"] === size)!;
    const starts = list(row["Beat starts (ms)"]!);
    const levels = list(row["Beat levels"]!);
    const pitch = pitches!.find((entry) => entry["Ship size"] === size)!;
    const from = parseFloat(pitch["Thud pitch"]!);
    const gain = Number(pitch["Gain of each part"]);
    const context = played({ defeats: [archetype] });
    const noises = context.sources.filter(({ kind }) => kind === "buffer");
    const thuds = context.sources.filter(({ kind }) => kind === "wave");
    expect(noises.map(({ startAt }) => Math.round(startAt * 1000))).toEqual(starts);
    expect(thuds).toHaveLength(starts.length * 3);
    starts.forEach((start, beat) => {
      const at = start / 1000;
      const last = beat === starts.length - 1;
      const duration = last ? parseFloat(row["Final beat duration"]!) / 1000 : 0.3;
      expect(noises[beat]!.buffer).toMatchObject({ length: context.sampleRate * duration });
      expect(context.level(noises[beat]!, at)).toBeCloseTo(gain * levels[beat]!, 8);
      [1, 0.35, 0.2].forEach((share, index) => {
        const partial = thuds[beat * 3 + index]!;
        const peak = gain * levels[beat]! * share;
        expect(partial.stopAt).toBeCloseTo(at + Math.min(duration, 0.4));
        expect(partial.frequency.at(at)).toBe(from * (index + 1));
        expect(partial.frequency.at(at + 0.06)).toBeCloseTo(
          (45 + (from - 45) * Math.exp(-1)) * (index + 1),
        );
        expect(context.level(partial, at + 0.001)).toBeCloseTo(peak, 8);
        expect(context.level(partial, at + 0.101)).toBeCloseTo(peak * Math.exp(-1), 8);
      });
    });
  }

  const { advance, gains, sound, unlock } = soundFixture();
  unlock();
  sound.playFlight([], { defeats: ["fighter"] });
  const [, first] = gains;
  advance(0.104);
  sound.playFlight([], { defeats: ["fighter"] });
  expect(first!.gain.linearRampToValueAtTime).not.toHaveBeenCalled();
  advance(0.105);
  sound.playFlight([], { defeats: ["fighter"] });
  expect(first!.gain.setValueAtTime).toHaveBeenLastCalledWith(1, 0.105);
  expect(first!.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, expect.closeTo(0.205));
  expect(first!.disconnect).not.toHaveBeenCalled();
});

const renderSteppedNoise = (...voice: Parameters<typeof steppedNoise>) =>
  steppedNoise(...voice)(voice[0].length);

/** Expects a random run of -1 and 1 that turns only on a tick, at the documented volume. */
function expectSteps(
  entered: readonly number[],
  ticks: (at: number) => number,
  volume: (at: number) => number,
): void {
  const shares = entered.map((value, index) => value / volume(index / 48000));
  expect(Math.max(...shares.map((share) => Math.abs(Math.abs(share) - 1)))).toBeLessThan(0.01);
  const tick = (index: number) => Math.floor(ticks(index / 48000));
  const turns = shares.flatMap((share, index) =>
    index && Math.sign(share) !== Math.sign(shares[index - 1]!) ? [index] : [],
  );
  expect(turns.filter((index) => tick(index) === tick(index - 1))).toEqual([]);
  // Half the ticks turn, on average.
  const share = turns.length / tick(entered.length);
  expect(share).toBeGreaterThan(0.35);
  expect(share).toBeLessThan(0.65);
}

it("renders each defeat noise at a rate and level that fall as documented", () => {
  const sampleRate = 48000;
  for (const [voice, duration, from, to] of [
    ["smallBlast", 0.54, 9000, 700],
    ["mediumBeat", 0.3, 7000, 450],
    ["mediumBlast", 0.82, 7000, 450],
    ["largeBeat", 0.3, 5500, 300],
    ["largeBlast", 1.12, 5500, 300],
  ] as const) {
    const samples = new Float32Array(sampleRate * duration);
    // Undoing the high-pass sums every error before it, so leave out the fade in.
    renderSteppedNoise(samples, sampleRate, { ...STEPPED_NOISES[voice], fadeIn: 0 });
    // Undo the high-pass, then the low-pass, to read the noise that entered them.
    const [low, high] = [1800, 120].map(
      (frequency) => 1 - Math.exp((-2 * Math.PI * frequency) / sampleRate),
    );
    let removed = 0;
    let last = 0;
    const entered = Array.from(samples, (value) => {
      const passed = (value + (1 - high!) * removed) / (1 - high!);
      removed += high! * (passed - removed);
      const before = (passed - last) / low! + last;
      last = passed;
      return before;
    });
    const fall = duration / 4;
    expectSteps(
      entered.slice(0, -sampleRate / 100),
      (at) => to * at + (from - to) * fall * (1 - Math.exp(-at / fall)),
      (at) => Math.exp((-3.2 * at) / duration),
    );
  }
});

it("plays the documented crunch and thud for a collision", () => {
  const [crunch, thud] = tableRecords(
    markdownTable(markdownSection(SPEC, "## Collision voice"), "Part"),
  ).map((row) => ({
    decay: parseFloat(row["Decay time constant"]!) / 1000,
    duration: parseFloat(row.Duration!) / 1000,
    gain: Number(row["Peak gain"]),
  }));
  const context = played({ collision: true });
  const [noise, ...partials] = context.sources;
  const [filter] = noise!.outputs;
  expect([filter!.type, filter!.frequency.value, filter!.Q.value]).toEqual(["bandpass", 530, 1]);
  expect(partials.map(({ type }) => type)).toEqual(["sine", "sine", "sine"]);
  for (const [source, { decay, duration, gain }, share] of [
    [noise!, crunch!, 1],
    [partials[0]!, thud!, 1],
    [partials[1]!, thud!, 0.35],
    [partials[2]!, thud!, 0.2],
  ] as const) {
    const level = (at: number) => context.level(source, at) / (gain * share);
    expect([level(0), level(0.001)]).toEqual([0, expect.closeTo(1) as number]);
    expect(level(0.001 + decay)).toBeCloseTo(Math.exp(-1));
    expect(level(duration - 0.005)).toBeCloseTo(level(duration - 0.01) / 2);
    expect(level(duration)).toBeCloseTo(0, 6);
  }
  partials.forEach(({ frequency, stopAt }, index) => {
    const pitch = (at: number) => frequency.at(at) / (index + 1);
    expect([pitch(0), pitch(0.12)]).toEqual([
      160,
      expect.closeTo(48 + 112 * Math.exp(-1)) as number,
    ]);
    expect(stopAt).toBe(thud!.duration);
  });
  context.advanceTo(1);
  noise!.onended!();
  // The flight bus, the output stage and its limiter.
  expect(context.live).toHaveLength(3);
});

it("plays the documented falling zap for a contact with an enemy's hull", () => {
  const parts = tableRecords(
    markdownTable(markdownSection(SPEC, "## Ship contact voice"), "Part"),
  ).map((row) => {
    const [from, to] = row.Pitch!.split(" to ").map(parseFloat);
    return {
      decay: parseFloat(row["Decay time constant"]!) / 1000,
      duration: parseFloat(row.Duration!) / 1000,
      from: from!,
      gain: Number(row["Peak gain"]),
      to: to!,
    };
  });
  const context = played({ shipContact: true });
  const [noise, tone, ...rest] = context.sources;
  expect(rest).toEqual([]);
  const [filter] = noise!.outputs;
  expect([filter!.type, filter!.Q.value]).toEqual(["bandpass", 6]);
  for (const [source, frequency, part] of [
    [noise!, filter!.frequency, parts[0]!],
    [tone!, tone!.frequency, parts[1]!],
  ] as const) {
    const { decay, duration, from, gain, to } = part;
    const level = (at: number) => context.level(source, at) / gain;
    expect([level(0), level(0.004)]).toEqual([0, expect.closeTo(1) as number]);
    expect(level(0.004 + decay)).toBeCloseTo(Math.exp(-1));
    expect(level(duration)).toBeCloseTo(0, 6);
    expect(frequency.at(0)).toBe(from);
    expect(frequency.at(0.04)).toBeCloseTo(to + (from - to) * Math.exp(-1));
  }
});

it("renders each rock size at its documented noise rate, length and level", () => {
  const rows = tableRecords(markdownTable(markdownSection(SPEC, "### Rock break voice"), "Size"));
  const sampleRate = 48000;
  for (const [size, name, voice] of [
    ["huge", "Huge and large", "bigRock"],
    ["large", "Huge and large", "bigRock"],
    ["medium", "Medium", "mediumRock"],
    ["small", "Small", "smallRock"],
  ] as const) {
    const row = rows.find(({ Size }) => Size === name)!;
    const context = played({ rockBreaks: [{ id: "rock", size }] });
    const [source] = context.sources;
    expect(context.level(source!, 0)).toBe(Number(row.Gain));
    const duration = parseFloat(row.Duration!) / 1000;
    expect(source!.buffer).toMatchObject({ length: context.sampleRate * duration });

    const rate = parseFloat(row["Noise rate"]!);
    const samples = new Float32Array(sampleRate * duration);
    renderSteppedNoise(samples, sampleRate, STEPPED_NOISES[voice]);
    // Undo the one-pole filter to read the noise that entered it, clear of both fades.
    const smoothing = 1 - Math.exp((-2 * Math.PI * 110) / sampleRate);
    const entered = (index: number) =>
      (samples[index]! - samples[index - 1]!) / smoothing + samples[index - 1]!;
    const hold = sampleRate / rate;
    // The first sample of a tick, which may begin between two samples.
    const begin = (tick: number) => Math.ceil(tick * hold);
    const skipped = Math.ceil(rate * 0.002);
    const held = Array.from({ length: Math.floor(rate * (duration - 0.02)) }, (_, index) => {
      const start = begin(skipped + index);
      return {
        at: start / sampleRate,
        first: entered(start + 1),
        last: entered(begin(skipped + index + 1) - 1),
      };
    });
    // Each value holds for a whole tick unless the volume steps inside it.
    expect(held.filter(({ first, last }) => Math.abs(first - last) > 0.01).length).toBeLessThan(15);
    for (let step = 0; step < 14; step++) {
      const inStep = held.filter(({ at }) => Math.floor((at / duration) * 15) === step);
      const peak = Math.max(...inStep.map(({ first }) => Math.abs(first)));
      const volume = 1 - step / 15;
      expect(peak).toBeLessThan(volume * 1.01);
      expect(peak).toBeGreaterThan(volume * 0.99);
    }
    expect(samples[0]).toBeCloseTo(0);
    expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.001);
  }
});

it("plays the documented whoosh for a missile launch, Ada's and an enemy's alike", () => {
  const rows = tableRecords(markdownTable(markdownSection(SPEC, "## Missile voice"), "Missile"));
  const sampleRate = 48000;
  const seconds = (cell: string) => parseFloat(cell) / 1000;
  for (const [weapon, name] of [
    ["heavyMissile", "Heavy"],
    ["rapidMissile", "Rapid"],
  ] as const) {
    const row = rows.find(({ Missile }) => Missile === name)!;
    const duration = seconds(row.Duration!);
    const gain = Number(row.Gain);
    for (const audio of [{ playerRelease: weapon }, { enemyRelease: weapon }]) {
      const context = played(audio);
      expect(context.sources).toHaveLength(1);
      expect(context.level(context.sources[0]!, 0)).toBe(gain);
      expect(context.sources[0]!.buffer).toMatchObject({ length: context.sampleRate * duration });
      const lowered = played({ ...audio, collision: true });
      expect(lowered.level(lowered.sources.at(-1)!, 0)).toBeCloseTo(gain * 0.55, 8);
    }

    const samples = new Float32Array(sampleRate * duration);
    renderSteppedNoise(samples, sampleRate, STEPPED_NOISES[weapon]);
    // Undo the one-pole filter, then the sweeping band-pass, to read the noise that entered them,
    // clear of the last fade.
    const [from, to] = row.Sweep!.split(" to ").map(parseFloat) as [number, number];
    const glide = seconds(row["Sweep time constant"]!);
    const smoothing = 1 - Math.exp((-2 * Math.PI * to * 2) / sampleRate);
    let band = 0;
    let low = 0;
    const entered = Array.from(samples, (value, index) => {
      const last = index ? samples[index - 1]! : 0;
      const passed = (value - last) / smoothing + last;
      const centre = to + (from - to) * Math.exp(-index / sampleRate / glide);
      const step = 2 * Math.sin((Math.PI * centre) / sampleRate);
      low += step * band;
      const input = (passed - band) / step + low + band / Number(row.Q);
      band = passed;
      return input;
    });
    const swell = seconds(row.Swell!);
    const decay = seconds(row["Decay time constant"]!);
    const volume = (at: number) =>
      at < swell ? Math.sin((Math.PI / 2) * (at / swell)) ** 2 : Math.exp((swell - at) / decay);
    const shares = Array.from({ length: (duration - 0.01) * 12000 }, (_, tick) => {
      // Each value holds for four samples.
      const [first, last] = [4 * tick + 1, 4 * tick + 3].map(
        (index) => entered[index]! / volume(index / sampleRate),
      );
      expect(Math.abs(first! - last!)).toBeLessThan(0.05);
      return Math.abs(first!);
    });
    for (let start = 0; start + 300 <= shares.length; start += 300) {
      const peak = Math.max(...shares.slice(start, start + 300));
      expect(peak).toBeGreaterThan(0.95);
      expect(peak).toBeLessThan(1.05);
    }
    expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.001);
  }
});

it("renders every noise in short slices between frames once audio runs, and none again", () => {
  vi.useFakeTimers();
  try {
    let clock = 0;
    vi.spyOn(performance, "now").mockImplementation(() => (clock += 0.5));
    const buffers: { samples: Float32Array }[] = [];
    const contexts: FakeAudio[] = [];
    vi.stubGlobal(
      "AudioContext",
      class extends FakeAudio {
        override state = "suspended";
        constructor() {
          super();
          contexts.push(this);
          const create = this.createBuffer;
          this.createBuffer = (...shape) => {
            const buffer = create(...shape);
            buffers.push({ samples: buffer.getChannelData() });
            return buffer;
          };
        }
      },
    );
    const sound = new FeedbackSound();
    const page = new EventTarget();
    sound.enabled = false;
    sound.keepRunning(page);
    page.dispatchEvent(new Event(AUDIO_UNLOCK_EVENTS[0]));
    vi.runAllTimers();
    // Music alone opens audio but needs no cue's noise.
    expect(contexts[0]!.state).toBe("running");
    expect(buffers).toEqual([]);

    sound.enabled = true;
    expect(buffers).toEqual([]);
    const rendered = () =>
      buffers.reduce((sum, { samples }) => sum + samples.findLastIndex(Boolean) + 1, 0);
    let slices = 0;
    let last = 0;
    while (vi.getTimerCount() > 0) {
      vi.runOnlyPendingTimers();
      slices++;
      const total = rendered();
      expect(total - last).toBeLessThanOrEqual(4 * 512);
      last = total;
    }
    expect(slices).toBeGreaterThan(10);
    expect(buffers).toHaveLength(Object.keys(STEPPED_NOISES).length + 1);

    const heavy = STEPPED_NOISES.heavyMissile;
    const whole = new Float32Array(contexts[0]!.sampleRate * heavy.duration);
    renderSteppedNoise(whole, contexts[0]!.sampleRate, heavy);
    expect(buffers.some(({ samples }) => samples.every((value, at) => value === whole[at]))).toBe(
      true,
    );
    sound.playFlight(["hit"], { explosion: ADA_HEAVY, playerRelease: "heavyMissile" });
    expect(buffers).toHaveLength(Object.keys(STEPPED_NOISES).length + 1);

    sound.dispose();
  } finally {
    vi.useRealTimers();
    vi.restoreAllMocks();
  }
});

it("limits player releases to one in 65 ms and enemy releases to one in 120 ms", () => {
  const { advance, sound, tones, unlock } = soundFixture();
  const pitches = () => tones.splice(0).map(({ pitch }) => pitch);
  const both = { enemyRelease: "other", playerRelease: "laser" } as const;
  unlock();
  sound.playFlight([], both);
  expect(pitches()).toEqual([820, 830]);
  advance(0.064);
  sound.playFlight([], both);
  expect(pitches()).toEqual([]);
  advance(0.119);
  sound.playFlight([], both);
  expect(pitches()).toEqual([820]);
  advance(0.12);
  sound.playFlight([], both);
  expect(pitches()).toEqual([830]);
});

it("plays each hit's documented voices beside the tone lane, the gravest target hit alone", () => {
  const section = markdownSection(SPEC, "## Hit voices");
  const rows = tableRecords(markdownTable(section, "Cue"));
  const zaps = tableRecords(markdownTable(section, "Zap"));
  const seconds = (cell: string) => parseFloat(cell) / 1000;
  const isNoise = ({ Part }: Record<string, string>) => Part!.endsWith("noise");
  for (const [kinds, names] of [
    [["hit"], ["Rock hit"]],
    [["hit", "enemyHit"], ["Enemy hit"]],
    [["hit", "enemyHit", "disabled"], ["Weapon destroyed"]],
    [
      ["damage", "enemyHit"],
      ["Enemy hit", "Ada hit"],
    ],
  ] as const) {
    const context = played({}, [...kinds, "pickup"]);
    const sources = [...context.sources];
    expect(sources.pop()!.frequency.at(0)).toBe(520);
    // Each voice plays its noise before its tones.
    const parts = names.flatMap((name) =>
      rows
        .filter(({ Cue }) => Cue === name)
        .sort((a, b) => Number(isNoise(b)) - Number(isNoise(a))),
    );
    for (const part of parts) {
      const start = seconds(part.Start!);
      const duration = seconds(part.Duration!);
      const gain = Number(part.Gain);
      if (isNoise(part)) {
        const source = sources.shift()!;
        expect([source.kind, source.startAt]).toEqual(["buffer", start]);
        expect(source.buffer).toMatchObject({ length: context.sampleRate * duration });
        expect(context.level(source, start)).toBe(gain);
        continue;
      }
      const [from, to] = part["Pitch or noise rate"]!.split(" to ").map(parseFloat);
      const fall = seconds(part["Fall time constant"]!);
      const decay = seconds(part["Decay time constant"]!);
      const attack = 0.004;
      const harmonics = { 1: 1, 3: 0.18, 5: 0.06 };
      for (const [multiple, share] of Object.entries(harmonics).map(([key, value]) => [
        Number(key),
        value,
      ])) {
        const source = sources.shift()!;
        const level = (at: number) => context.level(source, start + at) / (gain * share!);
        expect([source.type, source.startAt, source.stopAt]).toEqual([
          "sine",
          start,
          expect.closeTo(start + duration),
        ]);
        expect(source.frequency.at(start)).toBeCloseTo(from! * multiple!);
        expect(source.frequency.at(start + fall)).toBeCloseTo(
          (to! + (from! - to!) * Math.exp(-1)) * multiple!,
        );
        // The decay runs from the part's start.
        const peak = Math.exp(-attack / decay);
        expect(level(attack / 2)).toBeCloseTo(peak / 2);
        expect(level(attack)).toBeCloseTo(peak);
        expect(level(attack + decay)).toBeCloseTo(peak * Math.exp(-1));
        expect(level(duration)).toBeCloseTo(0, 6);
      }
    }
    for (const zap of names.flatMap((name) => zaps.filter(({ Zap }) => Zap === name))) {
      const [noise, tone] = sources.splice(0, 2);
      const [filter] = noise!.outputs;
      expect([filter!.type, filter!.Q.value, tone!.type]).toEqual(["bandpass", 5, "sine"]);
      const [from, to] = zap.Pitch!.split(" to ").map(parseFloat);
      const start = seconds(zap.Start!);
      const fall = seconds(zap["Fall time constant"]!);
      const decay = seconds(zap["Decay time constant"]!);
      const duration = seconds(zap.Duration!);
      for (const [source, frequency, multiple, gain] of [
        [noise!, filter!.frequency, 2, Number(zap["Noise gain"])],
        [tone!, tone!.frequency, 1, Number(zap["Tone gain"])],
      ] as const) {
        const level = (at: number) => context.level(source, start + at) / gain;
        expect(source.startAt).toBe(start);
        expect(level(0.0025)).toBeCloseTo(0.5);
        expect(level(0.005)).toBeCloseTo(1);
        expect(level(0.005 + decay)).toBeCloseTo(Math.exp(-1));
        expect(level(duration)).toBeCloseTo(0, 6);
        expect(frequency.at(start)).toBeCloseTo(from! * multiple);
        expect(frequency.at(start + fall)).toBeCloseTo(
          (to! + (from! - to!) * Math.exp(-1)) * multiple,
        );
      }
    }
    expect(sources).toEqual([]);
  }
});

it("renders each hit noise at its documented rate and decay", () => {
  const rows = tableRecords(markdownTable(markdownSection(SPEC, "## Hit voices"), "Cue"));
  const sampleRate = 48000;
  for (const [name, voice, lowpass, fadeIn] of [
    ["Rock hit", "rockHit", [380, 380], 0.01],
    ["Weapon destroyed", "weaponDestroyed", [900], 0.004],
  ] as const) {
    const row = rows.find(({ Cue, Part }) => Cue === name && Part!.endsWith("noise"))!;
    const duration = parseFloat(row.Duration!) / 1000;
    const decay = parseFloat(row["Decay time constant"]!) / 1000;
    const samples = new Float32Array(sampleRate * duration);
    renderSteppedNoise(samples, sampleRate, { ...STEPPED_NOISES[voice], fadeIn: 0 });
    const faded = new Float32Array(samples.length);
    renderSteppedNoise(faded, sampleRate, STEPPED_NOISES[voice]);
    const early = Math.round((sampleRate * fadeIn) / 4);
    expect(faded[early]! / samples[early]!).toBeCloseTo(early / (sampleRate * fadeIn), 4);
    let entered = Array.from(samples);
    for (const frequency of lowpass) {
      const smoothing = 1 - Math.exp((-2 * Math.PI * frequency) / sampleRate);
      entered = entered.map((value, index) => {
        const last = index ? entered[index - 1]! : 0;
        return (value - last) / smoothing + last;
      });
    }
    const rate = parseFloat(row["Pitch or noise rate"]!);
    expectSteps(
      entered.slice(0, -sampleRate / 100),
      (at) => at * rate,
      (at) => Math.exp(-at / decay),
    );
  }
});

it("limits target hits to one in 120 ms and Ada's own to one in 200 ms", () => {
  const { advance, sound, tones, unlock } = soundFixture();
  const pitches = () => tones.splice(0).map(({ pitch }) => pitch);
  const [blip, ada] = [[700], [500, 390]];
  unlock();
  sound.play(["enemyHit", "damage"]);
  expect(pitches()).toEqual([...blip!, ...ada!]);
  advance(0.119);
  sound.play(["enemyHit", "damage"]);
  expect(pitches()).toEqual([]);
  advance(0.12);
  sound.play(["enemyHit", "damage"]);
  expect(pitches()).toEqual(blip);
  advance(0.2);
  sound.play(["enemyHit", "damage"]);
  expect(pitches()).toEqual(ada);
});

it("lowers hits with the shots while a wreck breaks up", () => {
  const { advance, gains, sound, unlock } = soundFixture();
  unlock();
  // A zap's noise, then its tone and that tone's one harmonic, each take a gain.
  const peaks = () => {
    sound.playFlight(["enemyHit"], {});
    return gains.slice(-3, -1).map(peakOf);
  };
  const full = peaks();
  sound.playFlight([], { defeats: ["frigate"] });
  advance(0.2);
  expect(peaks()).toEqual(full.map((peak) => expect.closeTo(peak! * 0.55, 8) as number));
  advance(0.7);
  expect(peaks()).toEqual(full);
});

it("drops the hits that a bump or a wreck already sounds", () => {
  const pitches = (audio: FlightAudio, kinds: FeedbackKind[]) =>
    played(audio, kinds)
      .sources.filter(({ kind }) => kind === "wave")
      .map(({ frequency, startAt }) => frequency.at(startAt));
  const thud = [160, 320, 480];
  const ada = [500, 390];
  const bump = { collision: true, collisionDamage: true } as const;
  expect(pitches(bump, ["damage", "hit", "enemyHit"])).toEqual(thud);
  expect(pitches({ ...bump, ordinaryDamage: true }, ["damage"])).toEqual([...ada, ...thud]);
  const contact = { collisionDamage: true, shipContact: true } as const;
  const zap = [1075];
  const tap = [700];
  expect(pitches(contact, ["damage", "enemyHit"])).toEqual(zap);
  expect(pitches({ ...contact, ordinaryDamage: true }, ["damage"])).toEqual([...ada, ...zap]);
  expect(pitches({ ...contact, collision: true }, ["damage", "enemyHit"])).toEqual(thud);
  expect(pitches({}, ["enemyHit"])).toEqual(tap);
  expect(pitches({ defeats: ["fighter"] }, ["disabled"])).toEqual([190, 380, 570]);
  expect(pitches({ defeats: ["fighter"] }, ["enemyHit"])).toEqual([700, 190, 380, 570]);
});

/** The gains of a cue's voices, in the order of the "Event cue voices" table. */
const eventGains = (cue: string) =>
  tableRecords(markdownTable(markdownSection(SPEC, "### Event cue voices"), "Cue", "Voice"))
    .filter(({ Cue }) => Cue === cue)
    .map(({ Gain }) => Number(Gain));

const peakOf = (gain: { gain: { linearRampToValueAtTime: { mock: { calls: unknown[][] } } } }) =>
  gain.gain.linearRampToValueAtTime.mock.calls[0]?.[0] as number | undefined;

it("limits each rock break, explosion and mine pop to 120 ms and keeps breaks and pops at full level", () => {
  const { advance, bursts, gains, sound, unlock } = soundFixture();
  unlock();
  const rocks = tableRecords(markdownTable(markdownSection(SPEC, "### Rock break voice"), "Size"));
  const rockGain = (name: string) => Number(rocks.find(({ Size }) => Size === name)!.Gain);
  const small = { id: "one", size: "small" } as const;
  const rockPeaks = () =>
    gains
      .filter(({ gain }) => !gain.linearRampToValueAtTime.mock.calls.length)
      .flatMap(({ gain }) => gain.setValueAtTime.mock.calls.map(([peak]) => peak as number));
  sound.playFlight([], { rockBreaks: [small, { id: "two", size: "medium" }, small] });
  expect(rockPeaks()).toEqual([rockGain("Medium")]);

  advance(0.119);
  sound.playFlight([], { explosion: ADA_HEAVY, minePop: true, rockBreaks: [small] });
  expect(bursts.map(({ pitch }) => pitch)).toEqual([650]);
  expect(rockPeaks()).toHaveLength(2);
  advance(0.12);
  sound.playFlight([], { collision: true, rockBreaks: [small] });
  expect(rockPeaks().at(-1)).toBe(rockGain("Small"));
  expect(rockPeaks()).toHaveLength(3);
  sound.playFlight([], { explosion: ADA_HEAVY });
  expect(rockPeaks()).toHaveLength(3);
  advance(0.25);
  sound.playFlight(["damage"], { minePop: true, ordinaryDamage: true });
  expect(gains.slice(-2).map(peakOf)).toEqual(eventGains("Mine pop"));
});

it("plays each missile's documented explosion, an enemy's louder and both lower in combat", () => {
  const section = markdownSection(SPEC, "## Missile explosion voice");
  const rows = tableRecords(markdownTable(section, "Missile"));
  const share = Number(/every gain times ([\d.]+)\./u.exec(section)![1]);
  const seconds = (cell: string) => parseFloat(cell) / 1000;
  const sampleRate = 48000;
  for (const [missile, name, voice] of [
    ["heavyMissile", "Heavy", "heavyExplosion"],
    ["rapidMissile", "Rapid", "rapidExplosion"],
  ] as const) {
    const [noise, tone] = ["Noise", "Low tone"].map((part) => {
      const row = rows.find(({ Missile, Part }) => Missile === name && Part === part)!;
      return {
        decay: seconds(row["Decay time constant"]!),
        duration: seconds(row.Duration!),
        gain: Number(row.Gain),
        pitch: row.Pitch!.split(" to ").map(parseFloat),
      };
    });
    for (const [owner, bump, level] of [
      ["player", {}, 1],
      ["enemy", {}, share],
      ["player", { collision: true }, 0.55],
      ["enemy", { collision: true }, share * 0.55],
    ] as const) {
      const context = played({ ...bump, explosion: { missile, owner } });
      const [burst, ...partials] = context.sources.slice(-3);
      expect(burst!.buffer).toMatchObject({ length: context.sampleRate * noise!.duration });
      expect(context.level(burst!, 0)).toBeCloseTo(noise!.gain * level, 8);
      const { decay, duration, gain, pitch } = tone!;
      partials.forEach((partial, index) => {
        const reached = (at: number) =>
          context.level(partial, at) / (gain * level * [1, 0.25][index]!);
        expect(partial.stopAt).toBeCloseTo(duration);
        expect(partial.frequency.at(0)).toBe(pitch[0]! * (index + 1));
        expect(partial.frequency.at(0.03)).toBeCloseTo(
          (pitch[1]! + (pitch[0]! - pitch[1]!) * Math.exp(-1)) * (index + 1),
        );
        // The decay runs from the start, under the 12 ms fade in.
        expect(reached(0.006)).toBeCloseTo(Math.exp(-0.012 / decay) / 2);
        expect(reached(0.012 + decay)).toBeCloseTo(Math.exp(-0.012 / decay - 1));
        expect(reached(duration)).toBeCloseTo(0, 6);
      });
    }
    const samples = new Float32Array(sampleRate * noise!.duration);
    renderSteppedNoise(samples, sampleRate, { ...STEPPED_NOISES[voice], fadeIn: 0 });
    let entered = Array.from(samples);
    for (const frequency of [300, 300]) {
      const smoothing = 1 - Math.exp((-2 * Math.PI * frequency) / sampleRate);
      entered = entered.map((value, index) => {
        const last = index ? entered[index - 1]! : 0;
        return (value - last) / smoothing + last;
      });
    }
    expectSteps(
      entered.slice(0, -sampleRate / 100),
      (at) => at * 3000,
      (at) => Math.exp(-at / noise!.decay),
    );
    expect(STEPPED_NOISES[voice].fadeIn).toBe(0.012);
  }
});

it("plays each tone and Scan at the documented pitch and gain", () => {
  const rows = tableRecords(
    markdownTable(markdownSection(SPEC, "## Loudness levels"), "Tone or action"),
  );
  const cues = {
    Deposit: [(sound) => sound.play(["deposit"])],
    "Pickup and credit": [(sound) => sound.play(["pickup"]), (sound) => sound.play(["credit"])],
    Scan: [(sound) => sound.playAction("scan")],
    Teleport: [(sound) => sound.play(["teleport"])],
  } satisfies Record<string, ((sound: FeedbackSound) => void)[]>;
  expect(rows.map((row) => row["Tone or action"]).sort()).toEqual(Object.keys(cues));
  for (const row of rows) {
    for (const play of cues[row["Tone or action"] as keyof typeof cues]) {
      const { rows: voices, sound, unlock } = soundFixture();
      unlock();
      play(sound);
      expect(voices).toEqual([
        ["Sweep, sine", "0", row.Pitch, String(Number(row.Gain)), "90", "120"],
      ]);
    }
  }
});

it("sounds critical shield beside damage and cancels it, not later cues, on emergency return", () => {
  const { advance, gains, setState, sound, tones, unlock } = soundFixture();
  unlock();
  sound.playFlight(["damage"], { criticalShield: true, ordinaryDamage: true });
  expect(tones.map(({ pitch }) => pitch)).toEqual([500, 390, 392, 392, 392]);
  // The hit's bus comes first, then three gains for each of its two zaps.
  const flightOutput = gains[7]!;
  advance(0.1);
  sound.playCue("emergencyReturn");
  expectCut(flightOutput, 0.1);
  expect(tones.slice(5)).toEqual([
    { at: 0.25, pitch: 587 },
    { at: expect.closeTo(0.43) as number, pitch: 440 },
    { at: 0.61, pitch: 294 },
  ]);
  const cueOutput = gains[0]!;
  expect(cueOutput.gain.linearRampToValueAtTime).not.toHaveBeenCalled();

  sound.enabled = false;
  expectCut(cueOutput, 0.1);
  sound.playCue("achievement");
  sound.enabled = true;
  setState("suspended");
  sound.playCue("achievement");
  sound.playFlight([], { criticalShield: true, explosion: ADA_HEAVY });
  expect(tones).toHaveLength(8);
});

it("plays step cues beside the tone lane and gives a transaction the lane", () => {
  const { advance, bursts, sound, tones, unlock } = soundFixture();
  sound.playCue("achievement");
  expect(tones).toEqual([]);
  unlock();
  sound.play(["upgrade", "teleport", "outOfAmmo"]);
  expect(tones.map(({ pitch }) => pitch)).toEqual([520, 780, 294, 160]);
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
  const [, section] = SPEC.split("### Event cue voices");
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
    "Critical shield": { criticalShield: true },
    "Mine pop": { minePop: true },
  } satisfies Record<string, FlightAudio>;
  const others = {
    Achievement: "achievement",
    Dock: "dock",
    "Emergency return": "emergencyReturn",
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

it("squeaks the ball in the documented press and release, beside other cues", () => {
  const parts = tableRecords(markdownTable(markdownSection(SPEC, "### Squeak voice"), "Part"));
  const { sound, tones, unlock } = soundFixture();
  sound.playSqueak();
  expect(tones).toEqual([]);
  unlock();
  sound.playSqueak();
  sound.play(["pickup"]);
  const both = tones.splice(0);
  sound.play(["squeak"]);
  const squeak = parts.flatMap(({ Pitch, Start }) =>
    [1, 2, 3, 4].map((multiple) => ({
      at: Number.parseInt(Start!, 10) / 1000,
      pitch: Number.parseInt(Pitch!, 10) * multiple,
    })),
  );
  expect(squeak).toHaveLength(8);
  expect(both).toEqual([...squeak, { at: 0, pitch: 520 }]);
  expect(tones).toEqual(squeak);
});
