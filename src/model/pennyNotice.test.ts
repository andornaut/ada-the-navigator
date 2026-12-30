import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { radarRanges } from "../data/ranges.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import {
  ConversationDirector,
  type ConversationFacts,
  pennyPoints,
} from "./conversations/flight/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { createFlight } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";

const facts: ConversationFacts = {
  aimed: false,
  capitalInSight: false,
  collectedStardust: false,
  docked: false,
  dronesNear: false,
  encounters: [],
  frigatesInSight: [],
  guardCues: [],
  heavyDisabled: false,
  holodisks: 0,
  inCurrent: false,
  inDanger: false,
  jobMoments: [],
  moved: false,
  newStation: false,
  newlyMapped: [],
  pennyPoints: [],
  position: { x: 0, y: 0 },
  shieldFraction: 1,
  stardustInSight: false,
  stationsDiscovered: [],
  stationsNear: [],
  world: {},
};

/** A flight with an undiscovered station 1450 east of Ada, and Penny's director. */
function fixture() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  const flight = createFlight(CONTENT, 1, 7, { known: [] });
  const site = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40000, {
    x: 0,
    y: 0,
  })[0]!;
  flight.objects = [{ ...site, hp: 1, kind: "station", radius: ECONOMY.station.radius }];
  flight.player = { x: site.x - 1450, y: site.y };
  Object.assign(model.state, { flight, mode: "space", prologueSeen: true, started: true });
  const talk = new ConversationDirector(
    CONVERSATIONS.filter(({ trigger }) => trigger.kind === "penny"),
    [],
    () => 0.99,
  );
  talk.beginFlight(1);
  Object.assign(model, { talk });
  return { flight, model, site, talk };
}

