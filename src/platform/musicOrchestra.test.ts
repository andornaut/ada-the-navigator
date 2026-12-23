import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import { FakeAudio, type FakeNode, FakeOfflineAudio } from "../testing/fakeAudio.ts";
import { markdownSection, markdownTable, tableRecords } from "../testing/markdownTable.ts";
import {
  hallImpulse,
  LOOP,
  noteLength,
  type OrchestraLoop,
  OrchestraLoops,
  type OrchestraNote,
  orchestraNotes,
} from "./musicOrchestra.ts";
import { BEDS, ORCHESTRA, pitch } from "./musicScores.ts";

const SPEC = readFileSync(new URL("../../art/music.md", import.meta.url), "utf8");
const SECTION = markdownSection(SPEC, "## Encounter layer");
/** The section's prose on one line, so a wrapped sentence still matches. */
const PROSE = SECTION.replace(/\s+/gu, " ");

const records = (...columns: string[]) => tableRecords(markdownTable(SECTION, ...columns));
const byPart = (...columns: string[]) =>
  Object.fromEntries(records(...columns).map((row) => [row.Part!, row]));
const numbers = (cell: string) => (cell.match(/\d+(?:\.\d+)?/gu) ?? []).map(Number);
const seconds = (cell: string) => Number(/([\d.]+) ms/u.exec(cell)![1]) / 1000;
const found = (pattern: RegExp) => pattern.exec(PROSE)!.slice(1).map(Number);

const PARTS = byPart("Part", "Plays");
const GAINS = byPart("Part", "Encounter gain");
const [BPM] = found(/(\d+) beats a minute/u);
const STEP = 15 / BPM!;
const BAR = 16 * STEP;
const NAMES = {
  chord: "Chord",
  high: "High strings",
  horns: "Horns",
  low: "Low strings",
  racing: "Racing strings",
  timpani: "Timpani",
} as const;
const MOVES = Object.values(BEDS).flatMap(({ encounter }) => (encounter === null ? [] : encounter));

/** A note as one comparable line: its part, step in the loop, pitch, gain and hold. */
const line = (part: string, step: number, frequency: number, gain: number, hold: number) =>
  [part, step, frequency.toFixed(3), gain.toFixed(7), (hold * 1000).toFixed(2)].join(" | ");

