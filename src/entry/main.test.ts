import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";

import { LOADER_CONFIG } from "@andornaut/game-kit/runtime/load/loaderConfig";
import { createLoadingAttempts } from "@andornaut/game-kit/runtime/load/loadingAttempts";
import { type FrameTurn, pageToGame } from "@andornaut/game-kit/runtime/view/pagePoint";
import { PHASER_EVENTS } from "@andornaut/game-kit/test/phaser/loaderStub";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { AdaActionRootOptions } from "../ui/actions/index.ts";

const boot = vi.hoisted(() => ({
  app: {},
  appDispose: vi.fn(),
  appRoot: vi.fn(),
  blockWrites: vi.fn(),
  construct: vi.fn(),
  constructorThrows: false,
  crash: undefined as (() => void) | undefined,
  followFrame: vi.fn(),
  foregroundLeave: vi.fn(),
  foregroundRegister: vi.fn(),
  game: vi.fn(),
  instances: [] as {
    events: EventEmitter;
    destroy: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    loop: { wake: ReturnType<typeof vi.fn> };
    scene: { getScene: () => unknown };
  }[],
  launch: vi.fn(),
  load: vi.fn(),
  manifest: {} as unknown,
  requireNewer: vi.fn(),
  requiredBodies: new Map<string, unknown>(),
  reveal: { collect: vi.fn(), commit: vi.fn(), dispose: vi.fn() },
  scene: vi.fn(),
  sceneCreates: true,
  ship: true,
  startup: { crashed: false },
  stopFrame: vi.fn(),
  stopVisibility: vi.fn(),
  watchFrame: vi.fn(),
}));
vi.mock("virtual:ada-ui.css", () => ({}));
vi.mock("../ui/foregroundInput.ts", () => ({
  registerForegroundSurface: (surface: unknown) => {
    boot.foregroundRegister(surface);
    return boot.foregroundLeave;
  },
}));
vi.mock("../ui/actions/index.ts", () => ({
  createAdaActionRoot: (options: AdaActionRootOptions, root: HTMLElement) => {
    boot.appRoot(options, root);
    return { dispose: boot.appDispose };
  },
}));
vi.mock("./crash.ts", () => ({}));
vi.mock("../ui/crash/crashScreen.ts", () => ({
  CRASH_SCREEN: {
    stopGameOnCrash: (callback: () => void) => {
      boot.crash = callback;
    },
  },
}));
vi.mock("../saving/index.ts", () => ({
  saves: { blockWrites: boot.blockWrites, load: boot.load },
}));
vi.mock("../game/sceneRefresh.ts", () => ({ flushScene: vi.fn(), refreshScene: vi.fn() }));
vi.mock("../game/scene.ts", () => ({
  GameScene: class {
    events = new EventEmitter();
    controls = { reset: vi.fn(), setEnabled: vi.fn() };
    loads = { dispose: vi.fn(), failures: () => [], retryFailures: vi.fn(async () => {}) };
    disposeEntryResources = vi.fn();
    cache = {
      json: {
        get: (key: string) => {
          if (key === "art-manifest") {
            return boot.manifest;
          }
          if (boot.requiredBodies.has(key)) {
            return boot.requiredBodies.get(key);
          }
          const files: Record<string, string> = {
            "enemy-weapons": "enemy-weapons.json",
            "quantum-jump": "quantum-jump.json",
            "ship-material-palettes": "ship-paint.json",
            "ship-materials": "ship-materials.json",
          };
          return JSON.parse(readFileSync(`public/art/${files[key]}`, "utf8"));
        },
      },
    };
    textures = { exists: () => boot.ship };
    constructor(entropy: () => number, save: unknown, turn: () => FrameTurn) {
      boot.scene(entropy, save, turn);
    }
  },
}));
vi.mock("phaser", () => ({
  Core: { Events: { DESTROY: "destroy" } },
  Game: class {
    events = new EventEmitter();
    isRunning = true;
    canvas = { setAttribute: vi.fn() };
    scale = { gameSize: {} };
    loop = { wake: vi.fn() };
    pause = vi.fn();
    destroy = vi.fn();
    scene: { getScene: () => unknown };
    constructor(config: {
      scene: { events: EventEmitter }[];
      callbacks: { preBoot: (game: unknown) => void; postBoot: (game: unknown) => void };
    }) {
      boot.game(config);
      if (boot.constructorThrows) {
        throw new Error("constructor failed before handle");
      }
      this.scene = { getScene: () => config.scene[0] };
      boot.instances.push(this);
      config.callbacks.preBoot(this);
      config.callbacks.postBoot(this);
      queueMicrotask(() => {
        if (!boot.sceneCreates) {
          return;
        }
        (config.scene[0] as unknown as { entryCreate: (create: () => void) => void }).entryCreate(
          boot.construct,
        );
        config.scene[0]!.events.emit("create");
      });
    }
  },
  Scale: { CENTER_HORIZONTALLY: 1, NONE: 0 },
  Scenes: { Events: { CREATE: PHASER_EVENTS.Scenes.Events.CREATE } },
  WEBGL: 2,
}));
vi.mock("../pwa/index.ts", () => ({
  launchPhoneApp: boot.launch,
  requireNewerVersion: boot.requireNewer,
  setupPhoneApp: vi.fn(),
}));
vi.mock("../loading/startup.ts", () => ({ startupFence: boot.startup }));
vi.mock("../ui/bootReveal.ts", () => ({ prepareBootReveal: () => boot.reveal }));
vi.mock("./lifecycle.ts", () => ({ followPageVisibility: () => boot.stopVisibility }));
vi.mock("@andornaut/game-kit/runtime/web/view/dom/watchFrameTurn", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@andornaut/game-kit/runtime/web/view/dom/watchFrameTurn")
    >();
  return {
    lockGameOrientation: vi.fn(),
    watchFrameTurn: (...args: Parameters<typeof actual.watchFrameTurn>) => {
      const watch = actual.watchFrameTurn(...args);
      boot.watchFrame(...args, watch);
      return watch;
    },
  };
});
vi.mock("@andornaut/game-kit/runtime/web/view/phaser/followFrameTurn", () => ({
  followFrameTurn: (options: unknown, instance: unknown) => {
    boot.followFrame(options, instance);
    return boot.stopFrame;
  },
}));
function frameHost() {
  const media = Object.assign(new EventTarget(), { matches: false });
  const orientation = Object.assign(new EventTarget(), { type: "landscape-primary" });
  const documentElement = { removeAttribute: vi.fn(), setAttribute: vi.fn() };
  return {
    media,
    orientation,
    window: {
      document: { documentElement },
      matchMedia: vi.fn(() => media),
      screen: { orientation },
    },
  };
}
let frame: ReturnType<typeof frameHost>;

