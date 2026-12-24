import { readFileSync } from "node:fs";

import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FakeAudio, type FakeNode, FakeOfflineAudio } from "../testing/fakeAudio.ts";
import { markdownSection, markdownTable, tableRecords } from "../testing/markdownTable.ts";
import { FeedbackSound } from "./index.ts";
import { LOOKAHEAD, Music, type MusicView } from "./music.ts";
import { LOOP, orchestraNotes } from "./musicOrchestra.ts";
import { BEDS, type BedScore, MUSIC_GAIN, type MusicPlace, pitch } from "./musicScores.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const SPEC = readFileSync(new URL("../../art/music.md", import.meta.url), "utf8");
const FLIGHT: MusicView = {
  boss: null,
  covered: false,
  danger: false,
  flight: {},
  hidden: false,
  place: "sunflower",
};
const START: MusicView = { ...FLIGHT, place: "startup" };

const BAR = (16 * 15) / 152;
const STEP = 15 / 152;

function fixture(random = () => 1) {
  const audio = new FakeAudio();
  const renders: FakeOfflineAudio[] = [];
  const music = new Music(
    () => (audio.state === "running" ? (audio as unknown as AudioContext) : undefined),
    () => {},
    random,
    (length, sampleRate) => {
      renders.push(new FakeOfflineAudio(length, sampleRate));
      return renders.at(-1) as unknown as OfflineAudioContext;
    },
  );
  /** Moves the clock in timer-sized steps, as an idle game loop leaves it. */
  const run = (seconds: number) => {
    const end = audio.currentTime + seconds;
    while (audio.currentTime < end) {
      audio.advanceTo(Math.min(end, audio.currentTime + 0.25));
      vi.advanceTimersByTime(250);
    }
  };
  /** Plays on until a render has started, then finishes or fails it. */
  const render = async (index: number, how: "fail" | "finish" = "finish") => {
    for (let tick = 0; !renders[index]?.finish; tick++) {
      if (tick > 400) {
        throw new Error(`Render ${index} never started`);
      }
      run(0.25);
    }
    renders[index]![how]!();
    await Promise.resolve();
  };
  /** Renders a galaxy's encounter and boss loops. */
  const prepare = async () => {
    await render(0);
    await render(1);
  };
  const isPad = (node: FakeNode) => node.detune.value !== 0;
  const melody = () =>
    audio.sources.filter(
      (node) => node.kind === "wave" && node.type === "sine" && !node.frequency.events.length,
    );
  const pads = () => audio.sources.filter(isPad);
  /** The encounter layer's loops, oldest first. */
  const layer = () => audio.sources.filter(({ kind }) => kind === "buffer");
  /** The render a loop plays. */
  const rendered = (node: FakeNode) => (node.buffer as { rendered: FakeOfflineAudio }).rendered;
  const into = (next: FakeNode) => audio.nodes.find(({ outputs }) => outputs[0] === next)!;
  /** The fader that covers and cues ease, before the music gain and the output stage. */
  const output = () => into(into(into(into(audio.destination))));
  /** Each bed or layer's fader, oldest first. */
  const faders = () => audio.nodes.filter(({ outputs }) => outputs[0] === output());
  const level = (node: FakeNode) => node.gain.at(audio.currentTime);
  /** The bed's level under its fade, which danger eases. */
  const ease = () => audio.nodes.find(({ outputs }) => outputs[0] === faders()[0])!;
  return {
    audio,
    ease,
    faders,
    layer,
    level,
    melody,
    music,
    output,
    pads,
    prepare,
    render,
    rendered,
    renders,
    run,
  };
}

