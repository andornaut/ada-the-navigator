import { afterEach, describe, expect, it, vi } from "vitest";

import { ModelFeedback } from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { GameModel } from "../model/game/gameModel.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { flushScene, refreshScene } from "./sceneRefresh.ts";
import { confirmStationExchange } from "./sceneUi.ts";

vi.mock("phaser", () => ({ Scale: { Events: {} }, Scenes: { Events: {} } }));
vi.mock("./sceneRefresh.ts", async (original) => ({
  ...(await original<typeof import("./sceneRefresh.ts")>()),
  flushScene: vi.fn(),
  refreshScene: vi.fn(),
}));
afterEach(() => {
  vi.mocked(flushScene).mockReset();
  vi.mocked(refreshScene).mockReset();
});

function bridge() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.startGalaxy(1);
  model.state.docked = "hub";
  model.state.flight!.objects = [];
  model.state.flight!.cargo = 1;
  model.state.economy.stardust = 20;
  const feedback = new ModelFeedback();
  feedback.baseline(model.state);
  const scene = {
    controls: { reset: vi.fn() },
    emergencyReturn: { active: false },
    feedback,
    feedbackSound: { playCue: vi.fn() },
    model,
  };
  const flush = vi.mocked(flushScene);
  const refresh = vi.mocked(refreshScene);
  const confirm = (value: object, order: Parameters<typeof confirmStationExchange>[1]) =>
    confirmStationExchange(value as Parameters<typeof confirmStationExchange>[0], order);
  const exchange = vi.spyOn(model, "exchangeImmediately");
  return {
    confirm: () => confirm(scene, { amount: 10, resource: "ore" }),
    exchange,
    feedback,
    flush,
    model,
    refresh,
    scene,
  };
}

describe("station Exchange caller", () => {
  it("flushes and refreshes one applied trade without a synthetic flight pickup", () => {
    const { confirm, exchange, feedback, flush, model, refresh, scene } = bridge();
    expect(confirm().kind).toBe("exchanged");
    expect(flush).toHaveBeenCalledExactlyOnceWith(scene);
    expect(refresh).toHaveBeenCalledExactlyOnceWith(scene);
    expect(scene.feedbackSound.playCue).toHaveBeenCalledExactlyOnceWith("transaction");
    expect(scene.controls.reset).toHaveBeenCalledTimes(1);
    expect(feedback.pulses).toEqual([]);
    expect(feedback.observe(20, model.state)).toEqual([]);
    expect(exchange).toHaveBeenCalledExactlyOnceWith({ amount: 10, resource: "ore" });
    expect(flush).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    const flight = model.state.flight!;
    flight.objects = [
      { ...flight.player, amount: 1, hp: 1, id: "ore", kind: "pickup", radius: 10, role: "cargo" },
    ];
    model.state.docked = null;
    model.step(0.01, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    expect(feedback.observe(20, model.state, model.flightEvents)).toContain("pickup");
  });

  it("refuses a trade during emergency presentation before model mutation", () => {
    const { confirm, flush, model, refresh, scene } = bridge();
    scene.emergencyReturn.active = true;
    const saved = model.save();
    expect(confirm()).toMatchObject({ kind: "refused", reason: "unavailable" });
    expect(model.save()).toBe(saved);
    expect(flush).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});

it("refuses against changed live balances without synchronization or mutation", () => {
  const { confirm, flush, model, refresh, scene } = bridge();
  model.state.economy.stardust = 1;
  const before = model.save();
  expect(confirm()).toMatchObject({ kind: "refused", reason: "cantAfford" });
  expect(model.save()).toBe(before);
  expect(flush).not.toHaveBeenCalled();
  expect(refresh).not.toHaveBeenCalled();
  expect(scene.controls.reset).not.toHaveBeenCalled();
  expect(scene.feedbackSound.playCue).not.toHaveBeenCalled();
});
