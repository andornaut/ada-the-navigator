import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import { cssHex } from "@andornaut/game-kit/runtime/colour";
import { NO_INSETS, safeGameArea } from "@andornaut/game-kit/runtime/view/playView";
import { watchVisibilitySignals } from "@andornaut/game-kit/runtime/web/pwa/dom/visibility";
import { PHASER_EVENTS } from "@andornaut/game-kit/test/phaser/loaderStub";
import { storageFixture } from "@andornaut/game-kit/test/storageFixture";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { ModelFeedback } from "../art/index.ts";
import { CHEAT_COPY, type CheatId } from "../data/cheatCopy.ts";
import { CONTENT } from "../data/content.ts";
import { lineDuration } from "../data/conversations.ts";
import { ECONOMY, worldAmmoPack } from "../data/economy.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import { STATUS_PILL_LAYOUT } from "../data/layout.ts";
import { SCREEN } from "../data/screen.ts";
import { FLIGHT_FRAME_STEPS, SIMULATION_STEP_SECONDS } from "../data/simulation.ts";
import { START_SHIP_HEADING } from "../data/startShip.ts";
import { TASK_COLORS } from "../data/taskCategories.ts";
import { CHEAT_AMOUNT } from "../model/cheats.ts";
import { ensureDestination, ensureStation, takeFlightAudio } from "../model/flight/index.ts";
import { openRewoundCampaign } from "../model/game/campaignRewind.ts";
import { GameModel } from "../model/game/gameModel.ts";
import { projectMarkerDetails } from "../model/game/markerDetails.ts";
import { shipHeading } from "../model/index.ts";
import { gainSnapshot, type ItemGain, itemGains } from "../model/itemGains.ts";
import type { PennyMarker } from "../model/pennyMarkers.ts";
import { weaponName } from "../model/shop.ts";
import { flightStationContext, worldStationsNear } from "../model/stations/index.ts";
import type { GameSave } from "../model/types.ts";
import { UPGRADE_WEAPONS } from "../model/weapons.ts";
import { CURRENT_FLIGHT_TOPOLOGY } from "../model/world/index.ts";
import { createAdaSaves, SAVE_KEYS, SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { readStory, relaunch, supportEntropy } from "../testing/launch.ts";
import type { CheatAction } from "../ui/cheatActions.ts";
import type { JumpPlay } from "../ui/jumpOverlay.ts";
import { VIEW_HOST_ID } from "../ui/layout/core/css.ts";
import { SAFE_AREA } from "../ui/layout/core/playView.ts";
import { mapDistance, mapScreenLabels } from "../ui/map/index.ts";
import { createCoveredPaint } from "../ui/modalScenePaint.ts";
import { navigationEntry } from "../ui/navigationEntry.ts";
import { BOX_OCCUPANT, boxOccupant } from "../ui/notice.ts";
import { galaxiesAvailable } from "../ui/pause.ts";
import type { PauseState } from "../ui/pause/index.ts";
import { markerName } from "../ui/pennyMarkers.ts";
import { ShieldOreSpendCounter, type StatusView } from "../ui/statusPill.ts";
import { aboardGalaxy } from "../ui/story/storyPresentation.ts";
import { jumpCue, jumpScene } from "./sceneJump.ts";
import {
  finishRescueReceipt,
  type RescueHandoffDisplay,
  rescueHandoffLine,
  rescueHandoffSeconds,
} from "./sceneRescueHandoff.ts";
import { poiArtTops } from "./sceneTargetMarkers.ts";

describe("rescue receipt completion", () => {
  it.each([
    ["a seed pod", false, 1.8],
    ["a scrap barge", false, 1.8],
    ["a seed pod", true, 0.2],
  ] as const)("times the %s receipt with reduced motion %s", (item, reducedMotion, end) => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    const flight = model.state.flight!;
    const target = { id: "station", x: 0, y: 0 };
    const display: RescueHandoffDisplay = {
      flight,
      handoff: {
        contact: { name: "Astra", speaker: "astra" },
        craft: { ...target, item },
        galaxy: 1,
        quest: {
          icon: { jobType: "rescue", symbol: "job" },
          id: "test:rescue",
          itemText: item,
          name: item,
        },
        recipient: target,
        reward: { amount: 100, kind: "stardust" },
      },
      started: 0,
    };

    flight.time = end - 0.001;
    expect(rescueHandoffLine(display, reducedMotion)).toBeNull();
    flight.time = end;
    expect(rescueHandoffLine(display, reducedMotion)?.quest?.reward).toBeDefined();
  });

  it.each(["elapsed", "dismissed"] as const)("finishes an exposed receipt once when %s", (end) => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    const flight = model.state.flight!;
    const onReceiptFinished = vi.fn();
    const target = { id: "rescue", x: 0, y: 0 };
    const display: RescueHandoffDisplay = {
      flight,
      handoff: {
        contact: { name: "Astra", speaker: "astra" },
        craft: { ...target, item: "a capsule" },
        galaxy: 1,
        onReceiptFinished,
        quest: {
          icon: { jobType: "rescue", symbol: "job" },
          id: "test:rescue",
          itemText: "the capsule",
          name: "Rescue a capsule",
        },
        recipient: target,
        reward: { amount: 100, kind: "stardust" },
      },
      started: flight.time,
    };

    finishRescueReceipt(display);
    expect(rescueHandoffLine(display, false)).toBeNull();
    expect(onReceiptFinished).not.toHaveBeenCalled();

    flight.time += rescueHandoffSeconds(false);
    expect(rescueHandoffLine(display, false)?.quest?.reward).toBeDefined();
    expect(onReceiptFinished).not.toHaveBeenCalled();
    if (end === "elapsed") {
      flight.time += 60;
      expect(rescueHandoffLine(display, false)).toBeNull();
    } else {
      finishRescueReceipt(display);
    }
    finishRescueReceipt(display);
    expect(rescueHandoffLine(display, false)).toBeNull();
    expect(onReceiptFinished).toHaveBeenCalledTimes(1);
  });
});

// Execute production UI wiring against the real model without loading Phaser's DOM.
const source = ts.createSourceFile(
  "sceneUi.ts",
  readFileSync(new URL("./sceneUi.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const callbacks = new Map<string, string>();
function callback(name: string): string {
  const compiled = callbacks.get(name);
  if (compiled !== undefined) {
    return compiled;
  }
  let found: ts.Expression | ts.FunctionDeclaration | undefined;
  const visit = (node: ts.Node): void => {
    if (
      (ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node)) &&
      node.name.getText(source) === name &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) || ts.isObjectLiteralExpression(node.initializer))
    ) {
      found = node.initializer;
    }
    if (
      ts.isBinaryExpression(node) &&
      node.left.getText(source) === name &&
      ts.isArrowFunction(node.right)
    ) {
      found = node.right;
    }
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) {
      found = node;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!found) {
    throw new Error(`Missing production navigation callback ${name}`);
  }
  const code = ts.transpileModule(`(${found.getText(source).replace(/^export /u, "")})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2023 },
  }).outputText;
  callbacks.set(name, code);
  return code;
}
it("keeps the visible emergency jump source at flight scale until the covered switch", () => {
  const scene = {
    aboardArt: { fieldZoom: 0.35 },
    holdingJumpSource: true,
    model: {
      state: { flight: null, selectedGalaxy: 6 },
      storyView: { page: { background: "aboardEmergency" } },
    },
  };
  const zoom = runInContext(callback("aboardZoom"), createContext({ aboardGalaxy, scene }));
  expect(zoom()).toBeNull();
  scene.holdingJumpSource = false;
  expect(zoom()).toBe(0.35);
  scene.model.storyView.page.background = "adaRoom";
  expect(zoom()).toBeNull();
});

it("opens point cards with the short wrapped distance and only the disclosed identity", () => {
  const point = {
    category: "station",
    id: "station:0,0",
    identified: true,
    known: true,
    symbol: "station",
    x: -89_990,
    y: 0,
  } as const;
  const openMarkerDetails = vi.fn();
  const origin = { hasAttribute: () => false };
  for (const topology of [CURRENT_FLIGHT_TOPOLOGY, undefined]) {
    const flight = {
      galaxy: 1 as const,
      player: { x: 89_990, y: 0 },
      ...(topology && { topology }),
    };
    const scene = {
      controls: { openMarkerDetails },
      model: {
        markerDetails: (marker: PennyMarker) =>
          projectMarkerDetails(
            {
              label: (key) => (key === point.id ? "Flint Station" : ""),
              quests: () => [],
              scannableSites: () => [],
              task: () => undefined,
            },
            flight,
            { known: new Set(), storyTargets: [], waypoints: new Map() },
            marker,
          ),
        markerUse: () => undefined,
        state: { flight },
      },
    };
    const open = runInContext(
      callback("open"),
      createContext({ mapDistance, mapLabels: mapScreenLabels(CONTENT.labels), markerName, scene }),
    );
    open(point, origin);
    expect(openMarkerDetails).toHaveBeenLastCalledWith(
      expect.objectContaining({ description: "Station · 222 km", title: "Flint Station" }),
      origin,
      undefined,
    );
    open({ ...point, identified: false }, origin);
    expect(openMarkerDetails).toHaveBeenLastCalledWith(
      expect.objectContaining({ description: "222 km", title: "Unknown signal" }),
      origin,
      undefined,
    );
  }
});

it("restores flight admission before running a quest marker's targeted Use", () => {
  const offer = { label: () => "Talk", reason: vi.fn(() => null), run: vi.fn() };
  const openMarkerDetails = vi.fn();
  const scene = {
    controls: { navigationCovered: () => false, openMarkerDetails },
    enabled: true,
    model: {
      markerDetails: () => ({
        details: { targetId: "pip" },
        kind: "quest",
        point: { distance: 100, identified: true, symbol: "destination" },
      }),
      markerQuestActions: () => ({ details: vi.fn(), toggle: vi.fn(), tracking: vi.fn() }),
      markerUse: () => offer,
      state: {},
    },
    settingsOpen: false,
    startShown: false,
  };
  const document = { hidden: false };
  const context = createContext({
    apply: (run: () => void) => run(),
    document,
    jumpAvailable: () => true,
    mapDistance,
    mapLabels: mapScreenLabels(CONTENT.labels),
    markerName,
    scene,
  });
  const open = runInContext(callback("open"), context);
  open({}, { hasAttribute: () => true });
  expect(openMarkerDetails).not.toHaveBeenCalled();
  open({}, { hasAttribute: () => false });
  const use = openMarkerDetails.mock.lastCall![2];
  expect(use.reason).toBe(offer.reason);
  expect(offer.run).not.toHaveBeenCalled();
  scene.settingsOpen = true;
  expect(use.label()).toBe("Talk");
  use.run();
  scene.settingsOpen = false;
  document.hidden = true;
  expect(use.label()).toBeNull();
  use.run();
  expect(offer.run).not.toHaveBeenCalled();
  document.hidden = false;
  use.run();
  expect(offer.run).toHaveBeenCalledOnce();
});

it("presses Use from the in-world Use icon instead of opening its quest details", () => {
  const openMarkerDetails = vi.fn();
  const requestUse = vi.fn();
  const details = { quests: [{ id: "story:1:1" }], targetId: "station" };
  const markerDetails = vi.fn(() => ({
    details,
    kind: "quest",
    point: { distance: 100, identified: true, symbol: "station" },
  }));
  const quest = { details: vi.fn(() => details), toggle: vi.fn(() => true), tracking: vi.fn() };
  const markerQuestActions = vi.fn(() => quest);
  const markerUse = vi.fn();
  const renderConversation = vi.fn();
  const scene = {
    calloutState: { id: "station" },
    controls: { navigationCovered: () => false, openMarkerDetails, requestUse },
    enabled: true,
    model: {
      markerDetails,
      markerQuestActions,
      markerUse,
      state: {},
      useTarget: { action: "dock", id: "station" },
    },
    settingsOpen: false,
    startShown: false,
    useCallout: { alpha: 1, visible: true },
  };
  const open = runInContext(
    callback("open"),
    createContext({
      TASK_COLORS,
      apply: (run: () => void) => run(),
      document: { hidden: false },
      mapDistance,
      mapLabels: mapScreenLabels(CONTENT.labels),
      markerName,
      renderConversation,
      scene,
    }),
  );
  const callout = { hasAttribute: (name: string) => name === "data-use-callout" };
  open({ id: "station" }, callout);
  expect(requestUse).toHaveBeenCalledOnce();
  expect(openMarkerDetails).not.toHaveBeenCalled();
  expect(markerDetails).not.toHaveBeenCalled();
  // A faded, moved or stale icon presses nothing and opens nothing.
  for (const stale of [
    { alpha: 0, calloutId: "station", targetId: "station" },
    { alpha: 1, calloutId: "other", targetId: "station" },
    { alpha: 1, calloutId: "station", targetId: "other" },
  ]) {
    scene.useCallout.alpha = stale.alpha;
    scene.calloutState.id = stale.calloutId;
    scene.model.useTarget = { action: "dock", id: stale.targetId };
    open({ id: "station" }, callout);
  }
  expect(requestUse).toHaveBeenCalledOnce();
  expect(openMarkerDetails).not.toHaveBeenCalled();
  // The ordinary marker still opens the target's details.
  open({ id: "station", taskCategory: "job" }, { hasAttribute: () => false });
  expect(openMarkerDetails).toHaveBeenCalledOnce();
  expect(requestUse).toHaveBeenCalledOnce();
  const [card] = openMarkerDetails.mock.lastCall!;
  expect(quest.details).not.toHaveBeenCalled();
  expect(card.tracking.toggle()).toBe(true);
  expect(quest.toggle).toHaveBeenCalledOnce();
  expect(quest.details).not.toHaveBeenCalled();
  expect(renderConversation).toHaveBeenCalledWith(scene, true);
  expect(card.quests()).toBe(details);
  expect(quest.toggle).toHaveBeenCalledOnce();
  // The title's tracked badge takes the target's task tint only while it is tracked.
  expect(card.tracking.trackedFace()).toBeNull();
  quest.tracking.mockReturnValue({ tracked: false });
  expect(card.tracking.trackedFace()).toBeNull();
  quest.tracking.mockReturnValue({ tracked: true });
  expect(card.tracking.trackedFace()).toBe(TASK_COLORS.job);
});

function controlArgument(name: string): string {
  let argument: ts.Expression | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText(source) === `scene.controls.${name}`) {
      argument = node.arguments[0];
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!argument) {
    throw new Error(`Missing production control argument ${name}`);
  }
  return ts.transpileModule(`(${argument.getText(source)})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2023 },
  }).outputText;
}
function pauseView(model: GameModel, screen: string = model.screen, covered = false): PauseState {
  const context = createContext({
    covered,
    document: { hidden: false },
    mapField: () => null,
    navigationEntry,
    scene: { jumping: false, model },
    screen,
    shipView: () => ({ name: "current ship" }),
    start: screen === "start",
    state: model.state,
  });
  const refresh = source.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "refreshScene",
  ) as ts.FunctionDeclaration;
  const entry = refresh
    .body!.statements.flatMap((node) =>
      ts.isVariableStatement(node) ? [...node.declarationList.declarations] : [],
    )
    .find((node) => node.name.getText(source) === "entry")!;
  runInContext(
    ts.transpileModule(`const entry = ${entry.initializer!.getText(source)};`, {
      compilerOptions: { target: ts.ScriptTarget.ES2023 },
    }).outputText,
    context,
  );
  return runInContext(controlArgument("setPause"), context) as PauseState;
}

