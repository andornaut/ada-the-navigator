import {
  type AudioKeeper,
  keepAudioRunning,
} from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import type { VisibilitySource } from "@andornaut/game-kit/runtime/web/pwa/dom/visibility";

import type { FeedbackKind } from "../art/index.ts";
import { ASTEROID_SIZES, type AsteroidSize } from "../data/asteroidCatalog.ts";
import type { EnemyActorKind } from "../data/enemyActors.ts";
import type { Missile } from "../data/weaponCatalog.ts";
import type { FlightAudio, MissileExplosion } from "../model/flight/index.ts";
import { Music } from "./music.ts";
import { LOWPASS_Q } from "./musicNodes.ts";
import { NoiseBuffers } from "./noiseBuffers.ts";
import { cutBus, outputBus } from "./outputStage.ts";
import { PhaserVoice } from "./phaserVoice.ts";
import { STEPPED_NOISES, type SteppedVoice } from "./steppedNoise.ts";
import { decayingGain, EDGES, playTone, type Tone } from "./tones.ts";
import { type WarpPhase, WarpVoice } from "./warpVoice.ts";

export type { Music } from "./music.ts";
export type { WarpPhase } from "./warpVoice.ts";

type ToneKind = Exclude<FeedbackKind, EventCue | HitKind | "squeak">;
// art/flight-sound.md "Loudness levels": each tone's start and end in Hz, and its gain.
const tones: Record<ToneKind, readonly [number, number, number]> = {
  credit: [520, 780, 0.0091],
  deposit: [440, 660, 0.0109],
  pickup: [520, 780, 0.0091],
  teleport: [160, 640, 0.025],
};

// art/flight-sound.md "Event cue voices", in Hz and ms:
// noise: start, filter frequency, gain, duration; sweep: start, from, to, gain, glide, fade.
type Voice =
  | readonly ["noise", number, number, number, number]
  | readonly ["sine" | "triangle", number, number, number, number, number, number];
const cueVoices = {
  achievement: [
    ["triangle", 0, 523, 523, 0.0077, 50, 100],
    ["triangle", 90, 659, 659, 0.0077, 50, 100],
    ["triangle", 180, 784, 784, 0.0077, 50, 100],
    ["triangle", 270, 1047, 1047, 0.0077, 50, 280],
  ],
  criticalShield: [
    ["sine", 0, 392, 392, 0.0221, 50, 90],
    ["sine", 140, 392, 392, 0.0221, 50, 90],
    ["sine", 280, 392, 392, 0.0221, 50, 90],
  ],
  dock: [
    ["triangle", 0, 355, 180, 0.0226, 90, 120],
    ["sine", 90, 120, 90, 0.014, 60, 90],
  ],
  emergencyReturn: [
    ["triangle", 150, 587, 554, 0.017, 120, 160],
    ["triangle", 330, 440, 415, 0.017, 120, 160],
    ["triangle", 510, 294, 220, 0.019, 240, 300],
  ],
  minePop: [
    ["noise", 0, 650, 0.0299, 50],
    ["triangle", 0, 280, 90, 0.0212, 60, 75],
  ],
  outOfAmmo: [
    ["noise", 0, 2400, 0.02, 18],
    ["noise", 70, 2400, 0.02, 18],
    ["triangle", 140, 294, 277, 0.017, 60, 90],
  ],
  transaction: [
    ["sine", 0, 660, 660, 0.0085, 40, 70],
    ["sine", 70, 990, 990, 0.0085, 40, 130],
  ],
  upgrade: [
    ["sine", 0, 520, 780, 0.0087, 80, 100],
    ["sine", 90, 780, 1170, 0.0087, 120, 160],
  ],
  weaponChange: [
    ["triangle", 0, 470, 470, 0.012, 20, 35],
    ["triangle", 45, 705, 705, 0.012, 20, 45],
  ],
} as const satisfies Record<string, readonly Voice[]>;
type Cue = keyof typeof cueVoices;
/** The explosions that share the flight mix's repeat limit. */
const combatCues = ["explosion", "minePop", "rockBreak"] as const;
type CombatCue = (typeof combatCues)[number];
type EventCue = Exclude<Cue, CombatCue | "criticalShield">;