describe("music scores", () => {
  const table = (heading: string, ...columns: string[]) =>
    tableRecords(markdownTable(markdownSection(SPEC, heading), ...columns));

  it("match Art's bed tables and melodies", () => {
    const beds = table("## Beds", "Bed", "Chord length");
    expect(beds.map(({ Bed }) => Bed!.toLowerCase()).sort()).toEqual(Object.keys(BEDS).sort());
    const steps = table("### Melodies", "Bed", "Steps");
    for (const row of beds) {
      const name = row.Bed!;
      const score: BedScore = BEDS[name.toLowerCase() as MusicPlace];
      expect(row).toEqual({
        Bed: name,
        "Chord length": `${score.chordLength} s`,
        Loop: `${score.chordLength * score.chords.length} s`,
        "Melody attack": `${score.melodyAttack * 1000} ms`,
        "Melody gain": String(score.melodyGain),
        "Melody release": `${score.melodyRelease} s`,
        "Pad gain per oscillator": String(score.padGain),
        "Pad low-pass": `${score.padLowpass} Hz`,
      });
      const chords = table("## Beds", "Bed", "Chord 1").find(({ Bed }) => Bed === name)!;
      expect(Object.values(chords).slice(1)).toEqual(score.chords.map((notes) => notes.join(", ")));
      if (name !== "Startup") {
        const notes = steps
          .filter(({ Bed }) => Bed === name)
          .flatMap(({ Notes }) => Notes!.split(", "));
        const step = name === "Earth" ? 1 : 1.25;
        expect(notes).toHaveLength((score.chordLength * score.chords.length) / step);
        const played = notes.map(() => ".");
        score.melody.forEach(({ at, note }) => (played[at / step] = note));
        expect(played).toEqual(notes);
      }
    }
    expect(BEDS.startup.melody.map(({ at, note }) => `${note} ${at}`)).toEqual([
      "G4 1",
      "C5 2",
      "D5 3",
      "E5 4",
      "E5 17",
      "D5 18",
      "A4 19",
      "C5 20",
    ]);
    expect(pitch("A4")).toBe(440);
    expect(pitch("C4")).toBeCloseTo(261.626, 3);
    expect(pitch("F#4")).toBeCloseTo(369.994, 3);
  });

  it("move the encounter notes by Art's semitones, with no layer on Startup or Earth", () => {
    const moves = table("## Encounter layer", "Galaxy", "Semitones").map((row) => [
      row.Galaxy!.toLowerCase(),
      Number(row.Semitones),
    ]);
    expect(moves).toHaveLength(5);
    expect(
      Object.fromEntries(Object.entries(BEDS).map(([bed, { encounter }]) => [bed, encounter])),
    ).toEqual({ earth: null, startup: null, sunflower: 0, ...Object.fromEntries(moves) });
  });
});

