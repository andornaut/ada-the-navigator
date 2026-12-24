import { expect, it, vi } from "vitest";

import { FeedbackSound } from "../platform/index.ts";
import type { MusicView } from "../platform/music.ts";
import { observeMusic } from "./sceneMusic.ts";
import { applyFeedbackSettings, followPage, hideUi } from "./sceneUi.ts";

vi.mock("phaser", () => ({ Scale: { Events: {} }, Scenes: { Events: {} } }));
vi.mock("./sceneRefresh.ts", async (original) => ({
  ...(await original<typeof import("./sceneRefresh.ts")>()),
  flushScene: vi.fn(),
}));

type Ui = Parameters<typeof hideUi>[0];

it("stops Music and a warp's sound as the page hides, when no further frame runs", () => {
  const playWarp = vi.fn();
  const update = vi.fn<(view: MusicView) => void>();
  const flight = { galaxy: 1 };
  const scene = {
    controls: { reset: vi.fn() },
    feedbackSound: { music: { update }, playWarp, stopFlightSounds: vi.fn() },
    model: {
      bossFight: null,
      inDanger: false,
      screen: "space",
      state: { dialogue: null, docked: null, flight, mode: "space" },
    },
    settingsOpen: false,
  };
  hideUi(scene as unknown as Ui);
  expect(playWarp).toHaveBeenCalledExactlyOnceWith("cancel");
  expect(update).toHaveBeenCalledExactlyOnceWith({
    boss: null,
    covered: false,
    danger: false,
    flight,
    hidden: true,
    place: "sunflower",
  });
});

it.each([
  ["sunflower", "space", "space", 1],
  ["cartwheel", "space", "space", 2],
  ["whirlpool", "space", "space", 3],
  ["needle", "space", "space", 4],
  ["andromeda", "space", "space", 5],
  ["phantom", "space", "space", 6],
  ["phantom", "story", "space", 6],
  ["startup", "start", "home", null],
  ["earth", "story", "home", null],
  ["earth", "selector", "home", null],
] as const)("plays the %s bed on the %s screen in %s", (place, screen, mode, galaxy) => {
  const update = vi.fn<(view: MusicView) => void>();
  const flight = galaxy && { galaxy };
  const scene = {
    feedbackSound: { music: { update } },
    model: { bossFight: null, inDanger: false, screen, state: { flight, mode } },
    settingsOpen: false,
  };
  observeMusic(scene as unknown as Parameters<typeof observeMusic>[0], false);
  expect(update.mock.calls[0]![0].place).toBe(place);
});

it("applies the Music and Sound effects settings independently", () => {
  const feedbackSound = new FeedbackSound();
  const scene = {
    cameras: { main: { shakeEffect: { reset: vi.fn() } } },
    feedbackSound,
    reducedMotion: false,
  };
  const change = (settings: Parameters<typeof applyFeedbackSettings>[1]) =>
    applyFeedbackSettings(scene as unknown as Ui, settings);
  for (const [music, sound] of [
    [true, false],
    [false, true],
    [false, false],
    [true, true],
  ] as const) {
    change({ music, reducedMotion: false, sound });
    expect([feedbackSound.music.enabled, feedbackSound.enabled]).toEqual([music, sound]);
  }
});

it("opens audio from the window's gestures and the page's visibility", () => {
  const keepRunning = vi.fn();
  const page = { document: new EventTarget(), window: new EventTarget() };
  vi.stubGlobal("document", page.document);
  vi.stubGlobal("window", page.window);
  const scene = {
    events: { once: vi.fn() },
    feedbackSound: { keepRunning },
  };
  followPage(scene as unknown as Ui, {
    blockReturnInput: vi.fn(),
    disposePartial: vi.fn(),
    hide: vi.fn(),
    stopPartial: undefined,
    unregisterReturn: vi.fn(),
  });
  vi.unstubAllGlobals();
  expect(keepRunning).toHaveBeenCalledExactlyOnceWith(page.window, page.document);
});