function flight() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [1, 3];
  model.state.prologueSeen = true;
  model.startGalaxy(1);
  model.state.flight!.objects = [];
  model.state.flight!.dangerFor = 0;
  model.state.dialogue = null;
  return model;
}
function navigation(model: GameModel) {
  let localMapOpen = true;
  const controls = {
    closePause: vi.fn(() => {
      localMapOpen = false;
    }),
    focusGalaxies: vi.fn(),
  };
  const scene = {
    controls,
    emergencyReturn: { active: false },
    entryCurrent: () => true,
    galaxies: { jump: vi.fn() },
    jumping: false,
    model,
    quantum: {},
    settingsOpen: model.galaxyMapShownInFlight,
  };
  const loadGalaxyArt = vi.fn();
  const jumpThen = vi.fn((action: () => void, prepare?: () => void) => {
    prepare?.();
    action();
  });
  const context = createContext({
    apply: (action: () => void) => action(),
    jumpThen,
    loadGalaxyArt,
    newer: false,
    requiredReady: () => true,
    scene,
  });
  context.jumpAvailable = runInContext(callback("jumpAvailable"), context);
  context.closeGalaxyMap = runInContext(callback("closeGalaxyMap"), context);
  context.leaveFlight = runInContext(callback("leaveFlight"), context);
  const onEarth = runInContext(callback("onEarth"), context) as () => void;
  const onJump = runInContext(callback("onJump"), context) as () => void;
  return {
    controls,
    jumpThen,
    loadGalaxyArt,
    localMapOpen: () => localMapOpen,
    onEarth,
    onJump,
    scene,
  };
}

it("passes the live balance to Map and charges Travel here only at the quantum switch", () => {
  const model = flight();
  const live = model.state.flight!;
  const growers = ensureDestination(CONTENT, "growers", live);
  model.state.progress[1].known.push(growers.id);
  const target = worldStationsNear(flightStationContext(live), ECONOMY, 1, 40000, live.player)[0]!;
  ensureStation(CONTENT, target.id, live);
  model.state.progress[1].stations.push(target.id);
  exploreAround(model.state.progress[1], [target]);
  const jumpThen =
    vi.fn<(action: () => void, prepare: () => void, continuing: boolean, route: string) => void>();
  const preloadTravelArt = vi.fn();
  const scene = { model };
  const onTravel = runInContext(
    callback("onTravel"),
    createContext({ jumpThen, preloadTravelArt, scene }),
  ) as (id: string) => void;
  const before = { ...live.player };

  model.state.economy.stardust = 49;
  expect(pauseView(model).stardust).toBe(49);
  onTravel(target.id);
  expect(jumpThen).not.toHaveBeenCalled();
  expect(preloadTravelArt).not.toHaveBeenCalled();

  model.state.economy.stardust = 50;
  expect(pauseView(model).stardust).toBe(50);
  onTravel(growers.id);
  expect(jumpThen).not.toHaveBeenCalled();
  onTravel(target.id);
  expect(jumpThen).toHaveBeenCalledExactlyOnceWith(
    expect.any(Function),
    expect.any(Function),
    false,
    "local-travel",
  );
  jumpThen.mock.calls[0]![1]();
  expect(preloadTravelArt).toHaveBeenCalledExactlyOnceWith(
    scene,
    live,
    expect.objectContaining({ x: target.x, y: target.y }),
    undefined,
  );
  expect(live.player).toEqual(before);
  expect(model.state.economy.stardust).toBe(50);
  model.state.economy.stardust = 49;
  jumpThen.mock.calls[0]![0]();
  expect(live.player).toEqual(before);
  expect(model.state.economy.stardust).toBe(49);

  model.state.economy.stardust = 50;
  onTravel(target.id);
  jumpThen.mock.calls[1]![0]();
  expect(live.player).toEqual({ x: target.x, y: target.y });
  expect(model.state.economy.stardust).toBe(0);
});

it("cues only the purchases, donations and deposits that succeed", () => {
  const playCue = vi.fn();
  const model = {
    buy: vi.fn(() => ({ kind: "refused" })),
    depositAtStation: vi.fn(),
    donate: vi.fn(() => ({ kind: "refused" })),
    state: { flight: { cargo: 4 } },
  };
  const context = createContext({
    apply: (action: () => void) => action(),
    item: (key: string) => key,
    projectId: (key: string) => (key.startsWith("project:") ? key.slice(8) : null),
    scene: { feedbackSound: { playCue }, model },
  });
  context.transact = runInContext(callback("transact"), context);
  const buy = runInContext(callback("buy"), context) as (key: string) => void;
  const deposit = runInContext(callback("deposit"), context) as { run: () => void };
  buy("laser");
  buy("project:ring");
  deposit.run();
  expect(playCue).not.toHaveBeenCalled();
  model.buy.mockReturnValue({ kind: "bought" });
  buy("laser");
  model.donate.mockReturnValue({ kind: "paid" });
  buy("project:ring");
  model.depositAtStation.mockImplementation(() => {
    model.state.flight.cargo = 0;
  });
  deposit.run();
  expect(model.donate).toHaveBeenLastCalledWith("ring");
  expect(playCue.mock.calls).toEqual([["transaction"], ["transaction"], ["transaction"]]);
});

it("opens Galaxies directly from Local Map and keeps the flight in place", () => {
  const model = flight();
  const navigationCovered = vi.fn(() => false);
  const play = vi.fn();
  const scene = { controls: { navigationCovered }, jumping: false, model, quantum: { play } };
  const open = runInContext(
    callback("scene.openGalaxies"),
    createContext({ apply: (action: () => boolean) => action(), galaxiesAvailable, scene }),
  );

  const live = model.state.flight!;
  const position = { ...live.player };
  open();
  expect(model.galaxyMapShownInFlight).toBe(true);
  expect(model.state.flight).toBe(live);
  expect(live.player).toEqual(position);
  expect(play).not.toHaveBeenCalled();
  model.closeGalaxyMap();
  navigationCovered.mockReturnValue(true);
  open();
  expect(model.galaxyMapOpen).toBe(false);
  navigationCovered.mockReturnValue(false);
  scene.jumping = true;
  open();
  expect(model.galaxyMapOpen).toBe(false);
  scene.jumping = false;
  model.state.flight!.dangerFor = 1;
  open();
  expect(model.galaxyMapOpen).toBe(false);
});

it("uses the Start heading for both sides of a warp on the Galaxy Map", () => {
  const model = flight();
  model.state.flight!.facing = { x: -1, y: 0 };
  const chartHeading = vi.fn(() => 0);
  const scene = {
    galaxies: { isOpen: () => model.galaxyMapOpen, shipHeading: chartHeading },
    model,
    scale: { gameSize: { height: 360, width: 720 }, zoom: 1 },
    specks: [],
  } as unknown as Parameters<typeof jumpScene>[0];

  const departure = jumpScene(scene);
  expect(departure).toEqual({ center: { x: 360, y: 180 }, heading: 32, specks: [] });
  expect(model.openGalaxyMap()).toBe(true);
  const mapArrival = jumpScene(scene);
  const mapDeparture = jumpScene(scene);
  expect(mapArrival).toEqual({ ...departure, heading: START_SHIP_HEADING });
  expect(mapDeparture).toEqual(mapArrival);
  expect(chartHeading).not.toHaveBeenCalled();
  model.closeGalaxyMap();
  expect(jumpScene(scene)).toEqual(departure);
});

