import { saveStore } from "@andornaut/game-kit/runtime/save/saveStore";
import { localSaveStorage } from "@andornaut/game-kit/runtime/web/save/dom/localSaveStorage";
import { failingLocalStorage } from "@andornaut/game-kit/test/dom/failingLocalStorage";
import { storageFixture } from "@andornaut/game-kit/test/storageFixture";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { OVERNIGHT_SLEEP } from "../data/storybook.ts";
import type { GameContent } from "../data/types.ts";
import { activateRequiredRoute, ensureDestination } from "../model/flight/index.ts";
import { GameModel } from "../model/game/gameModel.ts";
import { stationsNear } from "../model/stations/index.ts";
import type { FlightState } from "../model/types.ts";
import { collectWeapon } from "../model/weapons.ts";
import {
  createAdaSaves,
  SAVE_FORMAT,
  SAVE_KEYS,
  SAVE_RESTORE,
  SAVE_VERSION,
  saves,
} from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { friendStoryOver } from "../testing/friendStories.fixture.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";

/** Test support: admit the saved required encounter, then disable its actual noncombat-fixture guard. */
function disableStoryGuard(content: GameContent, flight: FlightState, id: string): void {
  const encounter = activateRequiredRoute(content, id, flight);
  if (encounter.status === "resolved") {
    return;
  }
  if (encounter.status !== "created" && encounter.status !== "existing") {
    throw new Error(`Expected the saved required guard for ${id}, got ${encounter.status}`);
  }
  const guard = encounter.guard;
  if (guard.routeId !== id || guard.enemy?.archetype !== "frigate") {
    throw new Error(`Expected the actual required frigate for ${id}`);
  }
  guard.enemy.disabled = true;
}

function storage(raw?: string) {
  const values = new Map<string, string>(raw === undefined ? [] : [[SAVE_KEYS.save, raw]]);
  const fixture = storageFixture({}, values);
  const port = Object.assign(fixture, {
    read: vi.spyOn(fixture, "read"),
    write: vi.spyOn(fixture, "write"),
  });
  return { port, store: saveStore(port, SAVE_KEYS, SAVE_FORMAT), values };
}
function pendingOffer(): GameModel {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.startGalaxy(1);
  Object.assign(model.state.progress[1], {
    ...friendStoryOver(1),
    holodisk: true,
    introduced: true,
    known: ["growers"],
    questComplete: true,
    resolved: true,
    stage: 4,
  });
  const flight = model.state.flight!;
  const place = ensureDestination(CONTENT, "growers", flight);
  flight.player = { x: place.x, y: place.y };
  model.state.progress[1].stations = [
    stationsNear(ECONOMY, 1, 40000, place).find(
      (site) => Math.hypot(site.x - place.x, site.y - place.y) >= 3000,
    )!.id,
  ];
  disableStoryGuard(CONTENT, flight, "growers");
  model.interact();
  expect(model.state.dialogue).not.toBeNull();
  expect(model.state.dialogue?.choices.map(({ id }) => id)).toEqual(["take", "skip"]);
  return model;
}
afterEach(() => vi.unstubAllGlobals());

