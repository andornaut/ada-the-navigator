import { readdirSync, readFileSync } from "node:fs";

import { AUDIO_UNLOCK_EVENTS } from "@andornaut/game-kit/runtime/web/pwa/dom/audioUnlock";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { FeedbackKind } from "../art/index.ts";
import type { FlightAudio } from "../model/flight/index.ts";
import { FakeAudio, type FakeNode, FakeOfflineAudio } from "../testing/fakeAudio.ts";
import { markdownSection, markdownTable, tableRecords } from "../testing/markdownTable.ts";
import { FeedbackSound } from "./index.ts";
import { MUSIC_GAIN } from "./musicScores.ts";
import { limit, OUTPUT } from "./outputStage.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const page = (name: string) =>
  readFileSync(new URL(`../../art/${name}.md`, import.meta.url), "utf8");

function fixture() {
  const contexts: FakeAudio[] = [];
  vi.stubGlobal(
    "AudioContext",
    class extends FakeAudio {
      constructor() {
        super();
        contexts.push(this);
      }
    },
  );
  vi.stubGlobal(
    "OfflineAudioContext",
    class extends FakeOfflineAudio {
      constructor(_channels: number, length: number, sampleRate: number) {
        super(length, sampleRate);
      }
    },
  );
  const sound = new FeedbackSound();
  const gestures = new EventTarget();
  sound.keepRunning(gestures);
  gestures.dispatchEvent(new Event(AUDIO_UNLOCK_EVENTS[0]));
  return { audio: contexts[0]!, sound };
}

const EVERY_FLIGHT_SOUND: FlightAudio = {
  collision: true,
  criticalShield: true,
  defeats: ["frigate"],
  enemyRelease: "other",
  explosion: { missile: "heavyMissile", owner: "player" },
  minePop: true,
  playerRelease: "scattershot",
  rockBreaks: [{ id: "rock", size: "large" }],
};
const HITS: FeedbackKind[] = ["damage", "enemyHit", "pickup"];

/** Plays a cue of every kind, a warp and music. */
function playEverything(sound: FeedbackSound) {
  sound.music.update({
    boss: null,
    covered: false,
    danger: false,
    flight: {},
    hidden: false,
    place: "sunflower",
  });
  sound.playFlight(HITS, EVERY_FLIGHT_SOUND);
  sound.playAction("scan");
  sound.playCue("achievement");
  sound.playWarp("swell");
  sound.playWarp("jump");
}
/** Every node a source reaches. */
function reached(node: FakeNode, seen = new Set<FakeNode>()): Set<FakeNode> {
  for (const next of node.outputs) {
    if (!seen.has(next)) {
      seen.add(next);
      reached(next, seen);
    }
  }
  return seen;
}

it("raises and limits levels as documented", () => {
  const settings = tableRecords(
    markdownTable(markdownSection(page("flight-sound"), "## Output level"), "Setting"),
  );
  expect(
    Object.fromEntries(settings.map(({ Setting, Value }) => [Setting, Number(Value)])),
  ).toEqual({ "Limiter knee": OUTPUT.knee, "Output gain": OUTPUT.gain });
  const [, music] = /music gain of (\d\.\d+),/u.exec(page("music"))!;
  expect(MUSIC_GAIN).toBe(Number(music));

  const { audio, sound } = fixture();
  sound.playAction("scan");
  const shaper = audio.nodes.find(({ kind }) => kind === "shaper")!;
  const gain = audio.nodes.find(({ outputs }) => outputs[0] === shaper)!;
  const curve = shaper.curve!;
  /** What the stage makes of a level, as a shaper reads its curve: clamped, between two points. */
  const staged = (level: number) => {
    const input = Math.max(-1, Math.min(1, level * gain.gain.value));
    const place = ((input + 1) / 2) * (curve.length - 1);
    const point = Math.min(Math.floor(place), curve.length - 2);
    return curve[point]! + (curve[point + 1]! - curve[point]!) * (place - point);
  };
  expect(staged(0)).toBe(0);
  for (const level of [0.0001, 0.003, 0.02, 0.04, 0.05, 0.06, 0.08, 0.12, 0.2, 1]) {
    const size = level * 15.8;
    const expected = size <= 0.7 ? size : 0.7 + 0.3 * Math.tanh((size - 0.7) / 0.3);
    expect(staged(level)).toBeCloseTo(expected, 3);
    expect(staged(-level)).toBeCloseTo(-expected, 3);
    expect(staged(level)).toBeLessThan(1);
    expect(limit(size)).toBeCloseTo(expected, 10);
  }
});