it.each(["entry", "flight", "refused", "story", "no flight"] as const)(
  "ends the cover when the confirmed switch has no drawing flight (%s)",
  (blocked) => {
    const source = { center: { x: 0, y: 0 }, heading: null, specks: [] };
    const play = vi.fn<(options: JumpPlay) => void>();
    const state = { flight: {}, mode: "space" };
    const model = { galaxyMapOpen: true, state, storyView: null as unknown };
    const scene = {
      afterFlightDraw: vi.fn(),
      emergencyReturn: { active: false },
      entryCurrent: vi.fn(() => true),
      galaxies: { show: vi.fn() },
      jumping: false,
      model,
      quantum: { play },
      reducedMotion: false,
      settingsOpen: false,
    };
    const requiredReady = vi.fn(() => false);
    const prepare = vi.fn();
    const action = vi.fn(() => {
      if (blocked === "story") {
        model.storyView = {};
      }
      if (blocked === "no flight") {
        state.mode = "home";
      }
      return blocked !== "refused";
    });
    const preloadTravelArt = vi.fn();
    const fields = createContext({
      apply: (doAction: () => void) => {
        if (requiredReady()) {
          doAction();
        }
      },
      blockJumpInput: false,
      coverShip: vi.fn(),
      disposeArrival: undefined,
      endJump: () => {
        scene.jumping = false;
      },
      jumpScene: () => source,
      newer: false,
      preloadTravelArt,
      refreshScene: vi.fn(),
      requiredReady,
      scene,
      setJumpView: vi.fn(),
    });
    fields.jumpAvailable = runInContext(callback("jumpAvailable"), fields);
    const run = runInContext(callback("jumpThen"), fields) as (
      commit: () => boolean,
      prepare: () => void,
    ) => void;
    run(action, prepare);
    expect(prepare).not.toHaveBeenCalled();
    requiredReady.mockReturnValue(true);
    run(action, prepare);
    expect(prepare).toHaveBeenCalledOnce();
    expect(action).not.toHaveBeenCalled();
    const options = play.mock.calls[0]![0];
    if (blocked === "entry") {
      requiredReady.mockReturnValue(false);
    }
    if (blocked === "flight") {
      state.flight = {};
    }
    options.onSwitch();
    expect(action).toHaveBeenCalledTimes(blocked === "entry" || blocked === "flight" ? 0 : 1);
    expect(options.arrivalReady?.()).toBe(true);
    expect(preloadTravelArt).not.toHaveBeenCalled();
    expect(scene.afterFlightDraw).not.toHaveBeenCalled();
    options.onDone();
    expect(scene.galaxies.show).toHaveBeenCalledExactlyOnceWith(null);
    expect(scene.jumping).toBe(false);
  },
);

it.each([false, true])(
  "streams arrival art and waits only for the destination render (reduced motion %s)",
  (reducedMotion) => {
    const model = flight();
    const source = { center: { x: 0, y: 0 }, heading: null, specks: [] };
    const firstFlight = model.state.flight!;
    const destination = { ...firstFlight, player: { x: 10, y: 20 } };
    const play = vi.fn<(options: JumpPlay) => void>();
    const cancelDraw = vi.fn();
    const setJumpView = vi.fn();
    const afterFlightDraw = vi
      .fn<(flight: typeof destination, ready: () => void) => () => void>()
      .mockReturnValue(cancelDraw);
    const scene = {
      afterFlightDraw,
      emergencyReturn: { active: false },
      entryCurrent: () => true,
      feedbackSound: { playCue: vi.fn() },
      model,
      quantum: { play },
      reducedMotion,
      settingsOpen: false,
    };
    const optionalArt = new Promise<void>(() => {});
    const prepare = vi.fn(() => optionalArt);
    const preloadTravelArt = vi.fn(() => optionalArt);
    const fields = createContext({
      apply: (action: () => void) => action(),
      blockJumpInput: false,
      coverShip: vi.fn(),
      disposeArrival: undefined,
      endJump: vi.fn(),
      jumpAvailable: () => true,
      jumpCue,
      jumpScene: () => source,
      newer: false,
      preloadTravelArt,
      requiredReady: () => true,
      scene,
      setJumpView,
    });
    const blocked = runInContext(callback("transitionInputBlocked"), fields) as () => boolean;
    fields.transitionInputBlocked = blocked;
    const blockInput = runInContext(callback("blockReturnInput"), fields);
    const input = { preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };
    const run = runInContext(callback("jumpThen"), fields) as (
      commit: () => boolean,
      prepare: () => void,
      continuing: boolean,
    ) => void;
    expect(blocked()).toBe(false);
    run(
      () => {
        model.state.flight = destination;
        return true;
      },
      prepare,
      true,
    );
    expect(blocked()).toBe(true);
    blockInput(input);
    expect(prepare.mock.invocationCallOrder[0]).toBeLessThan(play.mock.invocationCallOrder[0]!);
    expect(model.state.flight).toBe(firstFlight);
    const options = play.mock.calls[0]![0];
    options.onTransit!("departure");
    options.onTransit!("arrival");
    expect(scene.feedbackSound.playCue.mock.calls).toEqual([["jumpDeparture"], ["jumpArrival"]]);
    expect(options.reducedMotion).toBe(reducedMotion);
    if (reducedMotion) {
      expect(options.onView).toBeUndefined();
    } else {
      options.onView?.(0.5, 1);
      expect(setJumpView).toHaveBeenCalledWith(scene, 0.5, 1);
    }
    options.onSwitch();
    expect(preloadTravelArt).toHaveBeenCalledExactlyOnceWith(
      scene,
      destination,
      destination.player,
    );
    expect(options.arrivalReady?.()).toBe(false);
    expect(options.arrivalReady?.()).toBe(false);
    expect(afterFlightDraw).toHaveBeenCalledExactlyOnceWith(destination, expect.any(Function));
    expect(afterFlightDraw.mock.invocationCallOrder[0]).toBeLessThan(
      preloadTravelArt.mock.invocationCallOrder[0]!,
    );
    const [, rendered] = afterFlightDraw.mock.calls[0]!;
    rendered();
    expect(options.arrivalReady?.()).toBe(true);

    options.onDone();
    expect(blocked()).toBe(false);
    if (reducedMotion) {
      expect(setJumpView).not.toHaveBeenCalled();
    } else {
      expect(setJumpView).toHaveBeenLastCalledWith(scene, 1, 0);
    }
    blockInput(input);
    expect(input.preventDefault).toHaveBeenCalledOnce();
    expect(input.stopImmediatePropagation).toHaveBeenCalledOnce();
    expect(cancelDraw).toHaveBeenCalledOnce();
  },
);

it.each(["cold", "warm", "docked", "dialogue", "story", "home"] as const)(
  "leaves title under the warp and preloads only a directly resumed flight (%s)",
  (kind) => {
    const live = flight();
    if (kind === "docked") {
      live.state.docked = "station";
    } else if (kind === "dialogue") {
      live.state.dialogue = { choices: [], context: "holodiskMoment", text: "", title: "" };
    } else if (kind === "story" || kind === "home") {
      live.returnHome();
    }
    live.backToTitle();
    const saved = live.saveDocument();
    if (kind === "home") {
      delete saved.pendingStory;
    }
    const model =
      kind === "cold" || kind === "warm" || kind === "home"
        ? new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, saved)
        : live;
    const scene = {
      galaxyLoads: new Set(kind === "warm" ? [1] : []),
      jumping: false,
      model,
    };
    const jumpThen =
      vi.fn<
        (
          action: () => boolean,
          prepare: (() => void) | undefined,
          continuing: boolean,
          route: string,
        ) => void
      >();
    const loadGalaxyArt = vi.fn();
    const resume = runInContext(
      callback("continueGame"),
      createContext({ jumpThen, loadGalaxyArt, scene }),
    ) as () => void;
    const openFlight = kind === "cold" || kind === "warm";
    const view = {
      galaxies: { isOpen: () => false },
      model,
      scale: {
        displaySize: { height: 360, width: 720 },
        gameSize: { height: 360, width: 720 },
        zoom: 1,
      },
      specks: [],
    } as unknown as Parameters<typeof jumpScene>[0];
    expect(jumpScene(view).heading).toBeNull();
    expect(jumpScene(view, true).heading).toBe(START_SHIP_HEADING);
    expect(model.continueFlightGalaxy).toBe(openFlight ? 1 : undefined);
    const before = model.saveDocument();
    resume();
    expect(model.saveDocument()).toEqual(before);
    expect(jumpThen).toHaveBeenCalledOnce();
    const [commit, prepare, continuing, route] = jumpThen.mock.calls[0]!;
    expect(continuing).toBe(true);
    expect(route).toBe("from-title");
    if (openFlight) {
      expect(prepare).toBeTypeOf("function");
      prepare!();
      if (kind === "cold") {
        expect(loadGalaxyArt).toHaveBeenCalledExactlyOnceWith(scene, 1);
      } else {
        expect(loadGalaxyArt).not.toHaveBeenCalled();
      }
      expect(commit()).toBe(true);
      expect(model.state.flight?.player).toEqual(saved.flight?.player);
      expect(jumpScene(view).heading).not.toBeNull();
    } else {
      expect(prepare).toBeUndefined();
      expect(loadGalaxyArt).not.toHaveBeenCalled();
      commit();
      expect(model.screen).not.toBe("start");
      if (kind === "story") {
        expect(model.saveDocument().pendingStory).toEqual(saved.pendingStory);
      }
    }
    const restoredHeading =
      openFlight || kind === "docked" ? shipHeading(saved.flight!.facing) : null;
    expect(jumpScene(view, true).heading).toBe(restoredHeading);
    expect(model.continueFlightGalaxy).toBeUndefined();
    resume();
    expect(jumpThen).toHaveBeenCalledOnce();
  },
);

