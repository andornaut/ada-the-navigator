import {
  type AudioKeeper,
  keepAudioRunning,
} from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";

import type { FeedbackKind } from "../art/index.ts";
import type { EnemyArchetype } from "../data/enemyCatalog.ts";
import type { FlightAudio } from "../model/flight/index.ts";

const tones: Record<FeedbackKind, [number, number]> = {
  credit: [520, 780],
  damage: [110, 70],
  deposit: [440, 660],
  disabled: [180, 80],
  hit: [230, 160],
  pickup: [520, 780],
  teleport: [160, 640],
};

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
  private noiseBuffer: AudioBuffer | undefined;
  private defeatingUntil = -Infinity;
  private lastPlayerRelease = -Infinity;
  private lastEnemyRelease = -Infinity;

  get enabled(): boolean {
    return this.soundEnabled;
  }

  set enabled(value: boolean) {
    this.soundEnabled = value;
    if (!value) {
      this.stopFlightSounds();
    }
  }

  // Each Game Kit gesture on gestureTarget opens the context while sound is on, retrying where
  // the browser cannot open audio (visual feedback remains), and resumes it whenever it stops.
  keepRunning(gestureTarget: EventTarget): void {
    if (this.disposed || this.keeper) {
      return;
    }
    this.keeper = keepAudioRunning(
      { allowed: () => this.enabled, source: { create: () => new AudioContext(), kind: "lazy" } },
      gestureTarget,
    );
  }

  play(kinds: readonly FeedbackKind[]): void {
    const context = this.runningContext();
    if (!context || context.currentTime - this.lastSound < soundInterval) {
      return;
    }
    const kind = kinds.find((kind) => kind === "damage") ?? kinds[0];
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
    const context = this.runningContext();
    if (
      !context ||
      !(audio.collision || audio.defeats || audio.playerRelease || audio.enemyRelease)
    ) {
      return;
    }
    const at = context.currentTime;
    if (!this.flightBus) {
      this.flightBus = context.createGain();
      this.flightBus.connect(context.destination);
    }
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

  private noise(
    context: AudioContext,
    output: AudioNode,
    at: number,
    type: BiquadFilterType,
    frequency: number,
    peak: number,
    duration: number,
  ): void {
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
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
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

  private runningContext(): AudioContext | undefined {
    const context = this.keeper?.context();
    return this.enabled && context?.state === "running" ? context : undefined;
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
    this.stopFlightSounds();
    this.keeper?.dispose();
  }
}
