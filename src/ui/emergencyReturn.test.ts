import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import { frameSteps, holdStepClock } from "@andornaut/game-kit/runtime/clock/fixedStep";
import { safeGameArea } from "@andornaut/game-kit/runtime/view/playView";
import { viewShift } from "@andornaut/game-kit/runtime/view/renderScale";
import ts from "typescript";
import { describe, expect, it, type Mock, vi } from "vitest";

import {
  HIT_FLASH_FILL,
  hitFlashAlpha,
  hitFlashBands,
  ModelFeedback,
  TELEPORT_DISTANCE,
} from "../art/feedback.ts";
import { CONTENT } from "../data/content.ts";
import { HIT_SHAKE } from "../data/layout.ts";
import { SCREEN } from "../data/screen.ts";
import { FLIGHT_FRAME_STEPS, SIMULATION_STEP_SECONDS } from "../data/simulation.ts";
import { cameraWorldView, playViewport, sceneFit } from "../game/camera/index.ts";
import { observeMusic } from "../game/sceneMusic.ts";
import { observeFeedback } from "../game/sceneRefresh.ts";
import { requiredReady } from "../loading/required.ts";
import { beginArrivalGrace, type FlightAudio, takeFlightAudio } from "../model/flight/index.ts";
import { GameModel } from "../model/game/gameModel.ts";
import { shipHeading } from "../model/nose.ts";
import { direction } from "../model/shipPhysics.ts";
import type { MusicView } from "../platform/music.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { EmergencyReturn, returnedOnDepletion } from "./emergencyReturn.ts";
import type { JumpPlay } from "./jumpOverlay.ts";
import { SAFE_AREA } from "./layout/core/playView.ts";
import { storyCoversScene } from "./story/index.ts";
// Execute the actual scene frame loop against the real model without booting Phaser's renderer.
const source = ts.createSourceFile(
  "scene.ts",
  readFileSync(new URL("../game/scene.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const sceneClass = source.statements.find(ts.isClassDeclaration)!;
const method = sceneClass.members.find(
  (node) => ts.isMethodDeclaration(node) && node.name.getText(source) === "update",
) as ts.MethodDeclaration;
const updateCode = ts.transpileModule(
  `(function(time, milliseconds) ${method.body!.getText(source)})`,
  { compilerOptions: { target: ts.ScriptTarget.ES2023 } },
).outputText;
const projectionCode = (name: string) => {
  const method = sceneClass.members.find(
    (node) => ts.isMethodDeclaration(node) && node.name.getText(source) === name,
  ) as ts.MethodDeclaration;
  const parameters = method.parameters.map((parameter) => parameter.getText(source)).join(",");
  return ts.transpileModule(`(function(${parameters}) ${method.body!.getText(source)})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2023 },
  }).outputText;
};
vi.mock("phaser", () => ({ Scale: { Events: {} }, Scenes: { Events: {} } }));

const jumpSource = {
  center: { x: 360, y: 180 },
  heading: shipHeading({ x: 1, y: 0 }),
  specks: [{ x: 11, y: 22 }],
};
function setup(bare = false) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.startGalaxy(1);
  const flight = model.state.flight!;
  flight.objects = [];
  endArrivalGrace(flight);
  flight.facing = { x: 1, y: 0 };
  flight.player = { x: 10000, y: 10000 };
  flight.cargo = 9;
  flight.shield = CONTENT.tuning.hazardDamage;
  flight.shots = [
    {
      ...flight.player,
      damage: 1,
      enemy: true,
      hitIds: [],
      id: "deplete",
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
    },
  ];
  const sample = vi.fn(() => ({ aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false }));
  const shakeEffect = { _offsetX: 0, isRunning: false };
  const feedback = new ModelFeedback();
  const play = vi.fn();
  feedback.baseline(model.state);
  const scene = {
    ahead: { frame: vi.fn() },
    cameras: {
      main: {
        height: 720,
        scrollX: -13,
        scrollY: 8,
        shake: vi.fn(() => {
          shakeEffect.isRunning = true;
        }),
        shakeEffect,
        width: 1440,
        zoom: 2,
      },
    },
    controls: {
      layout: () => ({
        insets: { bottom: 0, left: 0, right: 0, top: 0 },
        view: { height: 360, width: 720 },
      }),
      localMapOpen: vi.fn(() => false),
      overlay: { inert: false },
      reset: vi.fn(),
      sample,
      setEnabled: vi.fn(),
    },
    displayedFlight: flight,
    draw: vi.fn(),
    emergencyReturn: new EmergencyReturn(),
    entryCurrent: () => true,
    feedback,
    feedbackSound: {
      music: { update: vi.fn<(view: MusicView) => void>() },
      play,
      playCue: vi.fn(),
      playFlight: vi.fn<(kinds: ReturnType<ModelFeedback["observe"]>, audio: FlightAudio) => void>(
        (kinds) => play(kinds),
      ),
      playWarp: vi.fn(),
      stopDefeat: vi.fn(),
    },
    flightClock: 0,
    flightLive: true,
    // The frame before the first one the test runs, at time 0.
    flightStepClock: { bankedMs: 0, lastTimeMs: 0 },
    game: { loop: { rawDelta: 0 } },
    hitAt: -Infinity,
    hitFlashInk: { clear: vi.fn(), fillRect: vi.fn(), fillStyle: vi.fn() },
    holdSource: false,
    jetKeyline: { clear: vi.fn() },
    jets: { clear: vi.fn() },
    jumping: false,
    keylines: new Map([["player-ship", [{ setVisible: vi.fn() }]]]),
    model,
    occludedHull: { image: { setVisible: vi.fn() } },
    overlay: { clear: vi.fn() },
    quantum: bare
      ? undefined
      : { active: vi.fn(() => true), play: vi.fn<(play: JumpPlay) => void>() },
    reducedMotion: false,
    releaseFlightDisplay: vi.fn(),
    savedAt: 0,
    scale: { gameSize: { height: SCREEN.height, width: SCREEN.width }, zoom: 1 },
    screenShake: true,
    settingsOpen: false,
    storybook: { bursting: () => false, sleepSeconds: () => 1 },
    time: { now: 0 },
    warpZoom: null as number | null,
  };
  const document = { hidden: false };
  const flushScene = vi.fn();
  const snapshotSource = vi.fn(() => ({ ...jumpSource, heading: null }));
  const compromisedShield = vi.fn();
  const refreshScene = vi.fn();
  const renderConversation = vi.fn();
  const setRendering = vi.fn();
  const drawBackdrop = vi.fn();
  const setJumpView = vi.fn();
  const context = createContext({
    FLIGHT_FRAME_STEPS,
    HIT_FLASH_FILL,
    HIT_SHAKE,
    OVERNIGHT_SLEEP: { seconds: 1 },
    SAFE_AREA,
    SCREEN,
    SIMULATION_STEP_SECONDS,
    TELEPORT_DISTANCE,
    aheadGalaxy: () => null,
    aheadPage: () => ({ hidden: false, saveData: false }),
    cameraWorldView,
    coarsePointer: () => false,
    coverShip: vi.fn(),
    direction,
    document,
    drawBackdrop,
    drawBackdropLayer: vi.fn(),
    drawBackdropLayers: vi.fn(),
    drawCompromisedShield: compromisedShield,
    endJump: () => {
      scene.jumping = false;
    },
    flushScene,
    frameSteps,
    hitFlashAlpha,
    hitFlashBands,
    holdStepClock,
    jumpScene: () => ({ ...jumpSource, heading: null }),
    observeMusic,
    observeWeaponEquip: vi.fn(),
    playViewport,
    rasterDrawn: vi.fn(),
    refreshScene,
    renderConversation,
    requiredReady,
    returnedOnDepletion,
    safeGameArea,
    sceneFit,
    screenToWorld: (v: unknown) => v,
    setJumpView,
    setRendering,
    shipHeading,
    spaceJumpScene: snapshotSource,
    startRockBreaks: vi.fn(),
    startZips: vi.fn(),
    storyCoversScene,
    takeFlightAudio,
    viewShift,
    window: {},
  });
  Object.assign(context, { observeFeedback });
  Object.assign(scene, {
    canStepFlight: runInContext(projectionCode("canStepFlight"), context),
    coverEmergencyShip: runInContext(projectionCode("coverEmergencyShip"), context),
    drawHitFlash: runInContext(projectionCode("drawHitFlash"), context),
    finishEmergencyJump: runInContext(projectionCode("finishEmergencyJump"), context),
    mapCoversFlight: runInContext(projectionCode("mapCoversFlight"), context),
    playEmergencyJump: runInContext(projectionCode("playEmergencyJump"), context),
    project: runInContext(projectionCode("project"), context),
    projectLayer: runInContext(projectionCode("projectLayer"), context),
  });
  const frame = runInContext(updateCode, context) as (time: number, ms: number) => void;
  let time = 0;
  return {
    compromisedShield,
    document,
    drawBackdrop,
    flight,
    flushScene,
    frame: (ms = 31.25) => {
      time += ms;
      scene.time.now = time;
      scene.game.loop.rawDelta = ms;
      frame.call(scene, time, ms);
    },
    model,
    observe: context.observeFeedback as (view: typeof scene) => void,
    refreshScene,
    renderConversation,
    scene,
    setJumpView,
    setRendering,
    snapshotSource,
    startRockBreaks: context.startRockBreaks as Mock,
    startZips: context.startZips as Mock,
  };
}
it("feeds Music each frame's place, danger, boss, cover and page visibility", () => {
  const { document, flight, frame, model, scene } = setup();
  const heard = () => {
    frame();
    return scene.feedbackSound.music.update.mock.lastCall![0];
  };
  flight.shots = [];
  flight.shield = model.shieldMax;
  const calm = {
    boss: null,
    covered: false,
    danger: false,
    flight,
    hidden: false,
    place: "sunflower",
  };
  expect(heard()).toEqual(calm);

  const boss = vi.spyOn(model, "bossFight", "get").mockReturnValue("engaged");
  flight.shots = [
    {
      damage: 0,
      enemy: true,
      hitIds: [],
      id: "near",
      life: 60,
      piercing: false,
      velocity: { x: 0, y: 0 },
      x: flight.player.x + 200,
      y: flight.player.y,
    },
  ];
  frame();
  expect(heard()).toEqual({ ...calm, boss: "engaged", danger: true });
  boss.mockReturnValue(null);
  expect(heard()).toEqual({ ...calm, danger: true });
  flight.shots = [];
  expect(heard()).toEqual(calm);

  scene.settingsOpen = true;
  expect(heard()).toEqual({ ...calm, covered: true });
  scene.settingsOpen = false;
  model.state.dialogue = {} as NonNullable<GameModel["state"]["dialogue"]>;
  expect(heard()).toEqual({ ...calm, covered: true });
  model.state.dialogue = null;
  model.state.docked = {} as NonNullable<GameModel["state"]["docked"]>;
  expect(heard()).toEqual({ ...calm, covered: true });
  model.state.docked = null;
  document.hidden = true;
  expect(heard()).toEqual({ ...calm, hidden: true });
  document.hidden = false;

  flight.galaxy = 2;
  expect(heard()).toEqual({ ...calm, place: "cartwheel" });
  scene.model = relaunch(CONTENT, null);
  expect(scene.model.screen).toBe("start");
  scene.settingsOpen = true;
  expect(heard()).toEqual({ ...calm, flight: null, place: "startup" });
});

describe("emergency return presentation", () => {
  it("steps whole steps, drops time past a frame's limit and ignores a hidden interval", () => {
    const { document, flight, frame, scene, setRendering } = setup();
    flight.shots = [];
    flight.shield = scene.model.shieldMax;
    const started = flight.time;
    frame(300);
    expect(flight.time - started).toBeCloseTo(0.05);
    expect(scene.draw).toHaveBeenCalledOnce();
    expect(setRendering).toHaveBeenLastCalledWith(scene.game, scene, true);
    frame(10);
    expect(flight.time - started).toBeCloseTo(0.05);
    frame(10);
    expect(flight.time - started).toBeCloseTo(0.05 + 1 / 60);

    document.hidden = true;
    frame(60000);
    document.hidden = false;
    frame(60000);
    expect(flight.time - started).toBeCloseTo(0.05 + 1 / 60);
    frame(20);
    expect(flight.time - started).toBeCloseTo(0.05 + 2 / 60);
  });

  it("takes a late frame's flight in one step and a Use press once", () => {
    const { flight, frame, scene } = setup();
    flight.shots = [];
    flight.shield = scene.model.shieldMax;
    const step = vi.spyOn(scene.model, "step");
    const taken = () =>
      step.mock.calls.map(([seconds, { use }]) => [Math.round(seconds * 60), use]);
    scene.controls.sample.mockReturnValueOnce({
      aim: { x: 0, y: 0 },
      move: { x: 0, y: 0 },
      use: true,
    });
    // A press on a frame that banks no whole slice waits for the next one.
    frame(10);
    expect(taken()).toEqual([]);
    frame(45);
    frame(34);
    frame(16);
    expect(taken()).toEqual([
      [3, true],
      [2, false],
      [1, false],
    ]);
  });

  it("runs flight slower than real time through late frames, with its clocks in step", () => {
    const { flight, frame, scene, startRockBreaks, startZips } = setup();
    flight.shots = [];
    flight.shield = scene.model.shieldMax;
    const started = flight.time;
    const clock = scene.flightClock;
    // Ten frames of 100 ms: each steps 50 ms, and none of the rest is made up.
    for (let i = 0; i < 10; i++) {
      frame(100);
    }
    expect(flight.time - started).toBeCloseTo(0.5);
    expect(scene.flightClock - clock).toBeCloseTo(500);
    // Frames within the limit then keep real time again.
    for (let i = 0; i < 10; i++) {
      frame(50);
    }
    expect(flight.time - started).toBeCloseTo(1);
    expect(scene.flightClock - clock).toBeCloseTo(1000);
    expect(startRockBreaks).toHaveBeenLastCalledWith(scene, scene.flightClock);
    expect(startZips).toHaveBeenLastCalledWith(scene, scene.flightClock);
  });

  it("snapshots specks only for the confirmed return, never during ordinary flight or its held presentation", () => {
    const { flight, frame, scene, snapshotSource } = setup();
    const incoming = flight.shots[0]!;
    flight.shots = [];
    flight.shield = scene.model.shieldMax;
    for (let i = 0; i < 80; i++) {
      frame();
    }
    expect(scene.model.state.mode).toBe("space");
    expect(scene.controls.sample).toHaveBeenCalledWith({
      ship: { x: SCREEN.width / 2, y: SCREEN.height / 2 },
    });
    expect(snapshotSource).not.toHaveBeenCalled();
    flight.shield = CONTENT.tuning.hazardDamage;
    flight.shots = [incoming];
    frame();
    expect(scene.emergencyReturn.pending).toBe(true);
    expect(snapshotSource).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 100; i++) {
      frame();
    }
    expect(snapshotSource).toHaveBeenCalledTimes(1);
    expect(scene.quantum!.play).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ source: jumpSource }),
    );
  });

  it.each([false, true])(
    "locks input through the visible warning and preserves the return once (reduced motion: %s)",
    (reducedMotion) => {
      const { drawBackdrop, flight, frame, model, scene, setJumpView } = setup();
      scene.reducedMotion = reducedMotion;
      scene.screenShake = !reducedMotion;
      frame();
      expect(scene.feedbackSound.play).toHaveBeenCalledExactlyOnceWith(["damage"]);
      if (reducedMotion) {
        expect(scene.cameras.main.shake).not.toHaveBeenCalled();
        expect(scene.hitFlashInk.fillRect).not.toHaveBeenCalled();
      } else {
        expect(scene.cameras.main.shake).toHaveBeenCalledExactlyOnceWith(150, 0);
        expect(scene.cameras.main.shakeEffect.isRunning).toBe(true);
        expect(scene.hitFlashInk.fillStyle).toHaveBeenCalledExactlyOnceWith(HIT_FLASH_FILL, 1);
        expect(scene.hitFlashInk.fillRect).toHaveBeenCalledTimes(4);
      }
      expect(scene.draw).not.toHaveBeenCalled();
      expect(scene.emergencyReturn.line).toMatchObject({
        name: "Astra",
        speaker: "astra",
        text: "Shields are down. We need to jump to safety!",
      });
      expect(model.state).toMatchObject({ flight: null, mode: "home" });
      expect(scene.controls.overlay.inert).toBe(true);
      expect(scene.controls.setEnabled).toHaveBeenCalledWith(false);
      const saved = model.save();
      const cargo = model.state.economy.cargo;
      const frozen = structuredClone(flight);
      for (let i = 0; i < 94; i++) {
        frame();
      }
      expect(scene.quantum!.play).toHaveBeenCalledTimes(reducedMotion ? 0 : 1);
      expect(scene.feedbackSound.play).toHaveBeenCalledExactlyOnceWith(["damage"]);
      expect(scene.controls.sample).toHaveBeenCalledTimes(1);
      expect(scene.releaseFlightDisplay).not.toHaveBeenCalled();
      expect(flight).toEqual(frozen);
      frame();
      expect(scene.quantum!.play).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          earthArrival: !reducedMotion,
          emergency: reducedMotion,
          reducedMotion,
          source: jumpSource,
        }),
      );
      const play = scene.quantum!.play.mock.calls[0]![0];
      expect(scene.feedbackSound.playCue).toHaveBeenCalledExactlyOnceWith("emergencyReturn");
      for (const phase of ["swell", "jump", "cancel"] as const) {
        play.onPhase!(phase);
      }
      expect(scene.feedbackSound.playWarp.mock.calls).toEqual([["swell"], ["jump"], ["cancel"]]);
      if (reducedMotion) {
        expect(play.onView).toBeUndefined();
      } else {
        play.onView!(0.5, 0);
        expect(setJumpView).toHaveBeenCalledWith(scene, 0.5, 0);
        scene.warpZoom = 0.5;
        frame();
        expect(drawBackdrop).toHaveBeenCalledExactlyOnceWith(scene, flight, 0.5);
        scene.warpZoom = null;
      }
      play.onSwitch();
      expect(scene.holdSource).toBe(false);
      play.onDone();
      expect(scene.jumping).toBe(false);
      expect(scene.controls.overlay.inert).toBe(false);
      frame();
      expect(scene.quantum!.play).toHaveBeenCalledTimes(1);
      expect(scene.releaseFlightDisplay).toHaveBeenCalledTimes(1);
      expect(model.state.economy.cargo).toBe(cargo);
      expect(model.save()).toBe(saved);
      const loaded = relaunch(CONTENT, saved);
      expect(loaded.state.mode).toBe("home");
      expect(loaded.state.flight).toBeNull();
      expect(loaded.state.economy).toEqual(model.state.economy);
      expect(new EmergencyReturn().pending).toBe(false);
    },
  );
  it("holds the readable line across background and clamps the first resumed frame", () => {
    const { document, frame, scene } = setup();
    frame();
    document.hidden = true;
    frame(60000);
    expect(scene.emergencyReturn.line!.elapsed).toBe(0.03125);
    document.hidden = false;
    frame(60000);
    expect(scene.emergencyReturn.pending).toBe(true);
    expect(scene.quantum!.play).not.toHaveBeenCalled();
    for (let i = 0; i < 62; i++) {
      frame();
    }
    const play = scene.quantum!.play.mock.calls[0]![0];
    play.onSwitch();
    scene.quantum!.active.mockReturnValue(false);
    play.onDone();
    expect(scene.controls.overlay.inert).toBe(true);
    for (let i = 0; i < 31; i++) {
      frame();
    }
    expect(scene.emergencyReturn.pending).toBe(true);
    frame();
    expect(scene.quantum!.play).toHaveBeenCalledTimes(1);
    expect(scene.emergencyReturn.line).toBeNull();
    expect(scene.controls.overlay.inert).toBe(false);
  });
  it("advances only the failure visual clock while world and paused time stay held", () => {
    const { compromisedShield, document, flight, frame, scene } = setup(true);
    frame();
    const frozen = structuredClone(flight);
    frame();
    const age = compromisedShield.mock.lastCall![1];
    expect(age).toBeGreaterThan(0);
    expect(flight).toEqual(frozen);
    expect(scene.controls.sample).toHaveBeenCalledTimes(1);
    scene.settingsOpen = true;
    const held = scene.emergencyReturn.line!.elapsed;
    frame(1000);
    expect(scene.emergencyReturn.line!.elapsed).toBe(held);
    scene.settingsOpen = false;
    document.hidden = true;
    frame(1000);
    expect(scene.emergencyReturn.line!.elapsed).toBe(held);
    document.hidden = false;
    frame();
    frame();
    expect(compromisedShield.mock.lastCall![1]).toBeGreaterThan(age);
    expect(flight).toEqual(frozen);
    expect(scene.quantum).toBeUndefined();
  });
  it("finishes without jump art and releases the input lock", () => {
    const { frame, scene } = setup(true);
    for (let i = 0; i < 96; i++) {
      frame();
    }
    expect(scene.emergencyReturn.pending).toBe(false);
    expect(scene.holdSource).toBe(false);
    expect(scene.jumping).toBe(false);
    expect(scene.controls.overlay.inert).toBe(false);
  });
  it("ignores protected damage, depletion remaining in flight, and unrelated home transitions", () => {
    const { frame, model, scene } = setup();
    const flight = model.state.flight!;
    beginArrivalGrace(CONTENT, flight);
    flight.sinceDamage = 0;
    flight.shots = [];
    flight.objects = [
      {
        ...flight.player,
        asteroid: "asteroid-m1",
        hp: 5,
        id: "protected",
        kind: "rock",
        radius: 25,
      },
    ];
    scene.feedback.baseline(model.state);
    const shield = flight.shield;
    frame();
    expect(flight.lastBump).toBeGreaterThan(0);
    expect(flight.shield).toBe(shield);
    expect(scene.hitFlashInk.fillRect).not.toHaveBeenCalled();
    expect(scene.cameras.main.shake).not.toHaveBeenCalled();
    expect(scene.feedbackSound.play.mock.calls.flat(2)).not.toContain("damage");
    expect(scene.emergencyReturn.pending).toBe(false);
    expect(returnedOnDepletion(true, model.state, [{ type: "depleted" }])).toBe(false);
    expect(returnedOnDepletion(false, { flight: null, mode: "home" }, [{ type: "depleted" }])).toBe(
      false,
    );
    expect(returnedOnDepletion(true, { flight: null, mode: "home" }, [])).toBe(false);
    expect(scene.quantum!.play).not.toHaveBeenCalled();
  });
  it("rejects duplicate starts and releases pending presentation on disposal", () => {
    const presentation = new EmergencyReturn();
    expect(presentation.begin(true, jumpSource)).toBe(true);
    presentation.advance(true, 0.05);
    expect(presentation.begin(true, { ...jumpSource, heading: 0 })).toBe(false);
    expect(presentation.line!.elapsed).toBe(0.05);
    presentation.cancel();
    expect(presentation.advance(true, 10)).toBeNull();
    expect(presentation.line).toBeNull();
  });
  it("keeps input guarded after the warning until the jump completes", () => {
    const presentation = new EmergencyReturn();
    presentation.begin(true, jumpSource);
    for (let i = 0; i < 96; i++) {
      presentation.advance(true, 0.03125);
    }
    expect(presentation.pending).toBe(false);
    expect(presentation.active).toBe(true);
    expect(presentation.begin(true, jumpSource)).toBe(false);
    presentation.cancel();
    expect(presentation.active).toBe(false);
  });
});

it("carries a rock break from the frame loop to the player in place of the rock's hit tone", () => {
  const { flight, frame, model, scene } = setup();
  flight.shield = model.shieldMax;
  const at = { x: flight.player.x + 100, y: flight.player.y };
  flight.objects = [
    { ...at, asteroid: "asteroid-m1", hp: 1, id: "rock", kind: "rock", radius: 20 },
  ];
  flight.shots = [{ ...flight.shots[0]!, ...at, damage: 9, enemy: false, id: "break" }];
  scene.feedback.baseline(model.state);
  frame(20);
  expect(scene.feedbackSound.playFlight).toHaveBeenCalledExactlyOnceWith([], {
    rockBreaks: [{ id: "rock", size: "medium" }],
  });
  expect(scene.feedback.pulses.map(({ kind }) => kind)).toEqual(["hit"]);
});

it("drops the teleport tone only for a relocation inside a warp", () => {
  const { model, observe, scene } = setup();
  const player = model.state.flight!.player;
  player.x += 200;
  observe(scene);
  expect(scene.feedbackSound.play).toHaveBeenLastCalledWith(["teleport"]);
  scene.jumping = true;
  player.x += 200;
  observe(scene);
  expect(scene.feedbackSound.play).toHaveBeenLastCalledWith([]);
});

describe("shield loss in a live frame", () => {
  it.each(["asteroid", "projectile", "hazard"])("shows the first frame of a %s hit", (source) => {
    const { flight, frame, model, scene } = setup();
    flight.shield = model.shieldMax;
    // A 720 CSS px play area with the high-density backing capped at 2x.
    scene.scale.zoom = 0.5;
    if (source !== "projectile") {
      flight.shots = [];
      flight.objects = [
        source === "asteroid"
          ? {
              ...flight.player,
              asteroid: "asteroid-m1",
              hp: 5,
              id: "contact",
              kind: "rock",
              radius: 25,
            }
          : { ...flight.player, hp: 5, id: "hazard", kind: "hazard", radius: 25 },
      ];
    }
    scene.feedback.baseline(model.state);
    frame(20);
    expect(flight.shield).toBeLessThan(model.shieldMax);
    expect(scene.feedbackSound.play.mock.calls[0]![0]).toContain("damage");
    expect(scene.hitFlashInk.fillStyle).toHaveBeenCalledExactlyOnceWith(HIT_FLASH_FILL, 1);
    expect(scene.hitFlashInk.fillRect.mock.calls).toEqual([
      [-13, 8, 720, 6],
      [-13, 362, 720, 6],
      [-13, 14, 6, 348],
      [701, 14, 6, 348],
    ]);
    expect(scene.cameras.main.shake).toHaveBeenCalledExactlyOnceWith(150, 0);
    expect(scene.cameras.main.shakeEffect.isRunning).toBe(true);
  });

  it("restarts the border pose on a repeated hit without restarting a running shake", () => {
    const { flight, frame, model, scene } = setup();
    const incoming = structuredClone(flight.shots[0]!);
    flight.shield = model.shieldMax;
    scene.feedback.baseline(model.state);
    frame(20);
    const initial = scene.hitFlashInk.fillRect.mock.calls.slice(-4);
    frame(88);
    expect(scene.hitFlashInk.fillRect.mock.calls.slice(-4)).not.toEqual(initial);
    scene.cameras.main.shakeEffect._offsetX = -1;
    flight.shots = [{ ...incoming, ...flight.player, id: "second-hit" }];
    frame(20);
    expect(flight.shield).toBe(model.shieldMax - 2);
    expect(scene.hitFlashInk.fillRect.mock.calls.slice(-4)).toEqual(initial);
    expect(scene.hitFlashInk.fillStyle).toHaveBeenLastCalledWith(HIT_FLASH_FILL, 1);
    expect(scene.cameras.main.shake).toHaveBeenCalledTimes(1);
    expect(scene.cameras.main.shakeEffect._offsetX).toBe(-1);
    frame(359);
    expect(scene.hitFlashInk.fillStyle).toHaveBeenLastCalledWith(
      HIT_FLASH_FILL,
      hitFlashAlpha(false, 359),
    );
    const drawn = scene.hitFlashInk.fillRect.mock.calls.length;
    frame(1);
    expect(scene.hitFlashInk.fillRect).toHaveBeenCalledTimes(drawn);
    expect(scene.hitFlashInk.clear).toHaveBeenCalledTimes(5);
  });
});

describe("compromised shield return sequence", () => {
  it("expands and retracts the ring, clearing it on the first shared warp frame", () => {
    const { compromisedShield, frame, scene } = setup();
    frame(20);
    expect(compromisedShield).toHaveBeenCalledWith(scene, 0, { reducedMotion: false });
    scene.reducedMotion = true;
    for (let i = 0; i < 98; i++) {
      frame(20);
    }
    const ages = compromisedShield.mock.calls.map((call) => call[1] as number);
    expect(Math.max(...ages) * 55 + 23).toBeCloseTo(74, 1);
    expect(ages.indexOf(Math.max(...ages)) / 50).toBeCloseTo(1.7, 1);
    // At about half the outward time, the ring has travelled less than a fifth of the distance.
    expect(23 + 55 * ages[42]!).toBeCloseTo(30.14, 1);
    expect(ages[63]! - ages[42]!).toBeGreaterThan(ages[42]! - ages[21]!);
    expect(ages[95]).toBeLessThan(ages[85]!);
    expect(ages.at(-1)).toBeLessThan(0.07);
    expect(scene.quantum!.play).not.toHaveBeenCalled();
    frame(20);
    expect(scene.quantum!.play).toHaveBeenCalledOnce();
    expect(scene.emergencyReturn.line?.text).toBe("Shields are down. We need to jump to safety!");
    const play = scene.quantum!.play.mock.calls[0]![0];
    expect(play.onOpeningFrame).toBeUndefined();
    expect(scene.overlay.clear.mock.invocationCallOrder.at(-1)!).toBeGreaterThan(
      compromisedShield.mock.invocationCallOrder.at(-1)!,
    );
    const held = compromisedShield.mock.calls.length;
    const ringClears = scene.overlay.clear.mock.calls.length;
    play.onCover();
    expect(scene.jets.clear).toHaveBeenCalledOnce();
    expect(scene.jetKeyline.clear).toHaveBeenCalledOnce();
    expect(scene.keylines.get("player-ship")![0]!.setVisible).toHaveBeenCalledWith(false);
    expect(scene.occludedHull.image.setVisible).toHaveBeenCalledWith(false);
    expect(scene.overlay.clear).toHaveBeenCalledTimes(ringClears);
    play.onSwitch();
    for (let i = 0; i < 96; i++) {
      frame();
    }
    expect(scene.quantum!.play).toHaveBeenCalledOnce();
    expect(compromisedShield).toHaveBeenCalledTimes(held);
    expect(scene.holdSource).toBe(false);
    expect(scene.emergencyReturn.line).toBeNull();
    expect(scene.controls.overlay.inert).toBe(true);
  });

  it("holds the still ring for the existing warning before a reduced-motion warp", () => {
    const { compromisedShield, frame, scene } = setup();
    scene.reducedMotion = true;
    frame();
    expect(compromisedShield).toHaveBeenCalledWith(scene, 0, { reducedMotion: true });
    scene.reducedMotion = false;
    for (let i = 0; i < 94; i++) {
      frame();
    }
    expect(scene.quantum!.play).not.toHaveBeenCalled();
    frame();
    const play = scene.quantum!.play.mock.calls[0]![0];
    expect(play.onOpeningFrame).toBeUndefined();
    expect(play.reducedMotion).toBe(true);
    expect(scene.emergencyReturn.pending).toBe(false);
    expect(scene.emergencyReturn.line).not.toBeNull();
    const clear = scene.overlay.clear.mock.invocationCallOrder.at(-1)!;
    expect(compromisedShield.mock.invocationCallOrder.at(-1)!).toBeLessThan(clear);
    expect(clear).toBeLessThan(scene.quantum!.play.mock.invocationCallOrder[0]!);
    const held = compromisedShield.mock.calls.length;
    play.onCover();
    play.onSwitch();
    frame();
    expect(compromisedShield).toHaveBeenCalledTimes(held);
    expect(scene.emergencyReturn.line).not.toBeNull();
    play.onDone();
    expect(scene.emergencyReturn.line).toBeNull();
    expect(scene.controls.overlay.inert).toBe(false);
  });
});

describe("pages over the flight", () => {
  type Page = { readonly background: string; readonly holodisk?: boolean };
  // Shows a page over the paused flight, as the holodisk moment does, or none.
  const show = (model: GameModel, page: Page | null) =>
    Object.defineProperty(model, "storyView", {
      configurable: true,
      get: () => (page ? { page } : null),
    });
  // The flight without the fixture's depleting shot, so no emergency return starts.
  const calm = () => {
    const fixture = setup();
    fixture.flight.shots = [];
    fixture.flight.shield = fixture.model.shieldMax;
    return fixture;
  };

  it("keeps map UI and conversation live while the opaque map hides paused flight", () => {
    const { flight, frame, refreshScene, renderConversation, scene } = calm();
    const started = flight.time;
    scene.settingsOpen = true;
    scene.controls.localMapOpen.mockReturnValue(true);
    frame();
    expect(scene.draw).not.toHaveBeenCalled();
    expect(refreshScene).toHaveBeenLastCalledWith(scene, false, "frame");
    expect(renderConversation).toHaveBeenCalledOnce();
    scene.controls.localMapOpen.mockReturnValue(false);
    frame();
    expect(scene.draw).toHaveBeenCalledOnce();
    expect(flight.time).toBe(started);
    scene.controls.localMapOpen.mockReturnValue(true);
    scene.jumping = true;
    frame();
    expect(scene.draw).toHaveBeenCalledTimes(2);
  });

  it("neither draws nor renders the scene under a covering page and resumes once it closes", () => {
    const { flushScene, frame, model, refreshScene, renderConversation, scene, setRendering } =
      calm();
    const storyTick = vi.spyOn(model, "storyTick");
    show(model, { background: "kitchen" });
    frame();
    frame();
    expect(scene.draw).not.toHaveBeenCalled();
    // The box settles once as the page covers it, then is left under the page.
    expect(renderConversation).toHaveBeenCalledOnce();
    expect(setRendering).toHaveBeenLastCalledWith(scene.game, scene, false);
    // The page itself, its story clock and the save keep running; the hidden HUD does not.
    expect(refreshScene).toHaveBeenCalledTimes(2);
    expect(refreshScene).toHaveBeenLastCalledWith(scene, true, "frame");
    expect(storyTick).toHaveBeenCalledTimes(2);
    expect(flushScene).toHaveBeenCalled();
    show(model, null);
    frame();
    expect(scene.draw).toHaveBeenCalledOnce();
    expect(renderConversation).toHaveBeenCalledTimes(2);
    expect(setRendering).toHaveBeenLastCalledWith(scene.game, scene, true);
    expect(refreshScene).toHaveBeenLastCalledWith(scene, false, "frame");
  });

  it.each<Page>([
    { background: "aboard" },
    { background: "aboard", holodisk: true },
    { background: "aboardEmergency" },
  ])("keeps drawing and rendering under an aboard page %o, which shows the field", (page) => {
    const { frame, model, renderConversation, scene, setRendering } = calm();
    show(model, page);
    frame();
    expect(scene.draw).toHaveBeenCalledOnce();
    expect(renderConversation).toHaveBeenCalledOnce();
    expect(setRendering).toHaveBeenLastCalledWith(scene.game, scene, true);
  });
});
