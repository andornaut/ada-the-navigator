import { readFileSync } from "node:fs";

import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { FakeAudio, type FakeNode } from "../testing/fakeAudio.ts";
import { markdownSection, markdownTable, tableRecords } from "../testing/markdownTable.ts";
import { JUMP_MIN_MS } from "../ui/cinematicWarp.ts";
import { FeedbackSound } from "./index.ts";
import { SWELL_LOOP, WARP_RATE, warpSamples } from "./warpSamples.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const SPEC = markdownSection(
  readFileSync(new URL("../../art/flight-sound.md", import.meta.url), "utf8"),
  "### Warp voice",
);
const table = (...columns: string[]) => tableRecords(markdownTable(SPEC, ...columns));
/** The numbers of a cell, with its times in seconds. */
const numbers = (cell: string) =>
  Array.from(cell.matchAll(/(\d+(?:\.\d+)?)( ms)?/gu), ([, value, ms]) =>
    ms ? Number(value) / 1000 : Number(value),
  );
const [SWELL, WOW, CABLE, BOOM] = table("Phase", "Part").map((row) => ({
  attack: numbers(row["Fade in"]!)[0]!,
  decay: numbers(row["Level over time"]!).at(-1)!,
  duration: numbers(row.Duration!)[0]!,
  gain: Number(row.Gain),
  pitch: numbers(row.Pitch!) as [number, number],
  release: numbers(row["Fade out"]!)[0]!,
}));
const [SWELL_MOVES, JUMP_MOVES] = table("Wow", "Pitch progress").map((row) => ({
  pitch: numbers(row["Pitch progress"]!),
  rate: numbers(row["Wobble rate"]!) as [number, number],
  rateMove: numbers(row["Rate progress"]!),
  start: row["Wobble starts at"] === "Its high point" ? 1 : -1,
  wobble: numbers(row["Pitch wobble"]!)[0]! / 100,
}));
const [WOW_ECHO, CABLE_ECHO] = table("Echo").map((row) => ({
  apart: numbers(row.Apart!)[0]!,
  level: Number(row["Level of the one before"]),
  lowpass: numbers(row["Low-pass"]!)[0]!,
  repeats: Number(row.Repeats),
}));
const JUMP_SECONDS = numbers(
  table("Phase", "Starts").find(({ Phase }) => Phase === "Jump")!.Ends!,
)[0]!;

const TURN = 2 * Math.PI;
const smoothstep = (part: number) => part * part * (3 - 2 * part);
const moved = ([from, to]: readonly [number, number], share: number) => from * (to / from) ** share;
const at = (seconds: number) => Math.round(seconds * WARP_RATE);

/** A wow by the document: every harmonic a sine, through a low-pass whose cutoff the wobble moves. */
function documentedWow(
  length: number,
  { rate, start, wobble }: NonNullable<typeof SWELL_MOVES>,
  pitch: readonly [number, number],
  progress: (time: number) => number,
  rateProgress: (time: number) => number,
  level: (time: number) => number,
): Float64Array {
  const out = new Float64Array(length);
  let [one, two, swung] = [0, 0, (start * TURN) / 4];
  let [in1, in2] = [0, 0];
  for (let index = 0; index < length; index++) {
    const time = index / WARP_RATE;
    const swing = Math.sin(swung);
    let value = 0;
    for (let harmonic = 1; harmonic <= 8; harmonic++) {
      value += (Math.sin(harmonic * one) + Math.sin(harmonic * two)) / harmonic;
    }
    value *= level(time);
    const now = moved(pitch, progress(time)) * (1 + wobble * swing);
    one += (TURN * now) / WARP_RATE;
    two += (TURN * now * 1.007) / WARP_RATE;
    swung += (TURN * moved(rate, rateProgress(time))) / WARP_RATE;
    const angle = (TURN * moved([130, 1050], (swing + 1) / 2)) / WARP_RATE;
    const alpha = Math.sin(angle) / (2 * 1.6);
    const gain = (1 - Math.cos(angle)) / 2;
    out[index] =
      (gain * (value + 2 * in1 + in2) +
        2 * Math.cos(angle) * (out[index - 1] ?? 0) -
        (1 - alpha) * (out[index - 2] ?? 0)) /
      (1 + alpha);
    [in1, in2] = [value, in1];
  }
  return out;
}
const documentedDecay =
  ({ attack, decay, duration, gain, release }: NonNullable<typeof WOW>) =>
  (time: number) => {
    if (time < attack) {
      return (gain * time) / attack;
    }
    const fade = Math.min(1, Math.max(0, duration - time) / release);
    return gain * Math.exp((attack - time) / decay) * fade;
  };