// art/flight-sound.md "Squeak voice", in Hz and seconds: the toy's press and its release, each part
// after its start.
const squeakReed = {
  attack: 0.004,
  harmonics: [
    [1, 1],
    [2, 0.55],
    [3, 0.35],
    [4, 0.2],
  ],
  release: 0.02,
} as const;
const squeakVoice: readonly (readonly [number, Tone])[] = [
  [
    0,
    {
      ...squeakReed,
      decay: 0.16,
      duration: 0.13,
      from: 900,
      gain: 0.0039,
      pitchDecay: 0.022,
      to: 2100,
    },
  ],
  [
    0.15,
    {
      ...squeakReed,
      decay: 0.1,
      duration: 0.16,
      from: 1850,
      gain: 0.0033,
      pitchDecay: 0.05,
      to: 1000,
    },
  ],
];

const criticalShieldSeconds =
  Math.max(...cueVoices.criticalShield.map(([, start, , , , , fade]) => start + fade)) / 1000;

const isEventCue = (kind: FeedbackKind): kind is Extract<FeedbackKind, EventCue> =>
  Object.hasOwn(cueVoices, kind);

const actionTones = {
  scan: [910, 1250, "sine", 0.0101],
  undock: [180, 355, "triangle", 0.0226],
} as const;
type ActionCue = keyof typeof actionTones | "useRefused";
// art/flight-sound.md "Laser voices", in Hz and seconds.
const zaps = {
  enemy: { decay: 0.2, fall: 0.18, from: 830, gain: 0.0035, to: 630 },
  player: { decay: 0.07, fall: 0.22, from: 820, gain: 0.0048, to: 110 },
} as const;
const zapVoice = { attack: 0.002, floor: 0.13, lowpass: 1800, release: 0.008 };
/** White noise through a bandpass filter, whose centre can fall as a tone's pitch does. */
interface FilteredNoise {
  readonly attack?: number;
  readonly centre: { readonly fall?: Pick<Tone, "pitchDecay" | "to">; readonly from: number };
  readonly decay: number;
  readonly duration: number;
  readonly gain: number;
  readonly q: number;
}
/** Filtered noise and a tone that start together. */
interface NoisyTone {
  readonly noise: FilteredNoise;
  readonly tone: Tone;
}
const thudHarmonics = [
  [1, 1],
  [2, 0.35],
  [3, 0.2],
] as const;
/** Ada's bumps, whose parts start together, in Hz and seconds. */
const bumpVoices = {
  // art/flight-sound.md "Collision voice".
  collision: {
    noise: { centre: { from: 530 }, decay: 0.04, duration: 0.14, gain: 0.0408, q: 1 },
    tone: {
      decay: 0.12,
      duration: 0.42,
      from: 160,
      gain: 0.0183,
      harmonics: thudHarmonics,
      pitchDecay: 0.12,
      to: 48,
    },
  },
  // art/flight-sound.md "Ship contact voice".
  shipContact: {
    noise: {
      attack: 0.004,
      centre: { fall: { pitchDecay: 0.04, to: 650 }, from: 2150 },
      decay: 0.042,
      duration: 0.14,
      gain: 0.0265,
      q: 6,
    },
    tone: {
      attack: 0.004,
      decay: 0.042,
      duration: 0.14,
      from: 1075,
      gain: 0.008,
      harmonics: [[1, 1]],
      pitchDecay: 0.04,
      to: 325,
    },
  },
} as const satisfies Record<string, NoisyTone>;
/** A tone with a longer fade in, which ends where a decay from the start has reached. */
const fadedIn = (attack: number, tone: Tone): Tone => ({
  ...tone,
  attack,
  gain: tone.gain * Math.exp(-attack / tone.decay),
});
// art/flight-sound.md "Hit voices", in Hz and seconds.
interface HitVoice {
  readonly noise?: readonly [SteppedVoice, number];
  readonly tone?: Tone;
  /** Each zap after its start. */
  readonly zaps?: readonly (readonly [number, NoisyTone])[];
}
/** A tap whose noise band falls an octave above its sine. */
const hitZap = (
  from: number,
  to: number,
  { decay, duration, pitchDecay }: Pick<Tone, "decay" | "duration" | "pitchDecay">,
  [noise, tone]: readonly [number, number],
): NoisyTone => {
  const shape = { attack: 0.005, decay, duration };
  return {
    noise: {
      ...shape,
      centre: { fall: { pitchDecay, to: 2 * to }, from: 2 * from },
      gain: noise,
      q: 5,
    },
    tone: { ...shape, from, gain: tone, harmonics: [[1, 1]], pitchDecay, to },
  };
};
const enemyZap = { decay: 0.027, duration: 0.1, pitchDecay: 0.03 };
const adaZap = { decay: 0.052, duration: 0.17, pitchDecay: 0.05 };
/** The hits on a target, in the order an earlier one plays over a later. */
const targetHits = ["disabled", "enemyHit", "hit"] as const;
type HitKind = (typeof targetHits)[number] | "damage";
const hitVoices: Record<HitKind, HitVoice> = {
  damage: {
    zaps: [
      [0, hitZap(500, 180, adaZap, [0.0109, 0.0062])],
      [0.13, hitZap(390, 140, adaZap, [0.0109, 0.0062])],
    ],
  },
  disabled: {
    noise: ["weaponDestroyed", 0.0037],
    tone: fadedIn(0.004, {
      decay: 0.09,
      duration: 0.3,
      from: 650,
      gain: 0.003,
      harmonics: [
        [1, 1],
        [3, 0.18],
        [5, 0.06],
      ],
      pitchDecay: 0.08,
      to: 120,
    }),
  },
  enemyHit: { zaps: [[0, hitZap(700, 250, enemyZap, [0.0139, 0.0062])]] },
  hit: { noise: ["rockHit", 0.0222] },
};
const isHit = (kind: FeedbackKind): kind is HitKind => Object.hasOwn(hitVoices, kind);
// art/flight-sound.md "Rock break voice": each size's noise and gain.
const rockVoices = {
  huge: ["bigRock", 0.0151],
  large: ["bigRock", 0.0151],
  medium: ["mediumRock", 0.0152],
  small: ["smallRock", 0.0153],
} as const satisfies Record<AsteroidSize, readonly [SteppedVoice, number]>;
// art/flight-sound.md "Missile voice".
const missileGains = { heavyMissile: 0.0201, rapidMissile: 0.00478 };
// art/flight-sound.md "Missile explosion voice", in Hz and seconds: each missile's noise and gain,
// its low tone, and the level of each side's.
const explosionTone = (from: number, gain: number, decay: number, duration: number): Tone =>
  fadedIn(0.012, {
    decay,
    duration,
    from,
    gain,
    harmonics: [
      [1, 1],
      [2, 0.25],
    ],
    pitchDecay: 0.03,
    to: 70,
  });
