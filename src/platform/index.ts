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

/** The audio context is created only from a browser user gesture. */
export class FeedbackSound {
  enabled = true;
  private keeper: AudioKeeper<AudioContext> | undefined;
  private lastSound = -Infinity;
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
    const context = this.keeper?.context();
    if (
      !this.enabled ||
      !context ||
      context.state !== "running" ||
      context.currentTime - this.lastSound < 0.12
    ) {
      return;
    }
    const kind = kinds.find((kind) => kind === "damage") ?? kinds[0];
    if (!kind) {
      return;
    }
    this.lastSound = context.currentTime;
    const [start, end] = tones[kind];
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(start, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(end, context.currentTime + 0.09);
    gain.gain.setValueAtTime(0, context.currentTime);
    gain.gain.linearRampToValueAtTime(0.025, context.currentTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.12);
    oscillator.connect(gain).connect(context.destination);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start();
    oscillator.stop(context.currentTime + 0.13);
  }

  dispose(): void {
    this.disposed = true;
    this.keeper?.dispose();
  }
}