describe("music scheduling", () => {
  it("plays the bed's first chord and note at their pitches, gains and filters", () => {
    const { audio, melody, music, pads, run } = fixture();
    music.update(FLIGHT);
    run(3);
    expect(pads().map((node) => [node.frequency.value, node.detune.value])).toEqual(
      BEDS.sunflower.chords[0].flatMap((note) => [-4, 4].map((cents) => [pitch(note), cents])),
    );
    const chord = pads()[0]!;
    const lowpass = chord.outputs[0]!.outputs[0]!;
    expect([lowpass.type, lowpass.frequency.value]).toEqual(["lowpass", 1100]);
    expect(lowpass.Q.value).toBeCloseTo(-3.01, 2);
    expect(audio.level(chord, 3)).toBeCloseTo(0.00115 * MUSIC_GAIN, 8);
    expect(audio.level(chord, 1.5)).toBeCloseTo(0.00115 * MUSIC_GAIN * Math.SQRT1_2, 5);
    const note = melody()[1]!;
    expect([note.startAt, note.frequency.value]).toEqual([2.5, pitch("B4")]);
    expect(audio.level(note, 2.52)).toBeCloseTo(0.0034 * MUSIC_GAIN, 8);
    expect(audio.level(note, 3.92)).toBeCloseTo(0.0034 * MUSIC_GAIN * 0.001, 8);
    expect(note.stopAt).toBeCloseTo(3.92, 8);
  });

  it("echoes each melody note as Art specifies", () => {
    const [, delay, list] = /echo at\s+(\d+) ms with four repeats at ([\d.,\sand]+) of/u.exec(
      SPEC,
    )!;
    const { audio, melody, music, run } = fixture();
    music.update(FLIGHT);
    run(0.25);
    const [bus] = melody()[0]!.outputs[0]!.outputs;
    const repeats: number[][] = [];
    let time = 0;
    const next = (node: FakeNode) => node.outputs.find(({ kind }) => kind === "delay");
    for (let tap = next(bus!); tap; tap = next(tap)) {
      time += tap.delayTime.value;
      const level = tap.outputs.find(({ kind }) => kind === "gain")!;
      // Each repeat joins the dry melody's own output.
      expect(level.outputs).toEqual(bus!.outputs.filter(({ kind }) => kind === "gain"));
      repeats.push([Math.round(time * 1000), level.gain.at(audio.currentTime)]);
    }
    const levels = list!.match(/[\d.]*\d/gu)!.map(Number);
    expect(levels).toHaveLength(4);
    expect(repeats).toEqual(levels.map((level, index) => [Number(delay) * (index + 1), level]));
  });

  it("starts nothing more than a second ahead and releases every node that ends", async () => {
    const { audio, layer, music, prepare, run } = fixture();
    music.update(FLIGHT);
    await prepare();
    music.update({ ...FLIGHT, boss: "engaged", danger: true });
    let seen = audio.sources.length;
    let most = 0;
    for (let tick = 0; tick < 960; tick++) {
      run(0.25);
      const fresh = audio.sources.slice(seen);
      seen += fresh.length;
      expect(fresh.every(({ startAt }) => startAt >= audio.currentTime - 0.25)).toBe(true);
      expect(fresh.every(({ startAt }) => startAt < audio.currentTime + LOOKAHEAD)).toBe(true);
      most = Math.max(most, audio.live.length);
    }
    expect(LOOKAHEAD).toBeLessThanOrEqual(1);
    expect(seen).toBeGreaterThan(250);
    expect(most).toBeLessThan(60);
    // The fight plays two loops, however long it lasts.
    expect(layer()).toHaveLength(2);
    music.update({ ...FLIGHT, hidden: true });
    run(2.25);
    // The music gain, the output stage and its limiter, and the fader over all music.
    expect(audio.live).toEqual(audio.nodes.slice(0, 4));
    expect(vi.getTimerCount()).toBe(0);
  });

  it("drops the notes a stall passed and joins the current chord", () => {
    const { audio, melody, music, pads, run } = fixture();
    music.update(FLIGHT);
    run(1);
    const before = audio.sources.length;
    audio.advanceTo(95);
    music.sync();
    const fresh = audio.sources.slice(before);
    expect(fresh.every(({ startAt }) => startAt >= 95 && startAt < 96)).toBe(true);
    // Chord 2 of loop 3 runs from 90 to 100 s.
    const joined = pads().filter((node) => fresh.includes(node));
    expect(joined).toHaveLength(8);
    expect(joined[0]!.frequency.value).toBe(pitch("E2"));
    expect(joined[0]!.stopAt).toBe(103);
    expect(melody().filter((node) => fresh.includes(node)).length).toBeLessThan(2);
  });

  it("drops notes only from the second loop, and Startup's answer as a whole", () => {
    const rolls = [1, 0, 1, 1, 0];
    const random = vi.fn(() => rolls.shift() ?? 1);
    const { melody, music, run } = fixture(random);
    music.update(START);
    run(30);
    expect(melody()).toHaveLength(8);
    expect(random).not.toHaveBeenCalled();
    run(32);
    expect(random).toHaveBeenCalledTimes(5);
    expect(
      melody()
        .slice(8)
        .map(({ startAt }) => startAt - 32),
    ).toEqual([1, 3, 4]);
  });
});