const explosionVoices = {
  heavyMissile: {
    noise: ["heavyExplosion", 0.0171],
    tone: explosionTone(150, 0.0127, 0.06, 0.25),
  },
  rapidMissile: {
    noise: ["rapidExplosion", 0.0199],
    tone: explosionTone(185, 0.0148, 0.04, 0.17),
  },
} as const satisfies Record<Missile, { noise: readonly [SteppedVoice, number]; tone: Tone }>;
const explosionLevels = { enemy: 1.413, player: 1 };
const soundInterval = 0.12;
const damageInterval = 0.2;
const refusalInterval = 0.25;
const refusalNote = { fade: 0.044, glide: 0.026 };
// art/flight-sound.md "Defeat voice", in Hz and seconds: each beat's start, level and
// noise, and the gain of its noise and thud.
const defeats = {
  large: {
    beats: [
      [0, 0.6, "largeBeat"],
      [0.125, 0.66, "largeBeat"],
      [0.265, 0.78, "largeBeat"],
      [0.41, 1.2, "largeBlast"],
    ],
    gain: 0.0038,
    thud: 130,
    window: 0.68,
  },
  medium: {
    beats: [
      [0, 0.6, "mediumBeat"],
      [0.11, 1, "mediumBlast"],
    ],
    gain: 0.0048,
    thud: 160,
    window: 0.265,
  },
  small: { beats: [[0, 0.8, "smallBlast"]], gain: 0.0071, thud: 190, window: 0.105 },
} as const;
const defeatThud = { decay: 0.1, longest: 0.4, pitchDecay: 0.06, to: 45 };
/** A new defeat fades the last one's tail out over this time. */
const defeatFade = 0.1;

