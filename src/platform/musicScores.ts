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

export const LAYER = {
  click: { attack: 0.004, bandpass: 850, decay: 0.045, gain: 0.0165 },
  drum: { attack: 0.008, decay: 0.2, from: 170, gain: 0.0128, glide: 0.12, to: 72 },
  ostinato: {
    accents: [1, 5, 9, 13],
    attack: 0.008,
    decay: 0.26,
    gain: 0.0098,
    lowpass: 1800,
    notes: ["E3", "E3", "G3", "E3", "A3", "E3", "G3", "D3"],
    octaveGain: 0.0072,
    unaccented: 0.73,
  },
  shaker: { attack: 0.004, bandpass: 4200, decay: 0.05, gain: 0.0063 },
  stab: { attack: 0.01, decay: 0.5, gain: 0.0063, lowpass: 1600, notes: ["B3", "E4"] },
  step: 0.3125,
  steps: 16,
};

/** The steps, counted from 1, that each part plays on in every 16. */
export const LAYER_PARTS = {
  boss: {
    drum: [1, 5, 7, 9, 13, 15],
    shaker: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
    stab: [1, 4, 7, 11],
  },
  encounter: { drum: [1, 5, 9, 13], shaker: [2, 4, 6, 8, 10, 12, 14, 16], stab: [] },
} as const satisfies Record<string, Record<"drum" | "shaker" | "stab", readonly number[]>>;

/** Levels and fade times from art/music.md "Switching". */
export const SWITCHING = {
  coverIn: 0.3,
  coverLevel: 0.6,
  coverOut: 0.6,
  cueIn: 0.05,
  cueLevel: 0.5,
  cueOut: 0.6,
  dangerBedLevel: 0.8,
  dangerHold: 3,
  dangerIn: 1,
  dangerOut: 6,
  hide: 0.05,
  layerPlaceOut: 1,
  off: 0.2,
  on: 1,
  place: 2,
};