async function settle() {
  for (let n = 0; n < 30; n++) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.resolve();
  }
}
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  boot.instances.length = 0;
  boot.crash = undefined;
  boot.startup.crashed = false;
  boot.ship = true;
  boot.sceneCreates = true;
  boot.constructorThrows = false;
  boot.manifest = JSON.parse(readFileSync("public/art/manifest.json", "utf8"));
  boot.requiredBodies.clear();
  for (const key of ["ship-jets", "ship-retro-jets"]) {
    boot.requiredBodies.set(key, JSON.parse(readFileSync(`public/art/${key}.json`, "utf8")));
  }
  boot.launch.mockResolvedValue("play");
  boot.load.mockResolvedValue({ save: { version: 12 }, status: "loaded" });
  vi.stubGlobal("document", { getElementById: (id: string) => (id === "app" ? boot.app : {}) });
  frame = frameHost();
  vi.stubGlobal("screen", frame.window.screen);
  vi.stubGlobal("window", frame.window);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
async function entry() {
  const module = await import("./main.ts");
  const { requiredLoading } = await import("../loading/required.ts");
  const attempt = createLoadingAttempts({
    load: async (attempt) => {
      await module.prepareGame(requiredLoading, attempt);
      await module.startGame(attempt);
    },
    onReady: module.commitGame,
    onState: vi.fn(),
  });
  return { attempt, module };
}
it("keeps launch before storage and passes the complete save result to the scene", async () => {
  let release!: (value: unknown) => void;
  const save = new Promise((resolve) => {
    release = resolve;
  });
  boot.load.mockReturnValue(save);
  const { attempt } = await entry();
  const pending = attempt.start();
  await settle();
  const { loadingFailureChrome } = await import("../ui/loading/loadingFailure.ts");
  expect(boot.launch).toHaveBeenCalledExactlyOnceWith(loadingFailureChrome);
  expect(boot.load).toHaveBeenCalledOnce();
  expect(boot.game).not.toHaveBeenCalled();
  expect(boot.launch.mock.invocationCallOrder[0]).toBeLessThan(
    boot.load.mock.invocationCallOrder[0]!,
  );
  const result = {
    save: { pendingInteraction: { galaxy: 1 }, selectedGalaxy: 5, unlocked: [1, 3], version: 12 },
    status: "loaded",
  };
  release(result);
  await pending;
  const watch = boot.watchFrame.mock.calls[0]![2];
  expect(boot.watchFrame).toHaveBeenCalledExactlyOnceWith("landscape", frame.window, watch);
  expect(boot.scene).toHaveBeenCalledWith(expect.any(Function), result, watch.turn);
  expect(boot.followFrame).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ watch }),
    boot.instances[0],
  );
  const turn = boot.scene.mock.calls[0]![2] as () => FrameTurn;
  const size = { height: 360, width: 720 };
  const sideways = { height: 720, width: 360, x: 0, y: 0 };
  expect(pageToGame(turn(), { ...size, x: 0, y: 0 }, size, { x: 100, y: 50 })).toEqual({
    x: 100,
    y: 50,
  });
  frame.media.matches = true;
  frame.orientation.type = "portrait-primary";
  frame.media.dispatchEvent(new Event("change"));
  expect(turn()).toBe(90);
  expect(pageToGame(turn(), sideways, size, { x: 310, y: 100 })).toEqual({ x: 100, y: 50 });
  frame.orientation.type = "portrait-secondary";
  frame.orientation.dispatchEvent(new Event("change"));
  expect(turn()).toBe(-90);
  expect(pageToGame(turn(), sideways, size, { x: 50, y: 620 })).toEqual({ x: 100, y: 50 });
  expect(attempt.state.kind).toBe("ready");
  expect(boot.reveal.commit).toHaveBeenCalledOnce();
});
it("waits for actual deferred retirement before constructing a Retry, without latching save writes", async () => {
  boot.ship = false;
  const { attempt } = await entry();
  await attempt.start();
  expect(attempt.state.kind).toBe("failed");
  expect(boot.reveal.commit).not.toHaveBeenCalled();
  const failed = boot.instances[0]!;
  const scene = failed.scene.getScene() as {
    entryCurrent: () => boolean;
    controls: { reset: ReturnType<typeof vi.fn> };
    disposeEntryResources: ReturnType<typeof vi.fn>;
  };
  expect(scene.entryCurrent()).toBe(false);
  expect(scene.controls.reset).toHaveBeenCalled();
  expect(scene.disposeEntryResources).toHaveBeenCalledOnce();
  expect(failed.pause).toHaveBeenCalledOnce();
  expect(failed.destroy).toHaveBeenCalledWith(true);
  expect(failed.loop.wake).toHaveBeenCalledOnce();
  expect(boot.stopFrame).toHaveBeenCalledOnce();
  expect(boot.blockWrites).not.toHaveBeenCalled();
  boot.ship = true;
  const retry = attempt.retry();
  await settle();
  expect(boot.game).toHaveBeenCalledOnce();
  failed.events.emit("destroy");
  await retry;
  expect(boot.game).toHaveBeenCalledTimes(2);
  expect(boot.watchFrame).toHaveBeenCalledOnce();
  expect(boot.scene.mock.calls.map((call) => call[2])).toEqual([
    boot.watchFrame.mock.calls[0]![2].turn,
    boot.watchFrame.mock.calls[0]![2].turn,
  ]);
  expect(boot.load).toHaveBeenCalledOnce();
  expect(boot.reveal.commit).toHaveBeenCalledOnce();
});
it.each(["ship-jets", "ship-retro-jets"])(
  "blocks scene construction for malformed cached %s even after loader completion, then admits Retry",
  async (key) => {
    const geometry = boot.requiredBodies.get(key) as { headings: unknown[] };
    boot.requiredBodies.set(key, { ...geometry, headings: geometry.headings.slice(0, -1) });
    const { attempt, module } = await entry();
    await attempt.start();
    expect(attempt.state).toMatchObject({
      error: expect.objectContaining({ message: expect.stringContaining(key) }),
      kind: "failed",
    });
    expect(boot.construct).not.toHaveBeenCalled();
    expect(boot.reveal.commit).not.toHaveBeenCalled();
    expect(boot.blockWrites).not.toHaveBeenCalled();

    const failed = boot.instances[0]!;
    expect(failed.destroy).toHaveBeenCalledWith(true);
    boot.requiredBodies.set(key, geometry);
    const retry = attempt.retry();
    await settle();
    expect(boot.game).toHaveBeenCalledOnce();
    failed.events.emit("destroy");
    await retry;
    expect(attempt.state.kind).toBe("ready");
    expect(boot.game).toHaveBeenCalledTimes(2);
    expect(boot.construct).toHaveBeenCalledOnce();
    expect(boot.reveal.commit).toHaveBeenCalledOnce();
    expect(boot.load).toHaveBeenCalledOnce();
    module.disposeGame();
  },
);
it("keeps invalid material geometry out of the scene and retries through the launcher", async () => {
  boot.requiredBodies.set("ship-materials", { version: 1 });
  const { attempt, module } = await entry();
  await attempt.start();
  expect(attempt.state).toMatchObject({
    error: expect.objectContaining({ message: expect.stringContaining("ship materials") }),
    kind: "failed",
  });
  expect(boot.construct).not.toHaveBeenCalled();
  expect(boot.reveal.commit).not.toHaveBeenCalled();
  expect(boot.blockWrites).not.toHaveBeenCalled();
  const failed = boot.instances[0]!;
  expect(failed.destroy).toHaveBeenCalledWith(true);
  boot.requiredBodies.delete("ship-materials");
  const retry = attempt.retry();
  await settle();
  expect(boot.game).toHaveBeenCalledOnce();
  failed.events.emit("destroy");
  await retry;
  expect(attempt.state.kind).toBe("ready");
  expect(boot.construct).toHaveBeenCalledOnce();
  expect(boot.reveal.commit).toHaveBeenCalledOnce();
  expect(boot.load).toHaveBeenCalledOnce();
  module.disposeGame();
});
it("fails a scene that never creates once the loader's retries are spent, then admits Retry", async () => {
  vi.useFakeTimers();
  boot.sceneCreates = false;
  const { attempt, module } = await entry();
  const pending = attempt.start();
  const limit = LOADER_CONFIG.timeout * (LOADER_CONFIG.maxRetries + 1);
  await vi.advanceTimersByTimeAsync(limit - 1);
  expect(attempt.state.kind).toBe("loading");
  await vi.advanceTimersByTimeAsync(1);
  expect(attempt.state).toMatchObject({
    error: expect.objectContaining({ message: "Required scene creation timed out" }),
    kind: "failed",
  });
  await pending;
  expect(boot.construct).not.toHaveBeenCalled();
  expect(boot.reveal.commit).not.toHaveBeenCalled();
  expect(boot.blockWrites).not.toHaveBeenCalled();
  const failed = boot.instances[0]!;
  expect(failed.destroy).toHaveBeenCalledWith(true);
  boot.sceneCreates = true;
  const retry = attempt.retry();
  await settle();
  expect(boot.game).toHaveBeenCalledOnce();
  failed.events.emit("destroy");
  await retry;
  expect(attempt.state.kind).toBe("ready");
  expect(boot.construct).toHaveBeenCalledOnce();
  expect(boot.load).toHaveBeenCalledOnce();
  module.disposeGame();
});
it("revokes a retained successful game's resources synchronously on page disposal", async () => {
  const { attempt, module } = await entry();
  await attempt.start();
  const instance = boot.instances[0]!;
  module.disposeGame();
  module.disposeGame();
  expect(instance.destroy).toHaveBeenCalledOnce();
  expect(boot.appDispose).toHaveBeenCalled();
  expect(boot.appDispose.mock.invocationCallOrder[0]).toBeLessThan(
    instance.destroy.mock.invocationCallOrder[0]!,
  );
  expect(boot.stopFrame).toHaveBeenCalledOnce();
  expect(boot.stopVisibility).toHaveBeenCalledOnce();
  expect(boot.blockWrites).not.toHaveBeenCalled();
});
it("does not overlap a constructor that failed before exposing a public retirement handle", async () => {
  boot.constructorThrows = true;
  const { attempt } = await entry();
  await attempt.start();
  expect(attempt.state).toMatchObject({
    error: { phase: "unavailable-retirement" },
    kind: "failed",
  });
  boot.constructorThrows = false;
  await attempt.retry();
  expect(attempt.state.kind).toBe("failed");
  expect(boot.game).toHaveBeenCalledOnce();
  expect(boot.blockWrites).not.toHaveBeenCalled();
});
it.each(["reloading", "unsupported"])(
  "never reads storage or constructs when launch is %s",
  async (result) => {
    boot.launch.mockResolvedValue(result);
    const { attempt } = await entry();
    await attempt.start();
    expect(boot.load).not.toHaveBeenCalled();
    expect(boot.game).not.toHaveBeenCalled();
    expect(boot.reveal.commit).not.toHaveBeenCalled();
  },
);
it("keeps the crash fence while a save read settles and never enters the game", async () => {
  let release!: (value: unknown) => void;
  boot.load.mockReturnValue(
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  const { attempt } = await entry();
  const pending = attempt.start();
  await settle();
  boot.crash!();
  release({ status: "loaded" });
  await pending;
  expect(boot.blockWrites).toHaveBeenCalledWith("game crashed");
  expect(boot.game).not.toHaveBeenCalled();
});
it("does not start launch or storage after an earlier module-download crash", async () => {
  boot.startup.crashed = true;
  const { attempt } = await entry();
  await attempt.start();
  expect(boot.blockWrites).toHaveBeenCalledWith("game crashed");
  expect(boot.launch).not.toHaveBeenCalled();
  expect(boot.load).not.toHaveBeenCalled();
});

it("starts a newer-save update while required artwork is blocked, without constructing or writing", async () => {
  boot.load.mockResolvedValue({ status: "newer" });
  const module = await import("./main.ts");
  const { requiredLoading } = await import("../loading/required.ts");
  const unobserve = requiredLoading.observe({ retry: () => {}, status: () => "failed" });
  const prepare = createLoadingAttempts({
    load: (attempt) => module.prepareGame(requiredLoading, attempt),
    onState: vi.fn(),
  });
  await prepare.start();
  expect(boot.requireNewer).toHaveBeenCalledOnce();
  expect(boot.game).not.toHaveBeenCalled();
  expect(boot.blockWrites).not.toHaveBeenCalled();
  expect(requiredLoading.state.kind).toBe("failed");
  unobserve();
  module.disposeGame();
});

it("defers entry until an actual attempt and coalesces repeated cached-module callers", async () => {
  const module = await import("./main.ts");
  const { requiredLoading } = await import("../loading/required.ts");
  expect(boot.load).not.toHaveBeenCalled();
  expect(boot.game).not.toHaveBeenCalled();
  const attempts = createLoadingAttempts({
    async load(owner) {
      await module.prepareGame(requiredLoading, owner);
      const first = module.startGame(owner);
      expect(module.startGame(owner)).toBe(first);
      await first;
      expect((await import("./main.ts")).startGame(owner)).toBe(first);
    },
    onState: vi.fn(),
  });
  await attempts.start();
  expect(boot.load).toHaveBeenCalledOnce();
  expect(boot.game).toHaveBeenCalledOnce();
  module.disposeGame();
});

it("retains the crash write fence and pauses the actual owned instance after successful boot", async () => {
  const { attempt } = await entry();
  await attempt.start();
  boot.crash!();
  expect(boot.blockWrites).toHaveBeenCalledWith("game crashed");
  expect(boot.instances[0]!.pause).toHaveBeenCalledOnce();
  expect(boot.game).toHaveBeenCalledOnce();
});

it("owns one App root before game construction with the actual required registry ports", async () => {
  const { attempt, module } = await entry();
  const { requiredLoading, requiredReady } = await import("../loading/required.ts");
  expect(boot.appRoot).toHaveBeenCalledOnce();
  expect(boot.foregroundRegister).toHaveBeenCalledExactlyOnceWith({
    escape: "pass-through",
    ready: expect.any(Function),
    root: boot.app,
  });
  const [options, root] = boot.appRoot.mock.calls[0] as [AdaActionRootOptions, HTMLElement];
  expect(root).toBe(boot.app);
  expect(options.allowNonPrimaryTouch).toBe(true);
  // The App root owns taps on release, with the Kit's own pointer resolution.
  expect(options.pointerRelease).toEqual({});
  expect(options.required?.ready).toBe(requiredReady);
  const subscribe = vi.spyOn(requiredLoading, "subscribe");
  const invalidate = vi.fn();
  const stop = options.required!.subscribe(invalidate);
  expect(subscribe).toHaveBeenCalledWith(invalidate);
  expect(options.required!.ready()).toBe(requiredLoading.state.kind === "ready");
  stop();
  subscribe.mockRestore();
  await attempt.start();
  expect(boot.appRoot.mock.invocationCallOrder[0]).toBeLessThan(
    boot.scene.mock.invocationCallOrder[0]!,
  );
  module.disposeGame();
  expect(boot.appRoot).toHaveBeenCalledOnce();
});
it("revokes App actions on both existing and subsequent crash fences", async () => {
  const module = await import("./main.ts");
  expect(boot.appDispose).not.toHaveBeenCalled();
  expect(boot.foregroundLeave).not.toHaveBeenCalled();
  boot.crash!();
  expect(boot.appDispose).toHaveBeenCalledOnce();
  expect(boot.foregroundLeave).toHaveBeenCalledOnce();
  expect(boot.startup.crashed).toBe(true);
  module.disposeGame();
  vi.resetModules();
  boot.appDispose.mockClear();
  await import("./main.ts");
  expect(boot.appDispose).toHaveBeenCalledOnce();
  expect(boot.game).not.toHaveBeenCalled();
});
