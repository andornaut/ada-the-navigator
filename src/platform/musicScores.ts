// art/music.md "Voices", "Beds" and "Encounter layer". Times are in seconds, pitches in Hz and
// gains are linear peaks at the output.

const SEMITONES = { A: 9, B: 11, C: 0, D: 2, E: 4, F: 5, G: 7 };

/** A note such as C4 or F#4 in equal temperament, A4 at 440 Hz. */
export function pitch(note: string): number {
  const sharp = note[1] === "#" ? 1 : 0;
  const semitone = SEMITONES[note[0] as keyof typeof SEMITONES] + sharp;
  return 440 * 2 ** ((semitone - 9) / 12 + Number(note.slice(1 + sharp)) - 4);
}

export interface MelodyNote {
  readonly at: number;
  readonly note: string;
  /** Notes sharing a phrase drop out together. */
  readonly phrase?: string;
}

export interface BedScore {
  readonly chordLength: number;
  /** Four pad notes a chord, and as many chords as fill the loop. */
  readonly chords: readonly (readonly string[])[];
  /** Semitones the encounter layer's notes move by here, or null where danger adds no layer. */
  readonly encounter: number | null;
  readonly melody: readonly MelodyNote[];
  readonly melodyAttack: number;
  readonly melodyGain: number;
  readonly melodyRelease: number;
  readonly padGain: number;
  readonly padLowpass: number;
}

const MELODY_STEP = 1.25;

const steps = (row: string, step = MELODY_STEP): MelodyNote[] =>
  row.split(" ").flatMap((note, index) => (note === "." ? [] : [{ at: index * step, note }]));

/** What all music plays at, beside the cues (art/music.md "Voices"). */
export const MUSIC_GAIN = 1.41;

