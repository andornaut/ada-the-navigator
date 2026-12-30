import { describe, expect, it } from "vitest";

import { SUNFLOWER_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { MAP_JUMP_COST } from "../data/mapJump.ts";
import type { Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import {
  beatHammerFixture,
  besideSunflowerPlace,
  readCards,
  useAtSunflowerPlace,
} from "../testing/sunflowerStory.fixture.ts";
import { InteractionConversation, interactionCopy } from "./conversations/interaction/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { activateRequiredRoute, ensureDestination, syncFlightRegion } from "./flight/index.ts";
import { GameModel } from "./game/index.ts";
import { direction } from "./shipPhysics.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import { flightWorldContext, worldDelta, worldDistance } from "./world/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function withParts() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  useAtSunflowerPlace(model, "growers");
  readCards(model);
  model.state.rivetGift = true;
  const flight = model.state.flight!;
  const workshop = ensureDestination(CONTENT, "workshop", flight);
  flight.player = { x: workshop.x, y: workshop.y + 130 };
  syncFlightRegion(CONTENT, flight);
  expect(activateRequiredRoute(CONTENT, "workshop", flight).status).toMatch(/created|existing/);
  expect(model.useTarget?.action).not.toBe("deliver");
  useAtSunflowerPlace(model, "workshop");
  readCards(model);
  useAtSunflowerPlace(model, "salvagers");
  return model;
}

function target(model: GameModel) {
  const story = model.map?.quests.find(({ kind }) => kind === "story");
  return story && "target" in story ? story.target : undefined;
}

function flyApproach(model: GameModel, point: Vec, range: number) {
  const flight = model.state.flight!;
  const world = flightWorldContext(flight);
  flight.player = { x: point.x, y: point.y + 320 };
  flight.velocity = { x: 0, y: 0 };
  syncFlightRegion(CONTENT, flight);
  for (let frame = 0; frame < 40 && worldDistance(world, flight.player, point) > range; frame++) {
    model.step(0.1, { ...idle, move: direction(worldDelta(world, flight.player, point)) });
  }
  expect(worldDistance(world, flight.player, point)).toBeLessThanOrEqual(range);
  expect(model.state.dialogue).toBeNull();
}

describe("Sunflower spare-parts approaches", () => {
  it("acknowledges an earlier quest step before giving the current direction", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.seenConversations.push(
      "lesson:move",
      "lesson:aim",
      "lesson:dock",
      "lesson:stardust",
    );
    model.startGalaxy(1);
    useAtSunflowerPlace(model, "growers");
    readCards(model);
    useAtSunflowerPlace(model, "workshop");
    readCards(model);
    besideSunflowerPlace(model, "salvagers");
    model.step(0.05, idle);

    const resumed = relaunch(CONTENT, model.save());
    besideSunflowerPlace(resumed, "growers");
    resumed.step(0.05, idle);
    resumed.dismissNotice();
    expect(resumed.contextLabel).toBe("Next step");
    const before = resumed.save();
    resumed.interact();
    expect(resumed.save()).toBe(before);
    for (let frame = 0; frame < 20; frame++) {
      resumed.step(0.05, idle);
      if (resumed.conversation?.quest) {
        break;
      }
      resumed.dismissNotice();
      resumed.dismissConversation();
    }
    expect(resumed.conversation).toMatchObject({
      quest: { category: "story" },
      speaker: "astra",
      text: expect.stringMatching(
        /^We’ve taken care of that part\. Let’s take .+ Salvagers' Yard/u,
      ),
    });
  });

  it("flies both choices to the same Workshop handoff, including a continued Growers fly-by", () => {
    const offered = withParts();
    const pending = relaunch(CONTENT, offered.save());
    expect(pending.state.dialogue).toEqual(offered.state.dialogue);
    const panel = pending.state.dialogue!;
    const interaction = new InteractionConversation();
    interaction.show(interactionCopy(1, panel), panel);
    expect(interaction.routeTopicExit).toBe(true);
    interaction.topicExitAction()();
    while (interaction.nextAction === "page") {
      interaction.advance();
      if (interaction.topicExitLabel) {
        interaction.topicExitAction()();
      }
    }
    expect(interaction.line).toMatchObject({ speaker: "Patch", text: "Which way will you fly?" });
    expect(interaction.choices).toEqual([
      { id: "continue", label: "Go straight to the workshop" },
      { id: "viaGrowers", label: "Go past the growers" },
    ]);
    expect(interaction.choices.every(({ id }) => interaction.routeChoice(id))).toBe(true);

    pending.choose("viaGrowers");
    const via = relaunch(CONTENT, pending.save());
    expect(target(via)).toBe("growers");
    expect(via.targetMarkers(GAME_AREA, { readOnly: true })).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "growers",
          taskCategory: "story",
          trackedLabel: expect.any(String),
        }),
      ]),
    );
    offered.choose("continue");
    const direct = relaunch(CONTENT, offered.save());
    expect(target(direct)).toBe(SUNFLOWER_CAPITAL_BOSS.id);

    const sites = via.state.progress[1].requiredSites!;
    const workshop = sites.workshop!;
    const growers = sites.growers!;
    const flight = via.state.flight!;
    const world = flightWorldContext(flight);
    expect(
      worldDistance(world, flight.player, growers) + worldDistance(world, growers, workshop),
    ).toBeGreaterThan(worldDistance(world, flight.player, workshop));
    flyApproach(via, growers, CONTENT.tuning.approachRadius);
    expect(via.state.progress[1]).toMatchObject({
      questComplete: false,
      questItem: "parts",
      stage: 3,
    });
    expect(target(via)).toBe(SUNFLOWER_CAPITAL_BOSS.id);
    expect(via.state.progress[1].sunflowerViaGrowers).toBeUndefined();
    for (const model of [direct, via]) {
      beatHammerFixture(model);
      expect(target(model)).toBe("workshop");
      flyApproach(model, workshop, CONTENT.tuning.talkRange);
      expect(model.state.flight!.world.notables["route:workshop"]).toBeNull();
      expect(model.useTarget).toEqual({ action: "deliver", id: "workshop" });
      // Ada has broken contact, so Deliver opens the card (rules.md "Flight and combat").
      model.state.flight!.dangerFor = 0;
      model.interact();
      expect(model.state.dialogue?.context).toBe("deliveryComplete");
      expect(model.state.progress[1]).toMatchObject({
        holodisk: true,
        questComplete: true,
        questItem: null,
        stage: 4,
      });
      model.choose("continue");
      expect(model.state.dialogue?.context).toBe("holodiskHandover");
    }
  });

  it("keeps ordinary Travel and allows the same handoff if the fly-by is bypassed", () => {
    const model = withParts();
    model.choose("viaGrowers");
    const flight = model.state.flight!;
    const station = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      40_000,
      flight.player,
    )[0]!;
    model.state.progress[1].stations.push(station.id);
    model.state.economy.stardust = MAP_JUMP_COST;
    expect(model.canTeleport(station.id)).toBe(true);
    expect(model.teleport(station.id)).toBe(true);
    expect(model.state.economy.stardust).toBe(0);
    expect(target(model)).toBe("growers");

    besideSunflowerPlace(model, "workshop");
    expect(model.useTarget).toEqual({ action: "deliver", id: "workshop" });
    model.interact();
    expect(model.state.progress[1].sunflowerViaGrowers).toBeUndefined();
    expect(model.state.progress[1].questComplete).toBe(true);
    expect(relaunch(CONTENT, model.save()).state.progress[1].questComplete).toBe(true);
  });
});