it("plays every cue, the warp and all music through the one stage of its context", () => {
  const { audio, sound } = fixture();
  playEverything(sound);
  sound.enabled = false;
  sound.enabled = true;
  sound.playCue("transaction");
  const into = audio.nodes.filter(({ outputs }) => outputs.includes(audio.destination));
  expect(into.map(({ kind }) => kind)).toEqual(["shaper"]);
  const [stage, ...others] = audio.nodes.filter(({ outputs }) => outputs.includes(into[0]!));
  expect(others).toEqual([]);
  expect(audio.sources.length).toBeGreaterThan(40);
  for (const source of audio.sources) {
    expect(reached(source)).toContain(stage);
  }

  const next = fixture();
  next.sound.playAction("scan");
  expect(next.audio.nodes.filter(({ kind }) => kind === "shaper")).toHaveLength(1);
});

it("lets no other file reach the speakers", () => {
  const files = readdirSync(new URL(".", import.meta.url)).filter(
    (file) => file.endsWith(".ts") && !file.endsWith(".test.ts"),
  );
  const reaching = files.filter((file) =>
    /\bdestination\b/u.test(readFileSync(new URL(file, import.meta.url), "utf8")),
  );
  // The orchestra renders its loops offline, and music then plays them through the stage.
  expect(reaching).toEqual(["musicOrchestra.ts", "outputStage.ts"]);
});

it("fades what is cut, then releases it, and drops at once what an interruption stops", () => {
  const { audio, sound } = fixture();
  const cues = () => audio.sources.filter(({ outputs }) => outputs.length);
  audio.currentTime = 1;
  sound.playFlight(HITS, EVERY_FLIGHT_SOUND);
  sound.playAction("scan");
  sound.playWarp("swell");
  const playing = cues();
  const shares = playing.map((source) => audio.level(source, 1.2));
  sound.enabled = false;
  expect(playing.every((source) => reached(source).has(audio.destination))).toBe(true);
  expect(shares.some((share) => share !== 0)).toBe(true);
  for (const source of playing) {
    expect(audio.level(source, 1.02)).toBeCloseTo(0, 10);
    expect(audio.level(source, 3)).toBeCloseTo(0, 10);
  }
  vi.advanceTimersByTime(200);
  expect(playing.some((source) => reached(source).has(audio.destination))).toBe(false);

  sound.enabled = true;
  audio.currentTime = 5;
  sound.playFlight(HITS, EVERY_FLIGHT_SOUND);
  sound.playWarp("jump");
  const interrupted = cues();
  audio.setState("interrupted");
  expect(interrupted.some((source) => reached(source).has(audio.destination))).toBe(false);
  audio.setState("running");
  audio.currentTime = 6;
  sound.playAction("scan");
  expect(reached(audio.sources.at(-1)!)).toContain(audio.destination);
});

it("ends a sweep's tail at silence", () => {
  const { audio, sound } = fixture();
  sound.playAction("scan");
  const [sweep] = audio.sources;
  expect(audio.level(sweep!, 0.12)).toBeCloseTo(0.0001, 10);
  expect(audio.level(sweep!, sweep!.stopAt)).toBeCloseTo(0, 10);
});