describe("in-flight weapon selection", () => {
  it("keeps the active controls through consecutive swaps and honors the modal and readiness fences", () => {
    const model = flight();
    const current = model.state.flight!;
    current.ownedWeapons = ["rapidMissile", "multiLaser"];
    current.ammo.rapidMissile = 2;
    current.ammo.multiLaser = 3;
    current.fireCooldown = 0.12;
    const reset = vi.fn();
    const flushScene = vi.fn();
    const scene = {
      controls: { reset },
      emergencyReturn: { active: false },
      entryCurrent: () => true,
      feedbackSound: { playCue: vi.fn() },
      model,
      settingsOpen: false,
    };
    const requiredReady = vi.fn(() => true);
    const equip = vi.fn();
    const scanViews = new Map([[scene, { state: model.state, view: { equip } }]]);
    const context = createContext({
      CONTENT,
      flushScene,
      newer: false,
      observeFeedback: vi.fn(),
      refreshScene: vi.fn(),
      requiredReady,
      scanViews,
      scene,
      weaponName,
    });
    context.observeWeaponEquip = runInContext(callback("observeWeaponEquip"), context);
    context.apply = runInContext(callback("apply"), context);
    const select = runInContext(callback("onWeaponSelect"), context) as (
      weapon: typeof current.weapon,
    ) => boolean;
    expect(select("rapidMissile")).toBe(false);
    expect(current.weapon).toBe("rapidMissile");
    expect(select("multiLaser")).toBe(false);
    expect(current.weapon).toBe("multiLaser");
    expect(current.fireCooldown).toBe(0.12);
    expect(reset).not.toHaveBeenCalled();
    expect(flushScene).toHaveBeenCalledTimes(2);

    scene.settingsOpen = true;
    select("laser");
    expect(current.weapon).toBe("multiLaser");
    scene.settingsOpen = false;
    requiredReady.mockReturnValue(false);
    select("laser");
    expect(current.weapon).toBe("multiLaser");
    expect(flushScene).toHaveBeenCalledTimes(2);

    requiredReady.mockReturnValue(true);
    expect(select("multiLaser")).toBe(false);
    expect(select("heavyMissile")).toBe(true);
    model.state.dialogue = { choices: [], context: "test", text: "Panel", title: "Weapon detail" };
    select("laser");
    expect(current.weapon).toBe("multiLaser");
    expect(equip.mock.calls).toEqual([
      ["rapidMissile", "Rapid Missile"],
      ["multiLaser", "Multi-Laser"],
    ]);
    // The refused, covered and unchanged selections stay silent.
    expect(scene.feedbackSound.playCue.mock.calls).toEqual([["weaponChange"], ["weaponChange"]]);
  });

  it("uses the real flight step to report Laser on the last shot and ignores unchanged or restored weapons", () => {
    const model = flight();
    const state = model.state;
    const current = state.flight!;
    current.ownedWeapons = ["rapidMissile"];
    current.ammo.rapidMissile = 1;
    expect(model.selectWeapon("rapidMissile")).toBe(true);
    const scene = {
      canStepFlight: () => true,
      feedbackSound: { playCue: vi.fn() },
      flightClock: 0,
      model,
      settingsOpen: false,
    };
    const equip = vi.fn();
    const scan = { state, view: { equip } };
    const feedback = vi.fn();
    const context = createContext({
      CONTENT,
      FLIGHT_FRAME_STEPS,
      SIMULATION_STEP_SECONDS,
      desktopDialogue: true,
      observeFeedback: feedback,
      openDetails: () => {},
      scanViews: new Map([[scene, scan]]),
      startRockBreaks: () => {},
      startZips: () => {},
      takeFlightAudio,
      time: 0,
      weaponName,
    });
    context.observeWeaponEquip = runInContext(callback("observeWeaponEquip"), context);
    const sceneSource = ts.createSourceFile(
      "scene.ts",
      readFileSync(new URL("./scene.ts", import.meta.url), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    let step: ts.Block | undefined;
    function visit(node: ts.Node): void {
      if (
        ts.isArrowFunction(node) &&
        ts.isBlock(node.body) &&
        node.body.statements.some(
          (statement) =>
            ts.isVariableStatement(statement) &&
            statement.declarationList.declarations.some(
              ({ initializer }) =>
                initializer &&
                ts.isCallExpression(initializer) &&
                initializer.expression.getText(sceneSource) === "this.model.step",
            ),
        )
      ) {
        step = node.body;
      }
      ts.forEachChild(node, visit);
    }
    visit(sceneSource);
    if (!step) {
      throw new Error("Missing production flight step");
    }
    const dispatch = runInContext(
      `(function (flight, input) ${step.getText(sceneSource)})`,
      context,
    ) as (this: typeof scene, flight: typeof current, input: object) => void;
    const input = { aim: { x: 0, y: -1 }, fire: true, move: { x: 0, y: 0 }, use: false };
    expect(equip).not.toHaveBeenCalled();
    dispatch.call(scene, current, input);
    expect(feedback).toHaveBeenLastCalledWith(
      scene,
      false,
      { playerRelease: true },
      model.flightEvents,
    );
    expect(current.ammo.rapidMissile).toBe(0);
    expect(current.weapon).toBe("laser");
    expect(state.notice).toBe("Rapid Missile empty. Laser equipped.");
    expect(new ModelFeedback().observe(20, state, model.flightEvents)).toEqual(["outOfAmmo"]);
    expect(scene.feedbackSound.playCue).not.toHaveBeenCalled();
    dispatch.call(scene, current, input);
    expect(equip.mock.calls).toEqual([["laser", "Laser"]]);

    // A detached flight cannot announce a weapon on behalf of this scene.
    context.observeWeaponEquip(scene, { ...current }, "rapidMissile");
    expect(equip.mock.calls).toEqual([["laser", "Laser"]]);
  });
});

describe("conversation exposure under covering cards", () => {
  function covered(kind: "dialogue" | "docked" | "settings", emergency: boolean) {
    const model = flight();
    model.state.dialogue =
      kind === "dialogue" ? { choices: [], context: "test", text: "Panel", title: "Astra" } : null;
    model.state.docked = kind === "docked" ? "station" : null;
    const line = { key: "penny:1:displayed-cache:0", text: "Conversation" };
    const acknowledge = vi.spyOn(model, "pennyNoticeDisplayed").mockImplementation(() => {});
    const marker = {
      category: "discovery" as const,
      id: "displayed-cache",
      identified: false,
      known: false,
      symbol: "wreck" as const,
      x: 1450,
      y: 0,
    };
    const markers = vi.spyOn(model, "targetMarkers").mockReturnValue([marker]);
    const place = vi.fn();
    const read = vi.fn((): typeof line | null => line);
    Object.defineProperty(model, "conversation", { get: read });
    const returning = { text: "Return" };
    const render = vi.fn();
    const scene = {
      boxOccupant: null as string | null,
      calloutState: { id: "use-target", showing: false },
      controls: { layout: () => ({ insets: NO_INSETS, view: SCREEN }) },
      conversationBox: { render },
      emergencyReturn: { line: emergency ? returning : null },
      jumping: false,
      lightGalaxies: new Set(),
      model,
      palette: { pointOfInterest: 0x65c9bf, threat: 0xffffff },
      reducedMotion: false,
      savingUnavailable: true,
      settingsOpen: kind === "settings",
      ship: {
        getBounds: vi.fn(() => ({ height: 34, width: 36, x: 342, y: 163 })),
        visible: true,
      },
      useCallout: {
        alpha: 1,
        getBounds: vi.fn(() => ({ height: 32, width: 26, x: 242, y: 116 })),
        visible: true,
      },
    };
    const pennyLayers = new WeakMap([[scene, { place }]]);
    const hud = { height: 30, width: 100, x: 0, y: 0 };
    const footprints = vi.fn(() => [hud]);
    const document = { getElementById: () => null, hidden: false };
    const networkPlay = vi.fn(() => false);
    const context = createContext({
      BOX_OCCUPANT,
      SAFE_AREA,
      VIEW_HOST_ID,
      boxOccupant,
      coarsePointer: () => false,
      coveredScenePaint: new WeakMap(),
      createCoveredPaint,
      cssHex,
      document,
      lightGalaxy: (light: ReadonlySet<number>, galaxy: number | undefined) =>
        galaxy !== undefined && light.has(galaxy),
      markerFootprints: footprints,
      pennyLayers,
      poiArtTops,
      safeGameArea,
      scanViews: new WeakMap(),
      showNetworkPlay: networkPlay,
      window: {},
    });
    const update = runInContext(callback("renderConversation"), context) as (
      value: typeof scene,
      refreshTracking?: boolean,
    ) => void;
    return {
      acknowledge,
      document,
      footprints,
      hud,
      line,
      marker,
      markers,
      model,
      networkPlay,
      place,
      read,
      render,
      returning,
      scene,
      update: (refreshTracking?: boolean) => update(scene, refreshTracking),
    };
  }

  it.each(["dialogue", "docked"] as const)(
    "does not read or expose hidden chatter behind %s",
    (kind) => {
      const ui = covered(kind, false);
      ui.update();
      expect(ui.read).not.toHaveBeenCalled();
      expect(ui.acknowledge).not.toHaveBeenCalled();
      expect(ui.markers).not.toHaveBeenCalled();
      expect(ui.place.mock.lastCall?.at(-1)).toEqual([]);
      expect(ui.render).toHaveBeenLastCalledWith(null, true, false);
      expect(ui.scene.boxOccupant).toBe("save");
      ui.scene.settingsOpen = false;
      ui.model.state.dialogue = null;
      ui.model.state.docked = null;
      ui.update();
      expect(ui.read).toHaveBeenCalledOnce();
      expect(ui.render).toHaveBeenLastCalledWith(ui.line, true, false);
      expect(ui.acknowledge).not.toHaveBeenCalled();
      expect(ui.markers).toHaveBeenCalledExactlyOnceWith(
        safeGameArea(SAFE_AREA, NO_INSETS, SCREEN),
        {},
      );
      expect(ui.place.mock.lastCall?.at(-1)).toEqual([ui.marker]);
      expect(ui.scene.boxOccupant).toBe("line");
    },
  );

  it("counts network-play only when the flight's slot can be read", () => {
    const ui = covered("settings", false);
    ui.read.mockReturnValue(null);
    const reading = (visible: boolean) => {
      ui.update();
      expect(ui.networkPlay).toHaveBeenLastCalledWith(ui.scene, visible);
    };
    reading(false);
    ui.scene.settingsOpen = false;
    reading(true);
    ui.model.state.notice = "A flight notice";
    reading(false);
    ui.model.state.notice = "";
    ui.read.mockReturnValueOnce(ui.line);
    reading(false);
    ui.document.hidden = true;
    reading(false);
    ui.document.hidden = false;
    ui.scene.jumping = true;
    reading(false);
    ui.scene.jumping = false;
    reading(true);
  });

  it("measures the HUD footprints only for markers to place", () => {
    const ui = covered("docked", false);
    ui.update();
    expect(ui.place.mock.lastCall?.at(-1)).toEqual([]);
    expect(ui.place.mock.lastCall?.[2].blocked).toEqual([]);
    expect(ui.footprints).not.toHaveBeenCalled();
    ui.model.state.docked = null;
    ui.update();
    expect(ui.place.mock.lastCall?.at(-1)).toEqual([ui.marker]);
    expect(ui.footprints).toHaveBeenCalledOnce();
    expect(ui.place.mock.lastCall?.[2].blocked).toEqual([ui.hud]);
  });

  it("includes the visible ship and Use callout when placing an in-world tracked marker", () => {
    const ui = covered("settings", false);
    ui.scene.settingsOpen = false;
    ui.markers.mockReturnValue([{ ...ui.marker, onScreen: true, trackedLabel: "Ring 1" }]);
    ui.update();
    expect(ui.scene.ship.getBounds).toHaveBeenCalledOnce();
    expect(ui.place.mock.lastCall?.[2].blocked).toEqual([
      ui.hud,
      ui.scene.ship.getBounds.mock.results[0]?.value,
      ui.scene.useCallout.getBounds.mock.results[0]?.value,
    ]);
    expect(ui.scene.useCallout.getBounds).toHaveBeenCalledOnce();
    expect(ui.place.mock.lastCall?.[2].useCallout).toEqual({
      bounds: ui.scene.useCallout.getBounds.mock.results[0]?.value,
      id: "use-target",
    });
  });

  it("requests the visible Use target even when there are no tracker markers", () => {
    const ui = covered("settings", false);
    ui.scene.settingsOpen = false;
    ui.scene.calloutState.showing = true;
    ui.markers.mockReturnValue([]);
    ui.update();
    expect(ui.markers).toHaveBeenLastCalledWith(safeGameArea(SAFE_AREA, NO_INSETS, SCREEN), {
      useCalloutId: "use-target",
    });
    expect(ui.place.mock.lastCall?.[2].useCallout).toEqual({
      bounds: ui.scene.useCallout.getBounds.mock.results[0]?.value,
      id: "use-target",
    });
    ui.scene.useCallout.visible = false;
    ui.update();
    expect(ui.markers.mock.lastCall?.[1]).toEqual({});
    expect(ui.place.mock.lastCall?.[2].useCallout).toBeUndefined();
  });

  it("skips Use callout bounds for edge markers and invisible callouts", () => {
    const ui = covered("settings", false);
    ui.scene.settingsOpen = false;
    ui.update();
    expect(ui.scene.useCallout.getBounds).not.toHaveBeenCalled();

    ui.markers.mockReturnValue([{ ...ui.marker, onScreen: true, trackedLabel: "Ring 1" }]);
    ui.scene.useCallout.visible = false;
    ui.update();
    expect(ui.scene.useCallout.getBounds).not.toHaveBeenCalled();

    ui.scene.useCallout.visible = true;
    ui.scene.useCallout.alpha = 0;
    ui.update();
    expect(ui.scene.useCallout.getBounds).not.toHaveBeenCalled();
  });

  it("refreshes quest markers under their modal only on an explicit tracking change", () => {
    const ui = covered("settings", false);
    ui.scene.settingsOpen = false;
    ui.update();
    ui.scene.settingsOpen = true;
    ui.markers.mockReturnValue([]);
    ui.update();
    expect(ui.place.mock.lastCall?.at(-1)).toEqual([ui.marker]);
    ui.update(true);
    expect(ui.markers.mock.lastCall?.[1]).toEqual({ readOnly: true });
    expect(ui.place.mock.lastCall?.at(-1)).toEqual([]);
    expect(ui.place.mock.lastCall?.[2]).not.toHaveProperty("markerShown");
    ui.update();
    expect(ui.markers).toHaveBeenCalledTimes(2);
    expect(ui.place.mock.lastCall?.at(-1)).toEqual([]);
  });

  it("retains already painted chatter and markers under UI without advancing knowledge", () => {
    const ui = covered("settings", false);
    ui.scene.settingsOpen = false;
    ui.update();
    expect(ui.markers).toHaveBeenCalledOnce();
    expect(ui.read).toHaveBeenCalledOnce();
    ui.scene.settingsOpen = true;
    ui.update();
    expect(ui.markers).toHaveBeenCalledOnce();
    expect(ui.read).toHaveBeenCalledOnce();
    expect(ui.acknowledge).not.toHaveBeenCalled();
    expect(ui.render).toHaveBeenLastCalledWith(ui.line, true, false);
    expect(ui.place.mock.lastCall?.at(-1)).toEqual([ui.marker]);
    expect(ui.scene.boxOccupant).toBe("line");
  });

  it("preserves the emergency overlay above Settings without reading ordinary chatter", () => {
    const ui = covered("settings", true);
    ui.update();
    expect(ui.read).not.toHaveBeenCalled();
    expect(ui.render).toHaveBeenLastCalledWith(ui.returning, true, false);
    expect(ui.acknowledge).not.toHaveBeenCalled();
    expect(ui.markers).not.toHaveBeenCalled();
    expect(ui.place.mock.lastCall?.at(-1)).toEqual([]);
    expect(ui.scene.boxOccupant).toBe("line");
  });
});

describe("network-play notice", () => {
  it.each([
    ["quota", CONTENT.labels.networkPlayQuota!],
    ["unsupported", CONTENT.labels.networkPlayUnsupported!],
  ] as const)("gives %s one line's visible reading time per launch", (reason, text) => {
    const networkPlays = new WeakMap<object, { reason: string; remaining?: number }>();
    const context = createContext({ CONTENT, lineDuration, networkPlays });
    const show = runInContext(callback("showNetworkPlay"), context) as (
      value: typeof scene,
      visible: boolean,
    ) => boolean;
    const pause = runInContext(callback("pauseNetworkPlayClock"), context) as (
      value: typeof scene,
    ) => void;
    const scene = {
      model: { state: { flight: null as object | null, mode: "home" } },
      shell: { setNetworkPlay: vi.fn() },
      time: { now: 1000 },
    };
    const duration = lineDuration(text) * 1000;
    expect(show(scene, true)).toBe(false);
    expect(scene.shell.setNetworkPlay).not.toHaveBeenCalled();
    networkPlays.set(scene, { reason });
    expect(show(scene, true)).toBe(false);
    expect(scene.shell.setNetworkPlay).toHaveBeenLastCalledWith(undefined);
    scene.model.state = { flight: {}, mode: "space" };
    expect(show(scene, false)).toBe(true);
    scene.time.now += 4 * duration;
    expect(show(scene, false)).toBe(true);
    expect(scene.shell.setNetworkPlay).toHaveBeenLastCalledWith(reason);

    expect(show(scene, true)).toBe(true);
    scene.time.now += 1000;
    expect(show(scene, true)).toBe(true);
    // The first frame under a cover can follow a long gap in scene updates.
    scene.time.now += 4 * duration;
    expect(show(scene, false)).toBe(true);
    scene.time.now += 4 * duration;
    expect(show(scene, true)).toBe(true);
    scene.time.now += 1000;
    expect(show(scene, true)).toBe(true);
    // Page visibility can change and return without a covered frame being sampled.
    pause(scene);
    scene.time.now += 4 * duration;
    expect(show(scene, true)).toBe(true);
    scene.time.now += duration - 2001;
    expect(show(scene, true)).toBe(true);
    scene.time.now += 2;
    expect(show(scene, true)).toBe(false);
    expect(scene.shell.setNetworkPlay).toHaveBeenLastCalledWith(undefined);

    scene.model.state = { flight: null, mode: "home" };
    show(scene, true);
    scene.model.state = { flight: {}, mode: "space" };
    expect(show(scene, true)).toBe(false);
  });

  it("holds Gameplay's copy for each reason", () => {
    expect(CONTENT.labels.networkPlayUnsupported).toBe(
      "Playing online. This browser can't download the game for offline play.",
    );
    expect(CONTENT.labels.networkPlayQuota).toBe(
      "Playing online. Storage is full, so the game can't download for offline play.",
    );
  });
});

describe("station service caller", () => {
  it("reads canonical docked service facts live and leaves off-dock null unchanged", () => {
    const services = {
      exchange: true as const,
      heldTask: false,
      jobs: true as const,
      projects: false,
      shop: ["equipment", "ammo"] as const,
    };
    let actual: typeof services | null = services;
    const model = {
      get stationServices() {
        return actual;
      },
    };
    const read = runInContext(
      callback("services"),
      createContext({ scene: { model } }),
    ) as () => typeof actual;
    expect(read()).toBe(services);
    actual = null;
    expect(read()).toBeNull();
  });
});

describe("universal pause caller", () => {
  it("keeps Pause absent on the title and loading screens, with Settings nested in navigation", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    expect(pauseView(model).place).toBeNull();
    expect(pauseView(model, "loading").place).toBeNull();
    const exit = controlArgument("setExitButton");
    const run = (exitOffered: boolean | undefined, start: boolean) =>
      runInContext(
        exit,
        createContext({
          currentPageBackNavigation: () =>
            exitOffered === undefined ? undefined : { exitOffered },
          start,
          window: {},
        }),
      );
    expect(run(true, true)).toBe(true);
    expect(run(true, false)).toBe(false);
    expect(run(false, true)).toBe(false);
    expect(run(undefined, true)).toBe(false);
  });

  it("uses Menu during nonpausable flight dialogue and docking", () => {
    const model = flight();
    for (const blocked of ["dialogue", "docked"] as const) {
      model.state.dialogue =
        blocked === "dialogue"
          ? {
              choices: [{ id: "continue", label: "Continue" }],
              context: "test",
              text: "Conversation",
              title: "Ada",
            }
          : null;
      model.state.docked = blocked === "docked" ? "station" : null;
      const view = pauseView(model);
      expect(view.place).toBeNull();
      expect(view.navigation).toBe("menu");
      expect(view.ship).not.toBeNull();
    }
  });

  it("supplies the local map in pausable flight before the prologue completes and with a suspended choice", () => {
    const model = flight();
    model.state.prologueSeen = false;
    expect(pauseView(model)).toMatchObject({ map: expect.any(Object), navigation: "pause" });
    model.state.prologueSeen = true;
    model.state.dialogue = {
      choices: [{ id: "continue", label: "Continue" }],
      context: "test",
      text: "Conversation",
      title: "Ada",
    };
    model.closeInteraction();
    expect(pauseView(model)).toMatchObject({ map: expect.any(Object), navigation: "pause" });
  });

  it("leaves the local map unbuilt under a covering story page and builds it in flight", () => {
    const model = flight();
    expect(pauseView(model).map).not.toBeNull();
    expect(pauseView(model, model.screen, true).map).toBeNull();
  });

  it("builds the local map only when the Paused cards read the frame's view, once", () => {
    const model = flight();
    let builds = 0;
    const counted = new Proxy(model, {
      get(target, key) {
        if (key === "map") {
          builds++;
        }
        return Reflect.get(target, key, target) as unknown;
      },
    });
    const view = pauseView(counted);
    expect(builds).toBe(0);
    const map = view.map;
    expect(map?.player).toEqual(model.state.flight!.player);
    expect(view.map).toBe(map);
    expect(builds).toBe(1);
  });

  it("offers Menu on each Earth story page without advancing or answering its choice", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.start();
    const pages: string[] = [];
    let choice = false;
    for (let turn = 0; turn < 60 && model.screen === "story"; turn++) {
      const before = structuredClone(model.storyView);
      expect(pauseView(model).place).toBeNull();
      expect(pauseView(model).navigation).toBe("menu");
      expect(model.storyView).toEqual(before);
      pages.push(model.storyView!.page.id);
      if (model.storyView!.choices.length) {
        choice = true;
        model.storyNext();
        expect(model.storyView).toEqual(before);
        break;
      }
      model.storyNext();
    }
    expect(pages.length).toBeGreaterThan(1);
    expect(choice).toBe(true);
  });

  it("offers Earth no Map and leaves the exact room through scene callbacks", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.started = true;
    model.state.prologueSeen = true;
    model.state.progress[1].opened = true;
    model.continueGame();
    const before = structuredClone(model.storyView);
    const scene = { controls: { focusGalaxies: vi.fn(), navigationCovered: () => false }, model };
    const context = createContext({
      apply: (action: () => void) => action(),
      galaxiesAvailable,
      scene,
    });
    const open = runInContext(callback("scene.openGalaxies"), context) as () => void;
    expect(pauseView(model).place).toBeNull();
    expect(pauseView(model).navigation).toBe("menu");
    open();
    expect(model.screen).toBe("story");
    expect(model.storyView).toEqual(before);
    expect(scene.controls.focusGalaxies).not.toHaveBeenCalled();
  });

  it("cannot consume a mandatory Earth choice through Map or Back to title", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.start();
    for (let turn = 0; turn < 60 && !model.storyView?.choices.length; turn++) {
      model.storyNext();
    }
    expect(model.storyView!.choices.length).toBeGreaterThan(0);
    const snapshot = () => {
      const view = model.storyView!;
      const saved = model.saveDocument();
      return {
        canGoBack: view.canGoBack,
        canSkip: view.canSkip,
        choices: structuredClone(view.choices),
        cursor: structuredClone(saved.pendingStory!.cursor),
        page: structuredClone(view.page),
        slept: saved.pendingStory!.slept,
        state: structuredClone(model.state),
      };
    };
    const before = snapshot();
    const effects = vi.spyOn(
      model as unknown as { applyEffect: (scene: unknown) => void },
      "applyEffect",
    );
    const scene = { controls: { navigationCovered: () => false }, jumping: false, model };
    const context = createContext({
      apply: (action: () => void) => action(),
      galaxiesAvailable,
      jumpThen: (action: () => void) => action(),
      scene,
    });
    const open = runInContext(callback("scene.openGalaxies"), context) as () => void;
    const leave = runInContext(callback("onBackToTitle"), context) as () => void;
    expect(pauseView(model).place).toBeNull();
    expect(pauseView(model).navigation).toBe("menu");
    open();
    expect(snapshot()).toEqual(before);
    leave();
    expect(model.screen).toBe("start");
    expect(model.canContinue).toBe(true);
    expect(model.state.started).toBe(false);
    model.continueGame();
    expect(snapshot()).toEqual(before);
    model.storyNext();
    expect(snapshot()).toEqual(before);
    expect(effects).not.toHaveBeenCalled();
  });

  it("keeps a mandatory flight interaction intact across the actual Back to title caller", () => {
    const model = flight();
    model.state.dialogue = {
      choices: [{ id: "continue", label: "Continue" }],
      context: "test",
      text: "Conversation",
      title: "Ada",
    };
    const dialogue = structuredClone(model.state.dialogue);
    const context = createContext({
      jumpThen: (action: () => void) => action(),
      scene: { jumping: false, model },
    });
    const leave = runInContext(callback("onBackToTitle"), context) as () => void;
    expect(pauseView(model).place).toBeNull();
    expect(pauseView(model).navigation).toBe("menu");
    leave();
    expect(model.screen).toBe("start");
    expect(pauseView(model).place).toBeNull();
    model.continueGame();
    expect(model.state.dialogue).toEqual(dialogue);
    expect(pauseView(model).place).toBeNull();
    expect(pauseView(model).navigation).toBe("menu");
  });
});