function wreckSize(archetype: EnemyActorKind): keyof typeof defeats {
  switch (archetype) {
    case "capital":
    case "frigate":
    case "hostileStation":
    case "platform":
      return "large";
    case "retaliator":
      return "medium";
    default:
      return "small";
  }
}

/** The audio context is created only from a browser user gesture. */
export class FeedbackSound {
  /** Music shares the cues' context and gesture unlock, on its own setting and output. */
  readonly music = new Music(
    () => this.openContext(),
    () => this.keeper?.open(),
  );
  private soundEnabled = true;
  private keeper: AudioKeeper<AudioContext> | undefined;
  private lastSound = -Infinity;
  private readonly lastActionSound: Record<ActionCue, number> = {
    scan: -Infinity,
    undock: -Infinity,
    useRefused: -Infinity,
  };
  private disposed = false;
  private flightBus: GainNode | undefined;
  private defeatBus: GainNode | undefined;
  private cueBus: GainNode | undefined;
  /** Set with the context. */
  private noises: NoiseBuffers | undefined;
  private readonly phaser = new PhaserVoice();
  private readonly warp = new WarpVoice();
  private defeatingUntil = -Infinity;
  private lastDamage = -Infinity;
  private lastTargetHit = -Infinity;
  private lastPlayerRelease = -Infinity;
  private lastEnemyRelease = -Infinity;
  private readonly lastCombatCue: Record<CombatCue, number> = {
    explosion: -Infinity,
    minePop: -Infinity,
    rockBreak: -Infinity,
  };

  get enabled(): boolean {
    return this.soundEnabled;
  }

  set enabled(value: boolean) {
    const turnedOn = value && !this.soundEnabled;
    this.soundEnabled = value;
    if (turnedOn) {
      this.keeper?.open();
      this.warp.prepare();
      this.prepareNoises();
    }
    if (!value) {
      this.stopSounds();
    }
  }

  // Each Game Kit gesture on gestureTarget opens the context while sound or music is on, retrying
  // where the browser cannot open audio (visual feedback remains), and resumes it whenever it
  // stops. Showing the page resumes it too. A press that turns either on opens it in that press,
  // since the gesture comes before the setting changes.
  keepRunning(gestureTarget: EventTarget, visibility?: VisibilitySource): void {
    if (this.disposed || this.keeper) {
      return;
    }
    this.keeper = keepAudioRunning(
      {
        allowed: () => this.enabled || this.music.enabled,
        source: {
          create: () => {
            const context = new AudioContext();
            this.noises = new NoiseBuffers(context);
            context.onstatechange = () => {
              if (context.state !== "running") {
                // What an interruption cuts off may not resume partway through its wave.
                this.stopSounds();
              }
              this.music.sync();
              this.prepareNoises();
            };
            return context;
          },
          kind: "lazy",
        },
        ...(visibility && { visibility }),
      },
      gestureTarget,
    );
    if (this.enabled) {
      this.warp.prepare();
    }
  }

  /** Renders the cues' noise once audio runs, so that no flight frame has to. */
  private prepareNoises(): void {
    if (this.runningContext()) {
      this.noises!.prepare();
      this.phaser.prepare();
    }
  }

  play(kinds: readonly FeedbackKind[]): void {
    kinds.filter(isEventCue).forEach((cue) => this.playCue(cue));
    const context = this.runningContext();
    if (!context) {
      return;
    }
    this.playHits(context, kinds);
    if (kinds.includes("squeak")) {
      this.playSqueak();
    }
    const kind = kinds.find(
      (kind): kind is ToneKind => !isEventCue(kind) && !isHit(kind) && kind !== "squeak",
    );
    if (!kind || context.currentTime - this.lastSound < soundInterval) {
      return;
    }
    this.lastSound = context.currentTime;
    const [start, end, gain] = tones[kind];
    this.sweep(context, start, end, "sine", gain);
  }

  /** Hits sound beside the tone lane: one on a target, and one on Ada. */
  private playHits(context: AudioContext, kinds: readonly FeedbackKind[]): void {
    const at = context.currentTime;
    const target = targetHits.find((kind) => kinds.includes(kind));
    if (target && at - this.lastTargetHit >= soundInterval) {
      this.lastTargetHit = at;
      this.playHit(context, at, hitVoices[target]);
    }
    if (kinds.includes("damage") && at - this.lastDamage >= damageInterval) {
      this.lastDamage = at;
      this.playHit(context, at, hitVoices.damage);
    }
  }