/** The notes Art's tables give a fight, moved by a galaxy's semitones. */
function documented(boss: boolean, semitones: number): string[] {
  const lines: string[] = [];
  const hold = (part: string, steps = 16) => {
    const cell = PARTS[part]!.Hold!;
    return cell.includes("less") ? steps * STEP - seconds(cell) : seconds(cell);
  };
  const accents = numbers(/Steps ([\d, and]+) are accented/u.exec(PROSE)![1]!);
  const [floor] = found(/root below (\d+) Hz/u);
  const calls = records("Bar", "Horn call");
  records("Bar", "Chord").forEach(({ Chord, Root, Run }, bar) => {
    /** Each horn note's length in steps, by its first step. */
    const lengths = new Map<number, number>();
    const add = (name: string, at: number, note: string, octaves: number, gain: number) => {
      const part = Object.entries(NAMES).find(([, title]) => title === name)![0];
      let frequency = pitch(note) * 2 ** (semitones / 12 + octaves);
      if (part === "timpani" && frequency < floor!) {
        frequency *= 2;
      }
      const held = part === "timpani" ? 0 : hold(name, part === "horns" ? lengths.get(at) : 16);
      lines.push(line(part, bar * 16 + at - 1, frequency, gain, held));
    };
    const chord = Chord!.split(", ");
    const run = Run!.split(", ");
    expect([chord.length, run.length]).toEqual([3, 4]);
    for (const note of chord) {
      add("Chord", 1, note, 0, numbers(GAINS.Chord!["Encounter gain"]!)[0]!);
    }
    const [lowAccent, low] = numbers(GAINS["Low strings"]!["Encounter gain"]!);
    const [runAccent, racing] = numbers(GAINS["Racing strings"]!["Encounter gain"]!);
    for (let at = 1; at <= 16; at++) {
      const accented = accents.includes(at);
      if (at % 2 === 1) {
        add("Low strings", at, Root!, 0, accented ? lowAccent! : low!);
      }
      add("Racing strings", at, run[(at - 1) % 4]!, 0, accented ? runAccent! : racing!);
    }
    const [octaveGain] = numbers(GAINS.Horns!["Boss gain"]!);
    const horns = calls[bar]!["Horn call"]!.matchAll(/(\S+) at (\d+) for (\d+)/gu);
    for (const [, note, at, length] of horns) {
      lengths.set(Number(at), Number(length));
      add("Horns", Number(at), note!, 0, Number(GAINS.Horns!["Encounter gain"]));
      if (boss) {
        add("Horns", Number(at), note!, 1, octaveGain!);
      }
    }
    const [drum, ...shares] = numbers(GAINS.Timpani!["Encounter gain"]!);
    const [bossDrum, bossStep, bossShare] = numbers(GAINS.Timpani!["Boss gain"]!);
    const beats = numbers(PARTS.Timpani!.Steps!).map((at, index) => [at, shares[index]!]);
    expect(shares).toHaveLength(beats.length);
    for (const [at, share] of boss ? [...beats, [bossStep!, bossShare!]] : beats) {
      add("Timpani", at!, Root!, -1, (boss ? bossDrum! : drum!) * share!);
    }
    if (boss) {
      add("High strings", 1, chord[2]!, 1, Number(GAINS["High strings"]!["Boss gain"]));
    }
  });
  return lines.sort();
}

/** The notes the loops play together, summing a note both loops hold. */
function played(boss: boolean, semitones: number): string[] {
  const notes = (["encounter", ...(boss ? ["boss"] : [])] as OrchestraLoop[]).flatMap((loop) =>
    orchestraNotes(loop, semitones),
  );
  const sums = new Map<string, OrchestraNote>();
  for (const note of notes) {
    const key = [note.part, note.at.toFixed(6), note.frequency.toFixed(3)].join();
    sums.set(key, { ...note, gain: note.gain + (sums.get(key)?.gain ?? 0) });
  }
  return [...sums.values()]
    .map(({ at, frequency, gain, hold, part }) => {
      expect(at / STEP).toBeCloseTo(Math.round(at / STEP), 6);
      return line(part, Math.round(at / STEP), frequency, gain, hold);
    })
    .sort();
}

