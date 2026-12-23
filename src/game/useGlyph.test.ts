// The Use disc and the in-world Use icon (gameplay/quests.md "Quest details through contextual
// Use", art/destinations.md "Use callout symbols"): for every Use case both draw the same symbol,
// the icon is named by the Use action and a tap on it presses Use.
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { spriteOwner } from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import type { Vec } from "../data/types.ts";
import { ControlState } from "../input/state.ts";
import { GAME_AREA } from "../model/edgeMarkers.ts";
import {
  createFlight,
  ensureDestination,
  ensureStation,
  explorationWreckId,
  explorationWreckSite,
} from "../model/flight/index.ts";
import { GameModel } from "../model/game/gameModel.ts";
import { flightLandmarkSites } from "../model/landmarks.ts";
import { flightStationContext, worldStationsNear } from "../model/stations/index.ts";
import type { HeldJob } from "../model/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import {
  completeCartwheelHubIntroductionFixture,
  visitCartwheelHubFixture,
} from "../testing/cartwheel.fixture.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { consumeContextQuestUse } from "../ui/contextQuestUse.ts";
import { mapDistance, mapScreenLabels } from "../ui/map/index.ts";
import { markerName } from "../ui/pennyMarkers.ts";
import { USE_CALLOUT_FADE_MS, useCalloutAlpha, useCalloutLift } from "../ui/touchChrome.ts";
import { poiArtTops } from "./sceneTargetMarkers.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function parse(file: string): ts.SourceFile {
  return ts.createSourceFile(
    file,
    readFileSync(new URL(file, import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
}
const transpile = (text: string) =>
  ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2023 } }).outputText;
const sceneRefresh = parse("./sceneRefresh.ts");
const sceneUi = parse("./sceneUi.ts");
const sceneHud = parse("./sceneHud.ts");

/** The production expression a sceneRefresh.ts call passes to scene.controls.<name>. */
function controlArgument(name: string): string {
  let argument: ts.Expression | undefined;
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(sceneRefresh) === `scene.controls.${name}`
    ) {
      argument = node.arguments[0];
    }
    ts.forEachChild(node, visit);
  };
  visit(sceneRefresh);
  return transpile(`(${argument!.getText(sceneRefresh)})`);
}
/** The penny layer's open callback: what a tap on a marker or the in-world Use icon runs. */
function markerOpen(): string {
  let found: ts.Expression | undefined;
  const visit = (node: ts.Node): void => {
    if (
      ts.isPropertyAssignment(node) &&
      node.name.getText(sceneUi) === "open" &&
      ts.isArrowFunction(node.initializer)
    ) {
      found ??= node.initializer;
    }
    ts.forEachChild(node, visit);
  };
  visit(sceneUi);
  return transpile(`(${found!.getText(sceneUi)})`);
}
const hudFunctions = sceneHud.statements
  .filter(
    (node) =>
      ts.isFunctionDeclaration(node) &&
      ["calloutRemaining", "drawnTop", "drawUseCallout"].includes(node.name?.text ?? ""),
  )
  .map((node) => transpile(node.getText(sceneHud).replace("export ", "")))
  .join("\n");

/** What the Use disc is given and what the in-world Use icon shows, from the real model. */
function presented(model: GameModel) {
  const disc = runInContext(
    controlArgument("setContext"),
    createContext({ use: model.useView }),
  ) as { action: string; glyph: string; label: string } | undefined;
  const callout = {
    setAlpha: vi.fn().mockReturnThis(),
    setFrame: vi.fn().mockReturnThis(),
    setPosition: vi.fn().mockReturnThis(),
    setVisible: vi.fn().mockReturnThis(),
  };
  const scene = {
    calloutState: { at: { x: 0, y: 0 }, edge: 0, id: "", label: "", showing: false },
    destinationPlaceholderTops: new Map(),
    drawnTops: new Map(),
    enemySprites: new Map(),
    landmarkSprites: new Map(),
    model,
    project: (point: Vec) => point,
    reducedMotion: true,
    time: { now: 100 },
    useCallout: callout,
  };
  const draw = runInContext(
    `${hudFunctions};drawUseCallout`,
    createContext({
      USE_CALLOUT_FADE_MS,
      explorationWreckId,
      explorationWreckSite,
      frameTop: () => 0,
      poiArtTops,
      spriteOwner,
      useCalloutAlpha,
      useCalloutLift,
    }),
  ) as (value: typeof scene, flight: unknown) => void;
  draw(scene, model.state.flight);
  const shown = callout.setVisible.mock.lastCall?.[0] === true;
  return {
    callout: shown
      ? { glyph: callout.setFrame.mock.lastCall?.[0] as string, ...scene.calloutState }
      : undefined,
    disc,
    scene,
  };
}