  private playHit(context: AudioContext, at: number, { noise, tone, zaps = [] }: HitVoice): void {
    const output = this.cueOutput(context);
    // A hit stays quieter than the shots, which also give way to a wreck.
    const level = at < this.defeatingUntil ? 0.55 : 1;
    if (noise) {
      this.playStepped(context, output, noise[0], at, noise[1] * level);
    }
    if (tone) {
      playTone(context, output, at, { ...tone, gain: tone.gain * level });
    }
    for (const [start, zap] of zaps) {
      this.playNoisyTone(context, output, at + start, {
        noise: { ...zap.noise, gain: zap.noise.gain * level },
        tone: { ...zap.tone, gain: zap.tone.gain * level },
      });
    }
  }

  playAction(cue: ActionCue): void {
    const context = this.runningContext();
    if (!context) {
      return;
    }
    // A Scan receipt and the first refused press are immediate, even during combat.
    // Undock keeps yielding to any recent cue. The longer interval applies only to refusals.
    const lastAction = this.lastActionSound;
    const previous =
      cue === "undock"
        ? Math.max(this.lastSound, lastAction.scan, lastAction.undock, lastAction.useRefused)
        : lastAction[cue];
    const interval = cue === "useRefused" ? refusalInterval : soundInterval;
    const at = context.currentTime;
    if (at - previous < interval) {
      return;
    }
    lastAction[cue] = at;
    if (cue === "useRefused") {
      // Both notes belong to one press and share its AudioContext schedule.
      this.sweep(context, 560, 495, "triangle", 0.017, { ...refusalNote, at });
      this.sweep(context, 415, 345, "triangle", 0.017, { ...refusalNote, at: at + 0.06 });
      return;
    }
    const [start, end, wave, gain] = actionTones[cue];
    this.sweep(context, start, end, wave, gain);
  }

  /** An event cue sounds beside every other cue. */
  playCue(cue: EventCue): void {
    if (cue === "emergencyReturn") {
      this.stopFlightSounds();
    }
    const context = this.runningContext();
    if (!context) {
      return;
    }
    if (cue === "transaction") {
      // A deposit's own tone yields to the transaction that made it.
      this.lastSound = context.currentTime;
    }
    this.playVoices(context, this.cueOutput(context), cue, context.currentTime);
  }

  /** A squeaky toy's squeeze, which sounds beside every other cue. */
  playSqueak(): void {
    const context = this.runningContext();
    if (!context) {
      return;
    }
    const output = this.cueOutput(context);
    for (const [start, tone] of squeakVoice) {
      playTone(context, output, context.currentTime + start, tone);
    }
  }

  /** Phases that come while sound cannot play stay silent, and end what still sounds. */
  playWarp(phase: WarpPhase): void {
    const context = this.runningContext();
    if (context) {
      this.warp.play(context, phase);
    } else {
      this.warp.silence(this.openContext());
    }
  }

