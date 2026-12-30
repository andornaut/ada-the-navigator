import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS, rivetCallLines, type RivetGift } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyPerception, radarRanges } from "../data/ranges.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { closeConversation } from "../testing/closeConversation.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { readCards, useAtSunflowerPlace } from "../testing/sunflowerStory.fixture.ts";
import { interactionCopy } from "./conversations/interaction/index.ts";
import { CHARTING_RADIUS } from "./explored.ts";
import { activateRequiredRoute, ensureDestination } from "./flight/index.ts";
import { openResetGalaxy } from "./game/galaxyReset.ts";
import { GameModel } from "./game/gameModel.ts";
import { gainSnapshot, itemGains } from "./itemGains.ts";
import { stationShopRows, stationStock } from "./shop.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { GameSave } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const { grant, pack } = ECONOMY.ammo;

function sunflower(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  model.state.dialogue = null;
  return model;
}
function talk(model: GameModel, ...places: string[]): void {
  for (const place of places) {
    readCards(model);
    useAtSunflowerPlace(model, place);
  }
}
/** Ada's Multi-Laser ammunition, or null while she owns none. */
const ammo = ({ state: { flight } }: GameModel) =>
  flight!.ownedWeapons!.includes("multiLaser") ? flight!.ammo.multiLaser : null;
const lines = ({ state: { dialogue, progress } }: GameModel) =>
  interactionCopy({ galaxy: 1, progress: progress[1] }, dialogue!).lines;
const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const OUTPOSTS = ["growers", "workshop", "salvagers"];
const { places: RANGE } = radarRanges(1);

/** Ada `distance` from an outpost, on the side `angle` faces. */
function place(model: GameModel, id: string, distance: number, angle = 0): void {
  const flight = model.state.flight!;
  const site = model.state.progress[1].requiredSites![id]!;
  flight.player = {
    x: site.x + Math.cos(angle) * distance,
    y: site.y + Math.sin(angle) * distance,
  };
  flight.velocity = { x: 0, y: 0 };
}
/** The lines of Rivet's call that show over the next steps. */
function call(model: GameModel, frames = 40): string[] {
  const heard: string[] = [];
  for (let frame = 0; frame < frames; frame++) {
    model.step(0.5, IDLE);
    const shown = model.conversation;
    if (shown && CALL.has(shown.text) && heard.at(-1) !== shown.text) {
      heard.push(shown.text);
    }
  }
  return heard;
}
const texts = (gift: RivetGift, nearGrowers: boolean) =>
  rivetCallLines(gift, nearGrowers).map(({ text }) => text);
const CALL = new Set([...texts("ammo", true), ...texts("multiLaser", false)]);
/** A save from before the gift, changed by `edit`. */
function earlierSave(model: GameModel, edit: (save: GameSave) => void = () => {}): GameModel {
  const save = model.saveDocument();
  delete save.rivetGift;
  save.dialogue = null;
  save.flight!.ownedWeapons = [];
  save.flight!.weapon = "laser";
  save.flight!.ammo.multiLaser = 0;
  edit(save);
  return relaunch(CONTENT, JSON.stringify(save));
}

it.each(
  OUTPOSTS.flatMap((id) => [0, 1, 2, 3].map((side) => ({ angle: (side * Math.PI) / 2, id }))),
)("arms Ada before the guard at $id can see her, from angle $angle", ({ angle, id }) => {
  const model = sunflower();
  place(model, id, RANGE + 100, angle);
  model.step(0.01, IDLE);
  expect(ammo(model)).toBeNull();

  place(model, id, RANGE - 10, angle);
  const before = gainSnapshot([], model.ship);
  model.step(0.01, IDLE);
  const flight = model.state.flight!;
  expect(ammo(model)).toBe(grant.multiLaser);
  expect(flight.weapon).toBe("multiLaser");
  expect(flight.levels!.weapons.multiLaser).toBe(1);
  expect(itemGains(false, before, gainSnapshot([], model.ship))).toContainEqual({
    kind: "weapon",
    weapon: "multiLaser",
  });
  ensureDestination(CONTENT, id, flight);
  activateRequiredRoute(CONTENT, id, flight);
  // A guard beyond the simulation radius waits among the notables.
  const guards = [...flight.objects, ...Object.values(flight.world.notables)].filter(
    (object) =>
      object !== null && (object.routeId === id || object.enemy?.escortOf === `route:${id}`),
  );
  expect(guards.length).toBeGreaterThan(1);
  for (const guard of guards) {
    expect(worldDistance(flightWorldContext(flight), flight.player, guard!)).toBeGreaterThan(
      enemyPerception(1) + 500,
    );
  }
});

it.each([
  { id: "growers", near: true },
  { id: "salvagers", near: false },
])("has Rivet call with the lines for an approach to $id", ({ id, near }) => {
  const model = sunflower();
  model.state.seenConversations.push(...CONVERSATIONS.map((conversation) => conversation.id));
  place(model, id, RANGE - 10);
  expect(call(model)).toEqual(texts("multiLaser", near));
  expect(call(model)).toEqual([]);
});

