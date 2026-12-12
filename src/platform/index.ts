import {
  type AudioKeeper,
  keepAudioRunning,
} from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";

import type { FeedbackKind } from "../art/index.ts";

const tones: Record<FeedbackKind, [number, number]> = {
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

/** The audio context is created only from a browser user gesture. */
export class FeedbackSound {
  enabled = true;
  private keeper: AudioKeeper<AudioContext> | undefined;
  private lastSound = -Infinity;
  private readonly lastActionSound: Record<ActionCue, number> = {
    scan: -Infinity,
    undock: -Infinity,
    useRefused: -Infinity,
  };
  private disposed = false;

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
    { at = context.currentTime, fade = 0.12, glide = 0.09 } = {},
  ): void {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(start, at);
    oscillator.frequency.exponentialRampToValueAtTime(end, at + glide);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + fade);
    oscillator.connect(gain).connect(context.destination);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(at);
    oscillator.stop(at + (fade + 0.01));
  }

  dispose(): void {
    this.disposed = true;
    this.keeper?.dispose();
  }
}