  /** Keeps the existing feedback lane separate from the bounded flight voices. */
  playFlight(kinds: readonly FeedbackKind[], audio: FlightAudio): void {
    const bumpedShield = audio.collisionDamage && !audio.ordinaryDamage;
    // One bump sounds: scenery over an enemy's hull.
    const bump = audio.collision ? "collision" : audio.shipContact ? "shipContact" : undefined;
    this.play(
      bump || audio.defeats
        ? kinds.filter(
            (kind) =>
              !(bumpedShield && kind === "damage") &&
              !(audio.collision && kind === "hit") &&
              !(bump && kind === "enemyHit") &&
              !(audio.defeats && kind === "disabled"),
          )
        : kinds,
    );
    const due = combatCues.filter((cue) => audio[cue === "rockBreak" ? "rockBreaks" : cue]);
    const context = this.runningContext();
    if (
      !context ||
      !(
        bump ||
        audio.criticalShield ||
        audio.defeats ||
        audio.playerRelease ||
        audio.enemyRelease ||
        due.length
      )
    ) {
      return;
    }
    const at = context.currentTime;
    this.flightBus ??= outputBus(context);
    const output = this.flightBus;
    if (audio.defeats && at >= this.defeatingUntil) {
      this.playDefeat(context, output, audio.defeats, at);
    }
    // Weapons and their explosions give way to a bump or a wreck.
    const level = bump || at < this.defeatingUntil ? 0.55 : 1;
    if (bump) {
      this.playNoisyTone(context, output, at, bumpVoices[bump]);
    }
    for (const cue of due) {
      if (at - this.lastCombatCue[cue] >= soundInterval) {
        this.lastCombatCue[cue] = at;
        if (cue === "rockBreak") {
          // Rocks that break in one step share the largest one's voice.
          const broken = audio.rockBreaks!.map(({ size }) => size);
          const [voice, gain] =
            rockVoices[ASTEROID_SIZES.findLast((size) => broken.includes(size))!];
          this.playStepped(context, output, voice, at, gain);
        } else if (cue === "explosion") {
          this.playExplosion(context, output, at, audio.explosion!, level);
        } else {
          this.playVoices(context, output, cue, at);
        }
      }
    }
    if (audio.criticalShield) {
      this.playVoices(context, output, "criticalShield", at);
      this.music.duck(criticalShieldSeconds);
    }
    if (audio.playerRelease && at - this.lastPlayerRelease >= 0.065) {
      this.lastPlayerRelease = at;
      const weapon = audio.playerRelease;
      if (weapon === "laser" || weapon === "multiLaser") {
        this.zap(context, output, at, zaps.player, level);
      } else if (weapon === "heavyMissile" || weapon === "rapidMissile") {
        this.playStepped(context, output, weapon, at, missileGains[weapon] * level);
      } else if (weapon === "phaser") {
        this.phaser.play(context, output, at, "player", level);
      } else {
        this.sweep(context, 850, 380, "triangle", 0.0117 * level, {
          at,
          fade: 0.065,
          glide: 0.065,
          output,
        });
        this.noise(context, output, at, 1800, 0.007 * level, 0.02);
      }
    }
    if (audio.enemyRelease && at - this.lastEnemyRelease >= 0.12) {
      this.lastEnemyRelease = at;
      if (audio.enemyRelease === "other") {
        this.zap(context, output, at, zaps.enemy, level);
      } else if (audio.enemyRelease === "phaser") {
        this.phaser.play(context, output, at, "enemy", level);
      } else {
        const missile = audio.enemyRelease;
        this.playStepped(context, output, missile, at, missileGains[missile] * level);
      }
    }
  }

  /** Where every cue outside the flight voices plays. */
  private cueOutput(context: AudioContext): GainNode {
    return (this.cueBus ??= outputBus(context));
  }

  private playVoices(context: AudioContext, output: GainNode, cue: Cue, at: number): void {
    for (const voice of cueVoices[cue] as readonly Voice[]) {
      const start = at + voice[1] / 1000;
      if (voice[0] === "noise") {
        const [, , frequency, gain, duration] = voice;
        this.noise(context, output, start, frequency, gain, duration / 1000);
      } else {
        const [wave, , from, to, gain, glide, fade] = voice;
        this.sweep(context, from, to, wave, gain, {
          at: start,
          fade: fade / 1000,
          glide: glide / 1000,
          output,
        });
      }
    }
  }

  private playExplosion(
    context: AudioContext,
    output: GainNode,
    at: number,
    { missile, owner }: MissileExplosion,
    level: number,
  ): void {
    const { noise, tone } = explosionVoices[missile];
    const share = explosionLevels[owner] * level;
    this.playStepped(context, output, noise[0], at, noise[1] * share);
    playTone(context, output, at, { ...tone, gain: tone.gain * share });
  }

  private playDefeat(
    context: AudioContext,
    output: GainNode,
    archetypes: readonly EnemyActorKind[],
    at: number,
  ): void {
    const sizes = archetypes.map(wreckSize);
    const { beats, gain, thud, window } =
      defeats[sizes.includes("large") ? "large" : sizes.includes("medium") ? "medium" : "small"];
    this.defeatBus?.gain.setValueAtTime(1, at);
    this.defeatBus?.gain.linearRampToValueAtTime(0, at + defeatFade);
    this.defeatingUntil = at + window;
    const group = context.createGain();
    group.connect(output);
    this.defeatBus = group;
    const { longest, ...shape } = defeatThud;
    for (const [offset, level, voice] of beats) {
      const start = at + offset;
      this.playStepped(context, group, voice, start, gain * level);
      playTone(context, group, start, {
        ...shape,
        duration: Math.min(STEPPED_NOISES[voice].duration, longest),
        from: thud,
        gain: gain * level,
        harmonics: thudHarmonics,
      });
    }
  }

