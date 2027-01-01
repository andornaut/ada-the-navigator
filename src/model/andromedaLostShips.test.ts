import { describe, expect, it } from "vitest";

import {
  ANDROMEDA_LOST_SHIPS,
  ANDROMEDA_PIP_SEARCH_LINE,
  ANDROMEDA_PLACES,
  ANDROMEDA_SEARCH_LINES,
} from "../data/andromeda.ts";
import { ANDROMEDA_REDACT } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { STORY_SPACING } from "../data/storyPlaces.ts";
import type { Vec } from "../data/types.ts";
import { restoreSave } from "../saving/index.ts";
import { besideLostShip, lightLane, searching } from "../testing/andromedaStory.fixture.ts";
import { relaunch } from "../testing/launch.ts";
import { followingLostShip } from "./andromeda/index.ts";
import { nearestSettlement } from "./andromeda/places/index.ts";
import { andromedaObjective, andromedaObjectiveIndex, useAndromeda } from "./andromeda/runtime.ts";
import { validAndromedaProgress } from "./andromeda/state/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { CHARTING_RADIUS } from "./explored.ts";
import { LATER_START_DISTANCE } from "./flight/destinationPlacement.ts";
import { placedDestination } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { routeGuardEvidence } from "./routeGuardEvidence.ts";
import { flightStationContext, settlementById, worldStationById } from "./stations/index.ts";

const [first, second] = ANDROMEDA_LOST_SHIPS;
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const apart = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

const progressOf = (model: GameModel) => model.state.progress[5];
const stationOf = (model: GameModel) =>
  worldStationById(
    flightStationContext(model.state.flight!),
    ECONOMY,
    5,
    progressOf(model).andromeda!.station!,
  )!;
const placed = (model: GameModel, id: string) => placedDestination(model.state.flight!, id);