describe("music switching", () => {
  const danger: MusicView = { ...FLIGHT, danger: true };
  /** The Switching table's behaviour for a change. */
  const behaviour = (change: string) =>
    tableRecords(markdownTable(markdownSection(SPEC, "## Switching"), "Change")).find(
      ({ Change }) => Change!.startsWith(change),
    )!.Behaviour!;
  const numbers = (text: string) => text.match(/\d+(?:\.\d+)?/gu)!.map(Number);

  it("starts the loop on bar 1 at once, fading it in while the bed eases low", async () => {
    const [bar, fade, low] = numbers(behaviour("Danger begins"));
    expect(bar).toBe(1);
    const { audio, ease, faders, layer, level, music, prepare, rendered, renders, run } = fixture();
    music.update(FLIGHT);
    await prepare();
    run(0.1);
    expect(layer()).toEqual([]);
    const start = audio.currentTime;
    music.update(danger);
    const [, tension] = faders();
    const [loop] = layer();
    expect(layer()).toHaveLength(1);
    expect(rendered(loop!)).toBe(renders[0]);
    expect([loop!.startAt, loop!.offset]).toEqual([start, LOOP.lead]);
    expect([loop!.loop, loop!.loopStart, loop!.loopEnd]).toEqual([true, 2 * BAR, 10 * BAR]);
    expect(loop!.outputs).toEqual([tension]);
    run(fade! / 2000);
    expect(level(tension!)).toBeCloseTo(0.5);
    expect(level(ease())).toBeCloseTo((1 + low!) / 2);
    run(fade! / 2000);
    expect(level(tension!)).toBeCloseTo(1);
    expect(level(ease())).toBeCloseTo(low!);
  });

  it("holds and fades the layer after danger, resumes it and never renders again", async () => {
    const [hold, out] = numbers(behaviour("Danger ends"));
    const { ease, faders, layer, level, music, prepare, renders, run } = fixture();
    music.update(FLIGHT);
    await prepare();
    music.update(danger);
    const [bed, tension] = faders();
    run(1);

    music.update(FLIGHT);
    run(hold!);
    expect([level(tension!), level(ease())]).toEqual([1, 0.2]);
    run(out! / 2);
    expect(level(tension!)).toBeCloseTo(0.5);
    expect(level(ease())).toBeCloseTo(0.6);

    // The pattern plays on: no loop starts again.
    music.update(danger);
    expect(level(tension!)).toBeCloseTo(0.5);
    run(0.6);
    expect(level(tension!)).toBeCloseTo(1);
    expect(level(ease())).toBeCloseTo(0.2);
    expect(faders()).toEqual([bed, tension]);
    expect(layer()).toHaveLength(1);

    music.update(FLIGHT);
    run(hold! + out! + 0.25);
    expect(faders()).toEqual([bed]);
    expect(level(ease())).toBe(1);
    expect(layer()[0]!.outputs).toEqual([]);
    for (let fight = 0; fight < 3; fight++) {
      music.update(danger);
      expect(layer().at(-1)!.offset).toBe(LOOP.lead);
      run(1);
      music.update(FLIGHT);
      run(hold! + out! + 0.25);
    }
    expect(layer()).toHaveLength(4);
    expect(renders).toHaveLength(2);
  });

  it("holds the levels reached when danger ends during the fade-in", async () => {
    const { ease, faders, level, music, prepare, run } = fixture();
    music.update(FLIGHT);
    await prepare();
    music.update(danger);
    run(0.3);
    music.update(FLIGHT);
    const [, tension] = faders();
    for (const seconds of [1.5, 1.5]) {
      run(seconds);
      expect(level(tension!)).toBeCloseTo(0.5);
      expect(level(ease())).toBeCloseTo(0.6);
    }
    run(3);
    expect(level(tension!)).toBeCloseTo(0.25);
    expect(level(ease())).toBeCloseTo(0.8);
  });

  it("stays on the bed while the loop is not ready, then starts the layer", async () => {
    const { audio, ease, faders, layer, level, music, render, rendered, renders, run } = fixture();
    music.update(FLIGHT);
    run(0.25);
    music.update(danger);
    run(2);
    expect(renders).toHaveLength(1);
    expect(layer()).toEqual([]);
    expect(faders()).toHaveLength(1);
    expect([level(ease()), ease().gain.events]).toEqual([1, []]);
    await render(0);
    expect(layer()).toEqual([]);
    run(0.25);
    const [loop] = layer();
    expect(rendered(loop!)).toBe(renders[0]);
    expect([loop!.startAt, loop!.offset]).toEqual([audio.currentTime, LOOP.lead]);
    run(0.75);
    expect(level(faders()[1]!)).toBeCloseTo(1);
    expect(level(ease())).toBeCloseTo(0.2);
  });

  it("sets up no loop's graph while Ada is in danger", async () => {
    const { layer, music, render, renders, run } = fixture();
    music.update(danger);
    run(5);
    expect(renders).toEqual([]);
    music.update(FLIGHT);
    await render(0);
    music.update(danger);
    run(5);
    expect(layer()).toHaveLength(1);
    expect(renders).toHaveLength(1);
    music.update(FLIGHT);
    run(0.25);
    expect(renders).toHaveLength(2);
  });

  it("plays the bed alone, with no error, when the render fails", async () => {
    const { ease, faders, layer, level, music, render, renders, run } = fixture();
    music.update(FLIGHT);
    await render(0, "fail");
    music.update(danger);
    run(10);
    music.update(FLIGHT);
    run(10);
    expect(renders).toHaveLength(1);
    expect(layer()).toEqual([]);
    expect(faders()).toHaveLength(1);
    expect(level(ease())).toBe(1);
  });

  it("plays the bed alone, with no error, where nothing renders offline", () => {
    expect(globalThis).not.toHaveProperty("OfflineAudioContext");
    const refuse = vi.fn(() => {
      throw new Error("No offline context");
    });
    for (const offline of [undefined, refuse]) {
      const audio = new FakeAudio();
      const music = new Music(
        () => audio as unknown as AudioContext,
        () => {},
        () => 1,
        offline,
      );
      for (let time = 0; time < 20; time += 0.25) {
        music.update(time < 2 ? FLIGHT : danger);
        audio.advanceTo(time + 0.25);
        vi.advanceTimersByTime(250);
      }
      expect(audio.sources.filter(({ kind }) => kind === "buffer")).toEqual([]);
      expect(audio.sources.length).toBeGreaterThan(8);
      music.dispose();
    }
    // A refusal is final: the galaxy is not tried again.
    expect(refuse).toHaveBeenCalledTimes(1);
  });

  it("keeps the encounter loop when the boss render fails", async () => {
    const { layer, music, render, renders, run } = fixture();
    music.update(FLIGHT);
    await render(0);
    await render(1, "fail");
    music.update({ ...danger, boss: "engaged" });
    run(10);
    music.update(FLIGHT);
    run(10);
    expect(renders).toHaveLength(2);
    expect(layer()).toHaveLength(1);
  });

  it("abandons a graph still building as Ada leaves for another galaxy", async () => {
    const { layer, music, render, rendered, renders, run } = fixture();
    music.update(FLIGHT);
    run(0.5);
    const [left] = renders;
    music.update({ ...FLIGHT, place: "whirlpool" });
    await render(1);
    expect(left!.finish).toBeUndefined();
    music.update({ ...danger, place: "whirlpool" });
    expect(layer().map(rendered)).toEqual([renders[1]]);
  });

  it("discards a render Ada left behind, and renders the next galaxy a tone lower", async () => {
    const { layer, music, render, rendered, renders, run } = fixture();
    music.update(FLIGHT);
    while (!renders[0]?.finish) {
      run(0.25);
    }
    music.update({ ...FLIGHT, place: "whirlpool" });
    renders[0]!.finish!();
    await Promise.resolve();
    music.update({ ...danger, place: "whirlpool" });
    run(1);
    expect(layer()).toEqual([]);
    await render(1);
    run(0.25);
    expect(layer().map(rendered)).toEqual([renders[1]]);
    const saws = (index: number) =>
      renders[index]!.sources.filter(({ type }) => type === "sawtooth").map(
        ({ frequency }) => frequency.value,
      );
    const lowered = orchestraNotes("encounter", -2).map(({ frequency }) => frequency);
    expect(saws(1).every((value) => lowered.includes(value))).toBe(true);
    expect(saws(1)).toHaveLength(saws(0).length);
    expect(saws(1)[0]).toBeCloseTo(saws(0)[0]! * 2 ** (-2 / 12), 9);
  });

  it("keeps a galaxy's loops over a visit to Earth and drops them in another galaxy", async () => {
    const { layer, music, prepare, renders, run } = fixture();
    music.update(FLIGHT);
    await prepare();
    music.update({ ...FLIGHT, place: "earth" });
    run(30);
    music.update(danger);
    expect(layer()).toHaveLength(1);
    run(30);
    expect(renders).toHaveLength(2);
    music.update({ ...FLIGHT, place: "needle" });
    run(1);
    expect(renders).toHaveLength(3);
    music.update(FLIGHT);
    run(1);
    expect(renders).toHaveLength(4);
    music.update(danger);
    expect(layer()).toHaveLength(1);
  });

  describe("boss parts", () => {
    /** The loop of what the boss adds, and its level. */
    const boss = (layer: () => FakeNode[]) => {
      const [, loop] = layer();
      return { adds: loop?.outputs[0], loop };
    };

    it("join at the start of the next bar and stay while the live boss breaks off", async () => {
      expect(behaviour("A galaxy boss fight")).toContain("changing at the start of a bar");
      const { audio, faders, layer, music, prepare, rendered, renders, run } = fixture();
      music.update(FLIGHT);
      await prepare();
      music.update(danger);
      const start = audio.currentTime;
      run(2);
      expect(layer()).toHaveLength(1);
      music.update({ ...danger, boss: "engaged" });
      const { adds, loop } = boss(layer);
      expect(rendered(loop!)).toBe(renders[1]);
      // Two seconds in, the loop joins in step and sounds from bar 3.
      expect([loop!.startAt, loop!.offset]).toEqual([start + 2, LOOP.lead + 2]);
      expect([loop!.loop, loop!.loopStart, loop!.loopEnd]).toEqual([true, 2 * BAR, 10 * BAR]);
      expect(adds!.outputs).toEqual([faders()[1]]);
      const change = start + 2 * BAR;
      expect(adds!.gain.at(change - STEP)).toBe(0);
      expect(adds!.gain.at(change - STEP / 2)).toBeCloseTo(0.5);
      expect(adds!.gain.at(change)).toBeCloseTo(1);
      run(1);
      music.update({ ...danger, boss: "alive" });
      run(12);
      expect(adds!.gain.at(audio.currentTime)).toBeCloseTo(1);
      expect(layer()).toHaveLength(2);
    });

    it("sound at once when the fight opens with the boss", async () => {
      const { audio, layer, music, prepare } = fixture();
      music.update(FLIGHT);
      await prepare();
      music.update({ ...danger, boss: "engaged" });
      const { adds, loop } = boss(layer);
      expect([loop!.startAt, loop!.offset]).toEqual([audio.currentTime, LOOP.lead]);
      expect(adds!.gain.at(audio.currentTime)).toBe(1);
    });

    it("wait for their loop, then join at the start of a bar", async () => {
      const { audio, layer, music, render, run } = fixture();
      music.update(FLIGHT);
      await render(0);
      run(0.25);
      music.update({ ...danger, boss: "engaged" });
      const start = audio.currentTime;
      expect(layer()).toHaveLength(1);
      await render(1);
      expect(layer()).toHaveLength(1);
      run(0.25);
      const { adds, loop } = boss(layer);
      const elapsed = audio.currentTime - start;
      expect(loop!.offset).toBeCloseTo(LOOP.lead + (elapsed % LOOP.length), 9);
      const change = start + Math.ceil((elapsed + STEP) / BAR) * BAR;
      expect(adds!.gain.at(change - STEP)).toBe(0);
      expect(adds!.gain.at(change)).toBeCloseTo(1);
    });

    it.each([
      ["the boss falls", { ...danger, boss: null }],
      ["another flight starts", { ...danger, boss: "alive", flight: {} }],
    ] as const)("give way at the start of a bar once %s", async (_, view) => {
      const { audio, layer, music, prepare, run } = fixture();
      music.update(FLIGHT);
      await prepare();
      music.update({ ...danger, boss: "engaged" });
      const start = audio.currentTime;
      run(6);
      music.update(view);
      const { adds } = boss(layer);
      const change = start + 4 * BAR;
      expect(adds!.gain.at(change - STEP)).toBe(1);
      expect(adds!.gain.at(change - STEP / 2)).toBeCloseTo(0.5);
      expect(adds!.gain.at(change)).toBeCloseTo(0);
      run(14);
      expect(adds!.gain.at(audio.currentTime)).toBe(0);
      expect(layer()).toHaveLength(2);
    });

    it("do not return for a later fight without the boss", async () => {
      const { layer, music, prepare, run } = fixture();
      music.update(FLIGHT);
      await prepare();
      music.update({ ...danger, boss: "engaged" });
      run(1);
      music.update({ ...FLIGHT, boss: "alive" });
      run(9.25);
      music.update({ ...FLIGHT, boss: "alive" });
      expect(layer()).toHaveLength(2);
      music.update({ ...danger, boss: "alive" });
      run(6);
      expect(layer()).toHaveLength(3);
    });
  });

  it("cross-fades places over 2 s, dropping the layer over 1 s", async () => {
    const { audio, faders, layer, level, music, prepare, run } = fixture();
    music.update(FLIGHT);
    await prepare();
    music.update(danger);
    run(4);
    const [bed, tension] = faders();
    music.update(START);
    expect(layer()[0]!.stopAt).toBe(audio.currentTime + 1);
    const next = faders()[2]!;
    run(0.5);
    expect([bed!, tension!, next].map(level)).toEqual([0.75, 0.5, 0.25]);
    run(1.5);
    expect(level(next)).toBe(1);
    expect(faders()).toEqual([next]);
    expect(layer()).toHaveLength(1);
  });

  it("stops the layer with the page hidden and starts it again on bar 1", async () => {
    const { audio, layer, music, prepare, renders, run } = fixture();
    music.update(FLIGHT);
    await prepare();
    music.update(danger);
    run(4);
    music.update({ ...danger, hidden: true });
    run(2.25);
    // The music gain, the output stage and its limiter, and the fader over all music.
    expect(audio.live).toEqual(audio.nodes.slice(0, 4));
    run(5);
    music.update(danger);
    expect(layer()).toHaveLength(2);
    expect([layer()[1]!.startAt, layer()[1]!.offset]).toEqual([audio.currentTime, LOOP.lead]);
    expect(renders).toHaveLength(2);
  });

  it("eases all music under a cover and under the critical shield cue", () => {
    const { level, music, output, run } = fixture();
    music.update(FLIGHT);
    run(2);
    const covered = { ...FLIGHT, covered: true };
    music.update(covered);
    run(0.15);
    expect(level(output())).toBeCloseTo(0.8);
    run(0.15);
    expect(level(output())).toBeCloseTo(0.6);
    music.update(FLIGHT);
    run(0.3);
    expect(level(output())).toBeCloseTo(0.8);
    run(0.3);
    expect(level(output())).toBeCloseTo(1);

    music.duck(0.37);
    run(0.1);
    expect(level(output())).toBeCloseTo(0.5);
    run(0.27);
    expect(level(output())).toBeCloseTo(0.5);
    run(0.3);
    expect(level(output())).toBeCloseTo(0.75);
    run(0.3);
    expect(level(output())).toBeCloseTo(1);
  });

  it.each([
    ["hidden", 0.05],
    ["off", 0.2],
  ] as const)("stops when %s, schedules nothing, then resumes the bed over 1 s", (how, out) => {
    const { audio, faders, level, music, pads, run } = fixture();
    const stop = (stopped: boolean) => {
      music.enabled = how !== "off" || !stopped;
      music.update({ ...FLIGHT, danger: true, hidden: how === "hidden" && stopped });
    };
    stop(false);
    run(14);
    const [bed] = faders();
    stop(true);
    run(out / 2);
    expect(level(bed!)).toBeCloseTo(0.5);
    run(out / 2);
    const scheduled = audio.sources.length;
    expect(faders()).toEqual([]);
    run(5);
    expect(audio.sources).toHaveLength(scheduled);
    expect(vi.getTimerCount()).toBe(0);

    stop(false);
    // 14 s in, the second chord is sounding.
    expect(pads().at(-8)!.frequency.value).toBe(pitch("E2"));
    run(0.5);
    expect(level(faders()[0]!)).toBeCloseTo(0.5);
    run(0.5);
    expect(level(faders()[0]!)).toBe(1);
  });

  it.each([false, true])(
    "returns from an interruption over 1 s, hidden meanwhile: %s",
    (hidden) => {
      const { audio, faders, level, music, pads, run } = fixture();
      audio.onstatechange = music.sync;
      music.update({ ...FLIGHT, danger: true });
      run(14);
      audio.setState("interrupted");
      expect(faders()).toEqual([]);
      expect(vi.getTimerCount()).toBe(0);
      if (hidden) {
        music.update({ ...FLIGHT, hidden: true });
        music.update(FLIGHT);
      }
      audio.setState("running");
      expect(faders()[0]!.gain.at(14)).toBe(0);
      expect(pads().at(-8)!.frequency.value).toBe(pitch("E2"));
      run(0.5);
      expect(level(faders()[0]!)).toBeCloseTo(0.5);
      run(0.5);
      expect(level(faders()[0]!)).toBe(1);
    },
  );

  it("leaves nothing fading when audio stops just after the page hides", () => {
    const { audio, faders, music, run } = fixture();
    audio.onstatechange = music.sync;
    music.update(FLIGHT);
    run(2);
    music.update({ ...FLIGHT, hidden: true });
    audio.setState("interrupted");
    expect(faders()).toEqual([]);
  });

  it("cuts a cross-fade short when turned off", () => {
    const { faders, music, run } = fixture();
    music.update(FLIGHT);
    run(3);
    music.update(START);
    run(0.25);
    music.enabled = false;
    run(0.25);
    expect(faders()).toEqual([]);
  });
});