/** Sines at multiples of a falling pitch, each multiple with its share of the gain. */
function documentedSines(
  length: number,
  partials: readonly (readonly [number, number])[],
  pitch: (time: number) => number,
  level: (time: number) => number,
): Float64Array {
  let angle = 0;
  return Float64Array.from({ length }, (_, index) => {
    const time = index / WARP_RATE;
    const value = partials.reduce((sum, [n, share]) => sum + share * Math.sin(n * angle), 0);
    angle += (TURN * pitch(time)) / WARP_RATE;
    return value * level(time);
  });
}
function documentedEcho(input: Float64Array, echo: NonNullable<typeof WOW_ECHO>): Float64Array {
  const kept = Math.exp((-TURN * echo.lowpass) / WARP_RATE);
  const sum = input.slice();
  let last = input;
  for (let repeat = 0; repeat < echo.repeats; repeat++) {
    let passed = 0;
    const before = last;
    last = before.map((_, index) => {
      passed = kept * passed + (1 - kept) * (before[index - at(echo.apart)] ?? 0);
      return passed * echo.level;
    });
    last.forEach((value, index) => void (sum[index]! += value));
  }
  return sum;
}

function rendered(sound: "jump" | "swell"): Float32Array {
  const { render, samples } = warpSamples(sound);
  render(samples.length);
  return samples;
}
/** The difference between two runs of samples, as a share of the second's strength. */
function difference(actual: ArrayLike<number>, expected: ArrayLike<number>): number {
  let [apart, whole] = [0, 0];
  for (let index = 0; index < expected.length; index++) {
    apart += (actual[index]! - expected[index]!) ** 2;
    whole += expected[index]! ** 2;
  }
  return Math.sqrt(apart / whole);
}

it("renders the documented swell and holds it by a loop whose ends meet", () => {
  const samples = rendered("swell");
  const [over, power] = SWELL_MOVES!.pitch;
  const expected = documentedWow(
    at(SWELL_LOOP.end + 0.5),
    SWELL_MOVES!,
    SWELL!.pitch,
    (time) => Math.min(1, time / over!) ** power!,
    (time) => smoothstep(Math.min(1, time / SWELL_MOVES!.rateMove[0]!)),
    // The level is `share + rest x (time / seconds) to power`.
    (time) =>
      SWELL!.gain *
      Math.min(1, time / SWELL!.attack) *
      (0.25 + 0.75 * Math.min(1, time / 1.2) ** 1.2),
  );
  expect(samples).toHaveLength(at(SWELL_LOOP.end));
  expect(difference(samples, expected.subarray(0, samples.length))).toBeLessThan(0.01);
  // Every move has ended where the loop starts, and it goes on as the document's swell does.
  expect(SWELL_LOOP.start).toBeGreaterThan(over!);
  const looped = samples.subarray(at(SWELL_LOOP.start), at(SWELL_LOOP.start) + at(0.5));
  expect(difference(looped, expected.subarray(samples.length))).toBeLessThan(0.03);
});

