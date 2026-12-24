import {
  type AudioKeeper,
  keepAudioRunning,
} from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import type { VisibilitySource } from "@andornaut/game-kit/runtime/web/pwa/dom/visibility";

import type { FeedbackKind } from "../art/index.ts";
import { ASTEROID_SIZES, type AsteroidSize } from "../data/asteroidCatalog.ts";
import type { EnemyArchetype } from "../data/enemyCatalog.ts";
import type { FlightAudio } from "../model/flight/index.ts";
import { Music } from "./music.ts";
import { LOWPASS_Q } from "./musicNodes.ts";
import {
  FADE_OUT,
  renderSteppedNoise,
  STEPPED_NOISES,
  type SteppedVoice,
  whiteNoise,
} from "./steppedNoise.ts";

export type { Music } from "./music.ts";

type ToneKind = Exclude<FeedbackKind, EventCue | HitKind>;
const tones: Record<ToneKind, [number, number]> = {
  credit: [520, 780],
  deposit: [440, 660],
  pickup: [520, 780],
  teleport: [160, 640],
};

// art/flight-sound.md "Event cue voices", in Hz and ms:
// noise: start, filter frequency, gain, duration; sweep: start, from, to, gain, glide, fade.
type Voice =
  | readonly ["noise", number, number, number, number]
  | readonly ["sine" | "triangle", number, number, number, number, number, number];