describe("Penny's actual presentation acknowledgement", () => {
  it("does not admit scheduled or getter-read notices, then binds the rendered exact ID", () => {
    const { flight, model, site, talk } = fixture();
    talk.step(0.05, null, { ...facts, pennyPoints: [site.id] });
    expect(model.pennyMarkers(GAME_AREA)).toEqual([]);
    const key = model.conversation!.key;
    expect(key).toMatch(new RegExp(`^penny:1:${site.id}:`, "u"));
    expect(model.pennyMarkers(GAME_AREA)).toEqual([]);
    model.pennyNoticeDisplayed("penny:1:another:0");
    expect(model.pennyMarkers(GAME_AREA)).toEqual([]);
    model.pennyNoticeDisplayed(key);
    expect(model.pennyMarkers(GAME_AREA)).toMatchObject([
      { category: "station", id: site.id, identified: false },
    ]);
    talk.advance();
    talk.advance();
    expect(model.conversation).toBeNull();
    // A nearer discovery cache neither replaces the marker nor takes one.
    flight.objects.push({
      amount: ECONOMY.discoveryStardust.start[0],
      hp: 1,
      id: "closer",
      kind: "pickup",
      radius: 5,
      role: "discovery",
      x: flight.player.x + 500,
      y: flight.player.y,
    });
    expect(model.pennyMarkers(GAME_AREA).map(({ id }) => id)).toEqual([site.id]);
    expect(model.state.progress[1].stations).not.toContain(site.id);
    expect(model.state.achievements.finds).toBe(0);
  });

  it.each(["known", "out of range", "removed"] as const)(
    "checks the live target for Penny's next line when it is %s",
    (state) => {
      const { flight, model, site, talk } = fixture();
      flight.player = { x: site.x - 400, y: site.y };
      model.step(0.01, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
      expect(model.conversation?.key).toBe(`penny:1:${site.id}:0`);
      if (state === "known") {
        model.state.progress[1].stations.push(site.id);
      } else if (state === "out of range") {
        flight.player.x = site.x - radarRanges(flight.levels.radar).places - 1;
      } else {
        flight.objects.find(({ id }) => id === site.id)!.hp = 0;
      }
      // The state changed after the last step, while the first line was visible.
      expect(model.conversation?.key).toBe(`penny:1:${site.id}:0`);
      talk.advance();
      expect(model.conversation?.key ?? null).toBe(
        state === "known" ? `penny:1:${site.id}:1` : null,
      );
      expect(talk.heardPennyPoint(site.id)).toBe(true);
    },
  );

  it("rejects acknowledgement when another notice covers the conversation", () => {
    const { model, site, talk } = fixture();
    talk.step(0.05, null, { ...facts, pennyPoints: [site.id] });
    const key = model.conversation!.key;
    model.state.notice = "covered";
    model.pennyNoticeDisplayed(key);
    expect(model.pennyMarkers(GAME_AREA)).toEqual([]);
  });

  it("senses points within the ordinary range across a seam", () => {
    const { flight, site } = fixture();
    flight.player = { x: 4900, y: 0 };
    flight.objects[0]!.x = -3600;
    flight.objects[0]!.y = 0;
    expect(
      pennyPoints(
        {
          flight,
          holodiskWaypoint: false,
          progress: { known: [], stations: [] },
          range: radarRanges(1).places,
          worldSide: 10000,
        },
        [],
      ),
    ).toEqual([site.id]);
    expect(
      pennyPoints(
        {
          flight,
          holodiskWaypoint: false,
          progress: { known: [], stations: [] },
          range: radarRanges(1).places,
        },
        [],
      ),
    ).toEqual([]);
  });
});

it("never senses or marks a discovery cache, seen or not", () => {
  const { flight, model } = fixture();
  const cache = {
    amount: ECONOMY.discoveryStardust.start[0],
    hp: 1,
    id: "cache:displayed",
    kind: "pickup" as const,
    radius: 5,
    role: "discovery",
    x: flight.player.x + 400,
    y: flight.player.y,
  };
  flight.objects = [cache];
  expect(
    pennyPoints(
      {
        flight,
        holodiskWaypoint: false,
        progress: { known: [], stations: [] },
        range: radarRanges(1).places,
      },
      [],
    ),
  ).toEqual([]);
  expect(model.pennyMarkers(GAME_AREA)).toEqual([]);
  model.markerTargetDisplayed(cache.id);
  flight.player = { x: cache.x - 1500, y: cache.y };
  expect(model.pennyMarkers(GAME_AREA)).toEqual([]);
  expect(model.map!.places.some(({ id }) => id === cache.id)).toBe(false);
});

it("replaces an undiscovered station arrow with the exact displayed question mark, then its real identity", () => {
  const { model, site, talk } = fixture();
  talk.step(0.05, null, { ...facts, pennyPoints: [site.id] });
  expect(model.indicatorTargets).toContainEqual({ ...site, kind: "station" });
  model.pennyNoticeDisplayed(model.conversation!.key);
  expect(model.pennyMarkers(GAME_AREA)).toMatchObject([
    { category: "station", id: site.id, identified: false, symbol: "station" },
  ]);
  expect(model.state.progress[1].stations).not.toContain(site.id);
  model.state.progress[1].stations.push(site.id);
  expect(model.pennyMarkers(GAME_AREA)).toMatchObject([
    { category: "station", id: site.id, identified: true, symbol: "station" },
  ]);
});

it.each(["growers", "workshop", "salvagers"])(
  "classifies the actual %s outpost as station despite its old symbol",
  (id) => {
    const { flight, model, talk } = fixture();
    const at = { x: flight.player.x + 1450, y: flight.player.y };
    flight.objects = [{ hp: 1, id, kind: "destination", radius: 5, ...at }];
    talk.step(0.05, null, { ...facts, pennyPoints: [id] });
    model.pennyNoticeDisplayed(model.conversation!.key);
    expect(model.pennyMarkers(GAME_AREA)).toMatchObject([
      { category: "station", id, identified: false },
    ]);
  },
);
