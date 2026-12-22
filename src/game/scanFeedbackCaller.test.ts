import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import ts from "typescript";
import { afterEach, expect, it, vi } from "vitest";

import { createCoveredPaint } from "../ui/modalScenePaint.ts";

afterEach(() => vi.unstubAllGlobals());
it("retains production scan receipts under cover without screen or target measurements", () => {
  const source = ts.createSourceFile(
    "sceneUi.ts",
    readFileSync(new URL("sceneUi.ts", import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const declaration = source.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "renderConversation",
  )!;
  const view = {
    clearEquip: vi.fn(),
    enqueue: vi.fn(),
    render: vi.fn(),
    renderAchievement: vi.fn(),
    renderCompletion: vi.fn(),
    renderEquip: vi.fn(),
    reset: vi.fn(),
  };
  const state = { flight: { galaxy: 1, player: { x: 0, y: 0 } }, mode: "space", notice: "" };
  const receipt = { galaxy: 1, source: "scan", targetId: "actual-landmark" };
  const scan = { equipFlight: state.flight, state, time: 0, view };
  const drain = vi.fn().mockReturnValueOnce([receipt]).mockReturnValue([]);
  const drainCompletionCues = vi.fn().mockReturnValue([]);
  const scene = {
    boxOccupant: null,
    controls: { layout: () => ({ insets: {}, view: {} }), navigationCovered: () => false },
    conversationBox: { render: vi.fn() },
    emergencyReturn: {},
    enabled: true,
    feedbackSound: { playAction: vi.fn(), playCue: vi.fn() },
    model: {
      achievementNotice: undefined as undefined | { name: string },
      conversation: null as null | { achievement?: true; key: string },
      drainCompletionCues,
      drainScanOutcomes: drain,
      state,
      targetMarkers: () => [],
    },
    reducedMotion: false,
    settingsOpen: true,
    time: { now: 20 },
  };
  const querySelectorAll = vi.fn();
  const context = createContext({
    BOX_OCCUPANT: "data-box-occupant",
    CONTENT: {
      labels: { jobComplete: "Job complete: +{amount} Stardust", questComplete: "Quest complete" },
    },
    QUEST_CONSTELLATION: { labelMs: 3600, reducedLabelMs: 3600 },
    SAFE_AREA: {},
    VIEW_HOST_ID: "app",
    boxOccupant: () => null,
    coarsePointer: () => false,
    coveredScenePaint: new WeakMap(),
    createCoveredPaint,
    document: { getElementById: () => null, hidden: false, querySelectorAll },
    fill: (template: string, { amount }: { amount: number }) =>
      template.replace("{amount}", String(amount)),
    markerFootprints: () => [{ height: 30, width: 100, x: 0, y: 0 }],
    pennyLayers: { get: () => undefined },
    safeGameArea: () => ({ height: 360, width: 720, x: 0, y: 0 }),
    scanViews: { get: () => scan },
    showNetworkPlay: () => false,
    window: {},
  });
  runInContext(
    ts.transpileModule(declaration.getText(source).replace("export ", ""), {
      compilerOptions: { target: ts.ScriptTarget.ESNext },
    }).outputText,
    context,
  );
  const render = context.renderConversation as (scene: unknown) => void;
  drainCompletionCues.mockReturnValueOnce([{ amount: 137, kind: "job" }, { kind: "quest" }]);
  render(scene);
  // The fixed slot needs no world projection or DOM footprint reads per frame.
  expect(querySelectorAll).not.toHaveBeenCalled();
  expect(drain).toHaveBeenCalledOnce();
  expect(view.enqueue).toHaveBeenCalledWith([receipt]);
  expect(scene.feedbackSound.playAction).not.toHaveBeenCalled();
  expect(view.renderCompletion).toHaveBeenCalledWith(undefined, undefined);
  const first = view.render.mock.calls[0]!;
  expect(first[0].covered).toBe(true);
  expect(view.renderEquip).toHaveBeenLastCalledWith(true, 20, undefined);
  expect(first[1]).toBe(0);
  expect(first[0].time).toBe(20);
  expect(first[0]).toEqual({ covered: true, time: 20 });
  scene.settingsOpen = false;
  scene.time.now = 40;
  const guidance = { key: "guidance:flight" };
  scene.model.conversation = guidance;
  render(scene);
  expect(scene.conversationBox.render).toHaveBeenLastCalledWith(guidance, true, false);
  scene.model.conversation = null;
  expect(scene.feedbackSound.playAction).not.toHaveBeenCalled();
  expect(view.render.mock.calls[1]![0].covered).toBe(false);
  expect(view.renderEquip).toHaveBeenLastCalledWith(false, 40, guidance.key);
  expect(view.render.mock.calls[1]![0].time).toBe(40);
  expect(view.render.mock.calls[1]![1]).toBe(0);
  expect(view.renderCompletion).toHaveBeenLastCalledWith(
    "Job complete: +137 Stardust",
    guidance.key,
  );
  scene.time.now = 140;
  drain.mockReturnValueOnce([receipt, { ...receipt, source: "remembered" }]);
  render(scene);
  expect(scene.feedbackSound.playAction).toHaveBeenCalledExactlyOnceWith("scan");
  expect(view.render.mock.calls[2]![1]).toBe(100);
  expect(view.reset).not.toHaveBeenCalled();
  scene.model.state = { ...state };
  drain.mockReturnValueOnce([{ ...receipt, source: "remembered" }]);
  render(scene);
  expect(scene.feedbackSound.playAction).toHaveBeenCalledTimes(1);
  expect(view.reset).toHaveBeenCalledOnce();
  expect(scan.equipFlight).toBeUndefined();
  const key = "achievement:cartographer";
  const line = { achievement: true, key } as const;
  scene.model.conversation = line;
  scene.settingsOpen = true;
  render(scene);
  expect(scene.feedbackSound.playCue).not.toHaveBeenCalled();
  scene.settingsOpen = false;
  scene.model.achievementNotice = { name: "Cartographer" };
  render(scene);
  expect(scene.conversationBox.render).toHaveBeenLastCalledWith(line, true, false);
  expect(view.renderAchievement).toHaveBeenLastCalledWith("Cartographer", key);
  expect(scene.feedbackSound.playCue).toHaveBeenCalledExactlyOnceWith("achievement");
  scene.settingsOpen = true;
  render(scene);
  expect(scene.conversationBox.render).toHaveBeenLastCalledWith(null, true, false);
  expect(view.renderAchievement).toHaveBeenLastCalledWith(undefined, undefined);
  scene.settingsOpen = false;
  scene.time.now = 3640;
  render(scene);
  expect(view.renderCompletion).toHaveBeenLastCalledWith("Quest complete", key);
  expect(scene.feedbackSound.playCue).toHaveBeenCalledTimes(1);
  // Loaded state can earn the same achievement again.
  scene.model.state = { ...state };
  render(scene);
  render(scene);
  expect(scene.feedbackSound.playCue).toHaveBeenCalledTimes(2);
});
