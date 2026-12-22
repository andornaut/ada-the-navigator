import { readFileSync } from "node:fs";

import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FakeAudio, type FakeNode } from "../testing/fakeAudio.ts";
import { markdownSection, markdownTable, tableRecords } from "../testing/markdownTable.ts";
import { FeedbackSound } from "./index.ts";
import { LOOKAHEAD, Music, type MusicView } from "./music.ts";
import { BEDS, LAYER, LAYER_PARTS, pitch } from "./musicScores.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const SPEC = readFileSync(new URL("../../art/music.md", import.meta.url), "utf8");
const FLIGHT: MusicView = {
  boss: false,
  covered: false,
  danger: false,
  hidden: false,
  place: "sunflower",
};
const START: MusicView = { ...FLIGHT, place: "startup" };
const SILENT: MusicView = { ...FLIGHT, place: undefined };

function fixture(random = () => 1) {
  const audio = new FakeAudio();
  const music = new Music(
    () => (audio.state === "running" ? (audio as unknown as AudioContext) : undefined),
    () => ({}) as AudioBuffer,
    random,
  );
  /** Moves the clock in timer-sized steps, as an idle game loop leaves it. */
  const run = (seconds: number) => {
    const end = audio.currentTime + seconds;
    while (audio.currentTime < end) {
      audio.advanceTo(Math.min(end, audio.currentTime + 0.25));
      vi.advanceTimersByTime(250);
    }
  };
  const isPad = (node: FakeNode) => node.detune.value !== 0;
  const melody = () =>
    audio.sources.filter(
      (node) => node.kind === "wave" && node.type === "sine" && !node.frequency.events.length,
    );
  const pads = () => audio.sources.filter(isPad);
  /** The encounter layer's notes: percussion and undetuned triangles. */
  const layer = () =>
    audio.sources.filter(
      (node) => !isPad(node) && (node.type !== "sine" || node.kind === "buffer"),
    );
  const output = () => audio.nodes.find(({ outputs }) => outputs[0] === audio.destination)!;
  /** Each bed or layer's fader, oldest first. */
  const faders = () => audio.nodes.filter(({ outputs }) => outputs[0] === output());
  const level = (node: FakeNode) => node.gain.at(audio.currentTime);
  return { audio, faders, layer, level, melody, music, output, pads, run };
}