describe("Andromeda's lost ships", () => {
  it.each(Array.from({ length: 12 }, (_, index) => 100 + index * 37))(
    "draws clear positions with a full guard on seed %i",
    (seed) => {
      const model = searching(seed);
      const flight = model.state.flight!;
      const progress = progressOf(model);
      const station = stationOf(model);
      const ships = ANDROMEDA_LOST_SHIPS.map((id) => progress.requiredSites![id]!);
      const others = [
        station,
        nearestSettlement({}, ECONOMY, station),
        progress.requiredSites![ANDROMEDA_PLACES.beacon]!,
      ];
      expect(apart(ships[0]!, ships[1]!)).toBeGreaterThanOrEqual(STORY_SPACING.least);
      for (const ship of ships) {
        expect(Math.hypot(ship.x, ship.y)).toBeLessThanOrEqual(CHARTING_RADIUS);
        expect(Math.hypot(ship.x, ship.y)).toBeGreaterThanOrEqual(LATER_START_DISTANCE);
        for (const other of others) {
          expect(apart(ship, other)).toBeGreaterThanOrEqual(STORY_SPACING.least);
        }
      }
      const evidence = routeGuardEvidence(flight, first);
      expect(evidence.status).toBe("admitted");
      expect(evidence.status === "admitted" && evidence.guard.enemy?.archetype).toBe("frigate");
    },
  );

  it("sends Ada to one ship at a time, then to the settlement", () => {
    let model = searching();
    const progress = progressOf(model);
    const { objectives } = CONTENT.chapters[5]!;
    const context = () => ({
      content: CONTENT,
      flight: model.state.flight!,
      progress: progressOf(model),
    });
    const { settlement } = progress.andromeda!;
    const sites = structuredClone(progress.requiredSites);
    expect(placed(model, second)).toBeUndefined();
    expect(andromedaObjective(context())).toBe(first);
    expect(objectives[andromedaObjectiveIndex(progress)]).toBe("Help the two lost ships get home");
    expect(useAndromeda(context(), settlement!)).toBeUndefined();
    model.step(0.001, idle);
    expect(model.conversation).toMatchObject({
      place: { place: { id: "firstLostShip", symbol: "ship" } },
      text: ANDROMEDA_SEARCH_LINES.ownsUp[0].text,
    });

    // The guard keeps Talk closed.
    const ship = placed(model, first)!;
    Object.assign(model.state.flight!.player, { x: ship.x, y: ship.y + 100 });
    model.step(0.001, idle);
    expect(model.useTarget).toBeUndefined();

    besideLostShip(model, first);
    expect(model.useTarget).toEqual({ action: "talk", id: first });
    model.interact();
    expect(model.state.dialogue).toMatchObject({
      context: `andromeda:${first}`,
      title: "Lost pilot",
    });
    model.choose("continue");
    // It waits in place until the first lamp lights, with nothing more to say.
    expect(placed(model, first)).toMatchObject(sites![first]!);
    expect(progress.andromeda).toMatchObject({ lampsLit: { [first]: 0 }, lostShipsHelped: 0 });
    lightLane(model);
    expect(placed(model, first)).toBeUndefined();
    expect(progress.known).not.toContain(first);
    expect(followingLostShip(model.state.flight!)).toBeDefined();
    expect(andromedaObjective(context())).toBe(ANDROMEDA_REDACT.id);
    const pip = placed(model, ANDROMEDA_PLACES.pip)!;
    expect(apart(pip, stationOf(model))).toBeLessThan(500);

    // A new flight keeps the helped ship away and the positions.
    model = relaunch(CONTENT, model.save());
    model.startGalaxy(5);
    expect(placed(model, first)).toBeUndefined();
    expect(placed(model, second)).toMatchObject(sites![second]!);
    expect(progressOf(model).requiredSites).toMatchObject(sites!);
    expect(progressOf(model).redact?.phase).toBe("active");
    expect(routeGuardEvidence(model.state.flight!, second).status).toBe("unknown");

    besideLostShip(model, second);
    model.interact();
    model.choose("continue");
    lightLane(model);
    // Pip leaves the station only out of Ada's sight.
    model = relaunch(CONTENT, model.save());
    model.startGalaxy(5);
    expect(progressOf(model).andromeda).toMatchObject({ lostShipsHelped: 2 });
    expect(andromedaObjective(context())).toBe(settlement);
    expect(objectives[andromedaObjectiveIndex(progressOf(model))]).toBe(
      "Meet Pip to collect beacon parts",
    );
    const moved = placed(model, ANDROMEDA_PLACES.pip)!;
    expect(apart(moved, settlementById({}, ECONOMY, settlement!)!)).toBeLessThan(500);
    expect(useAndromeda(context(), settlement!)?.dialogue?.context).toBe("andromeda:parts");
    expect(restoreSave(model.save())).not.toBeNull();
  });

  it("keeps the ship in need after Ada's shield fails beside it", () => {
    const model = searching();
    const sites = structuredClone(progressOf(model).requiredSites);
    besideLostShip(model, first);
    model.interact();
    model.choose("continue");
    lightLane(model);
    // @ts-expect-error Private: the shield-failure jump.
    model.jumpHome();
    model.startGalaxy(5);
    expect(progressOf(model).andromeda).toMatchObject({ lostShipsHelped: 1 });
    expect(progressOf(model).requiredSites).toMatchObject(sites!);
    expect(placed(model, first)).toBeUndefined();
    expect(placed(model, second)).toMatchObject(sites![second]!);
    besideLostShip(model, second);
    expect(model.useTarget).toEqual({ action: "talk", id: second });
  });

  it("never calls a lost ship a place saved to the map", () => {
    const model = searching();
    // An unfinished lesson holds back every other line.
    model.state.seenConversations.push("lesson:move", "lesson:aim", "lesson:dock");
    delete model.state.flight!.awaitsSteering;
    const heard = new Set<string | undefined>();
    const listen = () => {
      for (let step = 0; step < 40; step++) {
        heard.add(model.conversation?.text);
        model.dismissConversation();
        const flight = model.state.flight!;
        flight.objects = flight.objects.filter(({ kind }) => kind === "destination");
        flight.dangerFor = 0;
        const marker = model.targetMarkers(GAME_AREA).find(({ id }) => id === first);
        if (marker) {
          model.flightMarkerShown(marker);
        }
        model.step(0.5, idle);
      }
    };
    listen();
    besideLostShip(model, first);
    listen();
    // A return visit: the marker shows on the way in, then Ada stops in Talk range.
    const { player } = model.state.flight!;
    const beside = { ...player };
    player.y += 200;
    listen();
    Object.assign(player, beside);
    listen();
    expect(progressOf(model).known).toContain(first);
    expect(heard).toContain(ANDROMEDA_SEARCH_LINES.ownsUp[0].text);
    expect([...heard].filter((text) => text && /\bmap/i.test(text))).toEqual([
      ANDROMEDA_SEARCH_LINES.ownsUp[0].text,
    ]);
  });

  it("answers for the lost ships while Pip waits at the settlers' station", () => {
    const model = searching();
    const pip = placed(model, ANDROMEDA_PLACES.pip)!;
    Object.assign(model.state.flight!.player, { x: pip.x, y: pip.y });
    model.step(0.001, idle);
    model.dismissConversation();
    model.step(0.001, { ...idle, use: true });
    expect(model.conversation).toMatchObject(ANDROMEDA_PIP_SEARCH_LINE);
  });

  it("goes on with the parts in a save where Pip owned up without drawn positions", () => {
    const model = searching();
    const flight = model.state.flight!;
    const progress = progressOf(model);
    delete progress.andromeda!.lostShipsHelped;
    for (const id of ANDROMEDA_LOST_SHIPS) {
      delete progress.requiredSites![id];
    }
    const context = { content: CONTENT, flight, progress };
    expect(validAndromedaProgress({}, progress.andromeda)).toBe(true);
    expect(andromedaObjective(context)).toBe(progress.andromeda!.settlement);
    expect(andromedaObjectiveIndex(progress)).toBe(6);
    expect(validAndromedaProgress({}, { ...progress.andromeda, lostShipsHelped: 3 })).toBe(false);
  });
});
