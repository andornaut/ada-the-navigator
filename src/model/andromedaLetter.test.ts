import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { friendReward } from "../data/friendStories/index.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import {
  besidePlace,
  letterDue,
  letterTaken,
  lightGlimLane,
} from "../testing/andromedaStory.fixture.ts";
import { relaunch } from "../testing/launch.ts";
import { glimLane, middleLamp } from "./andromeda/index.ts";
import type { GameModel } from "./game/gameModel.ts";
import { glimHome, glimShip } from "./index.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const IDLE = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };

const story = (model: GameModel) => model.state.progress[5].friendStory!;
const lamps = (model: GameModel) => glimLane(model.state.flight!)!.lamps;
const pack = (model: GameModel) =>
  model.state.flight!.objects.filter(({ enemy }) => enemy?.packId === "friend:5:0");
const places = (model: GameModel) => lamps(model).map(({ x, y }) => ({ x, y }));

/** Flies on in calm space, and returns what Ada hears. */
function wait(model: GameModel, seconds: number, until: () => boolean = () => false): string[] {
  const heard = new Set<string>();
  for (let time = 0; time < seconds && !until(); time += 0.05) {
    const flight = model.state.flight!;
    flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
    flight.dangerFor = 0;
    model.step(0.05, IDLE);
    heard.add(model.conversation?.text ?? "");
  }
  return [...heard];
}

describe("the late letter", () => {
  it("lays a lane of dark lamps from Pip to the Last Lamp, and marks the next one", () => {
    const model = letterDue();
    expect(glimLane(model.state.flight!)).toBeUndefined();
    model.interact();
    expect(model.state.dialogue?.context).toBe("friend:5:offer");
    model.converse("accept");
    model.closeInteraction();
    model.step(0.001, IDLE);

    const lane = glimLane(model.state.flight!)!;
    const world = flightWorldContext(model.state.flight!);
    expect(lane.lamps.length).toBeGreaterThanOrEqual(3);
    expect(lane.lamps.every(({ lit }) => !lit)).toBe(true);
    expect(worldDistance(world, lane.from, lane.lamps[0]!)).toBeCloseTo(250);
    expect(worldDistance(world, lane.lamps.at(-1)!, lane.place)).toBeLessThan(700);
    expect(model.aboard).toEqual({ kind: "carrying", name: "Letter" });
    const { x, y } = lane.lamps[0]!;
    expect(model.map!.places.find(({ id }) => id === "friend:5:craft")).toMatchObject({
      label: "Lamp",
      x,
      y,
    });
  });

  it("lights each lamp in danger too, past the drones at the middle one", () => {
    const model = letterTaken();
    const middle = middleLamp(lamps(model).length);
    expect(pack(model).length).toBeGreaterThan(0);
    lightGlimLane(model, middle);
    expect(story(model).lane?.lit).toBe(middle);
    const flight = model.state.flight!;
    const { x, y } = lamps(model)[middle]!;
    flight.player = { x: x + 40, y };
    flight.dangerFor = 5;
    expect(model.contextAction).toBe("light");
    model.interact();
    expect(lamps(model)[middle]!.lit).toBe(true);
  });

  it("keeps the lit lamps and their places over Continue, a new flight and a save", () => {
    const model = letterTaken();
    lightGlimLane(model, 2);
    const before = places(model);
    expect(SAVE_RESTORE.restoreSave(JSON.parse(model.save()))).toEqual(model.state);

    const loaded = relaunch(CONTENT, model.save());
    loaded.step(0.001, IDLE);
    expect(places(loaded)).toEqual(before);
    expect(lamps(loaded).filter(({ lit }) => lit)).toHaveLength(2);

    loaded.returnHome();
    loaded.startGalaxy(5);
    loaded.state.dialogue = null;
    loaded.step(0.001, IDLE);
    expect(places(loaded)).toEqual(before);
    expect(lamps(loaded).filter(({ lit }) => lit)).toHaveLength(2);
    expect(pack(loaded).length).toBeGreaterThan(0);
  });

  it("refuses to light a lamp while another task has a tow", () => {
    const model = letterTaken();
    const flight = model.state.flight!;
    besidePlace(model, lamps(model)[0]!);
    flight.tow = { ...flight.player };
    model.interact();
    expect(story(model).lane?.lit).toBe(0);
    delete flight.tow;
    model.interact();
    expect(story(model).lane?.lit).toBe(1);
  });

  it("ends with Glim's flight home, the call and one reward, and leaves the lane lit", () => {
    const model = letterTaken();
    lightGlimLane(model);
    expect(story(model).step).toBe(1);
    besidePlace(model, story(model).place);
    expect(model.contextAction).toBe("talk");
    model.interact();
    model.converse("continue");
    model.closeInteraction();
    expect(model.aboard).toBeNull();
    const flight = model.state.flight!;
    const moored = glimShip(flight, story(model))!;
    wait(model, 1);
    const flying = glimShip(flight, story(model))!;
    const world = flightWorldContext(flight);
    const last = lamps(model).at(-1)!;
    expect(flying.thrust).toBe(true);
    expect(worldDistance(world, flying, last)).toBeLessThan(worldDistance(world, moored, last));

    const { stardust } = model.state.economy;
    wait(model, 40, () => model.state.dialogue !== null);
    expect(model.state.dialogue?.context).toBe("friend:5:call:3");
    expect(glimShip(flight, story(model))).toBeUndefined();
    model.converse("continue");
    expect(story(model).step).toBe(4);
    expect(model.state.economy.stardust - stardust).toBe(friendReward(5));
    expect(glimHome(flight, model.state.progress[5])).toBe(
      model.state.progress[5].andromeda!.station,
    );

    const loaded = relaunch(CONTENT, model.save());
    loaded.step(0.001, IDLE);
    expect(lamps(loaded).every(({ lit }) => lit)).toBe(true);
  });

  it("has Astra point out the first and the last lamp in their own words", () => {
    // A launch drops the lines of the chapter still waiting.
    const model = relaunch(CONTENT, letterTaken().save());
    const hears = (words: string, seconds: number) => {
      const said = () => model.conversation?.text.includes(words) ?? false;
      wait(model, seconds, said);
      return said();
    };
    expect(hears("There's a lamp!", 30)).toBe(true);
    lightGlimLane(model, lamps(model).length - 1);
    const { x, y } = lamps(model).at(-1)!;
    besidePlace(model, { x, y });
    expect(hears("someone's kept a light on.", 25)).toBe(true);
  });

  it("rejects a saved lane without its start or its count", () => {
    const model = letterTaken();
    const save = JSON.parse(model.save()) as { progress: Record<string, unknown> };
    const { lane } = story(model);
    for (const bad of [{ ...lane, lit: -1 }, { lit: 0 }, null]) {
      const progress = { ...model.state.progress[5], friendStory: { ...story(model), lane: bad } };
      expect(
        SAVE_RESTORE.restoreSave({ ...save, progress: { ...save.progress, 5: progress } }),
      ).toBeNull();
    }
  });
});