describe("held story Continue caller", () => {
  it("passes model permission to the shell without setting started", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    Object.defineProperty(model, "canContinue", { value: true });
    Object.defineProperty(model, "noticeOpacity", { value: 0.5 });
    let call: ts.CallExpression | undefined;
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && node.expression.getText(source) === "scene.shell.render") {
        call = node;
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    if (!call) {
      throw new Error("Missing shell render caller");
    }
    const render = vi.fn();
    const code = ts.transpileModule(call.getText(source), {
      compilerOptions: { target: ts.ScriptTarget.ES2023 },
    }).outputText;
    runInContext(
      code,
      createContext({
        continuation: model,
        scene: { shell: { render } },
        screen: model.screen,
        state: model.state,
      }),
    );
    expect(render).toHaveBeenCalledWith(model.state, "start", true, 0.5, undefined);
    expect(model.state.started).toBe(false);
  });
});

describe("galaxy map UI navigation", () => {
  it("returns Stay here to the Local Map after viewing a locked galaxy", () => {
    const model = flight();
    const before = structuredClone(model.state);
    const originalFlight = model.state.flight;
    model.openGalaxyMap();
    model.viewGalaxy(ROUTE_POSITION[2]);
    model.viewGalaxy(ROUTE_POSITION[1]);
    const ui = navigation(model);
    ui.onJump();
    expect(model.galaxyMapOpen).toBe(false);
    expect(model.state.flight).toBe(originalFlight);
    expect(model.state).toEqual(before);
    expect(ui.localMapOpen()).toBe(true);
    expect(ui.controls.focusGalaxies).toHaveBeenCalledOnce();
    expect(ui.controls.closePause).not.toHaveBeenCalled();
    expect(ui.jumpThen).not.toHaveBeenCalled();
    expect(ui.scene.galaxies.jump).not.toHaveBeenCalled();
  });

  it("Jump to another galaxy still leaves the local map and starts that flight", () => {
    const model = flight();
    const originalFlight = model.state.flight;
    model.openGalaxyMap();
    model.viewGalaxy(ROUTE_POSITION[3]);
    const ui = navigation(model);
    ui.onJump();
    expect(model.state.selectedGalaxy).toBe(3);
    expect(model.state.flight).not.toBe(originalFlight);
    expect(ui.localMapOpen()).toBe(false);
    expect(ui.jumpThen).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
      expect.any(Function),
      false,
      "to-flight",
    );
    expect(ui.scene.galaxies.jump).toHaveBeenCalledOnce();
    expect(ui.loadGalaxyArt).toHaveBeenCalledExactlyOnceWith(ui.scene, 3);
  });

  it.each([false, true])(
    "reveals Earth's story through warp only when leaving an active flight (%s)",
    (inFlight) => {
      const model = flight();
      if (inFlight) {
        expect(model.openGalaxyMap()).toBe(true);
      } else {
        model.returnHome();
        readStory(model);
        expect(model.screen).toBe("selector");
      }
      const ui = navigation(model);
      ui.onEarth();
      if (inFlight) {
        expect(ui.jumpThen).toHaveBeenCalledExactlyOnceWith(
          expect.any(Function),
          undefined,
          false,
          "to-earth",
        );
      } else {
        expect(ui.jumpThen).not.toHaveBeenCalled();
      }
      expect(ui.controls.closePause).toHaveBeenCalledTimes(inFlight ? 1 : 0);
      expect(model.screen).toBe("story");
      expect(model.storyView).not.toBeNull();
      expect(model.state.flight).toBeNull();
    },
  );

  it("a locked marker refuses Jump without closing either map", () => {
    const model = flight();
    const originalFlight = model.state.flight;
    model.openGalaxyMap();
    model.viewGalaxy(ROUTE_POSITION[2]);
    const ui = navigation(model);
    ui.onJump();
    expect(model.galaxyMapOpen).toBe(true);
    expect(model.state.flight).toBe(originalFlight);
    expect(ui.localMapOpen()).toBe(true);
    expect(ui.jumpThen).not.toHaveBeenCalled();
    expect(ui.scene.galaxies.jump).not.toHaveBeenCalled();
    expect(ui.loadGalaxyArt).not.toHaveBeenCalled();
  });

  it("boarding still starts the selected flight rather than returning to a local map", () => {
    const model = flight();
    model.returnHome();
    readStory(model);
    expect(model.screen).toBe("selector");
    expect(model.galaxyMapShownInFlight).toBe(false);
    const ui = navigation(model);
    ui.onJump();
    expect(model.state.mode).toBe("space");
    expect(model.state.selectedGalaxy).toBe(3);
    expect(model.galaxyMapOpen).toBe(false);
    expect(ui.controls.focusGalaxies).not.toHaveBeenCalled();
    expect(ui.jumpThen).toHaveBeenCalledOnce();
    expect(ui.loadGalaxyArt).toHaveBeenCalledExactlyOnceWith(ui.scene, 3);
  });
});

