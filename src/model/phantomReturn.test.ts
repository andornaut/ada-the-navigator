import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_TUNING } from "../data/phantom.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { hearStoryCall } from "../testing/storyCalls.ts";
import { GameModel } from "./game/index.ts";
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
  model.returnHome();
  model.startGalaxy(6);

  const flight = model.state.flight!;
  const { waypoint } = flight.phantom!;
  expect(flight.phantom!.phase).toBe("approach");
  // She started at a station beside the waypoint.
  flight.arrivals = [{ x: waypoint.x + 600, y: waypoint.y }];
  flight.player = { ...waypoint };
  hearStoryCall(model, "call:battleAlone");
  model.step(0.05, idle);
  expect(flight.phantom).toMatchObject({ phase: "waves", wave: 1 });
  expect(flight.phantom!.allies.map(({ id }) => id)).toContain("marlo");
  const ids = new Set(flight.phantom!.enemyIds);
  const fleet = flight.objects.filter(({ id }) => ids.has(id));
  expect(fleet).toHaveLength(ids.size);
  expect(
    Math.max(...fleet.map((ship) => worldDistance(flightWorldContext(flight), ship, waypoint))),
  ).toBeLessThanOrEqual(PHANTOM_TUNING.battleReach);
});