const cueVoices = {
  achievement: [
    ["triangle", 0, 523, 523, 0.012, 50, 100],
    ["triangle", 90, 659, 659, 0.012, 50, 100],
    ["triangle", 180, 784, 784, 0.012, 50, 100],
    ["triangle", 270, 1047, 1047, 0.012, 50, 280],
  ],
  blast: [
    ["noise", 0, 1900, 0.137, 45],
    ["noise", 30, 420, 0.155, 220],
    ["triangle", 20, 260, 70, 0.064, 150, 180],
  ],
  criticalShield: [
    ["sine", 0, 392, 392, 0.037, 50, 90],
    ["sine", 140, 392, 392, 0.037, 50, 90],
    ["sine", 280, 392, 392, 0.037, 50, 90],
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
  jumpArrival: [
    ["triangle", 0, 880, 220, 0.013, 240, 300],
    ["noise", 0, 900, 0.01, 200],
  ],
  jumpDeparture: [
    ["triangle", 0, 220, 880, 0.017, 300, 360],
    ["noise", 60, 1400, 0.01, 280],
  ],
  minePop: [
    ["noise", 0, 950, 0.126, 50],
    ["triangle", 0, 340, 120, 0.089, 60, 75],
  ],
  outOfAmmo: [
    ["noise", 0, 2400, 0.02, 18],
    ["noise", 70, 2400, 0.02, 18],
    ["triangle", 140, 294, 277, 0.017, 60, 90],
  ],
  transaction: [
    ["sine", 0, 660, 660, 0.013, 40, 70],
    ["sine", 70, 990, 990, 0.013, 40, 130],
  ],
  upgrade: [
    ["sine", 0, 520, 780, 0.018, 80, 100],
    ["sine", 90, 780, 1170, 0.018, 120, 160],
  ],
  weaponChange: [
    ["triangle", 0, 470, 470, 0.012, 20, 35],
    ["triangle", 45, 705, 705, 0.012, 20, 45],
  ],
} as const satisfies Record<string, readonly Voice[]>;
type Cue = keyof typeof cueVoices;
/** The explosions that share the flight mix's repeat limit. */
const combatCues = ["blast", "minePop", "rockBreak"] as const;
type CombatCue = (typeof combatCues)[number];
type EventCue = Exclude<Cue, CombatCue | "criticalShield">;

const criticalShieldSeconds =
  Math.max(...cueVoices.criticalShield.map(([, start, , , , , fade]) => start + fade)) / 1000;

const isEventCue = (kind: FeedbackKind): kind is Extract<FeedbackKind, EventCue> =>
  Object.hasOwn(cueVoices, kind);

const actionTones = {
  scan: [910, 1250, "sine"],
  undock: [180, 355, "triangle"],
} as const;
type ActionCue = keyof typeof actionTones | "useRefused";
// art/flight-sound.md "Laser voices", in Hz and seconds.
const zaps = {
  enemy: { decay: 0.2, fall: 0.18, from: 830, gain: 0.0042, to: 630 },
  player: { decay: 0.07, fall: 0.22, from: 820, gain: 0.0065, to: 110 },
} as const;
const zapVoice = { attack: 0.002, floor: 0.13, lowpass: 1800, release: 0.008 };
// art/flight-sound.md "Collision voice", in Hz and seconds.
const crunch = { bandpass: 530, decay: 0.04, duration: 0.14, gain: 0.098 };
interface Tone {
  /** The fade in, 1 ms unless set. */
  readonly attack?: number;
  readonly decay: number;
  readonly duration: number;
  readonly from: number;
  readonly gain: number;
  /** Each sine's multiple of the pitch and its share of the gain. */
  readonly harmonics: readonly (readonly [number, number])[];
  readonly pitchDecay: number;
  readonly to: number;
}
const thudHarmonics = [
  [1, 1],
  [2, 0.35],
  [3, 0.2],
] as const;
const hullThud: Tone = {
  decay: 0.12,
  duration: 0.42,
  from: 160,
  gain: 0.044,
  harmonics: thudHarmonics,
  pitchDecay: 0.12,
  to: 48,
};
// art/flight-sound.md "Hit voices", in Hz and seconds.
const buzz = (
  [from, to]: readonly [number, number],
  pitchDecay: number,
  gain: number,
  decay: number,
  duration: number,
): Tone => ({
  decay,
  duration,
  from,
  gain,
  harmonics: [
    [1, 1],
    [3, 1 / 3],
    [5, 1 / 5],
  ],
  pitchDecay,
  to,
});
interface HitVoice {
  readonly noise?: readonly [SteppedVoice, number];
  /** Each tone after its start. */
  readonly tones?: readonly (readonly [number, Tone])[];
}
/** The hits on a target, in the order an earlier one plays over a later. */
const targetHits = ["disabled", "enemyHit", "rockBlast", "hit"] as const;
type HitKind = (typeof targetHits)[number] | "damage";
const hitVoices: Record<HitKind, HitVoice> = {
  damage: {
    tones: [
      [0, buzz([330, 110], 0.05, 0.0292, 0.06, 0.15)],
      [0.13, buzz([260, 80], 0.06, 0.0292, 0.07, 0.2)],
    ],
  },
  disabled: {
    noise: ["weaponDestroyed", 0.0128],
    tones: [[0, buzz([900, 150], 0.08, 0.0107, 0.09, 0.3)]],
  },
  enemyHit: { tones: [[0, buzz([1500, 520], 0.025, 0.0146, 0.04, 0.1)]] },
  hit: { noise: ["rockHit", 0.0166] },
  rockBlast: {
    noise: ["rockBlast", 0.035],
    tones: [
      [
        0,
        {
          attack: 0.012,
          decay: 0.06,
          duration: 0.25,
          from: 150,
          // The fade in ends where a decay from the start has reached.
          gain: 0.0288 * Math.exp(-0.012 / 0.06),
          harmonics: [
            [1, 1],
            [2, 0.25],
          ],
          pitchDecay: 0.03,
          to: 70,
        },
      ],
    ],
  },
};
const isHit = (kind: FeedbackKind): kind is HitKind => Object.hasOwn(hitVoices, kind);
// art/flight-sound.md "Rock break voice": each size's noise and gain.
const rockVoices = {
  huge: ["bigRock", 0.0309],
  large: ["bigRock", 0.0309],
  medium: ["mediumRock", 0.03],
  small: ["smallRock", 0.0336],
} as const satisfies Record<AsteroidSize, readonly [SteppedVoice, number]>;
// art/flight-sound.md "Missile voice".
const missileGains = { enemy: 0.032, player: 0.049 };
/** The fades that keep the crunch and falling tones from clicking. */
const edges = { attack: 0.001, release: FADE_OUT };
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
    gain: 0.0197,
    thud: 130,
    window: 0.68,
  },
  medium: {
    beats: [
      [0, 0.6, "mediumBeat"],
      [0.11, 1, "mediumBlast"],
    ],
    gain: 0.021,
    thud: 160,
    window: 0.265,
  },
  small: { beats: [[0, 0.8, "smallBlast"]], gain: 0.0262, thud: 190, window: 0.105 },
} as const;
const defeatThud = { decay: 0.1, longest: 0.4, pitchDecay: 0.06, to: 45 };
/** A new defeat fades the last one's tail out over this time. */
const defeatFade = 0.1;

