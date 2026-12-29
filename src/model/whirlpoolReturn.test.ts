import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch } from "../testing/launch.ts";
import { pointOnCurrent, worldFlowAt, worldNearestOnCurrent } from "./currents.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { activateRequiredRolePlan } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import {
  planWhirlpoolSong,
  WHIRLPOOL_SONG_TARGET,
  whirlpoolSongWaypoint,
} from "./game/whirlpoolReturn.ts";
import { readRequiredRolePlan } from "./requiredRolePlans.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

it("guides the family return through a real current and reprojects a drift across Continue", () => {
  const model = new GameModel(CONTENT, () => 173, SAVE_RESTORE);
  model.state.unlocked = [1, 3];
  model.state.prologueSeen = true;
  model.state.progress[3].opened = true;
  model.startGalaxy(3);
  const flight = model.state.flight!;
  const world = flightWorldContext(flight);
  const progress = model.state.progress[3];
  const family = readRequiredRolePlan(flight, "family")!.site;
  const whale = readRequiredRolePlan(flight, "whale")!.site;
  activateRequiredRolePlan(CONTENT, progress, flight, "family");
  activateRequiredRolePlan(CONTENT, progress, flight, "whale");
  Object.assign(progress, { introduced: true, known: ["whale", "family"], stage: 3 });
  expect(whirlpoolSongWaypoint(flight, progress)).toBeNull();
  progress.stage = 4;
  const route = planWhirlpoolSong(world, family, whale);
  expect(route).not.toBeNull();
  const { current, entry, exit } = route!;
  flight.player = family;
  expect(whirlpoolSongWaypoint(flight, progress)).not.toBeNull();
  const start = pointOnCurrent(current, entry);
  const end = pointOnCurrent(current, exit);
  expect(worldDistance(world, end.point, whale)).toBeLessThan(
    worldDistance(world, start.point, whale),
  );
  const middle = pointOnCurrent(current, (entry + exit) / 2);
  const flow = worldFlowAt(world, 3, middle.point);
  expect(flow.x * middle.tangent.x + flow.y * middle.tangent.y).toBeGreaterThan(0);

  // The side away from the whale: nearer than the leg's end, Ada flies straight there.
  const drifted = [current.width, -current.width]
    .map((side) => ({
      x: middle.point.x - middle.tangent.y * side,
      y: middle.point.y + middle.tangent.x * side,
    }))
    .sort((a, b) => worldDistance(world, b, whale) - worldDistance(world, a, whale))[0]!;
  flight.player = drifted;
  const before = model.save();
  const rejoin = whirlpoolSongWaypoint(flight, progress)!;
  expect(worldNearestOnCurrent(world, current, rejoin).distance).toBeCloseTo(0);
  expect(model.indicatorTargets).toContainEqual({
    ...rejoin,
    id: WHIRLPOOL_SONG_TARGET,
    kind: "objective",
  });
  expect(model.targetMarkers(GAME_AREA, { readOnly: true })).toContainEqual(
    expect.objectContaining({
      ...rejoin,
      id: WHIRLPOOL_SONG_TARGET,
      trackedLabel: "Follow the song",
    }),
  );
  expect(model.save()).toBe(before);

  const restored = relaunch(CONTENT, before);
  const restoredFlight = restored.state.flight!;
  expect(whirlpoolSongWaypoint(restoredFlight, restored.state.progress[3])).toEqual(rejoin);
  restoredFlight.player = middle.point;
  const forward = whirlpoolSongWaypoint(restoredFlight, restored.state.progress[3])!;
  expect(worldNearestOnCurrent(world, current, forward).arc).toBeGreaterThan((entry + exit) / 2);
  restoredFlight.player = end.point;
  expect(whirlpoolSongWaypoint(restoredFlight, restored.state.progress[3])).toBeNull();
  restoredFlight.player = whale;
  expect(restored.indicatorTargets).toContainEqual(
    expect.objectContaining({ id: "whale", kind: "objective" }),
  );
  restored.state.progress[3].stage = 5;
  restoredFlight.player = { ...drifted };
  expect(whirlpoolSongWaypoint(restoredFlight, restored.state.progress[3])).toBeNull();
});