describe("shield ore spend caller", () => {
  const batch = STATUS_PILL_LAYOUT.ore.oreSpendBatch;
  function caller(total: number) {
    const model = flight();
    model.state.flight!.shieldOreSpent = total;
    model.state.flight!.cargo = 2 * batch;
    const counter = new ShieldOreSpendCounter();
    const ticks: number[] = [];
    const order: string[] = [];
    const controls = {
      resetShieldOreSpent: vi.fn((spent?: number) => {
        order.push("reset");
        counter.reset(spent);
      }),
      setStatus: vi.fn((view: StatusView) => {
        order.push("status");
        const debit = counter.update(view.shieldOreSpent, true);
        if (debit) {
          ticks.push(debit);
        }
      }),
    };
    const scene = { controls, lightGalaxies: new Map(), model };
    const context = createContext({
      CONTENT,
      aboardLabel: () => "",
      fill: () => "",
      lightGalaxy: () => false,
      shieldOreFlights: new WeakMap(),
      stardustCount: String,
    });
    const update = runInContext(callback("renderStatus"), context) as (scene: object) => void;
    return { counter, order, scene, ticks, update: () => update(scene) };
  }

  it("baselines before status and emits only actual cumulative spend, never cargo loss", () => {
    const ui = caller(batch - 1);
    ui.update();
    expect(ui.order).toEqual(["reset", "status"]);
    expect(ui.ticks).toEqual([]);
    ui.scene.model.state.flight!.shieldOreSpent = batch;
    ui.update();
    expect(ui.ticks).toEqual([]);
    ui.scene.model.state.flight!.shieldOreSpent = 2 * batch - 1;
    ui.update();
    expect(ui.ticks).toEqual([batch]);
    ui.scene.model.state.flight!.cargo = 0;
    ui.update();
    expect(ui.ticks).toEqual([batch]);
  });

  it("does not emit retroactive ticks when another flight or a saved flight is loaded", () => {
    const ui = caller(2 * batch);
    ui.update();
    ui.scene.model = relaunch(CONTENT, ui.scene.model.save());
    ui.update();
    expect(ui.ticks).toEqual([]);
    expect(ui.scene.controls.resetShieldOreSpent).toHaveBeenCalledTimes(2);
    ui.scene.model.state.flight!.shieldOreSpent = 3 * batch - 1;
    ui.update();
    expect(ui.ticks).toEqual([]);
    ui.scene.model.state.flight!.shieldOreSpent = 3 * batch;
    ui.update();
    expect(ui.ticks).toEqual([batch]);
  });

  it("resets on leaving the flight and before resuming its retained cumulative total", () => {
    const ui = caller(2 * batch);
    ui.update();
    ui.scene.model.backToTitle();
    ui.update();
    expect(ui.scene.controls.resetShieldOreSpent).toHaveBeenLastCalledWith(0);
    ui.scene.model.continueGame();
    ui.update();
    expect(ui.scene.controls.resetShieldOreSpent).toHaveBeenLastCalledWith(2 * batch);
    expect(ui.ticks).toEqual([]);
    expect(ui.order).toEqual(["reset", "status", "reset", "status", "reset", "status"]);
  });
});

describe("ammo pickup scene drain", () => {
  it("drains applied pickup amounts once without also emitting a snapshot ammo notice", () => {
    const model = flight();
    const active = model.state.flight!;
    active.ownedWeapons = ["multiLaser"];
    active.weapon = "multiLaser";
    active.weaponSwitchFor = 0;
    active.ammo.multiLaser = 5;
    active.objects = [
      { ...active.player, ammoPack: true, hp: 1, id: "drop:1", kind: "pickup", radius: 10 },
    ];
    const setGains = vi.fn<(gains: readonly ItemGain[] | null) => void>();
    const scene = { controls: { setGains }, model };
    const context = createContext({ gainSnapshot, itemGains });
    const update = runInContext(callback("noticeGains"), context) as (scene: object) => void;
    update(scene);
    model.step(0.01, { aim: { x: 1, y: 0 }, move: { x: 0, y: 0 }, use: false });
    update(scene);
    expect(setGains).toHaveBeenCalledExactlyOnceWith([
      { added: worldAmmoPack(ECONOMY, "multiLaser"), kind: "ammo", weapon: "multiLaser" },
    ]);
    update(scene);
    expect(setGains).toHaveBeenCalledTimes(1);
    expect(model.drainPickupFeedback()).toEqual([]);
  });
});