describe("music beside sound effects", () => {
  function sharedFixture() {
    const contexts: FakeAudio[] = [];
    vi.stubGlobal(
      "AudioContext",
      class extends FakeAudio {
        constructor() {
          super();
          this.state = "suspended";
          contexts.push(this);
        }
      },
    );
    const sound = new FeedbackSound();
    const page = new EventTarget();
    const visibility = Object.assign(new EventTarget(), { visibilityState: "visible" });
    return {
      contexts,
      gesture: () => page.dispatchEvent(new Event(AUDIO_UNLOCK_EVENTS[0])),
      launch: () => sound.keepRunning(page, visibility as unknown as Document),
      show(visible: boolean) {
        visibility.visibilityState = visible ? "visible" : "hidden";
        visibility.dispatchEvent(new Event("visibilitychange"));
      },
      sound,
    };
  }

  it.each(["music", "sound"] as const)(
    "opens or resumes audio on the press that turns %s on",
    (setting) => {
      const { contexts, gesture, launch, show, sound } = sharedFixture();
      const turn = (on: boolean) => {
        (setting === "music" ? sound.music : sound).enabled = on;
      };
      sound.enabled = sound.music.enabled = false;
      sound.music.update(START);
      launch();
      gesture();
      expect(contexts).toEqual([]);
      turn(true);
      expect(contexts).toHaveLength(1);
      const audio = contexts[0]!;
      expect(audio.state).toBe("running");
      sound.playCue("achievement");
      expect(audio.sources).toHaveLength(setting === "music" ? 8 : 4);

      // No gesture follows the press before the page leaves and returns.
      show(false);
      audio.setState("interrupted");
      show(true);
      expect(audio.state).toBe("running");

      turn(false);
      audio.setState("interrupted");
      gesture();
      expect(audio.state).toBe("interrupted");
      turn(true);
      expect(audio.state).toBe("running");
      expect(contexts).toHaveLength(1);
    },
  );

  it("resumes an interrupted context as the page shows", () => {
    const { contexts, gesture, launch, show, sound } = sharedFixture();
    launch();
    sound.music.update(FLIGHT);
    gesture();
    const audio = contexts[0]!;
    const before = audio.sources.length;
    show(false);
    audio.setState("interrupted");
    expect(audio.state).toBe("interrupted");
    show(true);
    expect(audio.state).toBe("running");
    expect(audio.sources.length).toBeGreaterThan(before);
  });

  it("opens with the first gesture on one shared context, with Sound effects off", () => {
    const { contexts, gesture, launch, sound } = sharedFixture();
    launch();
    sound.enabled = false;
    sound.music.update(START);
    expect(contexts).toEqual([]);
    gesture();
    // No frame follows: the start screen's game loop may be asleep.
    expect(contexts).toHaveLength(1);
    const [audio] = contexts;
    const bed = audio!.sources.length;
    expect(bed).toBe(8);
    sound.playCue("achievement");
    expect(audio!.sources).toHaveLength(bed);
    sound.enabled = true;
    sound.playCue("achievement");
    expect(audio!.sources).toHaveLength(bed + 4);
    sound.enabled = false;
    expect(audio!.sources.slice(0, bed).every(({ outputs }) => outputs.length > 0)).toBe(true);
    // The cut cues are released once faded.
    vi.advanceTimersByTime(200);
    sound.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves the cues playing with Music off, and ducks only under a cue that sounds", () => {
    const { contexts, gesture, launch, sound } = sharedFixture();
    launch();
    sound.music.enabled = false;
    sound.music.update(FLIGHT);
    gesture();
    const audio = contexts[0]!;
    expect(audio.sources).toEqual([]);
    sound.playCue("achievement");
    expect(audio.sources).toHaveLength(4);

    sound.music.enabled = true;
    const level = audio.nodes.find(({ gain }) => gain.value === MUSIC_GAIN)!;
    const output = audio.nodes.find(({ outputs }) => outputs[0] === level)!;
    sound.enabled = false;
    sound.playFlight([], { criticalShield: true });
    expect(output.gain.at(0.2)).toBe(1);
    sound.enabled = true;
    sound.playFlight([], { criticalShield: true });
    expect(output.gain.at(0.2)).toBe(0.5);
    expect(output.gain.at(0.37)).toBeCloseTo(0.5);
    expect(output.gain.at(0.97)).toBeCloseTo(1);
  });
});