function wreckSize(archetype: EnemyArchetype): keyof typeof defeats {
  switch (archetype) {
    case "capital":
    case "frigate":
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
  private noiseBuffer: AudioBuffer | undefined;
  private readonly steppedBuffers = new Map<SteppedVoice, AudioBuffer>();
  private defeatingUntil = -Infinity;
  private lastDamage = -Infinity;
  private lastTargetHit = -Infinity;
  private lastPlayerRelease = -Infinity;
  private lastEnemyRelease = -Infinity;
  private readonly lastCombatCue: Record<CombatCue, number> = {
    blast: -Infinity,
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
            context.onstatechange = this.music.sync;
            return context;
          },
          kind: "lazy",
        },
        ...(visibility && { visibility }),
      },
      gestureTarget,
    );
  }

  play(kinds: readonly FeedbackKind[]): void {
    kinds.filter(isEventCue).forEach((cue) => this.playCue(cue));
    const context = this.runningContext();
    if (!context) {
      return;
    }
    this.playHits(context, kinds);
    const kind = kinds.find((kind): kind is ToneKind => !isEventCue(kind) && !isHit(kind));
    if (!kind || context.currentTime - this.lastSound < soundInterval) {
      return;
    }
    this.lastSound = context.currentTime;
    const [start, end] = tones[kind];
    this.sweep(context, start, end, "sine", 0.025);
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

  private playHit(context: AudioContext, at: number, { noise, tones = [] }: HitVoice): void {
    if (noise) {
      this.playStepped(context, context.destination, noise[0], at, noise[1]);
    }
    for (const [start, tone] of tones) {
      this.playTone(context, context.destination, at + start, tone);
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
    const [start, end, wave] = actionTones[cue];
    this.sweep(context, start, end, wave, cue === "undock" ? 0.0226 : 0.019);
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
    this.cueBus ??= this.bus(context);
    this.playVoices(context, this.cueBus, cue, context.currentTime);
  }

  /** Keeps the existing feedback lane separate from the bounded flight voices. */
  playFlight(kinds: readonly FeedbackKind[], audio: FlightAudio): void {
    const bumpedShield = audio.collisionDamage && !audio.ordinaryDamage;
    this.play(
      audio.collision || audio.defeats
        ? kinds.filter(
            (kind) =>
              !(bumpedShield && kind === "damage") &&
              !(audio.collision && (kind === "hit" || kind === "enemyHit")) &&
              !(audio.defeats && kind === "disabled"),
          )
        : kinds,
    );
    const due = combatCues.filter((cue) => audio[cue === "rockBreak" ? "rockBreaks" : cue]);
    const context = this.runningContext();
    if (
      !context ||
      !(
        audio.collision ||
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
    this.flightBus ??= this.bus(context);
    const output = this.flightBus;
    if (audio.defeats && at >= this.defeatingUntil) {
      this.playDefeat(context, output, audio.defeats, at);
    }
    // Weapons alone give way to combat: hits and explosions always play in full.
    const level =
      kinds.includes("damage") || audio.collision || at < this.defeatingUntil ? 0.55 : 1;
    if (audio.collision) {
      this.playCollision(context, output, at);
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
        this.playStepped(context, output, weapon, at, missileGains.player * level);
      } else {
        this.sweep(context, 850, 380, "triangle", 0.015 * level, {
          at,
          fade: 0.065,
          glide: 0.065,
          output,
        });
        this.noise(context, output, at, 1800, 0.009 * level, 0.02);
      }
    }
    if (audio.enemyRelease && at - this.lastEnemyRelease >= 0.12) {
      this.lastEnemyRelease = at;
      if (audio.enemyRelease === "other") {
        this.zap(context, output, at, zaps.enemy, level);
      } else {
        this.playStepped(context, output, audio.enemyRelease, at, missileGains.enemy * level);
      }
    }
  }

  private bus(context: AudioContext): GainNode {
    const bus = context.createGain();
    bus.connect(context.destination);
    return bus;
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

  private playDefeat(
    context: AudioContext,
    output: GainNode,
    archetypes: readonly EnemyArchetype[],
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
      this.playTone(context, group, start, {
        ...shape,
        duration: Math.min(STEPPED_NOISES[voice].duration, longest),
        from: thud,
        gain: gain * level,
        harmonics: thudHarmonics,
      });
    }
  }

  stopDefeat(): void {
    this.defeatBus?.disconnect();
    this.defeatBus = undefined;
    this.defeatingUntil = -Infinity;
  }

  stopFlightSounds(): void {
    this.stopDefeat();
    this.flightBus?.disconnect();
    this.flightBus = undefined;
  }

  private stopSounds(): void {
    this.stopFlightSounds();
    this.cueBus?.disconnect();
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
    source.buffer = this.noiseSamples(context);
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

  /** One noise buffer, 300 ms long, serves every cue. */
  private noiseSamples(context: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      this.noiseBuffer = context.createBuffer(
        1,
        Math.ceil(context.sampleRate * 0.3),
        context.sampleRate,
      );
      const samples = this.noiseBuffer.getChannelData(0);
      const next = whiteNoise();
      for (let index = 0; index < samples.length; index++) {
        samples[index] = next();
      }
    }
    return this.noiseBuffer;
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
      output = context.destination as AudioNode,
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
    oscillator.connect(gain).connect(output);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(at);
    oscillator.stop(at + fade + 0.01);
  }

  /**
   * A gain that rises to its peak, decays toward a share of it by a time constant, then fades to
   * silence once `hold` has passed.
   */
  private decay(
    context: AudioContext,
    output: AudioNode,
    at: number,
    peak: number,
    {
      attack,
      decay,
      floor = 0,
      hold,
      release,
    }: { attack: number; decay: number; floor?: number; hold: number; release: number },
  ): GainNode {
    const node = context.createGain();
    const { gain } = node;
    gain.setValueAtTime(0, at);
    gain.linearRampToValueAtTime(peak, at + attack);
    gain.setTargetAtTime(peak * floor, at + attack, decay);
    // The fade needs a set start: the level the decay has reached.
    const reached = floor + (1 - floor) * Math.exp((attack - hold) / decay);
    gain.setValueAtTime(peak * reached, at + hold);
    gain.linearRampToValueAtTime(0, at + hold + release);
    node.connect(output);
    return node;
  }

  private playCollision(context: AudioContext, output: AudioNode, at: number): void {
    const source = context.createBufferSource();
    source.buffer = this.noiseSamples(context);
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = crunch.bandpass;
    const crunchGain = this.decay(context, output, at, crunch.gain, {
      ...edges,
      decay: crunch.decay,
      hold: crunch.duration - edges.release,
    });
    source.connect(filter).connect(crunchGain);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      crunchGain.disconnect();
    };
    source.start(at, 0, crunch.duration);

    this.playTone(context, output, at, hullThud);
  }

  /** A falling sine with its harmonics, so small speakers still carry a low one. */
  private playTone(context: AudioContext, output: AudioNode, at: number, tone: Tone): void {
    const envelope = this.decay(context, output, at, tone.gain, {
      attack: tone.attack ?? edges.attack,
      decay: tone.decay,
      hold: tone.duration - edges.release,
      release: edges.release,
    });
    const partials = tone.harmonics.map(([multiple, share]) => {
      const oscillator = context.createOscillator();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(tone.from * multiple, at);
      oscillator.frequency.setTargetAtTime(tone.to * multiple, at, tone.pitchDecay);
      const level = context.createGain();
      level.gain.value = share;
      oscillator.connect(level).connect(envelope);
      oscillator.start(at);
      oscillator.stop(at + tone.duration);
      return { level, oscillator };
    });
    // The partials stop together, so the first one's end releases them all.
    partials[0]!.oscillator.onended = () => {
      for (const { level, oscillator } of partials) {
        oscillator.disconnect();
        level.disconnect();
      }
      envelope.disconnect();
    };
  }

  private playStepped(
    context: AudioContext,
    output: AudioNode,
    voice: SteppedVoice,
    at: number,
    level: number,
  ): void {
    const source = context.createBufferSource();
    source.buffer = this.steppedSamples(context, voice);
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, at);
    source.connect(gain).connect(output);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(at);
  }

  private steppedSamples(context: AudioContext, voice: SteppedVoice): AudioBuffer {
    let buffer = this.steppedBuffers.get(voice);
    if (!buffer) {
      const { sampleRate } = context;
      const noise = STEPPED_NOISES[voice];
      buffer = context.createBuffer(1, Math.ceil(sampleRate * noise.duration), sampleRate);
      renderSteppedNoise(buffer.getChannelData(0), sampleRate, noise);
      this.steppedBuffers.set(voice, buffer);
    }
    return buffer;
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
    const envelope = this.decay(context, output, at, gain * level, {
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
    this.stopSounds();
    this.music.dispose();
    this.keeper?.dispose();
  }
}