export const BEDS = {
  andromeda: {
    chordLength: 10,
    chords: [
      ["D3", "A3", "E4", "F#4"],
      ["B2", "F#3", "A3", "D4"],
      ["E3", "B3", "E4", "G#4"],
      ["A2", "E3", "C#4", "F#4"],
    ],
    encounter: 7,
    melody: steps(
      "D4 F#4 A4 . E5 . . . " +
        "B4 . A4 F#4 . D4 . . " +
        "E4 G#4 B4 . E5 . F#5 . " +
        "C#5 . A4 . E4 . . .",
    ),
    melodyAttack: 0.04,
    melodyGain: 0.0034,
    melodyRelease: 1.8,
    padGain: 0.00115,
    padLowpass: 1200,
  },
  cartwheel: {
    chordLength: 10,
    chords: [
      ["A2", "E3", "A3", "C4"],
      ["D3", "A3", "C4", "F#4"],
      ["A2", "E3", "G3", "C4"],
      ["E2", "B2", "G3", "D4"],
    ],
    encounter: 5,
    melody: steps(
      "A4 . . E4 G4 . A4 . " +
        ". F#4 . D4 . . F#4 . " +
        "A4 . C5 . B4 G4 . . " +
        "E4 . G4 . B4 . . .",
    ),
    melodyAttack: 0.012,
    melodyGain: 0.0036,
    melodyRelease: 1.1,
    padGain: 0.0012,
    padLowpass: 1000,
  },
  earth: {
    chordLength: 8,
    chords: [
      ["F2", "C3", "A3", "E4"],
      ["E2", "B2", "G3", "D4"],
      ["D3", "A3", "C4", "F4"],
      ["C3", "G3", "C4", "E4"],
    ],
    encounter: null,
    melody: steps(
      "A4 . C5 . G4 . . E4 " +
        ". G4 . B4 . . G4 . " +
        "F4 . A4 . C5 . . A4 " +
        "G4 . C5 . D5 . E5 .",
      1,
    ),
    melodyAttack: 0.04,
    melodyGain: 0.0036,
    melodyRelease: 1.8,
    padGain: 0.00115,
    padLowpass: 1000,
  },
  needle: {
    chordLength: 10,
    chords: [
      ["F#2", "C#3", "A3", "E4"],
      ["D3", "A3", "C#4", "F#4"],
      ["A2", "E3", "B3", "C#4"],
      ["E3", "B3", "E4", "G#4"],
    ],
    encounter: 2,
    melody: steps(
      "C#5 F#4 . A4 C#5 F#4 . . " +
        "D5 F#4 . A4 C#5 . A4 . " +
        "E5 A4 . B4 C#5 A4 . . " +
        "B4 E4 . G#4 B4 . . .",
    ),
    melodyAttack: 0.008,
    melodyGain: 0.0034,
    melodyRelease: 0.8,
    padGain: 0.00105,
    padLowpass: 1300,
  },
  phantom: {
    chordLength: 12.5,
    chords: [
      ["C#3", "G#3", "B3", "E4"],
      ["A2", "E3", "G#3", "C#4"],
      ["D3", "A3", "C#4", "F#4"],
      ["F#2", "C#3", "A3", "E4"],
    ],
    encounter: -3,
    melody: steps(
      "G#4 . . . E4 . . . " +
        ". . . . C#5 . . . " +
        "G#4 . . . A4 . . . " +
        "F#4 . . D4 . . . . " +
        "E4 . . C#4 . . . .",
    ),
    melodyAttack: 0.4,
    melodyGain: 0.0034,
    melodyRelease: 3.5,
    padGain: 0.0013,
    padLowpass: 700,
  },
  startup: {
    chordLength: 8,
    chords: [
      ["C3", "G3", "D4", "E4"],
      ["A2", "E3", "C4", "G4"],
      ["F2", "C3", "A3", "G4"],
      ["G2", "D3", "B3", "A4"],
    ],
    encounter: null,
    melody: [
      { at: 1, note: "G4" },
      { at: 2, note: "C5" },
      { at: 3, note: "D5" },
      { at: 4, note: "E5" },
      { at: 17, note: "E5", phrase: "answer" },
      { at: 18, note: "D5", phrase: "answer" },
      { at: 19, note: "A4", phrase: "answer" },
      { at: 20, note: "C5", phrase: "answer" },
    ],
    melodyAttack: 0.06,
    melodyGain: 0.0042,
    melodyRelease: 2.2,
    padGain: 0.00125,
    padLowpass: 900,
  },
  sunflower: {
    chordLength: 10,
    chords: [
      ["G2", "D3", "B3", "E4"],
      ["E2", "B2", "G3", "D4"],
      ["C3", "G3", "B3", "E4"],
      ["D3", "A3", "D4", "G4"],
    ],
    encounter: 0,
    melody: steps(
      "G4 . B4 D5 . E5 . B4 " +
        "A4 . G4 . D5 . . A4 " +
        ". B4 . G4 E4 . G4 . " +
        "A4 . D5 B4 . . A4 .",
    ),
    melodyAttack: 0.02,
    melodyGain: 0.0034,
    melodyRelease: 1.4,
    padGain: 0.00115,
    padLowpass: 1100,
  },
  whirlpool: {
    chordLength: 10,
    chords: [
      ["D3", "A3", "C4", "F4"],
      ["C3", "G3", "D4", "E4"],
      ["G2", "D3", "B3", "E4"],
      ["A2", "E3", "C4", "G4"],
    ],
    encounter: -2,
    melody: steps(
      "D5 . A4 C5 . F4 . . " +
        "E4 . G4 C5 . . G4 . " +
        "B4 . D5 G4 . . E4 . " +
        "C5 . A4 E4 . G4 . .",
    ),
    melodyAttack: 0.25,
    melodyGain: 0.0034,
    melodyRelease: 3,
    padGain: 0.00125,
    padLowpass: 800,
  },
} as const satisfies Record<string, BedScore>;

export type MusicPlace = keyof typeof BEDS;

export const PAD = { detune: 4, fade: 3 };

/** Each repeat is one echo time after the last, at its share of the note's gain. */
export const ECHO = { delay: 0.47, repeats: [0.3, 0.12, 0.048, 0.019] };

/** The chance that a melody phrase drops out of each loop after the first. */
export const DROP_CHANCE = 0.25;

/** The level a decay ends at, as a share of its peak. */
export const DECAY_FLOOR = 0.001;

/** A horn note: its pitch, its first step in the bar and its length in steps. */
type HornNote = readonly [note: string, step: number, steps: number];

interface OrchestraBar {
  readonly chord: readonly [string, string, string];
  readonly horns: readonly HornNote[];
  readonly root: string;
  /** One note a step, played four times. */
  readonly run: readonly [string, string, string, string];
}

