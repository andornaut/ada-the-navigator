import { readFileSync } from "node:fs";

import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FakeAudio, type FakeNode } from "../testing/fakeAudio.ts";
import { markdownSection, markdownTable, tableRecords } from "../testing/markdownTable.ts";
import { FeedbackSound } from "./index.ts";
import { LOOKAHEAD, Music, type MusicView } from "./music.ts";
import { BEDS, type BedScore, type MusicPlace, pitch } from "./musicScores.ts";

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

const NOISE = {} as AudioBuffer;

function fixture(random = () => 1) {
  const audio = new FakeAudio();
  const music = new Music(
    () => (audio.state === "running" ? (audio as unknown as AudioContext) : undefined),
    () => NOISE,
    () => {},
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
    expect(audio.level(chord, 3)).toBeCloseTo(0.00115, 8);
    expect(audio.level(chord, 1.5)).toBeCloseTo(0.00115 * Math.SQRT1_2, 5);
    const note = melody()[1]!;
    expect([note.startAt, note.frequency.value]).toEqual([2.5, pitch("B4")]);
    expect(audio.level(note, 2.52)).toBeCloseTo(0.0034, 8);
    expect(audio.level(note, 3.92)).toBeCloseTo(0.0034 * 0.001, 8);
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

  it.each(["Encounter", "Boss"] as const)(
    "plays every %s part at the documented steps, pitches, gains and shapes",
    (column) => {
      const voices = Object.fromEntries(
        tableRecords(markdownTable(markdownSection(SPEC, "## Voices"), "Voice")).map((row) => [
          row.Voice!,
          row,
        ]),
      );
      const parts = Object.fromEntries(
        tableRecords(markdownTable(markdownSection(SPEC, "## Encounter layer"), "Part")).map(
          (row) => [row.Part!, row],
        ),
      );
      const numbers = (cell: string) => (cell.match(/\d+(?:\.\d+)?/gu) ?? []).map(Number);
      const milliseconds = (cell: string) => Number(/(\d+) ms/u.exec(cell)![1]);
      const listed = (part: string) => numbers(parts[part]!["Steps in each 16"]!);
      const boss = column === "Boss";
      const drums = boss ? [...listed("Drum"), ...numbers(parts.Drum!.Boss!)] : listed("Drum");
      const all = Array.from({ length: 16 }, (_, index) => index + 1);
      const shakes = boss ? all : listed("Shaker");
      expect(parts.Shaker!.Boss).toBe("Every step");
      const accented = numbers(/outside steps ([^p]+) play/u.exec(SPEC)![1]!);
      const unaccented = Number(/play at ([\d.]+) of the gain/u.exec(SPEC)![1]);
      expect(accented).toHaveLength(4);

      // A row is step, wave, pitch, peak, attack, decay, floor and filter.
      const shape = (voice: string) => {
        const { Attack, Decay, Wave } = voices[voice]!;
        const lowpass = numbers(voices[voice]!["Low-pass"]!)[0];
        const band = /bandpass (\d+) Hz/u.exec(Wave!)?.[1];
        return [
          milliseconds(Attack!),
          milliseconds(Decay!),
          0.001,
          lowpass ? `lowpass ${lowpass}` : band ? `bandpass ${band}` : "",
        ];
      };
      const [from, to, glide] = numbers(voices.Drum!.Wave!);
      const [gain, octaveGain] = numbers(parts.Ostinato!.Encounter!);
      const notes = parts.Ostinato!["Steps in each 16"]!.split(", ").slice(0, 8);
      const stab = /Triangle pair, (\w\d) and (\w\d)/u.exec(voices.Stab!.Wave!)!.slice(1);
      const expected = [
        ...all.flatMap((step) => {
          const accent = accented.includes(step) ? 1 : unaccented;
          const note = pitch(notes[(step - 1) % 8]!);
          return [
            [step, "triangle", note, gain! * accent, ...shape("Ostinato")],
            [step, "triangle", note * 2, octaveGain! * accent, ...shape("Ostinato")],
          ];
        }),
        ...drums.flatMap((step) => [
          [
            step,
            "sine",
            `${from} to ${to} in ${glide}`,
            Number(parts.Drum!.Encounter),
            ...shape("Drum"),
          ],
          [step, "noise", "", Number(parts["Drum click"]!.Encounter), ...shape("Drum click")],
        ]),
        ...shakes.map((step) => [
          step,
          "noise",
          "",
          Number(parts.Shaker!.Encounter),
          ...shape("Shaker"),
        ]),
        ...(boss
          ? listed("Stab").flatMap((step) =>
              stab.map((note) => [
                step,
                "triangle",
                pitch(note),
                numbers(parts.Stab!.Boss!)[0],
                ...shape("Stab"),
              ]),
            )
          : []),
      ];

      const { audio, layer, music, output, run } = fixture();
      const round = (value: number) => Number(value.toFixed(6));
      const played: unknown[][] = [];
      let seen = 0;
      const collect = () => {
        const drumsAndLayer = audio.sources
          .slice(seen)
          .filter((node) => layer().includes(node) || node.frequency.events.length > 0);
        seen = audio.sources.length;
        for (const node of drumsAndLayer) {
          const step = node.startAt / 0.3125 + 1;
          const [envelope] = node.outputs;
          const [start, peak, floor] = envelope!.gain.events;
          expect(start).toEqual(["set", 0, node.startAt]);
          expect([peak![0], floor![0]]).toEqual(["linear", "exponential"]);
          expect(node.stopAt).toBe(floor![2]);
          const [next] = envelope!.outputs;
          const filtered = next!.kind === "filter";
          const fader = filtered ? next!.outputs[0]! : next!;
          expect(fader.outputs).toEqual([output()]);
          if (node.kind === "buffer") {
            expect(node.buffer).toBe(NOISE);
          }
          const [first, swept] = node.frequency.events;
          if (step <= 16) {
            played.push([
              step,
              node.kind === "buffer" ? "noise" : node.type,
              node.kind === "buffer"
                ? ""
                : swept
                  ? `${first![1]} to ${swept[1]} in ${round((swept[2] - node.startAt) * 1000)}`
                  : node.frequency.value,
              round(peak![1]),
              round((peak![2] - node.startAt) * 1000),
              round((floor![2] - peak![2]) * 1000),
              round(floor![1] / peak![1]),
              filtered ? `${next!.type} ${next!.frequency.value}` : "",
            ]);
          }
        }
      };
      music.update({ ...FLIGHT, boss: boss ? "engaged" : null, danger: true });
      collect();
      for (let tick = 0; tick < 20; tick++) {
        run(0.25);
        collect();
      }
      const sorted = (rows: unknown[][]) => rows.map((row) => row.join(" | ")).sort();
      expect(sorted(played)).toEqual(
        sorted(
          expected.map((row) =>
            row.map((cell, index) => (index === 3 ? round(Number(cell)) : cell)),
          ),
        ),
      );
    },
  );

  it("moves the ostinato, its octave and the stab, and no percussion, to fit the bed", () => {
    const frequencies = (place: MusicPlace) => {
      const { layer, music } = fixture();
      music.update({ ...FLIGHT, boss: "engaged", danger: true, place });
      return layer().map((node) => (node.kind === "buffer" ? 0 : node.frequency.value));
    };
    const home = frequencies("sunflower");
    const moved = frequencies("andromeda");
    expect(home.filter(Boolean).length).toBeGreaterThan(8);
    expect(moved).toHaveLength(home.length);
    moved.forEach((value, index) => expect(value).toBeCloseTo(home[index]! * 2 ** (7 / 12), 6));
    expect(frequencies("earth")).toEqual([]);
  });

  it("starts nothing more than a second ahead and releases every node that ends", () => {
    const { audio, music, run } = fixture();
    music.update({ ...FLIGHT, boss: "engaged", danger: true });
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
    music.update({ ...FLIGHT, hidden: true });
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

  it("holds the levels reached when danger ends during the fade-in", () => {
    const { audio, faders, level, music, run } = fixture();
    music.update({ ...FLIGHT, danger: true });
    run(0.5);
    music.update(FLIGHT);
    const [bed, tension] = faders();
    const ease = audio.nodes.find(({ outputs }) => outputs[0] === bed)!;
    for (const seconds of [1.5, 1.5]) {
      run(seconds);
      expect(level(tension!)).toBeCloseTo(0.5);
      expect(level(ease)).toBeCloseTo(0.9);
    }
    run(3);
    expect(level(tension!)).toBeCloseTo(0.25);
    expect(level(ease)).toBeCloseTo(0.95);
  });

  describe("boss parts", () => {
    const danger = { ...FLIGHT, danger: true };
    /** The steps, counted from the layer's first, that sound the boss's stab. */
    const stabs = (audio: FakeAudio) =>
      audio.sources
        .filter((node) => node.frequency.value === pitch("B3") && !node.detune.value)
        .map(({ startAt }) => startAt / 0.3125 + 1);

    it("start at step 1 and stay while the live boss breaks off", () => {
      const { audio, music, run } = fixture();
      music.update(danger);
      run(2);
      music.update({ ...danger, boss: "engaged" });
      run(1);
      music.update({ ...danger, boss: "alive" });
      run(12);
      expect(stabs(audio).slice(0, 5)).toEqual([17, 20, 23, 27, 33]);
    });

    it.each([
      ["the boss falls", { ...danger, boss: null }],
      ["another flight starts", { ...danger, boss: "alive", flight: {} }],
    ] as const)("give way to the encounter parts at step 1 once %s", (_, view) => {
      const { audio, music, run } = fixture();
      music.update({ ...danger, boss: "engaged" });
      run(6);
      music.update(view);
      run(14);
      expect(stabs(audio)).toEqual([1, 4, 7, 11, 17, 20, 23, 27]);
    });

    it("do not return for a later fight without the boss", () => {
      const { audio, music, run } = fixture();
      music.update({ ...danger, boss: "engaged" });
      run(1);
      music.update({ ...FLIGHT, boss: "alive" });
      run(9.25);
      music.update({ ...FLIGHT, boss: "alive" });
      const before = stabs(audio).length;
      music.update({ ...danger, boss: "alive" });
      run(6);
      expect(stabs(audio)).toHaveLength(before);
    });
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