it("renders every documented part of the jump", () => {
  const length = at(JUMP_SECONDS);
  const [over, power] = JUMP_MOVES!.pitch;
  const [rateOver, ratePower] = JUMP_MOVES!.rateMove;
  const wow = documentedEcho(
    documentedWow(
      length,
      JUMP_MOVES!,
      WOW!.pitch,
      (time) => smoothstep(Math.min(1, time / over!)) ** power!,
      (time) => Math.min(1, time / rateOver!) ** ratePower!,
      documentedDecay(WOW!),
    ),
    WOW_ECHO!,
  );
  const cable = documentedEcho(
    documentedSines(
      length,
      [
        [1, 1],
        [2.01, 0.5],
        [3.03, 0.25],
      ],
      (time) => 82 + 3718 / (1 + time / 0.012) ** 1.15,
      documentedDecay(CABLE!),
    ),
    CABLE_ECHO!,
  );
  const [high, low] = BOOM!.pitch;
  const boom = documentedSines(
    length,
    [
      [1, 1],
      [2, 0.45],
      [3, 0.25],
    ],
    (time) => low + (high - low) * Math.exp(-time / 0.1),
    documentedDecay(BOOM!),
  );
  const samples = rendered("jump");
  expect(samples).toHaveLength(length);
  const expected = wow.map((value, index) => value + cable[index]! + boom[index]!);
  expect(difference(samples, expected)).toBeLessThan(0.01);
});

it("holds the tunnel for as long as the spec's swell needs", () => {
  const [seconds] = /at least (\d\.\d+) s after the swell starts/u.exec(SPEC)!.slice(1);
  expect(JUMP_MIN_MS).toBe(Number(seconds) * 1000);
});

function warping({ open = true } = {}) {
  const contexts: FakeAudio[] = [];
  vi.stubGlobal(
    "AudioContext",
    class extends FakeAudio {
      override state = "suspended";
      constructor() {
        super();
        contexts.push(this);
      }
    },
  );
  const sound = new FeedbackSound();
  const page = new EventTarget();
  sound.keepRunning(page);
  const press = () => {
    page.dispatchEvent(new Event(AUDIO_UNLOCK_EVENTS[0]));
    return contexts[0]!;
  };
  /** Plays a phase at a time, and returns the source it adds, if any. */
  const play = (phase: Parameters<typeof sound.playWarp>[0], time: number) => {
    const context = contexts[0]!;
    const before = context.sources.length;
    context.currentTime = time;
    sound.playWarp(phase);
    const added = context.sources.slice(before);
    expect(added.length).toBeLessThanOrEqual(1);
    return added[0];
  };
  if (open) {
    press();
  }
  return { play, press, sound };
}
const samplesOf = ({ buffer }: FakeNode) =>
  (buffer as { getChannelData: () => Float32Array }).getChannelData();
const levelAt = (node: FakeNode, time: number): number =>
  (node.kind === "gain" ? node.gain.at(time) : 1) *
  (node.outputs[0] ? levelAt(node.outputs[0], time) : 1);

it("renders both sounds in short slices before any audio opens, and never again", () => {
  const { play, press } = warping({ open: false });
  // Every reading of the clock is 1 ms after the last, so a slice of 2 ms ends within a few chunks.
  let now = 0;
  const clock = vi.spyOn(performance, "now").mockImplementation(() => now++);
  let slices = 0;
  while (vi.getTimerCount()) {
    const before = now;
    vi.runOnlyPendingTimers();
    expect(now - before).toBeLessThanOrEqual(4);
    slices++;
  }
  expect(slices).toBeGreaterThan(100);
  clock.mockRestore();

  const sine = vi.spyOn(Math, "sin");
  press();
  expect(samplesOf(play("swell", 1)!)).toEqual(rendered("swell").slice());
  sine.mockClear();
  expect(play("jump", 3)!.startAt).toBe(3);
  expect(play("swell", 6)!.startAt).toBe(6);
  expect(sine).not.toHaveBeenCalled();
  sine.mockRestore();
});

