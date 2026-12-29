import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { RIVET_GIFT_LINES } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import {
  completeSunflowerChapter,
  readCards,
  useAtSunflowerPlace,
} from "../testing/sunflowerStory.fixture.ts";
import { interactionCopy } from "./conversations/interaction/index.ts";
import { CHARTING_RADIUS } from "./explored.ts";
import { openResetGalaxy } from "./game/galaxyReset.ts";
import { GameModel } from "./game/gameModel.ts";
import { gainSnapshot, itemGains } from "./itemGains.ts";
import { stationShopRows, stationStock } from "./shop.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { GameSave } from "./types.ts";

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

it("gives and equips a Multi-Laser at the first delivery, once through reloads and a reset", () => {
  const model = sunflower();
  talk(model, "growers");
  const before = gainSnapshot([], model.ship);
  talk(model, "workshop");
  expect(ammo(model)).toBe(grant.multiLaser);
  expect(model.state.flight).toMatchObject({ levels: { weapons: { multiLaser: 1 } } });
  expect(model.state.flight!.weapon).toBe("multiLaser");
  expect(itemGains(false, before, gainSnapshot([], model.ship))).toContainEqual({
    kind: "weapon",
    weapon: "multiLaser",
  });
  expect(lines(model).slice(-2)).toEqual(RIVET_GIFT_LINES.multiLaser.delivery);

  const resumed = relaunch(CONTENT, model.save());
  expect(lines(resumed).slice(-2)).toEqual(RIVET_GIFT_LINES.multiLaser.delivery);
  resumed.closeInteraction();
  expect(resumed.reopenInteraction()).toBe(true);
  talk(resumed, "workshop");
  expect(resumed.state.dialogue).toMatchObject({ context: "workshop" });
  expect(resumed.state.dialogue!.gift).toBeUndefined();
  expect(ammo(resumed)).toBe(grant.multiLaser);

  const reset = openResetGalaxy(CONTENT, supportEntropy, SAVE_RESTORE, resumed.saveDocument());
  talk(reset, "growers", "workshop");
  expect(reset.state.dialogue).toMatchObject({ context: "workshop" });
  expect(reset.state.dialogue!.gift).toBeUndefined();
  expect(ammo(reset)).toBe(grant.multiLaser);
});

it("gives one shop pack when Ada already owns a Multi-Laser", () => {
  const model = sunflower();
  const flight = model.state.flight!;
  flight.ownedWeapons = ["multiLaser"];
  flight.ammo.multiLaser = 5;
  talk(model, "growers", "workshop");
  expect(ammo(model)).toBe(5 + pack.multiLaser);
  expect(flight.weapon).toBe("laser");
  expect(model.drainPickupFeedback()).toEqual([
    { added: pack.multiLaser, kind: "ammo", weapon: "multiLaser" },
  ]);
  expect(lines(model).slice(-2)).toEqual(RIVET_GIFT_LINES.ammo.delivery);
});

it.each([
  { next: "workshop", places: ["growers", "workshop"] },
  { next: "deliveryComplete", places: ["growers", "workshop", "salvagers"] },
])("opens the next talk of an earlier save with the gift, before $next", ({ next, places }) => {
  const played = sunflower();
  talk(played, ...places);
  readCards(played);
  const model = earlierSave(played);
  talk(model, "workshop");
  expect(lines(model)).toEqual(RIVET_GIFT_LINES.multiLaser.later);
  expect(ammo(model)).toBe(grant.multiLaser);

  const resumed = relaunch(CONTENT, model.save());
  expect(resumed.dialogueContinues(resumed.state.dialogue!)).toBe(true);
  resumed.choose("continue");
  expect(resumed.state.dialogue?.context).toBe(next);
  expect(ammo(resumed)).toBe(grant.multiLaser);
});

it("offers Talk for the gift alone once Sunflower's chapter is complete", () => {
  const played = sunflower();
  completeSunflowerChapter(played);
  const model = earlierSave(played, (save) => {
    save.flight!.ownedWeapons = ["multiLaser"];
  });
  talk(model, "workshop");
  expect(lines(model)).toEqual(RIVET_GIFT_LINES.ammo.later);
  expect(ammo(model)).toBe(pack.multiLaser);
  readCards(model);
  expect(model.state.dialogue).toBeNull();
  talk(model, "workshop");
  expect(model.state.dialogue).toBeNull();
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

it("rejects a save whose gift or next panel is malformed", () => {
  const model = sunflower();
  talk(model, "growers", "workshop");
  const save = model.saveDocument();
  const dialogue = save.dialogue!;
  expect(restoreSave(save)).not.toBeNull();
  expect(restoreSave({ ...save, rivetGift: false })).toBeNull();
  expect(restoreSave({ ...save, dialogue: { ...dialogue, gift: "laser" } })).toBeNull();
  expect(restoreSave({ ...save, dialogue: { ...dialogue, next: {} } })).toBeNull();
});