/** A tap on the marker `id` as the in-world Use icon (callout) or as its ordinary pin. */
function tap(model: GameModel, id: string, asCallout: boolean, calloutId = id) {
  const marker = model
    .targetMarkers(GAME_AREA, asCallout ? { useCalloutId: id } : {})
    .find((entry) => entry.id === id);
  const requestUse = vi.fn();
  const openMarkerDetails = vi.fn();
  const scene = {
    calloutState: { id: calloutId },
    controls: { navigationCovered: () => false, openMarkerDetails, requestUse },
    enabled: true,
    model,
    settingsOpen: false,
    startShown: false,
    useCallout: { alpha: asCallout ? 1 : 0, visible: asCallout },
  };
  const open = runInContext(
    markerOpen(),
    createContext({
      apply: (run: () => void) => run(),
      document: { hidden: false },
      mapDistance,
      mapLabels: mapScreenLabels(CONTENT.labels),
      markerName,
      scene,
      trackingLabel: String,
    }),
  ) as (value: unknown, origin: unknown) => void;
  if (marker) {
    open(marker, { hasAttribute: (name: string) => asCallout && name === "data-use-callout" });
  }
  return { marker, openMarkerDetails, requestUse };
}

/** One Use press through the shared control sample and flight step, as every Use input sends. */
function pressUse(model: GameModel) {
  const controls = new ControlState();
  controls.setUseAvailable(true);
  controls.requestUse();
  const open = vi.fn(() => true);
  model.step(
    0.001,
    consumeContextQuestUse(() => model.contextQuestDetails, open, controls.sample()),
    open,
  );
  return open;
}

function game() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.mode = "space";
  model.state.selectedGalaxy = 1;
  model.state.flight = createFlight(CONTENT, 1, 123, { known: [] });
  return model;
}
function nearStation(model: GameModel) {
  const flight = model.state.flight!;
  const [site] = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 20000, flight.player);
  const station = ensureStation(CONTENT, site!.id, flight)!;
  flight.objects = [station];
  model.state.progress[1].stations.push(site!.id);
  flight.dangerFor = 0;
  return station;
}
function job(type: HeldJob["type"], target: HeldJob["target"], station: string): HeldJob {
  return {
    id: `glyph-${type}`,
    item: "a seed pod",
    kind: "job",
    reward: 25,
    rewardIsFinal: true,
    station,
    target,
    type,
  };
}
/** Galaxy one's flight beside its first station with every non-job line heard. */
function jobFlight() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.seenConversations.push(
    ...CONVERSATIONS.filter(
      ({ trigger }) => trigger.kind !== "job" && trigger.kind !== "jobLore",
    ).map(({ id }) => id),
  );
  model.startGalaxy(1);
  const station = nearStation(model);
  return { model, station };
}

interface UseCase {
  readonly name: string;
  readonly glyph: string;
  readonly label: string;
  readonly build: () => { model: GameModel; target: string };
}