it("keeps the gift when the call is skipped, and never repeats either", () => {
  const model = sunflower();
  place(model, "growers", RANGE - 10);
  model.step(0.01, IDLE);
  // The call has not shown, so the save still holds it.
  const resumed = relaunch(CONTENT, model.save());
  resumed.step(0.01, IDLE);
  expect(resumed.conversation?.text).toBe(texts("multiLaser", true)[0]);
  closeConversation(resumed);
  expect(ammo(resumed)).toBe(grant.multiLaser);
  expect(call(resumed)).toEqual([]);

  const reset = openResetGalaxy(CONTENT, supportEntropy, SAVE_RESTORE, resumed.saveDocument());
  reset.state.dialogue = null;
  place(reset, "growers", RANGE - 10);
  expect(call(reset)).toEqual([]);
  expect(ammo(reset)).toBe(grant.multiLaser);
});

it("gives one shop pack when Ada already owns a Multi-Laser", () => {
  const model = sunflower();
  const flight = model.state.flight!;
  flight.ownedWeapons = ["multiLaser"];
  flight.ammo.multiLaser = 5;
  place(model, "growers", RANGE - 10);
  model.step(0.01, IDLE);
  expect(ammo(model)).toBe(5 + pack.multiLaser);
  expect(flight.weapon).toBe("laser");
  expect(model.drainPickupFeedback()).toEqual([
    { added: pack.multiLaser, kind: "ammo", weapon: "multiLaser" },
  ]);
  expect(model.conversation?.text).toBe(texts("ammo", true)[0]);
});

it.each([
  { places: ["growers"] },
  { places: ["growers", "workshop"] },
  { places: ["growers", "workshop", "salvagers", "workshop"] },
])("gives an earlier save past $places the gift at once, anywhere in Sunflower", ({ places }) => {
  const played = sunflower();
  talk(played, ...places);
  const model = earlierSave(played);
  const sites = Object.values(model.state.progress[1].requiredSites!);
  const flight = model.state.flight!;
  flight.player = [0, 1, 2, 3, 4, 5]
    .map((turn) => ({ x: Math.cos(turn) * 12_000, y: Math.sin(turn) * 12_000 }))
    .find((point) =>
      sites.every((site) => worldDistance(flightWorldContext(flight), site, point) > RANGE),
    )!;
  model.step(0.01, IDLE);
  expect(ammo(model)).toBe(grant.multiLaser);
  expect(model.state.rivetGift).toBeDefined();
});

it("gives a save that had the gift at the workshop no other, and opens its waiting panel", () => {
  const model = sunflower();
  talk(model, "growers", "workshop");
  const save = model.saveDocument();
  const delivery = { ...save.dialogue!, gift: "multiLaser" };
  const had = relaunch(
    CONTENT,
    JSON.stringify({
      ...save,
      dialogue: { ...delivery, context: "workshopGift", next: delivery },
      rivetGift: true,
    }),
  );
  expect(had.state.dialogue).toEqual(save.dialogue);
  readCards(had);
  const owned = ammo(had);
  expect(call(had)).toEqual([]);
  expect(ammo(had)).toBe(owned);
});

it("ends the food delivery on the tool kit", () => {
  const model = sunflower();
  talk(model, "growers", "workshop");
  expect(lines(model).findLast(({ speaker }) => speaker === "Rivet")?.text).toContain("tool kit");
});

it("keeps every basket item for sale in Sunflower, the Multi-Laser as its next level", () => {
  const model = sunflower();
  const { economy, flight } = model.state;
  const stations = worldStationsNear(flightStationContext(flight!), ECONOMY, 1, CHARTING_RADIUS, {
    x: 0,
    y: 0,
  }).filter(({ id }) => id.startsWith("station:"));
  const sold = () => [
    ...new Set(
      stations
        .flatMap(({ id }) =>
          stationShopRows(ECONOMY, economy, stationStock(ECONOMY, 1, id), "gear"),
        )
        .filter(({ price }) => price !== null)
        .map(({ item }) =>
          "weapon" in item
            ? `${item.kind}:${item.weapon}`
            : "track" in item
              ? item.track
              : item.kind,
        ),
    ),
  ];
  const others = ["engine", "paint", "radar", "shield", "tractor", "weaponUpgrade:laser"];
  expect(sold().sort()).toEqual([...others, "weapon:multiLaser"].sort());
  talk(model, "growers", "workshop");
  expect(sold().sort()).toEqual([...others, "weaponUpgrade:multiLaser"].sort());
});

it("rejects a save whose gift is malformed", () => {
  const save = sunflower().saveDocument();
  expect(restoreSave({ ...save, rivetGift: "ammo" })).not.toBeNull();
  expect(restoreSave({ ...save, rivetGift: false })).toBeNull();
});