it("renders the rest at once for a warp that comes before its sound is ready", () => {
  const { play } = warping();
  expect(samplesOf(play("swell", 1)!)).toEqual(rendered("swell"));
  expect(samplesOf(play("jump", 3)!)).toEqual(rendered("jump"));
});

it("loops the swell until the jump, which fades it over 40 ms", () => {
  const { play } = warping();
  const swell = play("swell", 1)!;
  expect(swell).toMatchObject({
    loop: true,
    loopEnd: SWELL_LOOP.end,
    loopStart: SWELL_LOOP.start,
    startAt: 1,
    stopAt: Infinity,
  });
  const jump = play("jump", 60)!;
  expect(jump).toMatchObject({ loop: false, startAt: 60, stopAt: Infinity });
  expect(levelAt(swell, 60)).toBe(1);
  expect(levelAt(swell, 60 + SWELL!.release / 2)).toBeCloseTo(0.5);
  expect(levelAt(swell, 60 + SWELL!.release)).toBeCloseTo(0);
  expect(swell.stopAt).toBe(60 + SWELL!.release);
  expect(levelAt(jump, 60)).toBe(1);
  expect(levelAt(jump, 60 + JUMP_SECONDS)).toBe(1);
  swell.onended!();
  expect(swell.outputs).toEqual([]);
});

it("fades a cancelled warp over 100 ms, its last jump's tail included", () => {
  const { play } = warping();
  const alone = play("swell", 0)!;
  expect(play("cancel", 2)).toBeUndefined();
  expect(levelAt(alone, 2.05)).toBeCloseTo(0.5);
  expect(levelAt(alone, 2.1)).toBeCloseTo(0);
  expect(alone.stopAt).toBe(2.1);

  play("swell", 4);
  const jump = play("jump", 6)!;
  const swell = play("swell", 6.5)!;
  play("cancel", 7);
  for (const node of [jump, swell]) {
    expect(levelAt(node, 7.05)).toBeCloseTo(0.5);
    expect(levelAt(node, 7.1)).toBeCloseTo(0);
    expect(node.stopAt).toBe(7.1);
  }
});

it("lets a jump ring under the next swell and fades it as the next jump sounds", () => {
  const { play } = warping();
  play("swell", 0);
  const first = play("jump", 1)!;
  play("swell", 1.5);
  expect([levelAt(first, 2.4), first.stopAt]).toEqual([1, Infinity]);
  const second = play("jump", 2.4)!;
  expect(levelAt(first, 2.45)).toBeCloseTo(0.5);
  expect(levelAt(first, 2.5)).toBeCloseTo(0);
  expect(first.stopAt).toBe(2.5);
  expect(levelAt(second, 2.5)).toBe(1);
});

it("lets the jump play on when the flight's own sounds stop", () => {
  const { play, sound } = warping();
  const jump = play("jump", 1)!;
  sound.playFlight([], { defeats: ["fighter"] });
  sound.stopDefeat();
  sound.stopFlightSounds();
  expect([levelAt(jump, 2), jump.stopAt]).toEqual([1, Infinity]);
});

it("ends a warp's sound when sound cannot play and joins again only from a later phase", () => {
  const { play, press, sound } = warping();
  const context = press();
  const swell = play("swell", 1)!;
  sound.enabled = false;
  expect(swell.stopAt).toBeLessThanOrEqual(1);
  expect(context.nodes.filter(({ outputs }) => outputs[0] === context.destination)).toEqual([]);
  expect(play("jump", 2)).toBeUndefined();
  sound.enabled = true;
  expect(play("jump", 4)).toBeDefined();

  // An interrupted context holds its clock, so a swell may not outlast the jump it misses.
  const held = play("swell", 5)!;
  context.state = "interrupted";
  expect(play("jump", 5)).toBeUndefined();
  expect(held.stopAt).toBeLessThanOrEqual(5);
});