describe("orchestra score", () => {
  it("keeps Art's tempo, bar and loop", () => {
    const [steps, milliseconds] = found(/A bar has (\d+) steps of ([\d.]+) ms/u);
    const [bars, length] = found(/the loop has (\d+) bars, ([\d.]+) s/u);
    expect(ORCHESTRA.step).toBeCloseTo(STEP, 12);
    expect(ORCHESTRA.step * 1000).toBeCloseTo(milliseconds!, 1);
    expect([ORCHESTRA.steps, ORCHESTRA.bars.length]).toEqual([steps, bars]);
    expect(LOOP.bar).toBeCloseTo(BAR, 12);
    expect(LOOP.length).toBeCloseTo(length!, 2);
  });

  it.each([false, true])(
    "plays Art's notes, steps, gains and holds in every galaxy, boss fight: %s",
    (boss) => {
      expect(MOVES).toHaveLength(6);
      for (const semitones of MOVES) {
        expect(played(boss, semitones)).toEqual(documented(boss, semitones));
      }
      expect(played(boss, 0)).toHaveLength(boss ? 324 : 282);
    },
  );

  it("moves every note by the galaxy's semitones, lifting a timpani below 60 Hz an octave", () => {
    const home = orchestraNotes("encounter", 0);
    const moved = orchestraNotes("encounter", -2);
    const ratios = moved.map(({ frequency }, index) => frequency / home[index]!.frequency);
    // Whirlpool takes the C and B roots below 60 Hz; Sunflower's lowest, B1, stays.
    const lifted = moved.filter((_, index) => ratios[index]! > 1);
    expect(lifted.map(({ at, part }) => [part, Math.floor(at / BAR + 0.01) + 1])).toEqual([
      ...Array.from({ length: 5 }, () => ["timpani", 3]),
      ...Array.from({ length: 5 }, () => ["timpani", 8]),
    ]);
    expect(lifted[0]!.frequency).toBeCloseTo(pitch("C3") * 2 ** (-2 / 12), 9);
    expect(lifted[9]!.frequency).toBeCloseTo(110, 9);
    const drums = home.filter(({ part }) => part === "timpani");
    expect(Math.min(...drums.map(({ frequency }) => frequency))).toBeCloseTo(pitch("B2") / 2, 9);
    for (const ratio of ratios) {
      expect(ratio / (ratio > 1 ? 2 : 1)).toBeCloseTo(2 ** (-2 / 12), 12);
    }
  });

  it("starts no note faster than 12 ms", () => {
    const attacks = Object.values(ORCHESTRA.parts).flatMap((part) =>
      "attack" in part ? [part.attack] : [],
    );
    expect(Math.min(...attacks, ORCHESTRA.timpani.attack)).toBe(0.012);
  });
});

/** A render's nodes that play into `node`. */
const inputs = (render: FakeAudio, node: FakeNode) =>
  render.nodes.filter(({ outputs }) => outputs.includes(node));

/** Builds both loops' whole graphs for a galaxy, finishing the encounter render between them. */
async function graphs(semitones = 0, random = () => 0.25) {
  const renders: FakeOfflineAudio[] = [];
  const loops = new OrchestraLoops(
    "sunflower",
    semitones,
    (length, sampleRate) => {
      renders.push(new FakeOfflineAudio(length, sampleRate));
      return renders.at(-1) as unknown as OfflineAudioContext;
    },
    hallImpulse(LOOP.sampleRate),
    random,
  );
  let now = 0;
  const render = async (index: number) => {
    while (!renders[index]?.finish) {
      loops.work(now++, true);
    }
    renders[index].finish();
    await Promise.resolve();
  };
  await render(0);
  await render(1);
  return { loops, renders };
}

/** Where a loop's notes sit in its render: the loop after the lead-in, and the lead-in's copies. */
function placed(loop: OrchestraLoop, semitones = 0): (readonly [number, OrchestraNote])[] {
  return orchestraNotes(loop, semitones).flatMap((note) => {
    const at = [LOOP.lead + note.at];
    if (note.at > 6 * BAR - STEP / 2) {
      at.push(Math.max(0, note.at - 6 * BAR));
    }
    return at.map((time) => [time, note] as const);
  });
}

const curveAt = (values: Float32Array, length: number, time: number) => {
  const index = (time / length) * (values.length - 1);
  const [low, high] = [values[Math.floor(index)]!, values[Math.ceil(index)]!];
  return low + (high - low) * (index % 1);
};

