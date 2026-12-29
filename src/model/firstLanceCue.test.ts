import { expect, it } from "vitest";

import { FALLBACK_SPACE_PALETTE } from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { drawEarlyEncounters } from "../game/sceneEarlyEncounters.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { heavyRoster } from "../testing/heavyRoster.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { createEnemy } from "./ai/index.ts";
import { FIRST_LANCE_CUE } from "./earlyEncounterRuntime.ts";
import { activeEnemyBeams } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";

const idle = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };
const STEP = 1 / 60;
const lancers = heavyRoster().filter(
  ({ archetype, definition, galaxy }) =>
    archetype === "capital" &&
    galaxy === 4 &&
    definition.hardpoints.some(
      (part) => part.kind === "weapon" && part.fire.weapon === "chargedLance",
    ),
);

/** Puts one lance ship beside Ada, alone, with every gun ready. */
function meet(model: GameModel, { definition, id }: (typeof lancers)[number]): void {
  const flight = model.state.flight!;
  endArrivalGrace(flight);
  const at = { x: flight.player.x + 220, y: flight.player.y };
  const enemy = createEnemy(definition, { archetype: "capital", id, packId: null, phase: 0 }, at);
  enemy.engaged = true;
  const radius = definition.sizeRatio * CONTENT.tuning.flight.shipRadius;
  flight.objects = [{ ...at, enemy, hp: enemy.hp, id, kind: "enemy", radius }];
}
const lances = (model: GameModel) =>
  activeEnemyBeams(model.state.flight!).filter(({ fired, kind }) => kind === "lance" && !fired);
const cued = (model: GameModel) => model.conversation?.text === FIRST_LANCE_CUE.line.text;
function outlined(model: GameModel): boolean {
  let lines = 0;
  const overlay = { lineBetween: () => lines++, lineStyle: () => {} };
  const project = (point: { x: number; y: number }) => point;
  drawEarlyEncounters({ overlay, palette: FALLBACK_SPACE_PALETTE, project }, model.state.flight!);
  return lines > 0;
}
/** Steps, Ada unhurt, until `until` holds, for at most `seconds`. */
function run(model: GameModel, seconds: number, until: () => boolean): boolean {
  for (let time = 0; time < seconds; time += STEP) {
    model.state.flight!.shield = model.shieldMax;
    model.step(STEP, idle);
    if (until()) {
      return true;
    }
  }
  return false;
}

it.each(lancers)("gives Astra's cue once, at the first lance tell of $name", (ship) => {
  let model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  model.startGalaxy(4);
  meet(model, ship);
  expect(run(model, 6, () => lances(model).length > 0)).toBe(true);
  expect(cued(model)).toBe(true);
  expect(outlined(model)).toBe(true);
  expect(run(model, 2, () => lances(model).length === 0)).toBe(true);
  expect(outlined(model)).toBe(false);

  model.state.flight!.dangerFor = 0;
  model.returnHome();
  model = relaunch(CONTENT, model.save());
  model.startGalaxy(4);
  meet(model, ship);
  expect(run(model, 6, () => lances(model).length > 0)).toBe(true);
  expect(cued(model)).toBe(false);
  expect(outlined(model)).toBe(false);
});