const BARS: readonly OrchestraBar[] = [
  {
    chord: ["E3", "G3", "B3"],
    horns: [
      ["E3", 1, 3],
      ["E3", 4, 3],
      ["G3", 7, 2],
      ["B3", 9, 8],
    ],
    root: "E3",
    run: ["E4", "G4", "B4", "G4"],
  },
  {
    chord: ["E3", "G3", "B3"],
    horns: [
      ["B3", 9, 2],
      ["A3", 11, 2],
      ["G3", 13, 4],
    ],
    root: "E3",
    run: ["E4", "G4", "B4", "G4"],
  },
  {
    chord: ["C3", "G3", "E4"],
    horns: [
      ["E3", 1, 6],
      ["G3", 7, 2],
      ["C4", 9, 8],
    ],
    root: "C3",
    run: ["E4", "G4", "C5", "G4"],
  },
  {
    chord: ["D3", "A3", "F#4"],
    horns: [
      ["A3", 1, 6],
      ["F#3", 7, 2],
      ["D3", 9, 8],
    ],
    root: "D3",
    run: ["F#4", "A4", "D5", "A4"],
  },
  {
    chord: ["E3", "B3", "G4"],
    horns: [
      ["E3", 1, 3],
      ["G3", 4, 3],
      ["B3", 7, 2],
      ["E4", 9, 8],
    ],
    root: "E3",
    run: ["E4", "G4", "B4", "G4"],
  },
  {
    chord: ["G3", "B3", "D4"],
    horns: [
      ["D4", 1, 6],
      ["B3", 7, 2],
      ["G3", 9, 8],
    ],
    root: "G3",
    run: ["D4", "G4", "B4", "G4"],
  },
  {
    chord: ["A3", "C4", "E4"],
    horns: [
      ["A3", 1, 3],
      ["C4", 4, 3],
      ["E4", 7, 10],
    ],
    root: "A3",
    run: ["E4", "A4", "C5", "A4"],
  },
  {
    chord: ["B2", "F#3", "D#4"],
    horns: [
      ["D#4", 1, 8],
      ["B3", 9, 4],
      ["F#3", 13, 4],
    ],
    root: "B2",
    run: ["F#4", "B4", "D#5", "B4"],
  },
];

/** The encounter layer's orchestra: Sunflower's notes, which each galaxy moves. */
export const ORCHESTRA = {
  accents: [1, 4, 7, 11, 13],
  bars: BARS,
  hall: { attack: 0.012, decay: 0.28, length: 1.5, level: 0.35, lowpass: 2600 },
  horn: {
    /** Each sawtooth's cents and share of the gain. */
    saws: [
      [0, 0.565],
      [3.5, 0.377],
    ],
    sine: 0.35,
    /** The level at the note's start and release; it reaches 1 at half the hold. */
    swell: 0.75,
  },
  parts: {
    chord: { attack: 0.18, gain: 0.00068, holdLess: 0.12, lowpass: 1200, release: 0.35 },
    high: { attack: 0.5, gain: 0.00084, holdLess: 0.2, lowpass: 2300, release: 0.3 },
    horns: {
      attack: 0.045,
      gain: 0.00199,
      holdLess: 0.05,
      lowpass: 650,
      octaveGain: 0.001,
      release: 0.16,
    },
    low: {
      accent: 0.00354,
      attack: 0.022,
      gain: 0.00204,
      hold: 0.148,
      lowpass: 850,
      release: 0.07,
    },
    racing: {
      accent: 0.00163,
      attack: 0.022,
      gain: 0.00094,
      hold: 0.079,
      lowpass: 1700,
      release: 0.06,
    },
    timpani: {
      bossGain: 0.00393,
      /** A step only boss fights play, and its share of the boss gain. */
      bossSteps: [[11, 0.5]],
      gain: 0.00314,
      /** Each step and its share of the gain. */
      steps: [
        [1, 1],
        [7, 0.65],
        [9, 0.8],
        [13, 0.6],
        [15, 0.6],
      ],
    },
  },
  step: 15 / 152,
  steps: 16,
  strings: {
    detune: [-8, 0, 8],
    share: 0.314,
    vibrato: { depth: 3.8, from: 0.3, rate: 5.1, to: 1.3 },
  },
  timpani: {
    attack: 0.012,
    end: 1.6,
    fade: 0.2,
    /** A lower pitch plays an octave higher. */
    floor: 60,
    /** Each sine's multiple of the pitch, share of the gain and decay time constant. */
    partials: [
      [1, 1, 0.5],
      [1.5, 0.5, 0.32],
      [1.99, 0.3, 0.22],
      [2.44, 0.12, 0.12],
    ],
    settle: 0.05,
    sharp: 1.012,
  },
} as const;

/** Levels and fade times from art/music.md "Switching". */
export const SWITCHING = {
  coverIn: 0.3,
  coverLevel: 0.6,
  coverOut: 0.6,
  cueIn: 0.05,
  cueLevel: 0.5,
  cueOut: 0.6,
  dangerBedLevel: 0.2,
  dangerHold: 3,
  dangerIn: 0.6,
  dangerOut: 6,
  hide: 0.05,
  layerPlaceOut: 1,
  off: 0.2,
  on: 1,
  place: 2,
};