const CASES: readonly UseCase[] = [
  {
    build: () => {
      const model = game();
      const station = nearStation(model);
      model.state.flight!.player = { x: station.x + 80, y: station.y };
      return { model, target: station.id };
    },
    glyph: "dock",
    label: CONTENT.labels.dock,
    name: "Dock at a station",
  },
  {
    build: () => {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      model.state.unlocked.push(2);
      model.startGalaxy(2);
      const hub = visitCartwheelHubFixture(CONTENT, model);
      completeCartwheelHubIntroductionFixture(model);
      const flight = model.state.flight!;
      Object.assign(flight, { cargo: 4, dangerFor: 0, player: { x: hub.x + 80, y: hub.y } });
      return { model, target: hub.id };
    },
    glyph: "deposit",
    label: CONTENT.labels.deposit,
    name: "Deposit ore at the mining hub",
  },
  {
    build: () => {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      Object.assign(model.state, { prologueSeen: true, started: true });
      model.startGalaxy(1);
      model.state.dialogue = null;
      const flight = model.state.flight!;
      ensureDestination(CONTENT, "growers", flight);
      const growers = flight.objects.find((object) => object.id === "growers")!;
      model.state.progress[1].known.push("growers");
      flight.objects = [growers];
      flight.player = { x: growers.x + 100, y: growers.y };
      return { model, target: "growers" };
    },
    glyph: "talk",
    label: CONTENT.labels.talk,
    name: "Talk at an outpost",
  },
  {
    build: () => {
      const { model, station } = jobFlight();
      const flight = model.state.flight!;
      const craft = { x: station.x + 235, y: station.y };
      flight.tow = craft;
      flight.player = { x: station.x + 80, y: station.y };
      model.state.tasks[1] = job("rescue", { ...craft, id: "" }, station.id);
      return { model, target: station.id };
    },
    glyph: "deliver",
    label: CONTENT.labels.deliver,
    name: "Deliver the seed pod",
  },
  {
    build: () => {
      const { model, station } = jobFlight();
      model.state.flight!.player = { x: station.x + 80, y: station.y };
      model.state.tasks[1] = {
        ...job("delivery", { id: station.id, x: station.x, y: station.y }, station.id),
        carrying: true,
      };
      return { model, target: station.id };
    },
    glyph: "deliver",
    label: CONTENT.labels.deliver,
    name: "Deliver a delivery job",
  },
  {
    build: () => {
      const { model, station } = jobFlight();
      const flight = model.state.flight!;
      flight.player = { x: station.x + 2000, y: station.y };
      const target = { id: "", x: flight.player.x + 60, y: flight.player.y };
      model.state.tasks[1] = job("rescue", target, station.id);
      return { model, target: "job:glyph-rescue" };
    },
    glyph: "tow",
    label: CONTENT.labels.tow,
    name: "Tow attach",
  },
  {
    build: () => {
      const model = game();
      const site = flightLandmarkSites(model.state.flight!)[0]!;
      model.state.flight!.player = { x: site.x, y: site.y };
      model.state.tasks[1] = job("survey", { id: site.id, x: site.x, y: site.y }, "issuer");
      return { model, target: site.id };
    },
    glyph: "scan",
    label: "Scan",
    name: "Scan a survey landmark",
  },
  {
    build: () => {
      const model = new GameModel(CONTENT, () => 173, SAVE_RESTORE);
      Object.assign(model.state, {
        prologueSeen: true,
        started: true,
        unlocked: [...GALAXY_NUMBERS],
      });
      model.state.progress[5].opened = true;
      model.startGalaxy(5);
      const flight = model.state.flight!;
      const pip = flight.objects.find(({ id }) => id === "pip")!;
      flight.objects = [pip];
      flight.player = { x: pip.x + 40, y: pip.y };
      model.state.progress[5].known.push(pip.id);
      const [station] = worldStationsNear(flightStationContext(flight), ECONOMY, 5, 20000, pip);
      model.state.progress[5].stations.push(station!.id);
      // A held delivery linked to Pip after losing its item: Quest details, no real action.
      model.state.tasks[5] = {
        ...job("delivery", { id: pip.id, x: pip.x, y: pip.y }, station!.id),
        carrying: false,
      };
      model.state.dialogue = null;
      return { model, target: pip.id };
    },
    glyph: "use",
    label: CONTENT.labels.questDetails,
    name: "Quest details",
  },
];

