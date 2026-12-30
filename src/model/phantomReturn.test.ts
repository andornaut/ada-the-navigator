import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_TUNING } from "../data/phantom.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { GameModel } from "./game/index.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

it("starts Archie's battle again after Ada falls beside his waypoint", () => {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  const progress = model.state.progress[6];
  progress.opened = true;
  model.startGalaxy(6);
  progress.introduced = true;
  progress.known.push(...PHANTOM_DESTINATIONS);
  progress.phantom = {
    broken: [...PHANTOM_DESTINATIONS],
    flagshipKnown: true,
    freed: [...PHANTOM_DESTINATIONS],
  };
  const first = model.state.flight!;
  const { waypoint } = first.phantom!;
  const apart = (site: { x: number; y: number }) =>
    worldDistance(flightWorldContext(first), site, waypoint);
  const [station] = [
    ...worldStationsNear(flightStationContext(first), ECONOMY, 6, 20_000, waypoint),
  ].sort((a, b) => apart(a) - apart(b));
  expect(apart(station!)).toBeLessThan(CONTENT.tuning.flight.arrivalCalm + 900);
  progress.stations = [station!.id];
  first.player = { ...waypoint };
  first.objects = [];
  first.dangerFor = 0;
  model.returnHome();
  model.startGalaxy(6);

  const flight = model.state.flight!;
  expect(flight.arrivals).toHaveLength(1);
  expect(flight.phantom!.phase).toBe("approach");
  flight.player = { ...flight.phantom!.waypoint };
  for (let step = 0; step < 5 && flight.phantom!.phase === "approach"; step++) {
    model.step(0.05, idle);
  }
  expect(flight.phantom).toMatchObject({ phase: "waves", wave: 1 });
  expect(flight.phantom!.allies.map(({ id }) => id)).toContain("marlo");
  const ids = new Set(flight.phantom!.enemyIds);
  const fleet = flight.objects.filter(({ id }) => ids.has(id));
  expect(fleet).toHaveLength(ids.size);
  expect(Math.max(...fleet.map(apart))).toBeLessThanOrEqual(PHANTOM_TUNING.battleReach);
});
