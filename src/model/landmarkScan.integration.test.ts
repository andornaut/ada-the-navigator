import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { LANDMARK_SCAN_COPY } from "../data/landmarkScanCopy.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { GameModel } from "./game/gameModel.ts";
import { landmarkSites } from "./landmarks.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
function fixture() {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.prologueSeen = true;
  model.state.seenConversations.push("lesson:move", "lesson:aim", "lesson:dock", "lesson:stardust");
  model.startGalaxy(1);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  flight.objects = [];
  flight.shots = [];
  const site = landmarkSites({}, 1).find(({ kind }) => kind === "wreck")!;
  flight.player = { x: site.x, y: site.y };
  flight.velocity = { x: 0, y: 0 };
  return { flight, model, site };
}

describe("explicit landmark Scan", () => {
  it("leaves flyover and visible identification uncharted, then scans exactly once", () => {
    const { model, site } = fixture();
    const before = model.state.economy.stardust;
    model.step(0.01, idle);
    model.landmarkDisplayed(site.id);
    expect(model.state.progress[1].charted).not.toContain(site.id);
    expect(model.state.achievements.charted[1] ?? []).not.toContain(site.id);
    expect(model.state.economy.stardust).toBe(before);
    expect(model.useTarget).toEqual({ action: "scan", id: site.id });
    expect(model.contextLabel).toBe("Scan");
    model.interact();
    expect(model.state.progress[1].charted).toEqual([site.id]);
    expect(model.drainCompletionCues(model.state.flight)).toEqual([]);
    expect(model.state.achievements.charted[1]).toEqual([site.id]);
    expect(model.map!.places.find(({ id }) => id === site.id)).toMatchObject({ symbol: "wreck" });
    model.interact();
    expect(model.state.progress[1].charted).toEqual([site.id]);
    expect(model.state.economy.stardust).toBe(before);
    const restored = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    restored.continueGame();
    restored.interact();
    expect(restored.state.progress[1].charted).toEqual([site.id]);
    expect(restored.drainCompletionCues(restored.state.flight)).toEqual([]);
    expect(restored.state.economy.stardust).toBe(before);
  });

  it("uses the actual station interaction range and blocks covered dialogue actions", () => {
    const { flight, model, site } = fixture();
    flight.player.x = site.x + CONTENT.tuning.talkRange + 1;
    expect(model.contextAction).toBeUndefined();
    model.interact();
    expect(model.state.progress[1].charted).toEqual([]);
    flight.player.x = site.x + CONTENT.tuning.talkRange;
    expect(model.contextAction).toBe("scan");
    model.state.dialogue = { choices: [], context: "test", text: "", title: "Astra" };
    model.interact();
    expect(model.state.progress[1].charted).toEqual([]);
    model.state.dialogue = null;
    model.interact();
    expect(model.state.progress[1].charted).toEqual([site.id]);
  });

  it("completes an accepted survey and pays its actual offer only on explicit Scan", () => {
    const { flight, model } = fixture();
    const station = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40000, {
      x: 0,
      y: 0,
    })[0]!;
    model.state.docked = station.id;
    const offer = model.jobBoard().find(({ type }) => type === "survey")!;
    expect(offer).toBeDefined();
    expect(model.acceptJob(offer.id)).toBe("accepted");
    const target = structuredClone(model.state.tasks[1]!);
    model.undock();
    if (target.kind !== "job") {
      throw new Error("Expected accepted survey job");
    }
    flight.player = { x: target.target.x, y: target.target.y };
    const before = model.state.economy.stardust;
    model.step(0.01, idle);
    expect(model.state.tasks[1]).toBeDefined();
    expect(model.state.economy.stardust).toBe(before);
    model.interact();
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.state.progress[1].charted).toContain(target.target.id);
    expect(model.state.economy.stardust - before).toBe(offer.reward);
    expect(model.state.achievements.jobs).toBe(1);
    expect(model.drainCompletionCues(flight)).toEqual([{ amount: offer.reward, kind: "job" }]);
    expect(model.drainCompletionCues(flight)).toEqual([]);
    model.interact();
    model.step(0.01, idle);
    expect(model.state.economy.stardust - before).toBe(offer.reward);
    expect(model.state.achievements.jobs).toBe(1);
  });

  it("fulfills a queued Scan lesson on success and retains charting and dialogue through Continue", () => {
    const { model, site } = fixture();
    model.landmarkDisplayed(site.id);
    const before = structuredClone(model.state.economy);
    model.interact();
    expect(model.state.progress[1].charted).toEqual([site.id]);
    expect(model.state.achievements.charted[1]).toEqual([site.id]);
    expect(model.state.seenConversations.filter((id) => id === "lesson:scan")).toHaveLength(1);
    expect(model.state.economy).toEqual(before);
    expect(model.state.dialogue).toBeNull();
    expect(model.conversation?.text).not.toBe(LANDMARK_SCAN_COPY.instruction);
    model.step(0.01, idle);
    expect(model.conversation?.text).not.toBe(LANDMARK_SCAN_COPY.instruction);
    const save = model.save();
    const restored = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, save);
    restored.continueGame();
    restored.landmarkDisplayed(site.id);
    restored.step(0.01, idle);
    expect(restored.conversation?.text).not.toBe(LANDMARK_SCAN_COPY.instruction);
    expect(restored.state.progress[1].charted).toEqual([site.id]);
    expect(restored.state.achievements.charted[1]).toEqual([site.id]);
    expect(restored.state.economy).toEqual(before);
    expect(restored.state.seenConversations.filter((id) => id === "lesson:scan")).toHaveLength(1);
  });
});