  stopDefeat(): void {
    cutBus(this.openContext(), this.defeatBus);
    this.defeatBus = undefined;
    this.defeatingUntil = -Infinity;
  }

  stopFlightSounds(): void {
    this.stopDefeat();
    cutBus(this.openContext(), this.flightBus);
    this.flightBus = undefined;
  }

  private stopSounds(): void {
    this.stopFlightSounds();
    this.warp.silence(this.openContext());
    cutBus(this.openContext(), this.cueBus);
    this.cueBus = undefined;
  }

  private noise(
    context: AudioContext,
    output: AudioNode,
    at: number,
    frequency: number,
    peak: number,
    duration: number,
  ): void {
    const source = context.createBufferSource();
    source.buffer = this.noises!.get("white");
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(frequency, at);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(filter).connect(gain).connect(output);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    source.start(at, 0, duration);
  }

  private runningContext(): AudioContext | undefined {
    return this.enabled ? this.openContext() : undefined;
  }

  private openContext(): AudioContext | undefined {
    const context = this.keeper?.context();
    return context?.state === "running" ? context : undefined;
  }

  private sweep(
    context: AudioContext,
    start: number,
    end: number,
    wave: OscillatorType,
    volume: number,
    {
      at = context.currentTime,
      fade = 0.12,
      glide = 0.09,
      output = this.cueOutput(context) as AudioNode,
    }: { at?: number; fade?: number; glide?: number; output?: AudioNode } = {},
  ): void {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(start, at);
    oscillator.frequency.exponentialRampToValueAtTime(end, at + glide);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + fade);
    gain.gain.linearRampToValueAtTime(0, at + fade + 0.01);
    oscillator.connect(gain).connect(output);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(at);
    oscillator.stop(at + fade + 0.01);
  }

  private playNoisyTone(
    context: AudioContext,
    output: AudioNode,
    at: number,
    { noise, tone }: NoisyTone,
  ): void {
    const source = context.createBufferSource();
    source.buffer = this.noises!.get("white");
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    const { centre } = noise;
    filter.frequency.value = centre.from;
    if (centre.fall) {
      filter.frequency.setValueAtTime(centre.from, at);
      filter.frequency.setTargetAtTime(centre.fall.to, at, centre.fall.pitchDecay);
    }
    filter.Q.value = noise.q;
    const envelope = decayingGain(context, output, at, noise.gain, {
      attack: noise.attack ?? EDGES.attack,
      decay: noise.decay,
      hold: noise.duration - EDGES.release,
      release: EDGES.release,
    });
    source.connect(filter).connect(envelope);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
    source.start(at, 0, noise.duration);

    playTone(context, output, at, tone);
  }

  private playStepped(
    context: AudioContext,
    output: AudioNode,
    voice: SteppedVoice,
    at: number,
    level: number,
  ): void {
    const source = context.createBufferSource();
    source.buffer = this.noises!.get(voice);
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, at);
    source.connect(gain).connect(output);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(at);
  }

  /** A softened square wave whose pitch falls in a straight line. */
  private zap(
    context: AudioContext,
    output: AudioNode,
    at: number,
    { decay, fall, from, gain, to }: (typeof zaps)[keyof typeof zaps],
    level: number,
  ): void {
    const { attack, floor, lowpass, release } = zapVoice;
    const end = at + fall;
    const oscillator = context.createOscillator();
    oscillator.type = "square";
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.linearRampToValueAtTime(to, end);
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = lowpass;
    filter.Q.value = LOWPASS_Q;
    const envelope = decayingGain(context, output, at, gain * level, {
      attack,
      decay,
      floor,
      hold: fall,
      release,
    });
    oscillator.connect(filter).connect(envelope);
    oscillator.onended = () => {
      oscillator.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
    oscillator.start(at);
    oscillator.stop(end + release);
  }

  dispose(): void {
    this.disposed = true;
    this.keeper?.dispose();
    this.stopSounds();
    this.music.dispose();
    this.noises?.dispose();
    this.phaser.dispose();
    this.warp.dispose();
  }
}