describe("music scores", () => {
  const table = (heading: string, ...columns: string[]) =>
    tableRecords(markdownTable(markdownSection(SPEC, heading), ...columns));

  it("match Art's bed tables and melodies", () => {
    for (const [bed, name] of [
      ["startup", "Startup"],
      ["sunflower", "Sunflower"],
    ] as const) {
      const score = BEDS[bed];
      const row = table("## Beds", "Bed", "Chord length").find(({ Bed }) => Bed === name)!;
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
    }
    const steps = table("### Melodies", "Steps").flatMap(({ Notes }) => Notes!.split(", "));
    const played = steps.map(() => ".");
    BEDS.sunflower.melody.forEach(({ at, note }) => (played[at / 1.25] = note));
    expect(played).toEqual(steps);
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
  });

  it("match Art's encounter and boss parts", () => {
    const rows = Object.fromEntries(
      table("## Encounter layer", "Part").map((row) => [row.Part, row]),
    );
    const list = (values: readonly (number | string)[]) => values.join(", ");
    const { boss, encounter } = LAYER_PARTS;
    expect(rows.Ostinato!["Steps in each 16"]).toBe(`${list(LAYER.ostinato.notes)}, twice`);
    expect(rows.Ostinato!.Encounter).toBe(
      `${LAYER.ostinato.gain}, octave ${LAYER.ostinato.octaveGain}`,
    );
    expect(rows.Drum!["Steps in each 16"]).toBe(list(encounter.drum));
    expect(rows.Drum!.Encounter).toBe(String(LAYER.drum.gain));
    expect(rows.Drum!.Boss).toBe(
      `Adds steps ${boss.drum.filter((step) => !(encounter.drum as readonly number[]).includes(step)).join(" and ")}`,
    );
    expect(rows["Drum click"]!.Encounter).toBe(String(LAYER.click.gain));
    expect(rows.Shaker!.Encounter).toBe(String(LAYER.shaker.gain));
    expect([encounter.shaker.length, boss.shaker.length]).toEqual([8, 16]);
    expect(rows.Stab!["Steps in each 16"]).toBe(list(boss.stab));
    expect(rows.Stab!.Boss).toBe(`${LAYER.stab.gain} a note`);
    expect(LAYER.step).toBe(60 / 96 / 2);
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
    expect(audio.level(chord, 3)).toBeCloseTo(0.00115, 8);
    expect(audio.level(chord, 1.5)).toBeCloseTo(0.00115 * Math.SQRT1_2, 5);
    const note = melody()[1]!;
    expect([note.startAt, note.frequency.value]).toEqual([2.5, pitch("B4")]);
    expect(audio.level(note, 2.52)).toBeCloseTo(0.0034, 8);
    expect(audio.level(note, 3.92)).toBeCloseTo(0.0034 * 0.001, 8);
    expect(note.stopAt).toBeCloseTo(3.92, 8);
  });

  it("starts nothing more than a second ahead and releases every node that ends", () => {
    const { audio, music, run } = fixture();
    music.update({ ...FLIGHT, boss: true, danger: true });
    let seen = 0;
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
    expect(seen).toBeGreaterThan(3000);
    expect(most).toBeLessThan(130);
    music.update(SILENT);
    run(2.25);
    expect(audio.live).toEqual([audio.nodes[0]]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("drops the notes a stall passed and joins the current chord", () => {
    const { audio, layer, melody, music, pads, run } = fixture();
    music.update({ ...FLIGHT, danger: true });
    run(1);
    const before = audio.sources.length;
    audio.advanceTo(95);
    music.sync();
    const fresh = audio.sources.slice(before);
    expect(fresh.every(({ startAt }) => startAt >= 95 && startAt < 96)).toBe(true);
    // Chord 2 of loop 3 runs from 90 to 100 s, and the layer stays on its grid.
    const joined = pads().filter((node) => fresh.includes(node));
    expect(joined).toHaveLength(8);
    expect(joined[0]!.frequency.value).toBe(pitch("E2"));
    expect(joined[0]!.stopAt).toBe(103);
    const steps = layer().filter((node) => fresh.includes(node));
    expect(steps.every(({ startAt }) => (startAt / 0.3125) % 1 === 0)).toBe(true);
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
  it("fades the layer in from step 1, holds and fades it after danger, and resumes a fading one", () => {
    const { audio, faders, layer, level, music, run } = fixture();
    music.update(FLIGHT);
    run(5.1);
    expect(layer()).toEqual([]);
    music.update({ ...FLIGHT, danger: true });
    const [bed, tension] = faders();
    const ease = audio.nodes.find(({ outputs }) => outputs[0] === bed)!;
    expect(layer()[0]!.startAt).toBe(5.3125);
    expect(layer()[0]!.frequency.value).toBe(pitch("E3"));
    run(0.5);
    expect(level(tension!)).toBeCloseTo(0.5);
    expect(level(ease)).toBeCloseTo(0.9);
    run(0.5);
    expect([level(tension!), level(ease)]).toEqual([1, 0.8]);

    music.update(FLIGHT);
    run(3);
    expect([level(tension!), level(ease)]).toEqual([1, 0.8]);
    run(3);
    expect(level(tension!)).toBeCloseTo(0.5);
    expect(level(ease)).toBeCloseTo(0.9);

    music.update({ ...FLIGHT, danger: true });
    expect(level(tension!)).toBeCloseTo(0.5);
    run(1);
    expect(level(tension!)).toBe(1);
    expect(faders()).toEqual([bed, tension]);

    music.update(FLIGHT);
    run(9.25);
    expect(faders()).toEqual([bed]);
    expect(level(ease)).toBe(1);
    music.update({ ...FLIGHT, danger: true });
    expect(faders()).toHaveLength(2);
  });

  it("changes to the boss parts at step 1 and keeps them for the whole fight", () => {
    const { audio, music, run } = fixture();
    const danger = { ...FLIGHT, danger: true };
    music.update(danger);
    run(2);
    music.update({ ...danger, boss: true });
    run(1);
    music.update(danger);
    run(12);
    const stabs = audio.sources.filter(
      (node) => node.frequency.value === pitch("B3") && !node.detune.value,
    );
    const steps = stabs.map(({ startAt }) => startAt / 0.3125 + 1);
    expect(steps.slice(0, 4)).toEqual([17, 20, 23, 27]);
    expect(steps[4]).toBe(33);
  });

  it("cross-fades places over 2 s, dropping the layer over 1 s", () => {
    const { faders, layer, level, music, run } = fixture();
    music.update({ ...FLIGHT, danger: true });
    run(4);
    const [bed, tension] = faders();
    const notes = layer().length;
    music.update(START);
    const next = faders()[2]!;
    run(0.5);
    expect([bed!, tension!, next].map(level)).toEqual([0.75, 0.5, 0.25]);
    run(1.5);
    expect(level(next)).toBe(1);
    expect(faders()).toEqual([next]);
    expect(layer()).toHaveLength(notes);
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
    sound.keepRunning(page);
    return {
      contexts,
      gesture: () => page.dispatchEvent(new Event(AUDIO_UNLOCK_EVENTS[0])),
      sound,
    };
  }

  it("opens with the first gesture on one shared context, with Sound effects off", () => {
    const { contexts, gesture, sound } = sharedFixture();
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
    sound.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves the cues playing with Music off, and ducks only under a cue that sounds", () => {
    const { contexts, gesture, sound } = sharedFixture();
    sound.music.enabled = false;
    sound.music.update(FLIGHT);
    gesture();
    const audio = contexts[0]!;
    expect(audio.sources).toEqual([]);
    sound.playCue("achievement");
    expect(audio.sources).toHaveLength(4);

    sound.music.enabled = true;
    const output = audio.nodes.find(
      (node) =>
        node.kind === "gain" &&
        node.outputs[0] === audio.destination &&
        !node.gain.events.length &&
        node !== audio.sources[0]!.outputs[0]!.outputs[0],
    )!;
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