// A scene wired with the production apply, cheat and flush callbacks over a real store.
function cheatScene(model: GameModel) {
  const values = new Map<string, string>([["ada-the-navigator.sound", "off"]]);
  const storage = storageFixture({}, values);
  const port = Object.assign(storage, { write: vi.spyOn(storage, "write") });
  const scene = {
    controls: { closePause: vi.fn(), closeSettings: vi.fn(), reset: vi.fn(), setGains: vi.fn() },
    emergencyReturn: { active: false },
    entropy: vi.fn(() => 173),
    entryCurrent: () => true,
    galaxyLoads: new Set<number>(),
    held: undefined as unknown,
    jumping: false,
    model,
    savingUnavailable: false,
    shell: { setSavingAvailable: vi.fn() },
    sys: { isActive: () => true },
  };
  const context = createContext({
    CHEAT_COPY,
    CONTENT,
    GameModel,
    SAVE_RESTORE,
    newer: false,
    observeFeedback: vi.fn(),
    openCampaignRewinds: new WeakMap(),
    openRewoundCampaign,
    refreshScene: vi.fn(),
    requestUpdateCheck: vi.fn(),
    requiredLoading: { state: { attempt: 1 } },
    requiredReady: () => true,
    saves: createAdaSaves(port, undefined, {
      lock: async (operation) => operation(),
    }),
    scene,
    writingCampaignRewinds: new WeakSet(),
  });
  for (const name of [
    "flushScene",
    "campaignRewindAllowed",
    "commitCampaignRewind",
    "apply",
    "jumpAvailable",
    "jumpThen",
    "replaceModel",
  ]) {
    context[name] = runInContext(callback(name), context);
  }
  const cheat = runInContext(callback("cheat"), context) as (id: CheatId) => CheatAction;
  const settle = async () => {
    for (let turn = 0; turn < 10; turn++) {
      // eslint-disable-next-line no-await-in-loop
      await Promise.resolve();
    }
  };
  const stored = () => {
    const save = JSON.parse(values.get(SAVE_KEYS.save)!) as GameSave & { adaSaveStamp?: unknown };
    delete save.adaSaveStamp;
    return save;
  };
  return {
    apply: context.apply as (action: () => void) => void,
    cheat,
    context,
    flush: () => (context.flushScene as (value: typeof scene) => Promise<void>)(scene),
    port,
    scene,
    settle,
    stored,
    values,
  };
}

it("commits the stored campaign with its cheat grants and only then hands off", async () => {
  const f = cheatScene(flight());
  const emergency = f.scene.emergencyReturn;
  f.scene.model.state.economy.stardust = 95;
  await f.flush();
  f.cheat("addStardust").run();
  await f.settle();
  const source = await f.context.saves.readCampaign();
  expect(source.save.economy.stardust).toBe(95 + CHEAT_AMOUNT);
  const commit = () => f.context.commitCampaignRewind(f.scene, source, () => true);
  f.port.write.mockRejectedValueOnce(new Error("storage unavailable"));
  expect(await commit()).toBeNull();
  expect(f.scene.model.screen).toBe("space");
  expect(f.stored().pendingStory).toBeUndefined();
  emergency.active = true;
  expect(await commit()).toBeNull();
  emergency.active = false;
  const handoff = await commit();
  expect(handoff).not.toBeNull();
  expect(f.stored()).toMatchObject({
    economy: { stardust: 95 + CHEAT_AMOUNT },
    selectedGalaxy: 1,
    unlocked: [1],
  });
  expect(f.stored().pendingStory).toBeDefined();
  expect(f.scene.model.screen).toBe("space");
  // Closing the real navigation layer notifies onPauseChange, which attempts an autosave.
  const writes = f.port.write.mock.calls.length;
  f.scene.controls.closeSettings.mockImplementation(() => void f.flush());
  handoff(true);
  await f.settle();
  expect(f.port.write).toHaveBeenCalledTimes(writes);
  expect(f.stored().economy.stardust).toBe(95 + CHEAT_AMOUNT);
  expect(f.scene.model.screen).toBe("story");
  expect(f.scene.model.state.economy.stardust).toBe(95 + CHEAT_AMOUNT);
  expect(f.values.get("ada-the-navigator.sound")).toBe("off");
  // The retained geography needs only one draw, from the scene's source, on launch.
  f.scene.model.startGalaxy(1);
  expect(f.scene.entropy).toHaveBeenCalledExactlyOnceWith();
  expect(f.scene.model.state.flight?.encounterSeed).toBe(173);
});

it("checks for updates when Continue leaves Start and when play returns to it", async () => {
  const model = flight();
  model.backToTitle();
  const f = cheatScene(model);
  f.context.loadGalaxyArt = vi.fn();
  const leave = runInContext(callback("onBackToTitle"), f.context) as () => void;
  const resume = runInContext(callback("continueGame"), f.context) as () => void;
  const check = f.context.requestUpdateCheck;
  await f.flush();
  leave();
  expect(check).not.toHaveBeenCalled();

  resume();
  expect(f.scene.model.screen).toBe("space");
  expect(check).toHaveBeenCalledOnce();

  f.apply(() => {});
  expect(check).toHaveBeenCalledOnce();
  leave();
  expect(f.scene.model.screen).toBe("start");
  expect(check).toHaveBeenCalledTimes(2);

  leave();
  await f.settle();
  expect(check).toHaveBeenCalledTimes(2);
});

it.each([false, true])(
  "commits Start and Back to title under cover (reduced=%s)",
  async (reducedMotion) => {
    const f = cheatScene(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    const play = vi.fn<(options: JumpPlay) => void>();
    Object.assign(f.scene, { quantum: { play }, reducedMotion });
    Object.assign(f.context, {
      blockJumpInput: false,
      coverShip: vi.fn(),
      disposeArrival: undefined,
      endJump: () => {
        f.scene.jumping = false;
      },
      jumpScene: () => ({ center: { x: 0, y: 0 }, heading: null, specks: [] }),
    });
    const start = runInContext(callback("start"), f.context) as () => void;
    const leave = runInContext(callback("onBackToTitle"), f.context) as () => void;
    const blocked = runInContext(callback("transitionInputBlocked"), f.context) as () => boolean;
    const check = f.context.requestUpdateCheck;
    await f.flush();
    const before = f.stored();
    start();
    start();
    expect(play).toHaveBeenCalledOnce();
    const departure = play.mock.calls[0]![0];
    expect(departure).toMatchObject({
      cinematic: !reducedMotion,
      reducedMotion,
      title: "departure",
    });
    expect(Boolean(departure.onView)).toBe(!reducedMotion);
    expect(blocked()).toBe(true);
    expect(f.scene.model.screen).toBe("start");
    expect(f.stored()).toEqual(before);
    expect(check).not.toHaveBeenCalled();
    departure.onSwitch();
    expect(f.scene.model.screen).toBe("story");
    leave();
    expect(play).toHaveBeenCalledOnce();
    departure.onDone();
    expect(blocked()).toBe(false);
    expect(check).toHaveBeenCalledOnce();

    leave();
    leave();
    expect(play).toHaveBeenCalledTimes(2);
    const arrival = play.mock.calls[1]![0];
    expect(arrival).toMatchObject({ cinematic: !reducedMotion, reducedMotion, title: "arrival" });
    expect(blocked()).toBe(true);
    expect(f.scene.model.screen).toBe("story");
    arrival.onSwitch();
    arrival.onDone();
    await f.settle();
    expect(f.scene.model.screen).toBe("start");
    expect(blocked()).toBe(false);
    expect(check).toHaveBeenCalledTimes(2);
    expect(f.stored().pendingStory).toBeDefined();
  },
);

it("asks for a frame once opening Cheats has read the save, so its reset turns available", async () => {
  const f = cheatScene(flight());
  await f.flush();
  const requestFrame = vi.fn(() => {
    expect(f.context.rewindSource).not.toBeNull();
  });
  Object.assign(f.scene, { requestFrame });
  Object.assign(f.context, {
    canRewind: () => true,
    rewindRequest: 0,
    rewindSource: null,
  });
  const authorize = runInContext(callback("authorizeCampaignRewind"), f.context) as (
    open: boolean,
  ) => void;
  authorize(true);
  expect(requestFrame).not.toHaveBeenCalled();
  await f.settle();
  expect(requestFrame).toHaveBeenCalledOnce();
  // A read that finishes after Cheats closed changes nothing.
  authorize(true);
  authorize(false);
  await f.settle();
  expect(requestFrame).toHaveBeenCalledOnce();
  expect(f.context.rewindSource).toBeNull();
});

describe("cheats on the real save", () => {
  it("saves a cheat grant with play and keeps it through Back to title, reload and Continue", async () => {
    const f = cheatScene(flight());
    await f.flush();
    const start = f.scene.model.state.economy.stardust;
    const cargo = f.scene.model.state.flight!.cargo;
    f.cheat("addStardust").run();
    f.cheat("unlockAllWeapons").run();
    f.cheat("addOre").run();
    await f.settle();
    const owned = [...UPGRADE_WEAPONS].sort();
    expect(f.stored().economy.stardust).toBe(start + CHEAT_AMOUNT);
    expect([...f.stored().economy.ownedWeapons].sort()).toEqual(owned);
    expect(f.stored().flight!.cargo).toBe(cargo + CHEAT_AMOUNT);
    // Play after a cheat keeps saving.
    f.apply(() => {
      f.scene.model.state.economy.stardust += 7;
    });
    await f.settle();
    expect(f.stored().economy.stardust).toBe(start + CHEAT_AMOUNT + 7);
    f.apply(() => f.scene.model.backToTitle());
    await f.settle();
    expect(f.scene.model.screen).toBe("start");
    for (const model of [f.scene.model, relaunch(CONTENT, f.stored())]) {
      model.continueGame();
      expect(model.state.mode).toBe("space");
      expect(model.state.economy.stardust).toBe(start + CHEAT_AMOUNT + 7);
      expect([...model.state.flight!.ownedWeapons!].sort()).toEqual(owned);
      expect(model.state.flight!.cargo).toBe(cargo + CHEAT_AMOUNT);
    }
  });

  it("saves the cheated wardrobe without earning Full Palette", async () => {
    const model = flight();
    model.state.economy.paints = [...ECONOMY.paintOrder.slice(0, 1)];
    const f = cheatScene(model);
    await f.flush();
    f.cheat("unlockAllEquipment").run();
    f.apply(() => model.recordAchievement({ kind: "jobCompleted" }));
    await f.settle();
    expect(f.stored().economy.paints).toEqual(ECONOMY.paintOrder);
    expect(f.stored().achievements.unlocked).not.toContain("fullPalette");
    expect(f.stored().achievements.jobs).toBe(1);
  });

  it("applies start-screen cheats to the flight Continue resumes", async () => {
    const played = flight();
    const cargo = played.state.flight!.cargo;
    const f = cheatScene(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, played.save()));
    await f.flush();
    expect(f.scene.model.screen).toBe("start");
    f.cheat("unlockAllGalaxies").run();
    f.cheat("unlockAllWeapons").run();
    f.cheat("addOre").run();
    await f.settle();
    expect(f.stored().unlocked).toHaveLength(6);
    expect(f.stored().flight!.cargo).toBe(cargo + CHEAT_AMOUNT);
    f.apply(() => f.scene.model.continueGame());
    await f.settle();
    const resumed = f.scene.model.state;
    expect(resumed.mode).toBe("space");
    expect(resumed.unlocked).toHaveLength(6);
    expect([...resumed.flight!.ownedWeapons!].sort()).toEqual([...UPGRADE_WEAPONS].sort());
    expect(resumed.flight!.cargo).toBe(cargo + CHEAT_AMOUNT);
    expect(f.stored().unlocked).toHaveLength(6);
  });

  it("applies start-screen cheats to the game Start begins", async () => {
    const f = cheatScene(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    const start = runInContext(callback("start"), f.context) as () => void;
    f.cheat("addStardust").run();
    f.cheat("unlockAllWeapons").run();
    await f.settle();
    start();
    await f.settle();
    expect(f.scene.model.screen).not.toBe("start");
    expect(f.scene.model.state.economy.stardust).toBe(CHEAT_AMOUNT);
    expect(f.stored().economy.stardust).toBe(CHEAT_AMOUNT);
    expect([...f.stored().economy.ownedWeapons].sort()).toEqual([...UPGRADE_WEAPONS].sort());
  });

  it("returns to a new save on Restart after cheats", async () => {
    const f = cheatScene(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, flight().save()));
    f.cheat("addStardust").run();
    f.cheat("unlockAllGalaxies").run();
    f.cheat("unlockAllWeapons").run();
    await f.settle();
    expect(f.stored().unlocked).toHaveLength(6);
    f.apply(() => f.scene.model.restart());
    await f.settle();
    // Restart keeps achievements; everything else is a new save.
    const fresh = JSON.parse(
      new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).save(),
    ) as GameSave;
    expect({ ...f.stored(), achievements: fresh.achievements }).toEqual(fresh);
    expect(f.scene.model.canContinue).toBe(false);
  });
});

