import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { SCREEN } from "../data/screen.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { readStory } from "../testing/launch.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { settlementsNear } from "./andromeda/places/index.ts";
import { ConversationDirector } from "./conversations/flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { flightLandmarkSites } from "./landmarks.ts";
import { lateEncounterCue } from "./lateEncounter.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const prelude = CONVERSATIONS.filter(({ id }) => id === "arrival:4" || id === "meeting:4:avi");

function launch(galaxy: GalaxyNumber): GameModel {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  for (const progress of Object.values(model.state.progress)) {
    progress.opened = true;
  }
  model.state.seenConversations.push(
    ...CONVERSATIONS.filter(({ trigger }) => trigger.kind === "lesson").map(({ id }) => id),
  );
  model.startGalaxy(galaxy);
  return model;
}
function visit(model: GameModel, point: Vec): void {
  model.state.flight!.player = { x: point.x, y: point.y };
  model.state.flight!.velocity = { x: 0, y: 0 };
  model.step(0.001, idle);
  model.dismissNotice();
}
/** Lets the showing line run out on its own, so the next line or the queued Talk follows. */
function waitOutLine(model: GameModel): void {
  const key = model.conversation?.key;
  for (
    let step = 0;
    model.conversation?.key === key && !model.state.dialogue && step < 2000;
    step++
  ) {
    model.step(0.05, idle);
  }
}
function currentExchange(model: GameModel): void {
  const key = model.conversation?.key;
  const instance = key?.slice(0, key.lastIndexOf(":"));
  const bound = CONVERSATIONS.reduce((sum, conversation) => sum + conversation.lines.length, 0);
  for (
    let index = 0;
    model.conversation?.key.startsWith(`${instance}:`) && index < bound;
    index++
  ) {
    model.dismissConversation();
  }
}