describe("orchestra render", () => {
  it("renders ten bars at a rate that puts every step on a sample", async () => {
    const { renders } = await graphs();
    expect(LOOP.sampleRate * ORCHESTRA.step).toBeCloseTo(2370, 6);
    expect(renders.map(({ length, sampleRate }) => [length, sampleRate])).toEqual([
      [379200, 24016],
      [379200, 24016],
    ]);
    expect(LOOP.lead).toBeCloseTo(2 * BAR, 12);
  });

  it("leads in with every note whose sound or hall reaches the loop's start", () => {
    for (const note of [...orchestraNotes("encounter", 0), ...orchestraNotes("boss", 0)]) {
      const silent = note.at + noteLength(note) + ORCHESTRA.hall.length;
      expect(note.at > 6 * BAR - STEP / 2 || silent <= LOOP.length).toBe(true);
    }
  });

  it.each(["encounter", "boss"] as const)(
    "gives the %s loop's strings Art's voice, filter and envelope",
    async (loop) => {
      const render = (await graphs()).renders[loop === "boss" ? 1 : 0]!;
      const [low, mid, high] = found(/sawtooths at (-?\d+), (\d+) and (\d+) cents/u);
      const [share] = found(/each at ([\d.]+) of the gain/u);
      const [depth, rate, from, to] = found(
        /vibrato of ([\d.]+) cents at ([\d.]+) Hz that fades in from (\d+) ms to ([\d.]+) s/u,
      );
      const expected = placed(loop)
        .filter(([, { part }]) => part !== "horns" && part !== "timpani")
        .map(([at, note]) => {
          const row = PARTS[NAMES[note.part]]!;
          return [
            at.toFixed(5),
            note.frequency.toFixed(3),
            (note.gain * share!).toExponential(4),
            seconds(row.Attack!),
            note.hold.toFixed(5),
            seconds(row.Release!),
            numbers(row["Low-pass"]!)[0],
            row.Part === "Chord" || row.Part === "High strings",
          ].join(" | ");
        });
      const levels = render.nodes.filter(({ gain }) => gain.curves.length === 2);
      const rows = levels.map((level) => {
        const [rise, fall] = level.gain.curves;
        const [values, at, attack] = rise!;
        const sources = inputs(render, level);
        const [filter] = level.outputs;
        const frequency = sources[0]!.frequency.value;
        expect(sources.map(({ type }) => type)).toEqual(["sawtooth", "sawtooth", "sawtooth"]);
        expect(sources.map(({ detune }) => detune.value)).toEqual([low, mid, high]);
        for (const source of sources) {
          expect(source.frequency.value).toBe(frequency);
          // Each oscillator starts a quarter cycle early: the fixture's random phase.
          expect(source.startAt).toBeCloseTo(Math.max(0, at - 0.25 / frequency), 9);
          expect(source.stopAt).toBeCloseTo(fall![1] + fall![2], 9);
        }
        expect([level.gain.value, values[0], fall![0].at(-1)]).toEqual([0, 0, 0]);
        expect(values[16]).toBeCloseTo(values[32]! / 2, 9);
        expect(fall![0][0]).toBe(values[32]);
        expect(fall![0][8]).toBeCloseTo(values[32]! * (1 + Math.SQRT1_2) * 0.5, 9);
        expect([filter!.type, filter!.outputs.length]).toEqual(["lowpass", 1]);
        expect(filter!.Q.value).toBeCloseTo(-3.01, 2);
        const wobbles = render.nodes.filter(({ modulates }) =>
          modulates.includes(sources[0]!.detune),
        );
        for (const wobble of wobbles) {
          expect(wobble.modulates).toEqual(sources.map(({ detune }) => detune));
          expect(wobble.gain.value).toBe(0);
          expect(wobble.gain.events).toEqual([
            ["set", 0, at + from! / 1000],
            ["linear", depth, at + to!],
          ]);
          const [lfo] = inputs(render, wobble);
          expect([lfo!.type, lfo!.frequency.value, lfo!.startAt]).toEqual(["sine", rate, at]);
          expect(lfo!.stopAt).toBe(sources[0]!.stopAt);
        }
        return [
          at.toFixed(5),
          frequency.toFixed(3),
          values[32]!.toExponential(4),
          attack,
          (fall![1] - at).toFixed(5),
          fall![2],
          filter!.frequency.value,
          wobbles.length === 1,
        ].join(" | ");
      });
      expect(rows.sort()).toEqual(expected.sort());
      expect(rows.length).toBeGreaterThan(9);
      // Each part shares one filter into the bus.
      const filters = new Set(levels.map(({ outputs }) => outputs[0]));
      expect(filters.size).toBe(loop === "boss" ? 1 : 3);
    },
  );

  it.each(["encounter", "boss"] as const)(
    "gives the %s loop's horns Art's voice, swell and envelope",
    async (loop) => {
      const render = (await graphs()).renders[loop === "boss" ? 1 : 0]!;
      const [first, cents, second] = found(
        /sawtooth at ([\d.]+) of the gain and another ([\d.]+) cents sharp at ([\d.]+)/u,
      );
      const [sine] = found(/unfiltered sine at (\d+\.\d+)/u);
      const [swell] = found(/swells from ([\d.]+) to 1 at half the hold/u);
      const row = PARTS.Horns!;
      const [attack, release] = [seconds(row.Attack!), seconds(row.Release!)];
      const notes = placed(loop).filter(([, { part }]) => part === "horns");
      const levels = render.nodes.filter(({ gain }) => gain.curves.length === 1);
      expect(levels).toHaveLength(notes.length);
      const key = (at: number, frequency: number) => `${at.toFixed(5)} ${frequency.toFixed(3)}`;
      const byKey = new Map(notes.map(([at, note]) => [key(at, note.frequency), note]));
      for (const level of levels) {
        const [values, at, length] = level.gain.curves[0]!;
        const voices = inputs(render, level);
        const filter = voices.find(({ kind }) => kind === "filter")!;
        const direct = voices.filter((node) => node !== filter);
        const saws = inputs(render, filter);
        const sources = [...saws, ...direct].map((mix) => inputs(render, mix)[0]!);
        const note = byKey.get(key(at, sources[0]!.frequency.value))!;
        expect(length).toBeCloseTo(note.hold + release, 9);
        expect([filter.type, filter.frequency.value]).toEqual([
          "lowpass",
          numbers(row["Low-pass"]!)[0],
        ]);
        expect(filter.Q.value).toBeCloseTo(-3.01, 2);
        expect([...saws, ...direct].map(({ gain }) => gain.value)).toEqual([first, second, sine]);
        expect(sources.map(({ detune, type }) => [type, detune.value])).toEqual([
          ["sawtooth", 0],
          ["sawtooth", cents],
          ["sine", 0],
        ]);
        for (const source of sources) {
          expect(source.frequency.value).toBe(sources[0]!.frequency.value);
          expect([source.startAt, source.stopAt]).toEqual([at, at + length]);
        }
        // The level is the raised-cosine attack and release times the swell.
        const swelled = (time: number) =>
          swell! + (1 - swell!) * (1 - Math.abs((2 * time) / note.hold - 1));
        const shape = (time: number) => curveAt(values, length, time) / note.gain;
        expect([level.gain.value, values[0], values.at(-1)]).toEqual([0, 0, 0]);
        expect(shape(attack / 2)).toBeCloseTo(swelled(attack / 2) / 2, 2);
        expect(shape(attack)).toBeCloseTo(swelled(attack), 2);
        expect(shape(note.hold / 2)).toBeCloseTo(1, 2);
        expect(shape(note.hold)).toBeCloseTo(swell!, 2);
        expect(shape(note.hold + release / 2)).toBeCloseTo(swell! / 2, 2);
      }
      expect(levels.length).toBeGreaterThan(30);
    },
  );

  it.each(["encounter", "boss"] as const)(
    "gives the %s loop's timpani Art's partials, glide and ending",
    async (loop) => {
      const render = (await graphs()).renders[loop === "boss" ? 1 : 0]!;
      const partials = records("Timpani partial").map((row) => [
        Number(row["Multiple of the pitch"]),
        Number(row["Share of the gain"]),
        seconds(row["Decay time constant"]!),
      ]);
      expect(partials).toHaveLength(4);
      const [attack] = found(/four sines, with a straight (\d+) ms attack/u);
      const [sharp, settle] = found(/start ([\d.]+)% sharp and settle within (\d+) ms/u);
      const [fade, end] = found(/A (\d+) ms fade ends them at ([\d.]+) s/u);
      const notes = placed(loop).filter(([, { part }]) => part === "timpani");
      const endings = render.nodes.filter(
        ({ gain }) => gain.events.length === 2 && gain.events[0]![1] === 1,
      );
      const rows = endings.map((ending) => {
        const levels = inputs(render, ending);
        const at = inputs(render, levels[0]!)[0]!.startAt;
        expect(ending.gain.events).toEqual([
          ["set", 1, at + end! - fade! / 1000],
          ["linear", 0, at + end!],
        ]);
        expect(ending.outputs).toHaveLength(1);
        const pitches = levels.map((level, index) => {
          const [multiple, share, decay] = partials[index]!;
          const [source] = inputs(render, level);
          const frequency = source!.frequency.value;
          expect([source!.type, source!.startAt, source!.stopAt]).toEqual(["sine", at, at + end!]);
          const [high, settled] = source!.frequency.events;
          expect([high![0], high![2]]).toEqual(["set", at]);
          expect(high![1] / frequency).toBeCloseTo(1 + sharp! / 100, 12);
          expect(settled).toEqual(["exponential", frequency, at + settle! / 1000]);
          const [, peak] = level.gain.events;
          expect(level.gain.events).toEqual([
            ["set", 0, at],
            ["linear", peak![1], at + attack! / 1000],
            ["target", 0, at + attack! / 1000, decay],
          ]);
          return [frequency / multiple!, peak![1] / share!];
        });
        const [[frequency, gain]] = pitches as [[number, number]];
        for (const [value, level] of pitches) {
          expect(value).toBeCloseTo(frequency, 9);
          expect(level).toBeCloseTo(gain, 12);
        }
        return `${at.toFixed(5)} ${frequency.toFixed(3)} ${gain.toFixed(7)}`;
      });
      expect(rows.sort()).toEqual(
        notes
          .map(
            ([at, note]) => `${at.toFixed(5)} ${note.frequency.toFixed(3)} ${note.gain.toFixed(7)}`,
          )
          .sort(),
      );
      expect(rows.length).toBeGreaterThanOrEqual(50);
    },
  );

  it("plays the whole layer dry and through the hall, on an impulse it scales itself", async () => {
    const [level] = found(/reverb at ([\d.]+) beside the dry sound/u);
    const [length, cutoff] = found(/impulse is ([\d.]+) s of noise through a (\d+) Hz low-pass/u);
    const [attack, decay] = found(/(\d+) ms attack and a (\d+) ms decay time constant/u);
    expect(ORCHESTRA.hall).toEqual({
      attack: attack! / 1000,
      decay: decay! / 1000,
      length,
      level,
      lowpass: cutoff,
    });
    const { renders } = await graphs();
    for (const render of renders) {
      const hall = render.nodes.find(({ kind }) => kind === "convolver")!;
      const [wet] = hall.outputs;
      expect(hall.normalize).toBe(false);
      expect([wet!.gain.value, wet!.outputs]).toEqual([level, [render.destination]]);
      const [bus] = inputs(render, hall);
      expect(bus!.outputs).toEqual([render.destination, hall]);
      expect(bus!.gain.value).toBe(1);
      const buffer = hall.buffer as { getChannelData(): Float32Array; sampleRate: number };
      expect(buffer.sampleRate).toBe(LOOP.sampleRate);
      expect(buffer.getChannelData()).toHaveLength(length! * LOOP.sampleRate);
      // Everything else reaches the bus.
      const reaches = (node: FakeNode): boolean =>
        node === bus || node.modulates.length > 0 || node.outputs.some((next) => reaches(next));
      const loose = render.nodes.filter((node) => ![hall, wet].includes(node) && !reaches(node));
      expect(loose).toEqual([]);
    }
  });

  it("shapes the impulse as low-passed noise that rises in 12 ms and decays", () => {
    const rms = (samples: Float32Array, from: number, to: number, rate: number) => {
      const part = samples.slice(Math.round(from * rate), Math.round(to * rate));
      return Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / part.length);
    };
    for (const rate of [24016, 48000]) {
      const impulse = hallImpulse(rate);
      const energy = impulse.reduce((sum, value) => sum + value * value, 0);
      // The squared samples sum to 1 at 44.1 kHz, and a lower rate keeps the hall as loud.
      expect(energy).toBeCloseTo(44100 / rate, 4);
      expect(Math.abs(impulse[0]!)).toBe(0);
      expect(rms(impulse, 0, 0.003, rate)).toBeLessThan(rms(impulse, 0.012, 0.03, rate) / 3);
      const fall = rms(impulse, 0.3, 0.5, rate) / rms(impulse, 0.02, 0.22, rate);
      expect(fall).toBeGreaterThan(Math.exp(-1) * 0.8);
      expect(fall).toBeLessThan(Math.exp(-1) * 1.25);
      // Above the 2600 Hz low-pass, neighbouring samples stay close.
      const steps = impulse.slice(1).map((value, index) => value - impulse[index]!);
      expect(rms(steps, 0.02, 0.22, rate)).toBeLessThan(rms(impulse, 0.02, 0.22, rate) * 0.9);
    }
  });
});