describe("the Use disc and the in-world Use icon", () => {
  it.each(CASES)("$name: one glyph, the action's name and the same press", (useCase) => {
    const { model, target } = useCase.build();
    expect(model.useView).toMatchObject({
      glyph: useCase.glyph,
      label: useCase.label,
      targetId: target,
    });
    const { callout, disc } = presented(model);
    expect(disc).toMatchObject({ glyph: useCase.glyph, label: useCase.label });
    expect(callout).toMatchObject({ glyph: disc!.glyph, id: target, label: disc!.label });
    // The icon's hit target exists, and a tap on it is a Use press, never the target's details.
    const { marker, openMarkerDetails, requestUse } = tap(model, target, true);
    expect(marker).toBeDefined();
    expect(requestUse).toHaveBeenCalledOnce();
    expect(openMarkerDetails).not.toHaveBeenCalled();
  });

  it("opens the same context quests from the Quest details icon as from the disc", () => {
    const useCase = CASES.find(({ name }) => name === "Quest details")!;
    const { model, target } = useCase.build();
    const details = model.contextQuestDetails;
    expect(details?.targetId).toBe(target);
    expect(pressUse(model)).toHaveBeenCalledExactlyOnceWith(details);
  });

  it("leaves each out-of-range target's pin, its glyph and its tap opening details as before", () => {
    const pinned: string[] = [];
    for (const useCase of CASES) {
      const { model, target } = useCase.build();
      const point = model
        .targetMarkers(GAME_AREA, { useCalloutId: target })
        .find(({ id }) => id === target)!;
      const flight = model.state.flight!;
      flight.player = { x: point.x + CONTENT.tuning.talkRange + 40, y: point.y };
      expect(model.useView?.targetId).not.toBe(target);
      expect(presented(model).callout?.id).not.toBe(target);
      const pin = model.targetMarkers(GAME_AREA).find(({ id }) => id === target);
      if (!pin) {
        continue;
      }
      pinned.push(useCase.name);
      const { marker, openMarkerDetails, requestUse } = tap(model, target, false);
      expect(marker).toEqual(pin);
      expect(marker?.useCalloutOnly).toBeUndefined();
      expect(requestUse).not.toHaveBeenCalled();
      expect(openMarkerDetails).toHaveBeenCalledOnce();
    }
    expect(pinned).toEqual(expect.arrayContaining(["Deposit ore at the mining hub"]));
  });

  it("shows Tow before hookup, hides its Use controls while attached, and offers Deliver at the station", () => {
    const { model, station } = jobFlight();
    model.state.flight!.player = { x: station.x + 2000, y: station.y };
    const flight = model.state.flight!;
    model.state.tasks[1] = job(
      "rescue",
      { id: "", x: flight.player.x + 60, y: flight.player.y },
      station.id,
    );
    const craft = "job:glyph-rescue";
    expect(presented(model)).toMatchObject({
      callout: { glyph: "tow", id: craft },
      disc: { glyph: "tow" },
    });
    expect(tap(model, craft, true).requestUse).toHaveBeenCalledOnce();
    pressUse(model);
    expect(model.state.dialogue?.context).toBe("tow");
    model.choose("continue");
    model.step(0.05, idle);
    expect(presented(model)).toMatchObject({ callout: undefined, disc: undefined });
    const { marker, requestUse } = tap(model, craft, true);
    expect(marker).toBeUndefined();
    expect(requestUse).not.toHaveBeenCalled();
    expect(model.jobScenery.craft?.id).toBe(craft);

    flight.player = { x: station.x + 80, y: station.y };
    flight.tow = { x: station.x + 235, y: station.y };
    expect(presented(model)).toMatchObject({
      callout: { glyph: "deliver", id: station.id },
      disc: { glyph: "deliver" },
    });
    expect(tap(model, station.id, true).requestUse).toHaveBeenCalledOnce();
    pressUse(model);
    expect(model.towing).toBe(false);
    expect(model.state.tasks[1]).toBeUndefined();
  });
});