describe("Later chapter first encounters", () => {
  it("shows the actual Needle arrival and Avi introduction before the first Loom card", () => {
    const model = launch(4);
    const flight = model.state.flight!;
    const loom = flight.objects.find(({ id }) => id === "elderLoom")!;
    visit(model, loom);
    // The visit generated the region around Loom. Its rocks, ships and debris are cleared, the
    // debris recorded as removed so it does not refill, and the prelude's line time runs Ada at
    // Loom alone.
    const scenery = new Set(["debris", "enemy", "rock"]);
    for (const object of flight.objects.filter(({ kind }) => kind === "debris")) {
      flight.world.notables[object.id] = null;
    }
    flight.objects = flight.objects.filter(({ kind }) => !scenery.has(kind));
    model.interact();
    expect(model.state.dialogue).toBeNull();
    const shown: string[] = [];
    const budget = CONVERSATIONS.reduce((sum, conversation) => sum + conversation.lines.length, 0);
    for (let index = 0; !model.state.dialogue && index < budget; index++) {
      const view = model.conversation;
      expect(view).not.toBeNull();
      if (prelude.some(({ id }) => view!.key.startsWith(`${id}:`))) {
        shown.push(view!.text);
      }
      waitOutLine(model);
    }
    // No rock, ship or debris came back during the prelude.
    expect(flight.objects.filter(({ kind }) => scenery.has(kind))).toEqual([]);
    expect(shown).toEqual(prelude.flatMap(({ lines }) => lines.map(({ text }) => text)));
    expect(model.state.dialogue?.context).toBe("needle.arrival");
    expect(model.state.progress[4].needle?.met).toBe(false);
    expect(model.state.seenConversations.filter((id) => id === "meeting:4:avi")).toHaveLength(1);
    model.closeInteraction();
    const loaded = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    loaded.continueGame();
    loaded.interact();
    expect(loaded.state.dialogue?.context).toBe("needle.arrival");
    expect(loaded.state.progress[4].needle?.met).toBe(false);
  });

  it("forgets a queued Loom Talk when its flight ends", () => {
    const model = launch(4);
    const first = model.state.flight!;
    visit(
      model,
      first.objects.find(({ id }) => id === "elderLoom")!,
    );
    const scenery = new Set(["debris", "enemy", "rock"]);
    first.objects = first.objects.filter(({ kind }) => !scenery.has(kind));
    model.interact();
    // Ada leaves on the prelude's last line, before the card it queued opens.
    const last = `meeting:4:avi:${prelude[1]!.lines.length - 1}`;
    for (let line = 0; model.conversation?.key !== last && line < 12; line++) {
      waitOutLine(model);
    }
    expect(model.conversation?.key).toBe(last);
    expect(model.state.dialogue).toBeNull();
    first.dangerFor = 0;
    model.returnHome();
    expect(model.state.flight).toBeNull();
    readStory(model);
    model.startGalaxy(4);
    visit(
      model,
      model.state.flight!.objects.find(({ id }) => id === "elderLoom")!,
    );
    model.dismissConversation();
    expect(model.state.dialogue).toBeNull();
    // The card opens only on a new Use press.
    model.interact();
    expect(model.state.dialogue?.context).toBe("needle.arrival");
  });

  it("finishes the queued Loom Talk without consuming a newly eligible Scan", () => {
    const model = launch(4);
    const flight = model.state.flight!;
    const loom = flight.objects.find(({ id }) => id === "elderLoom")!;
    visit(model, { x: loom.x + 75, y: loom.y });
    expect(model.state.progress[4].known).toContain(loom.id);
    expect(model.useTarget).toEqual({ action: "talk", id: loom.id });
    model.interact();
    expect(model.state.dialogue).toBeNull();

    // Put the queued destination and Ada beside a real landmark after the original press.
    // The landmark wins fresh Use while Loom remains in range for its queued Talk.
    const site = flightLandmarkSites(flight)[0]!;
    const gap = CONTENT.tuning.talkRange / 4;
    Object.assign(loom, { x: site.x + 3 * gap, y: site.y });
    flight.player = { x: site.x + gap, y: site.y };
    expect(model.useTarget).toEqual({ action: "scan", id: site.id });
    expect(model.state.progress[4].charted).not.toContain(site.id);

    const budget = prelude.reduce((sum, conversation) => sum + conversation.lines.length, 0);
    for (let i = 0; !model.state.dialogue && i <= budget; i++) {
      expect(model.conversation).not.toBeNull();
      model.dismissConversation();
    }
    expect(model.state.dialogue?.context).toBe("needle.arrival");
    expect(model.state.progress[4].needle?.met).toBe(false);
    expect(model.state.progress[4].charted).not.toContain(site.id);

    model.choose("continue");
    expect(model.state.dialogue?.context).toBe("needle.practice");
    model.choose("continue");
    expect(model.state.dialogue?.context).toBe("needle.learning");
    model.choose("independent");
    expect(model.state.dialogue).toBeNull();
    expect(model.useTarget).toEqual({ action: "scan", id: site.id });
    model.step(0.001, idle);
    expect(model.state.dialogue).toBeNull();
    expect(model.state.progress[4].charted).not.toContain(site.id);
    model.interact();
    expect(model.state.progress[4].charted).toContain(site.id);
    expect(model.drainScanOutcomes()).toHaveLength(1);
  });

  it("does not identify Avi at an arbitrary station or apply a queued Talk after Ada leaves Loom", () => {
    const model = launch(4);
    const station = worldStationsNear(
      flightStationContext(model.state.flight!),
      ECONOMY,
      4,
      50_000,
      { x: 0, y: 0 },
    )[0]!;
    visit(model, station);
    currentExchange(model);
    expect(model.state.seenConversations).not.toContain("meeting:4:avi");
    const loom = model.state.flight!.objects.find(({ id }) => id === "elderLoom")!;
    visit(model, loom);
    model.interact();
    model.state.flight!.player = { x: loom.x + ECONOMY.station.discoveryRadius * 2, y: loom.y };
    prelude.flatMap(({ lines }) => lines).forEach(() => model.dismissConversation());
    expect(model.state.dialogue).toBeNull();
    expect(model.state.progress[4].needle?.met).toBe(false);
  });

  it("does not identify Munix from an invented settlement or station object", () => {
    const model = launch(5);
    const range = ECONOMY.station.discoveryRadius;
    const flight = model.state.flight!;
    const point = Array.from({ length: 32 }, (_, index) => ({
      x: index * ECONOMY.station.cellSize,
      y: 0,
    })).find(
      (candidate) =>
        worldStationsNear(flightStationContext(flight), ECONOMY, 5, range, candidate).length ===
          0 && settlementsNear({}, ECONOMY, range, candidate).length === 0,
    );
    expect(point).toBeDefined();
    flight.player = point!;
    flight.objects = [
      { ...point!, hp: 1, id: "settlement:invented", kind: "destination", radius: 30 },
      { ...point!, hp: 1, id: "station:invented", kind: "station", radius: 30 },
    ];
    expect(lateEncounterCue({ catalog: ECONOMY, viewport: SCREEN }, flight)).toBeNull();
  });

  it.each(["station", "settlement"] as const)(
    "introduces Munix at a verified Andromeda %s",
    (kind) => {
      const model = launch(5);
      const sites =
        kind === "station"
          ? worldStationsNear(flightStationContext(model.state.flight!), ECONOMY, 5, 50_000, {
              x: 0,
              y: 0,
            })
          : settlementsNear({}, ECONOMY, 50_000, { x: 0, y: 0 });
      expect(sites.length).toBeGreaterThan(0);
      visit(model, sites[0]!);
      const cue = lateEncounterCue({ catalog: ECONOMY, viewport: SCREEN }, model.state.flight!);
      expect(cue).toBe("stationNear");
      const copy = CONVERSATIONS.filter(({ id }) => id === "meeting:5:munix");
      const seen: string[] = [];
      const director = new ConversationDirector(copy, seen);
      director.beginFlight(5);
      director.encounter(cue!);
      expect(director.beforeInteraction(["meeting:5:munix"])).toBe(true);
      expect(director.showing?.conversation.id).toBe("meeting:5:munix");
      expect(seen).toEqual(["meeting:5:munix"]);
    },
  );
});