it("plays the approved hall on every load", () => {
  const { sampleRate, seed: start } = {
    sampleRate: Number(/At (\d+) Hz it comes from/u.exec(SPEC)![1]),
    seed: Number(/starting at (\d+)/u.exec(SPEC)![1]),
  };
  expect(LOOP.sampleRate).toBe(sampleRate);
  // The first filtered samples of the documented noise, up to the scale all samples share.
  const angle = (2 * Math.PI * 2600) / sampleRate;
  const alpha = Math.sin(angle) / (2 * 0.707);
  let seed = start;
  const x = Array.from({ length: 4 }, () => {
    seed = Number((BigInt(seed) * 1664525n + 1013904223n) % 2n ** 32n);
    return seed / 2 ** 31 - 1;
  });
  const y: number[] = [];
  x.forEach((value, index) => {
    const at = (list: number[], back: number) => list[index - back] ?? 0;
    y.push(
      (((1 - Math.cos(angle)) / 2) * (value + 2 * at(x, 1) + at(x, 2)) +
        2 * Math.cos(angle) * at(y, 1) -
        (1 - alpha) * at(y, 2)) /
        (1 + alpha),
    );
  });
  const impulse = hallImpulse(sampleRate);
  for (const index of [2, 3]) {
    expect(impulse[index]! / impulse[1]!).toBeCloseTo((y[index]! * index) / y[1]!, 5);
  }
});