describe("canonical save caller", () => {
  it("passes the full effective snapshot and reflects asynchronous save status", async () => {
    const model = flight();
    const held = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    expect(held.state.mode).toBe("home");
    const save = vi
      .fn()
      .mockResolvedValueOnce({ reason: "quota", status: "unavailable" })
      .mockResolvedValueOnce({ status: "saved" });
    const scene = {
      entryCurrent: () => true,
      model: held,
      savingUnavailable: false,
      shell: { setSavingAvailable: vi.fn() },
      sys: { isActive: () => true },
    };
    const context = createContext({
      openCampaignRewinds: new WeakMap(),
      requiredLoading: { state: { attempt: 1 } },
      requiredReady: () => true,
      saves: { save },
      writingCampaignRewinds: new WeakSet(),
    });
    const flush = runInContext(callback("flushScene"), context) as (
      value: typeof scene,
    ) => Promise<void>;
    await flush(scene);
    expect(save.mock.calls[0]![0].mode).toBe("space");
    expect(save.mock.calls[0]![0].flight).toEqual(model.state.flight);
    expect(scene.savingUnavailable).toBe(true);
    expect(scene.shell.setSavingAvailable).toHaveBeenLastCalledWith(false);
    await flush(scene);
    expect(scene.savingUnavailable).toBe(false);
    expect(scene.shell.setSavingAvailable).toHaveBeenLastCalledWith(true);
  });

  it("suspends ordinary writes while the rewind confirmation owns the scene", async () => {
    const f = cheatScene(flight());
    const isOpen = vi.fn().mockReturnValue(true);
    f.context.openCampaignRewinds.set(f.scene, isOpen);
    await f.flush();
    expect(f.port.write).not.toHaveBeenCalled();
    isOpen.mockReturnValue(false);
    await f.flush();
    expect(f.port.write).toHaveBeenCalledOnce();
  });

  it.each([true, false])(
    "blocks all model action dispatch for a newer-save placeholder=%s",
    (newer) => {
      const action = vi.fn();
      const scene = {
        controls: { reset: vi.fn() },
        emergencyReturn: { active: false },
        entryCurrent: () => true,
        model: { screen: "space" },
      };
      const context = createContext({
        flushScene: vi.fn(),
        newer,
        observeFeedback: vi.fn(),
        refreshScene: vi.fn(),
        requiredReady: () => true,
        scene,
      });
      const apply = runInContext(callback("apply"), context) as (operation: () => void) => void;
      apply(action);
      expect(action).toHaveBeenCalledTimes(newer ? 0 : 1);
      expect(scene.controls.reset).toHaveBeenCalledTimes(newer ? 0 : 1);
    },
  );
});

describe("aboard resource details", () => {
  it("reads the actual carried item and the canonical quest live at each tap", () => {
    const model = {
      aboard: { kind: "carrying", name: "Food" },
      carrying: false,
      map: {
        quests: [
          { description: "Canonical story description", kind: "story", text: "Story step" },
          { description: "Canonical job description", kind: "job", text: "Job step" },
        ],
      },
      towing: false,
    };
    const read = runInContext(
      callback("aboardResource"),
      createContext({ scene: { model } }),
    ) as () => unknown;
    expect(read()).toEqual({
      kind: "carrying",
      text: "Canonical story description",
      title: "Food",
    });
    model.carrying = true;
    model.aboard.name = "Supplies";
    expect(read()).toEqual({
      kind: "carrying",
      text: "Canonical job description",
      title: "Supplies",
    });
    model.carrying = false;
    model.towing = true;
    model.aboard = { kind: "towing", name: "Survey craft" };
    expect(read()).toEqual({
      kind: "towing",
      text: "Canonical job description",
      title: "Survey craft",
    });
  });

  it("never substitutes another quest or stale item when the carried quest is absent", () => {
    const model: {
      aboard: { kind: string; name: string } | null;
      carrying: boolean;
      map: unknown;
      towing: boolean;
    } = {
      aboard: { kind: "carrying", name: "Supplies" },
      carrying: true,
      map: { quests: [{ kind: "story", text: "Unrelated story" }] },
      towing: false,
    };
    const read = runInContext(
      callback("aboardResource"),
      createContext({ scene: { model } }),
    ) as () => unknown;
    expect(read()).toBeNull();
    model.map = { quests: [{ kind: "job", text: "Canonical job step" }] };
    expect(read()).toEqual({ kind: "carrying", text: "Canonical job step", title: "Supplies" });
    model.aboard = null;
    expect(read()).toBeNull();
  });
});

describe("aboard quest routing identity", () => {
  it("passes the canonical live identity without inferring it from the displayed item", () => {
    const model = {
      aboard: { kind: "carrying", name: "Identical cargo" },
      aboardQuestId: "job:1:actual",
      carrying: true,
      map: { quests: [{ kind: "job", text: "Canonical description" }] },
      towing: false,
    };
    const read = runInContext(
      callback("aboardResource"),
      createContext({ scene: { model } }),
    ) as () => { questId?: string };
    expect(read().questId).toBe("job:1:actual");
    model.aboardQuestId = "job:2:another";
    expect(read().questId).toBe("job:2:another");
    model.aboardQuestId = "";
    expect(read()).not.toHaveProperty("questId");
  });
});

describe("required entry save admission", () => {
  it("blocks unready save admission and ignores an admitted stale completion", async () => {
    let ready = false,
      current = true,
      finish!: (value: unknown) => void;
    const requiredLoading = { state: { attempt: 1 } };
    const save = vi.fn(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const snapshot = { mode: "home", unlocked: [1] };
    const scene = {
      entryCurrent: () => current,
      model: { saveDocument: () => snapshot },
      savingUnavailable: false,
      shell: { setSavingAvailable: vi.fn() },
      sys: { isActive: () => true },
    };
    const flush = runInContext(
      callback("flushScene"),
      createContext({
        openCampaignRewinds: new WeakMap(),
        requiredLoading,
        requiredReady: () => ready,
        saves: { save },
        writingCampaignRewinds: new WeakSet(),
      }),
    ) as (value: typeof scene) => Promise<void>;
    await flush(scene);
    expect(save).not.toHaveBeenCalled();
    ready = true;
    const pending = flush(scene);
    expect(save).toHaveBeenCalledExactlyOnceWith(snapshot);
    current = false;
    requiredLoading.state.attempt++;
    finish({ status: "saved" });
    await pending;
    expect(scene.shell.setSavingAvailable).not.toHaveBeenCalled();
    expect(scene.savingUnavailable).toBe(false);
    await flush(scene);
    expect(save).toHaveBeenCalledOnce();
  });
  it("uses the same readiness and ownership admission for model-changing UI actions", () => {
    let ready = false,
      current = true;
    const action = vi.fn();
    const scene = {
      controls: { reset: vi.fn() },
      emergencyReturn: { active: false },
      entryCurrent: () => current,
      model: { screen: "space" },
    };
    const apply = runInContext(
      callback("apply"),
      createContext({
        flushScene: vi.fn(),
        newer: false,
        observeFeedback: vi.fn(),
        refreshScene: vi.fn(),
        requiredReady: () => ready,
        scene,
      }),
    ) as (action: () => void) => void;
    apply(action);
    ready = true;
    current = false;
    apply(action);
    expect(action).not.toHaveBeenCalled();
    current = true;
    apply(action);
    expect(action).toHaveBeenCalledOnce();
  });
});

it.each(["shutdown", "destroy", "cancel"])(
  "disposes the actual scene UI wiring once on %s and subsequent retirement",
  async (first) => {
    const { EventEmitter } = await import("node:events");
    const events = new EventEmitter(),
      document = new EventTarget(),
      window = new EventTarget();
    // Normalize DOM capture options for Node's EventTarget removal implementation.
    const remove = window.removeEventListener.bind(window);
    window.removeEventListener = (type, callback, options) =>
      remove(type, callback, typeof options === "boolean" ? { capture: options } : options);
    const partial = [vi.fn(), vi.fn()],
      disposePartial = vi.fn(() => partial.forEach((stop) => stop()));
    const scene = {
      controls: { overlay: { inert: true } },
      disposeEntryResources: undefined as (() => void) | undefined,
      emergencyReturn: { cancel: vi.fn() },
      events,
      feedbackSound: { dispose: vi.fn() },
      registerEntryCleanup: vi.fn<(cleanup: () => void) => () => void>(() => () => {}),
    };
    const hide = vi.fn(),
      blockReturnInput = vi.fn(),
      unregisterReturn = vi.fn(),
      stopPartial = vi.fn(),
      flushScene = vi.fn();
    for (const type of ["keydown", "pointerdown", "click"]) {
      window.addEventListener(type, blockReturnInput, true);
    }
    const build = source.statements.find(
      (node) => ts.isFunctionDeclaration(node) && node.name?.text === "buildScene",
    ) as ts.FunctionDeclaration;
    const statements = [...build.body!.statements],
      start = statements.findIndex(
        (node) =>
          ts.isVariableStatement(node) &&
          node.declarationList.declarations.some(
            (decl) => decl.name.getText(source) === "stopVisibility",
          ),
      ),
      end = statements.findIndex(
        (node, index) =>
          index > start &&
          ts.isExpressionStatement(node) &&
          ts.isCallExpression(node.expression) &&
          node.expression.expression.getText(source) === "observeFeedback",
      );
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const code = ts.transpileModule(
      statements
        .slice(start, end)
        .map((node) => node.getText(source))
        .join("\n"),
      { compilerOptions: { target: ts.ScriptTarget.ES2023 } },
    ).outputText;
    runInContext(
      code,
      createContext({
        Scenes: {
          Events: {
            DESTROY: PHASER_EVENTS.Scenes.Events.DESTROY,
            SHUTDOWN: PHASER_EVENTS.Scenes.Events.SHUTDOWN,
          },
        },
        blockReturnInput,
        disposePartial,
        document,
        flushScene,
        hide,
        scene,
        stopPartial,
        unregisterReturn,
        watchVisibilitySignals,
        window,
      }),
    );
    if (first === "cancel") {
      scene.registerEntryCleanup.mock.calls[0]![0]();
    } else {
      events.emit(first);
    }
    events.emit("shutdown");
    events.emit("destroy");
    scene.disposeEntryResources!();
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pagehide"));
    for (const type of ["keydown", "pointerdown", "click"]) {
      window.dispatchEvent(new Event(type));
    }
    expect(disposePartial).toHaveBeenCalledOnce();
    partial.forEach((dispose) => expect(dispose).toHaveBeenCalledOnce());
    expect(scene.feedbackSound.dispose).toHaveBeenCalledOnce();
    expect(hide).not.toHaveBeenCalled();
    expect(blockReturnInput).not.toHaveBeenCalled();
    expect(flushScene).toHaveBeenCalledOnce();
    expect(stopPartial).toHaveBeenCalledOnce();
    expect(unregisterReturn).toHaveBeenCalledOnce();
  },
);
