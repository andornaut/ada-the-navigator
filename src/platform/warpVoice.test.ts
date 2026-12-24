import { readFileSync } from "node:fs";

import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import { afterEach, expect, it, vi } from "vitest";

import { FakeAudio, type FakeNode, type FakeParam } from "../testing/fakeAudio.ts";
import { markdownSection, markdownTable, tableRecords } from "../testing/markdownTable.ts";
import { FeedbackSound } from "./index.ts";

afterEach(() => vi.unstubAllGlobals());

const SPEC = readFileSync(new URL("../../art/flight-sound.md", import.meta.url), "utf8");
const ROWS = tableRecords(
  markdownTable(markdownSection(SPEC, "### Warp voice"), "Phase", "Part"),
).map((row) => {
  const [from, to] = row["Pitch or filter"]!.match(/\d+/gu)!.map(Number);
  const [over, unit] = row["Moves over"]!.split(" ");
  return {
    from: from!,
    gain: Number(row.Gain),
    over: Number(over) / (unit === "ms" ? 1000 : 1),
    part: row.Part!,
    phase: row.Phase!,
    to: to!,
  };
});

function unlocked() {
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
  const context = contexts[0]!;
  /** The sources a phase adds at a time. */
  const play = (phase: Parameters<typeof sound.playWarp>[0], at: number) => {
    const before = context.sources.length;
    context.currentTime = at;
    sound.playWarp(phase);
    return context.sources.slice(before);
  };
  return { context, play, sound };
}

/** A parameter's value where a curve may set it. */
function valueAt(param: FakeParam, time: number): number {
  const curve = param.curves.findLast(([, at]) => at <= time);
  if (!curve) {
    return param.at(time);
  }
  const [values, at, seconds] = curve;
  const place = Math.min(1, (time - at) / seconds) * (values.length - 1);
  const index = Math.min(Math.floor(place), values.length - 2);
  return values[index]! + (values[index + 1]! - values[index]!) * (place - index);
}
const levelAt = (node: FakeNode, time: number): number =>
  (node.kind === "gain" ? valueAt(node.gain, time) : 1) *
  (node.outputs[0] ? levelAt(node.outputs[0], time) : 1);
const pitchAt = ({ detune, frequency }: FakeNode, time: number) =>
  frequency.at(time) * 2 ** (valueAt(detune, time) / 1200);

/** Expects an exponential move that follows a smoothstep in time, then holds. */
function expectGlide(
  node: FakeNode,
  start: number,
  { from, over, to }: { from: number; over: number; to: number },
): void {
  for (const [part, eased] of [
    [0, 0],
    [0.25, 0.15625],
    [0.5, 0.5],
    [1, 1],
    [9, 1],
  ] as const) {
    expect(pitchAt(node, start + part * over) / (from * (to / from) ** eased)).toBeCloseTo(1, 4);
  }
}

const decibels = (ratio: number) => 20 * Math.log10(ratio);

it("builds the documented power-up, then holds it until the boom", () => {
  const { context, play } = unlocked();
  const sources = play("powerUp", 1);
  const [rumble, noise, ...triangles] = ROWS.filter(({ phase }) => phase === "Power-up");
  const hiss = sources.shift();
  const partials = sources.splice(0, 5);
  const waves = sources;
  const parts = [
    ...([1, 2, 3, 4, 6] as const).map((multiple, index) => ({
      gain: rumble!.gain * [1, 0.7, 0.5, 0.3, 0.15][index]!,
      node: partials[index]!,
      row: { ...rumble!, from: rumble!.from * multiple, to: rumble!.to * multiple },
      share: 0.1,
      type: "sine",
    })),
    ...triangles.map((row, index) => ({
      gain: row.gain,
      node: waves[index]!,
      row,
      share: 0,
      type: "triangle",
    })),
    { gain: noise!.gain, node: hiss!, row: noise!, share: 0.05, type: "lowpass" },
  ];
  expect(parts).toHaveLength(8);
  for (const { gain, node, row, share, type } of parts) {
    const pitched = node.kind === "buffer" ? node.outputs[0]! : node;
    expect([node.startAt, node.stopAt, pitched.type]).toEqual([1, Infinity, type]);
    expectGlide(pitched, 1, row);
    const built = (at: number) => gain * (share + (1 - share) * (at / 0.85) ** 1.7);
    expect(levelAt(node, 1)).toBe(0);
    expect(levelAt(node, 1.015)).toBeCloseTo(built(0.015) / 2, 5);
    expect(levelAt(node, 1.425)).toBeCloseTo(built(0.425), 5);
    expect(levelAt(node, 1.85)).toBeCloseTo(gain, 8);
    expect(levelAt(node, 60)).toBeCloseTo(gain, 8);
  }
  expect(hiss!.loop).toBe(true);
  expect((hiss!.buffer as { length: number }).length).toBeGreaterThanOrEqual(
    2 * context.sampleRate,
  );
  expect(hiss!.outputs[0]!.Q.value).toBeCloseTo(decibels(0.9));

  play("boom", 60);
  for (const { gain, node } of parts) {
    expect(levelAt(node, 60.025)).toBeCloseTo(gain / 2, 8);
    expect(levelAt(node, 60.05)).toBeCloseTo(0, 8);
    expect(node.stopAt).toBeCloseTo(60.05);
  }
  context.advanceTo(61);
  expect(parts.flatMap(({ node }) => node.outputs)).toEqual([]);
});