describe("orchestra loop point", () => {
  it("starts both copies of a note at the same phases, so the loop joins them", async () => {
    let draws = 0;
    const { renders } = await graphs(0, () => (draws++ % 97) / 97);
    /** Each string note's phases, by its pitch, level and place in the loop. */
    const phases = new Map<string, number[][]>();
    for (const level of renders[0]!.nodes.filter(({ gain }) => gain.curves.length === 2)) {
      const [values, at] = level.gain.curves[0]!;
      const sources = inputs(renders[0]!, level);
      const frequency = sources[0]!.frequency.value;
      const inLoop = (at + LOOP.length - LOOP.lead) % LOOP.length;
      const key = [frequency.toFixed(3), values[32], (inLoop / STEP).toFixed(0)].join();
      const cycles = sources.map(({ startAt }) => ((at - startAt) * frequency).toFixed(6));
      phases.set(key, [...(phases.get(key) ?? []), cycles.map(Number)]);
    }
    const copies = [...phases.values()].filter((starts) => starts.length === 2);
    // Bars 7 and 8 hold 27 string notes each; a note on the render's first sample cannot lead.
    expect(copies).toHaveLength(54);
    const late = copies.filter(([loop, lead]) => loop!.join() === lead!.join());
    expect(late).toHaveLength(54 - 5);
    expect(new Set(copies.map(([loop]) => loop!.join())).size).toBeGreaterThan(40);
  });
});