describe("canonical Ada save storage", () => {
  it("authorizes a galaxy reset only for a save that has flown, with campaign support", async () => {
    const { port, values } = storage();
    const store = createAdaSaves(port, undefined, { lock: async (operation) => operation() });
    const fresh = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));

    expect(await store.readCampaign()).toBeNull();
    values.set(SAVE_KEYS.save, fresh.save());
    expect(await store.readCampaign()).toBeNull();

    const played = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    played.startGalaxy(1);
    values.set(SAVE_KEYS.save, played.save());
    expect((await store.readCampaign())?.save).toEqual(played.saveDocument());
    expect(await createAdaSaves(port).readCampaign()).toBeNull();

    values.set(SAVE_KEYS.save, "{broken");
    expect(await store.readCampaign()).toBeNull();
    values.set(SAVE_KEYS.save, played.save());
    store.blockWrites("game crashed");
    expect(await store.readCampaign()).toBeNull();
    expect(port.write).not.toHaveBeenCalled();
  });

  it("keeps the existing key, schema and exact effective flight snapshot at the start screen", async () => {
    const boundary = storage();
    expect((await boundary.store.load()).status).toBe("new");
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.startGalaxy(1);
    const before = model.save();
    const waiting = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, before);
    expect(waiting.state.mode).toBe("home");
    expect(waiting.saveDocument().mode).toBe("space");
    expect(await boundary.store.save(waiting.saveDocument())).toEqual({ status: "saved" });
    expect(boundary.values.get("ada-the-navigator.save")).toBe(before);
    const loaded = await boundary.store.load();
    expect(loaded.status).toBe("loaded");
    expect(loaded.save.version).toBe(SAVE_VERSION);
    expect(relaunch(CONTENT, loaded.save).state).toEqual(model.state);
  });

  it("keeps a closed meaningful choice without accepting it or losing its effective held flight", async () => {
    const model = pendingOffer();
    const question = structuredClone(model.state.dialogue);
    expect(model.state.dialogue).not.toBeNull();
    model.closeInteraction();
    const waiting = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    const boundary = storage();
    expect(await boundary.store.save(waiting.saveDocument())).toEqual({ status: "saved" });
    const loaded = await boundary.store.load();
    expect(loaded.status).toBe("loaded");
    expect(loaded.save.pendingInteraction?.dialogue).toEqual(question);
    const resumed = relaunch(CONTENT, loaded.save);
    expect(resumed.state).not.toHaveProperty("pendingInteraction");
    expect(resumed.state.tasks[1]).toBeUndefined();
    resumed.interact();
    expect(resumed.state.dialogue).toEqual(question);
    expect(resumed.state.tasks[1]).toBeUndefined();
    expect(resumed.state.dialogue).not.toBeNull();
    resumed.choose("take");
    expect(resumed.state.tasks[1]).toMatchObject({ kind: "activity", place: "growers" });
    await boundary.store.save(resumed.saveDocument());
    expect((await boundary.store.load()).save.pendingInteraction).toBeUndefined();
  });

  it("retains the post-depletion continuation and the flight loadout pulled into the snapshot", async () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.startGalaxy(1);
    collectWeapon("multiLaser", model.state.flight!);
    model.state.flight!.ammo.multiLaser = 7;
    const flight = model.state.flight!;
    flight.objects = [];
    flight.shield = 1;
    endArrivalGrace(flight);
    flight.shots.push({
      ...flight.player,
      damage: 1,
      enemy: true,
      hitIds: [],
      id: `hit:${flight.nextId++}`,
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
    });
    model.step(0.01, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    expect(model.state.mode).toBe("home");
    const before = model.saveDocument();
    expect(before.depletionContinuation).toBe(true);
    expect(before.economy.ammo.multiLaser).toBe(7);
    const boundary = storage();
    await boundary.store.save(before);
    const loaded = await boundary.store.load();
    expect(loaded.status).toBe("loaded");
    expect(loaded.save.depletionContinuation).toBe(true);
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, loaded.save);
    // The continuation lives on the model: the resumed state is the state that was saved.
    expect(resumed.state).not.toHaveProperty("depletionContinuation");
    expect(resumed.state).toEqual(model.state);
    resumed.continueGame();
    expect(resumed.storyView?.page.id).toBe("jumpHome");
    resumed.storyNext();
    expect(resumed.storyView?.page).toMatchObject({ id: "sleep", sleep: true });
    resumed.storyNext();
    expect(resumed.storyView?.page.id).toBe("sleep");
    resumed.storyTick(OVERNIGHT_SLEEP.seconds, OVERNIGHT_SLEEP.seconds);
    expect(resumed.storyView?.page.id).toBe("morning");
    resumed.storySkip();
    expect(resumed.storyView?.page).toMatchObject({
      id: "opening",
      text: CONTENT.chapters[1]!.opening,
    });
    expect(resumed.storyView?.choices.length).toBeGreaterThan(0);
    expect(resumed.state.progress[1].opened).toBe(false);
    const unanswered = resumed.storyView?.page;
    resumed.storySkip();
    expect(resumed.storyView?.page).toEqual(unanswered);
    resumed.storyChoose(0);
    resumed.storySkip();
    expect(resumed.screen).toBe("selector");
    expect(resumed.state.economy.ammo.multiLaser).toBe(7);
    expect(resumed.state.unlocked).toEqual(before.unlocked);
  });

  it.each([SAVE_VERSION + 1, SAVE_VERSION + 1.5, Number.MAX_SAFE_INTEGER + 1])(
    "preserves a finite future version %s without backup, decode or later writes",
    async (version) => {
      const raw = JSON.stringify({ version });
      const boundary = storage(raw);
      const loaded = await boundary.store.load();
      expect(loaded.status).toBe("newer");
      expect(
        await boundary.store.save(
          onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE)).saveDocument(),
        ),
      ).toMatchObject({
        status: "unavailable",
      });
      expect(boundary.port.write).not.toHaveBeenCalled();
      expect(boundary.values.get(SAVE_KEYS.save)).toBe(raw);
    },
  );

  it.each([
    "{broken",
    JSON.stringify({ progress: {}, version: SAVE_VERSION }),
    JSON.stringify({ version: SAVE_VERSION - 1 }),
  ])("backs up incompatible or corrupt data before replacing it: %s", async (raw) => {
    const boundary = storage(raw);
    const loaded = await boundary.store.load();
    expect(loaded.status).toBe("corrupt");
    expect(boundary.values.get(SAVE_KEYS.backup)).toBe(raw);
    expect(boundary.values.get(SAVE_KEYS.save)).toBe(raw);
    expect(await boundary.store.save(loaded.save)).toEqual({ status: "saved" });
    expect(boundary.port.write.mock.calls.map(([key]) => key)).toEqual([
      SAVE_KEYS.backup,
      SAVE_KEYS.save,
    ]);
  });

  it("reports quota failures and retries with the latest complete game snapshot", async () => {
    const boundary = storage();
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    await boundary.store.save(model.saveDocument());
    const saved = boundary.values.get(SAVE_KEYS.save);
    model.startGalaxy(1);
    boundary.port.write.mockRejectedValueOnce(new Error("quota"));
    expect(await boundary.store.save(model.saveDocument())).toMatchObject({
      status: "unavailable",
    });
    expect(boundary.values.get(SAVE_KEYS.save)).toBe(saved);
    expect(await boundary.store.save(model.saveDocument())).toEqual({ status: "saved" });
    expect(relaunch(CONTENT, (await boundary.store.load()).save).state).toEqual(model.state);
  });

  it.each(["read", "backup"] as const)("keeps writes fenced after a failed %s", async (failed) => {
    const boundary = storage("{broken");
    if (failed === "read") {
      boundary.port.read.mockRejectedValueOnce(new Error("denied"));
    } else {
      boundary.port.write.mockRejectedValueOnce(new Error("quota"));
    }
    expect((await boundary.store.load()).status).toBe("unavailable");
    const calls = boundary.port.write.mock.calls.length;
    expect(
      await boundary.store.save(
        onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE)).saveDocument(),
      ),
    ).toMatchObject({
      status: "unavailable",
    });
    expect(boundary.port.write).toHaveBeenCalledTimes(calls);
    expect(boundary.values.get(SAVE_KEYS.save)).toBe("{broken");
  });

  it("fences a crash while an invalid save read is pending, before any backup write", async () => {
    const boundary = storage();
    let release!: (raw: string) => void;
    boundary.port.read.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    const loading = boundary.store.load();
    boundary.store.blockWrites("game crashed");
    release("{broken");
    await loading;
    expect(boundary.port.write).not.toHaveBeenCalled();
    expect(
      await boundary.store.save(
        onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE)).saveDocument(),
      ),
    ).toEqual({
      reason: "game crashed",
      status: "unavailable",
    });
  });

  it("keeps even an empty first fence reason after another fence and later load", async () => {
    const boundary = storage();
    boundary.store.blockWrites("");
    boundary.store.blockWrites("later");
    await boundary.store.load();
    expect(
      await boundary.store.save(
        onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE)).saveDocument(),
      ),
    ).toEqual({
      reason: "",
      status: "unavailable",
    });
    expect(boundary.port.write).not.toHaveBeenCalled();
  });

  it("uses the browser port lazily when storage access is denied", async () => {
    vi.stubGlobal("localStorage", undefined);
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("denied");
      },
    });
    const store = saveStore(localSaveStorage(), SAVE_KEYS, SAVE_FORMAT);
    expect((await store.load()).status).toBe("unavailable");
    expect(
      (
        await store.save(
          onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE)).saveDocument(),
        )
      ).status,
    ).toBe("unavailable");
  });

  it("the page-session store preserves its last browser save after the crash fence", async () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", failingLocalStorage({}, values));
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    expect(await saves.save(model.saveDocument())).toEqual({ status: "saved" });
    const before = [...values];
    saves.blockWrites("game crashed");
    model.startGalaxy(1);
    expect((await saves.save(model.saveDocument())).status).toBe("unavailable");
    expect([...values]).toEqual(before);
  });
});
