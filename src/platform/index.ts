import {
  type AudioKeeper,
  keepAudioRunning,
} from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import type { VisibilitySource } from "@andornaut/game-kit/runtime/web/pwa/dom/visibility";

import type { FeedbackKind } from "../art/index.ts";
import type { EnemyArchetype } from "../data/enemyCatalog.ts";
import type { FlightAudio } from "../model/flight/index.ts";
import { Music } from "./music.ts";

type ToneKind = Exclude<FeedbackKind, EventCue>;
const tones: Record<ToneKind, [number, number]> = {
  credit: [520, 780],
  damage: [110, 70],
  deposit: [440, 660],
  disabled: [180, 80],
  hit: [230, 160],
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
    ["noise", 0, 1900, 0.03, 45],
    ["noise", 30, 420, 0.034, 220],
    ["triangle", 20, 260, 70, 0.014, 150, 180],
  ],
  criticalShield: [
    ["sine", 0, 392, 392, 0.02, 50, 90],
    ["sine", 140, 392, 392, 0.02, 50, 90],
    ["sine", 280, 392, 392, 0.02, 50, 90],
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
    ["noise", 0, 950, 0.017, 50],
    ["triangle", 0, 340, 120, 0.012, 60, 75],
  ],
  outOfAmmo: [
    ["noise", 0, 2400, 0.02, 18],
    ["noise", 70, 2400, 0.02, 18],
    ["triangle", 140, 294, 277, 0.017, 60, 90],
  ],
  rockBreak: [
    ["noise", 0, 1250, 0.034, 40],
    ["noise", 45, 820, 0.03, 50],
    ["noise", 105, 520, 0.027, 70],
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
/** The cues that take the flight mix's repeat limit and combat level. */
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
const soundInterval = 0.12;
const refusalInterval = 0.25;
const refusalNote = { fade: 0.044, glide: 0.026 };
const defeatBeats = {
  large: [
    [0, 0.011, 0.08],
    [0.125, 0.013, 0.095],
    [0.265, 0.015, 0.105],
    [0.41, 0.03, 0.27],
  ],
  medium: [
    [0, 0.014, 0.075],
    [0.11, 0.025, 0.155],
  ],
  small: [[0, 0.021, 0.105]],
} as const;

function wreckSize(archetype: EnemyArchetype): keyof typeof defeatBeats {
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
    (context) => this.noiseSamples(context),
    () => this.open(),
  );
  private soundEnabled = true;
  private audio: AudioContext | undefined;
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
  private defeatingUntil = -Infinity;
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
      this.open();
    }
    if (!value) {
      this.stopSounds();
    }
  }

  // Each Game Kit gesture on gestureTarget opens the context while sound or music is on, retrying
  // where the browser cannot open audio (visual feedback remains), and resumes it whenever it
  // stops. Showing the page resumes it too.
  keepRunning(gestureTarget: EventTarget, visibility?: VisibilitySource): void {
    if (this.disposed || this.keeper) {
      return;
    }
    this.keeper = keepAudioRunning(
      {
        allowed: () => this.enabled || this.music.enabled,
        source: {
          create: () => this.createAudio(),
          kind: "lazy",
        },
        ...(visibility && { visibility }),
      },
      gestureTarget,
    );
  }

  /**
   * Opens or resumes audio as a press turns a setting on. The keeper hears a gesture before its
   * click changes the setting, so it takes the context this opens at its next gesture.
   */
  private open(): void {
    if (!this.keeper || this.disposed) {
      return;
    }
    try {
      this.createAudio();
    } catch {
      return;
    }
    this.keeper.resume();
  }

  private createAudio(): AudioContext {
    if (!this.audio) {
      this.audio = new AudioContext();
      this.audio.onstatechange = this.music.sync;
    }
    return this.audio;
  }

  play(kinds: readonly FeedbackKind[]): void {
    kinds.filter(isEventCue).forEach((cue) => this.playCue(cue));
    const context = this.runningContext();
    if (!context || context.currentTime - this.lastSound < soundInterval) {
      return;
    }
    const lane = kinds.filter((kind): kind is ToneKind => !isEventCue(kind));
    const kind = lane.find((kind) => kind === "damage") ?? lane[0];
    if (!kind) {
      return;
    }
    this.lastSound = context.currentTime;
    const [start, end] = tones[kind];
    this.sweep(context, start, end, "sine", 0.025);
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
              !(audio.collision && kind === "hit") &&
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
    const level =
      kinds.includes("damage") || audio.collision || at < this.defeatingUntil ? 0.55 : 1;
    if (audio.collision) {
      this.noise(context, output, at, "bandpass", 530, 0.018, 0.085);
      this.sweep(context, 84, 48, "sine", 0.015, { at, fade: 0.09, glide: 0.07, output });
    }
    for (const cue of due) {
      if (at - this.lastCombatCue[cue] >= soundInterval) {
        this.lastCombatCue[cue] = at;
        this.playVoices(context, output, cue, at, level);
      }
    }
    if (audio.criticalShield) {
      this.playVoices(context, output, "criticalShield", at);
      this.music.duck(criticalShieldSeconds);
    }
    if (audio.playerRelease && at - this.lastPlayerRelease >= 0.065) {
      this.lastPlayerRelease = at;
      this.sweep(context, 850, 380, "triangle", 0.015 * level, {
        at,
        fade: 0.065,
        glide: 0.065,
        output,
      });
      this.noise(context, output, at, "bandpass", 1800, 0.009 * level, 0.02);
    }
    if (audio.enemyRelease && at - this.lastEnemyRelease >= 0.12) {
      this.lastEnemyRelease = at;
      this.sweep(context, 245, 430, "triangle", 0.0113 * level, {
        at,
        fade: 0.045,
        glide: 0.04,
        output,
      });
      this.sweep(context, 350, 230, "triangle", 0.0063 * level, {
        at: at + 0.045,
        fade: 0.04,
        glide: 0.03,
        output,
      });
    }
  }

  private bus(context: AudioContext): GainNode {
    const bus = context.createGain();
    bus.connect(context.destination);
    return bus;
  }

  private playVoices(
    context: AudioContext,
    output: GainNode,
    cue: Cue,
    at: number,
    level = 1,
  ): void {
    for (const voice of cueVoices[cue] as readonly Voice[]) {
      const start = at + voice[1] / 1000;
      if (voice[0] === "noise") {
        const [, , frequency, gain, duration] = voice;
        this.noise(context, output, start, "bandpass", frequency, gain * level, duration / 1000);
      } else {
        const [wave, , from, to, gain, glide, fade] = voice;
        this.sweep(context, from, to, wave, gain * level, {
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
    const beats =
      defeatBeats[
        sizes.includes("large") ? "large" : sizes.includes("medium") ? "medium" : "small"
      ];
    const [offset, , duration] = beats.at(-1)!;
    this.stopDefeat();
    this.defeatingUntil = at + offset + duration;
    const group = context.createGain();
    group.connect(output);
    this.defeatBus = group;
    for (const [offset, peak, duration] of beats) {
      const start = at + offset;
      this.noise(context, group, start, "lowpass", 950, peak, duration);
      this.sweep(context, 145, 52, "sine", peak / 2, {
        at: start,
        fade: duration,
        glide: duration * 0.8,
        output: group,
        stop: duration,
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
    type: BiquadFilterType,
    frequency: number,
    peak: number,
    duration: number,
  ): void {
    const source = context.createBufferSource();
    source.buffer = this.noiseSamples(context);
    const filter = context.createBiquadFilter();
    filter.type = type;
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

  /** One noise buffer, 300 ms long, serves every cue and the music's percussion. */
  private noiseSamples(context: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      this.noiseBuffer = context.createBuffer(
        1,
        Math.ceil(context.sampleRate * 0.3),
        context.sampleRate,
      );
      const samples = this.noiseBuffer.getChannelData(0);
      let seed = 1;
      for (let index = 0; index < samples.length; index++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        samples[index] = seed / 2147483648 - 1;
      }
    }
    return this.noiseBuffer;
  }

  private runningContext(): AudioContext | undefined {
    return this.enabled ? this.openContext() : undefined;
  }

  private openContext(): AudioContext | undefined {
    return !this.disposed && this.audio?.state === "running" ? this.audio : undefined;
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
      stop = fade + 0.01,
    }: { at?: number; fade?: number; glide?: number; output?: AudioNode; stop?: number } = {},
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
    oscillator.stop(at + stop);
  }

  dispose(): void {
    this.disposed = true;
    this.stopSounds();
    this.music.dispose();
    const unkept = this.keeper?.context() ? undefined : this.audio;
    this.keeper?.dispose();
    unkept?.close().catch(() => undefined);
  }
}