it("plays the documented boom, and a wind-down 170 ms after it", () => {
  const { context, play } = unlocked();
  play("powerUp", 0);
  const [thud, crash] = ROWS.filter(({ phase }) => phase === "Boom");
  const [wind] = ROWS.filter(({ phase }) => phase === "Wind-down");
  const sources = play("boom", 2);
  const noise = sources.pop()!;
  expect(sources).toHaveLength(4);
  sources.forEach((node, index) => {
    const multiple = index + 1;
    const gain = thud!.gain * [1, 0.5, 0.3, 0.15][index]!;
    expect([node.type, node.startAt, node.stopAt]).toEqual(["sine", 2, 3.9]);
    expect(node.frequency.at(2)).toBe(130 * multiple);
    expect(node.frequency.at(2.09)).toBeCloseTo((31 + 99 * Math.exp(-1)) * multiple);
    const level = (at: number) => context.level(node, 2 + at) / gain;
    expect([level(0), level(0.006), level(0.012)].map((value) => value.toFixed(6))).toEqual([
      "0.000000",
      "0.500000",
      "1.000000",
    ]);
    expect(level(0.512)).toBeCloseTo(Math.exp(-1));
    expect(level(1.85)).toBeCloseTo(level(1.8 - 1e-9) / 2, 5);
    expect(level(1.9)).toBeCloseTo(0, 6);
  });

  const expectNoise = (
    node: FakeNode,
    row: typeof wind,
    start: number,
    voice: {
      decay: number;
      length: number;
      q: number;
      release: number;
      rise: number;
      type: string;
    },
  ) => {
    const [filter] = node.outputs;
    expect([node.startAt, filter!.type]).toEqual([expect.closeTo(start), voice.type]);
    expect(filter!.Q.value).toBeCloseTo(voice.q);
    expectGlide(filter!, start, row!);
    const level = (at: number) => context.level(node, start + at) / row!.gain;
    expect(level(voice.rise / 2)).toBeCloseTo(0.5);
    expect(level(voice.rise)).toBeCloseTo(1);
    expect(level(voice.rise + voice.decay)).toBeCloseTo(Math.exp(-1));
    const fades = voice.length - voice.release;
    expect(level(fades + voice.release / 2)).toBeCloseTo(level(fades - 1e-9) / 2, 5);
    expect(level(voice.length)).toBeCloseTo(0, 6);
  };
  const crashVoice = { decay: 0.34, length: 1.8, release: 0.3, rise: 0.008 };
  expectNoise(noise, crash, 2, { ...crashVoice, q: decibels(0.75), type: "lowpass" });

  const windVoice = { decay: 0.33, length: 1.2, q: 1.2, release: 0.2, rise: 0.2, type: "bandpass" };
  const [settling] = play("windDown", 2);
  expectNoise(settling!, wind, 2.17, windVoice);
  // A switch that ends late starts it late.
  play("boom", 10);
  const [late] = play("windDown", 11);
  expectNoise(late!, wind, 11, windVoice);
});

it("fades a cancelled warp over 100 ms and lets a finished one ring under the next", () => {
  const { play } = unlocked();
  const hum = play("powerUp", 0);
  const held = levelAt(hum[0]!, 2);
  play("cancel", 2);
  expect(levelAt(hum[0]!, 2.05)).toBeCloseTo(held / 2, 8);
  expect(levelAt(hum[0]!, 2.1)).toBeCloseTo(0, 8);
  expect(hum.map(({ stopAt }) => stopAt)).toEqual(hum.map(() => 2.1));
  expect(play("windDown", 3)).toEqual([]);

  play("powerUp", 4);
  const [thud] = play("boom", 6);
  const ringing = levelAt(thud!, 6.5);
  play("powerUp", 6.4);
  expect(levelAt(thud!, 6.5)).toBe(ringing);
  play("boom", 8);
  const [wind] = play("windDown", 8);
  play("cancel", 8.3);
  expect(levelAt(wind!, 8.35)).toBeGreaterThan(0);
  expect(levelAt(wind!, 8.4)).toBeCloseTo(0, 8);
});

it("ends a warp's sound when sound cannot play and joins again only from a later phase", () => {
  const { context, play, sound } = unlocked();
  const hum = play("powerUp", 1);
  sound.enabled = false;
  expect(hum.every(({ stopAt }) => stopAt <= 1)).toBe(true);
  expect(context.nodes.filter(({ outputs }) => outputs[0] === context.destination)).toEqual([]);
  expect(play("boom", 2)).toEqual([]);
  sound.enabled = true;
  expect(play("windDown", 2)).toEqual([]);
  expect(play("boom", 4)).toHaveLength(5);

  // An interrupted context holds its clock, so a power-up may not outlast the boom it misses.
  const held = play("powerUp", 5);
  context.state = "interrupted";
  expect(play("boom", 5)).toEqual([]);
  expect(held.every(({ stopAt }) => stopAt <= 5)).toBe(true);
});