describe("orchestra loops", () => {
  it("discards a render that finishes after its galaxy is dropped", async () => {
    const render = new FakeOfflineAudio(1, LOOP.sampleRate);
    const loops = new OrchestraLoops(
      "sunflower",
      0,
      () => render as unknown as OfflineAudioContext,
      new Float32Array(8),
      () => 0,
    );
    for (let now = 0; !render.finish; now++) {
      loops.work(now, true);
    }
    loops.drop();
    render.finish();
    await Promise.resolve();
    expect([loops.encounter, loops.boss]).toEqual([undefined, undefined]);
    loops.work(1e6, true);
    expect(render.nodes.length).toBeGreaterThan(1000);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("ends a slice once it has taken a millisecond", () => {
    const render = new FakeOfflineAudio(1, LOOP.sampleRate);
    const loops = new OrchestraLoops(
      "sunflower",
      0,
      () => render as unknown as OfflineAudioContext,
      new Float32Array(8),
      () => 0,
    );
    loops.work(0, true);
    let clock = 0;
    vi.spyOn(performance, "now").mockImplementation(() => (clock += 0.5));
    const sizes: number[] = [];
    for (let now = 1; now < 6; now++) {
      const before = render.nodes.length;
      loops.work(now, false);
      sizes.push(render.nodes.length - before);
    }
    // The loop opens with a bar's four horn notes, of eight nodes each: two fill a slice here.
    expect(sizes).toEqual([16, 16, expect.any(Number), expect.any(Number), expect.any(Number)]);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(18);
  });

  it("renders the encounter loop first and the boss loop only after it", async () => {
    const renders: FakeOfflineAudio[] = [];
    const loops = new OrchestraLoops(
      "sunflower",
      0,
      (length, sampleRate) => {
        renders.push(new FakeOfflineAudio(length, sampleRate));
        return renders.at(-1) as unknown as OfflineAudioContext;
      },
      new Float32Array(8),
      () => 0,
    );
    // The first slice sets up the hall, and waits out danger.
    loops.work(0, false);
    expect(renders).toHaveLength(0);
    loops.work(0, true);
    expect(renders).toHaveLength(1);
    const built = () => renders.at(-1)!.sources.length;
    expect(built()).toBe(0);
    // A slice adds at most twelve notes, of up to four sources each, and none before 30 ms pass.
    loops.work(0.029, false);
    expect(built()).toBe(0);
    loops.work(0.03, false);
    const slice = built();
    expect(slice).toBeGreaterThan(0);
    expect(slice).toBeLessThanOrEqual(12 * 4);
    // A clock that starts again, as a new audio context's does, does not stall the work.
    loops.work(0, false);
    expect(built()).toBeGreaterThan(slice);
    let now = 1;
    while (!renders[0]!.finish) {
      loops.work(now++, true);
    }
    for (let index = 0; index < 20; index++) {
      loops.work(now++, true);
    }
    expect(renders).toHaveLength(1);
    expect([loops.encounter, loops.boss]).toEqual([undefined, undefined]);
    renders[0]!.finish();
    await Promise.resolve();
    expect(loops.encounter).toMatchObject({ rendered: renders[0] });
    for (let index = 0; index < 20; index++) {
      loops.work(now++, false);
    }
    expect(renders).toHaveLength(1);
    while (!renders[1]?.finish) {
      loops.work(now++, true);
    }
    renders[1].finish();
    await Promise.resolve();
    expect(loops.boss).toMatchObject({ rendered: renders[1] });
    for (let index = 0; index < 20; index++) {
      loops.work(now++, true);
    }
    expect(renders).toHaveLength(2);
  });
});
