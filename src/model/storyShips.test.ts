import { describe, expect, it } from "vitest";

import { PROJECTS } from "../data/projects.ts";
import { WIDEST_VIEW } from "../data/screen.ts";
import {
  CARTWHEEL_STORY_SHIPS,
  HOLDING_DISTANCE,
  MOORING_BUOY,
  STORY_DRAWN_HALF,
  STORY_NOSES,
  STORY_SHIP_CRAFT,
} from "../data/storyShips.ts";
import type { Vec } from "../data/types.ts";
import { headingIndex } from "../lib/index.ts";
import { friendlyTrace } from "../testing/friendlyTrace.fixture.ts";
import { ART_MANIFEST } from "../testing/publicArt.ts";
import type { FlyingShip } from "./friendlyFlight.ts";
import {
  dockedSpot,
  drawnHeading,
  hubBay,
  hubWorn,
  stepStoryCraft,
  storyCraftHome,
  storyShips,
} from "./storyShips.ts";
import type { FlightState } from "./types.ts";
import { onScreen } from "./viewport.ts";
import { flightWorldContext } from "./world/index.ts";

// No bay and no nose data: each pivot on its dock point.
const UNDOCKED = { bay: false, noses: {} };

const manifest = ART_MANIFEST as unknown as {
  assets: {
    berths?: { outward: readonly [number, number]; x: number; y: number }[];
    craft?: string;
    displayHeight?: number;
    displayWidth?: number;
    height: number;
    id: string;
    moorings?: unknown;
    pivot: Vec;
    width: number;
  }[];
};
const STORY_CRAFT = /^craft-([a-z][a-z0-9]*)-(\d+)$/;
const hub = { x: 1000, y: -500 };
const gap = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const ship = (ships: ReturnType<typeof storyShips>, id: string) =>
  ships.find((entry) => entry.id === id);

describe("Cartwheel story ships", () => {
  it("wait at their holding points facing the hub between scenes, without the blocker", () => {
    for (const stage of [0, 2, 4]) {
      const ships = storyShips(hub, { stage }, UNDOCKED, undefined, 40);
      expect(ships.map((entry) => entry.id)).toEqual(["miner", "visitor-1", "visitor-2"]);
      for (const entry of ships) {
        expect(entry.thrust).toBe(false);
        const toHub = { x: hub.x - entry.x, y: hub.y - entry.y };
        expect(entry.heading.x * toHub.x + entry.heading.y * toHub.y).toBeCloseTo(
          gap(entry, hub),
          6,
        );
      }
    }
  });

  it("plays the blocked scene: the blocker cuts across and the miner turns away", () => {
    const scene = { at: 10, id: "blocked" as const, lineDue: true };
    const { duration } = CARTWHEEL_STORY_SHIPS.scenes.blocked;
    const closest = Array.from({ length: 80 }, (_, index) => {
      const ships = storyShips(
        hub,
        { stage: 2 },
        UNDOCKED,
        scene,
        scene.at + (index / 80) * duration,
      );
      return gap(ship(ships, "miner")!, ship(ships, "blocker")!);
    });
    expect(Math.min(...closest)).toBeLessThan(80);
    const middle = storyShips(hub, { stage: 2 }, UNDOCKED, scene, scene.at + 4.4);
    expect(ship(middle, "miner")!.thrust).toBe(true);
    expect(ship(middle, "blocker")!.thrust).toBe(true);
    expect(ship(middle, "visitor-1")!.thrust).toBe(false);
    const nearest = Math.min(
      ...Array.from({ length: 96 }, (_, index) =>
        gap(
          ship(storyShips(hub, { stage: 2 }, UNDOCKED, scene, scene.at + index / 10), "miner")!,
          hub,
        ),
      ),
    );
    // The miner never reaches the hub, and is back holding once the scene ends.
    expect(nearest).toBeGreaterThan(100);
    const after = storyShips(hub, { stage: 2 }, UNDOCKED, scene, scene.at + duration);
    expect(ship(after, "blocker")).toBeUndefined();
    expect(ship(after, "miner")).toMatchObject({
      thrust: false,
      x: hub.x + CARTWHEEL_STORY_SHIPS.hold.miner.x,
      y: hub.y + CARTWHEEL_STORY_SHIPS.hold.miner.y,
    });
  });

  it("plays the docking scene: two regulars dock, the third holds, the blocker flies off", () => {
    const scene = { at: 5, id: "docking" as const, lineDue: true };
    const { duration } = CARTWHEEL_STORY_SHIPS.scenes.docking;
    const end = storyShips(hub, { stage: 5 }, UNDOCKED, scene, scene.at + duration - 0.01);
    for (const id of ["miner", "visitor-1"]) {
      expect(gap(ship(end, id)!, hub)).toBeLessThan(80);
    }
    // Without the second bay the second visitor holds at its holding point, moored at its buoy.
    const { hold } = CARTWHEEL_STORY_SHIPS;
    expect(
      gap(ship(end, "visitor-2")!, {
        x: hub.x + hold["visitor-2"].x,
        y: hub.y + hold["visitor-2"].y,
      }),
    ).toBeLessThan(1);
    expect(gap(ship(end, "blocker")!, hub)).toBeGreaterThan(1200);
    // Once the scene ends the regulars stay where it docked them, and the blocker is gone.
    const docked = storyShips(hub, { stage: 5 }, UNDOCKED, scene, scene.at + duration);
    expect(docked.map(({ id }) => id)).toEqual(["miner", "visitor-1", "visitor-2"]);
    for (const id of ["miner", "visitor-1", "visitor-2"] as const) {
      expect(gap(ship(docked, id)!, ship(end, id)!)).toBeLessThan(1);
    }
    expect(storyShips(hub, { stage: 5 }, UNDOCKED, undefined, 0)).toEqual(docked);
  });

  it.each([
    { ada: { x: 0, y: 0 }, id: "blocked" as const },
    { ada: { x: -250, y: 60 }, id: "blocked" as const },
    { ada: { x: 0, y: 0 }, id: "docking" as const },
    { ada: { x: 200, y: -200 }, id: "docking" as const },
  ])("fly the $id scene without a jump, watched from $ada", ({ ada, id }) => {
    const progress = {
      donated: {},
      resolved: false,
      revealed: [],
      stage: id === "blocked" ? 2 : 4,
    };
    const flight = {
      galaxy: 2,
      objects: [{ hp: 1, id: "hub", kind: "destination", radius: 40, ...hub }],
      player: { x: hub.x + ada.x, y: hub.y + ada.y },
      time: 0,
      velocity: { x: 0, y: 0 },
    } as unknown as FlightState;
    const trace = friendlyTrace(flightWorldContext(flight));
    const crew = new Set<string>();
    for (let frame = 0; frame < 25 * 60; frame++) {
      flight.time = frame / 60;
      if (frame === 60) {
        flight.storyScene = { at: 1, id, lineDue: true };
        progress.stage = id === "blocked" ? 2 : 5;
      }
      stepStoryCraft(progress, 1 / 60, flight);
      const ships = new Map<string, FlyingShip>();
      for (const [name, craft] of Object.entries(flight.storyCraft!)) {
        crew.add(name);
        ships.set(name, { ...craft, x: hub.x + craft.x, y: hub.y + craft.y });
      }
      trace.note(1 / 60, flight.player, ships);
    }
    expect(trace.faults).toEqual([]);
    expect(trace.peaks.acceleration).toBeLessThanOrEqual(420);
    expect(trace.peaks.turn).toBeLessThanOrEqual(3.5 + 1e-6);
    expect([...crew].sort()).toEqual(["blocker", "miner", "visitor-1", "visitor-2"]);
    // The blocker is gone, and the regulars have docked or hold again.
    expect(Object.keys(flight.storyCraft!)).toHaveLength(3);
    expect(storyCraftHome(progress, flight)).toBe(true);
  });

  it.each(["blocked", "docking"] as const)(
    "continue a saved %s scene from wherever its ships were",
    (id) => {
      const progress = {
        donated: {},
        resolved: false,
        revealed: [],
        stage: id === "blocked" ? 2 : 5,
      };
      const body = (x: number, y: number) => ({
        facing: { x: 1, y: 0 },
        velocity: { x: 0, y: 0 },
        x,
        y,
      });
      const flight = {
        galaxy: 2,
        objects: [{ hp: 1, id: "hub", kind: "destination", radius: 40, ...hub }],
        player: { ...hub },
        storyCraft: {
          miner: body(-140, 147),
          "visitor-1": body(111, -129),
          "visitor-2": body(104, -181),
        },
        storyScene: { at: 8, id, lineDue: true },
        time: 10,
        velocity: { x: 0, y: 0 },
      } as unknown as FlightState;
      const trace = friendlyTrace(flightWorldContext(flight));
      for (let frame = 0; frame < 20 * 60; frame++) {
        flight.time += 1 / 60;
        stepStoryCraft(progress, 1 / 60, flight);
        trace.note(
          1 / 60,
          flight.player,
          new Map(
            Object.entries(flight.storyCraft!).map(([name, craft]) => [
              name,
              { ...craft, x: hub.x + craft.x, y: hub.y + craft.y },
            ]),
          ),
        );
      }
      expect(trace.faults).toEqual([]);
      expect(storyCraftHome(progress, flight)).toBe(true);
    },
  );

  it("docks the regulars facing their berths with the required nose clearance", () => {
    const { docked } = CARTWHEEL_STORY_SHIPS;
    for (const [bay, docks] of [
      [false, docked.hub],
      [true, docked.bay],
    ] as const) {
      const docking = { bay, noses: STORY_NOSES };
      const ships = storyShips(hub, { stage: 5 }, docking, undefined, 100);
      expect(ships.map(({ id }) => id)).toEqual(["miner", "visitor-1", "visitor-2"]);
      for (const entry of ships) {
        const id = entry.id as keyof typeof docks;
        const dock = docks[id];
        expect(entry).toMatchObject({ heading: dock.heading, thrust: false });
        if (dock.moored) {
          // A moored craft stays on its holding point, facing the hub.
          expect(bay).toBe(false);
          expect(id).toBe("visitor-2");
          expect(entry.x).toBeCloseTo(hub.x + dock.at.x, 9);
          expect(entry.y).toBeCloseTo(hub.y + dock.at.y, 9);
          continue;
        }
        expect(Math.hypot(entry.heading.x, entry.heading.y)).toBeCloseTo(1, 9);
        // The nose distance at the heading the scene draws, from its jets file.
        const distance = STORY_NOSES[id][headingIndex(16, dock.heading)]!;
        expect(distance).toBeGreaterThan(0);
        // The funded central berth keeps the measured visitor clearance. The two side berths
        // still bring their noses to the berth point.
        const reach = distance + (bay && id === "visitor-2" ? 7 : 0);
        expect(gap(entry, { x: hub.x + dock.at.x, y: hub.y + dock.at.y })).toBeCloseTo(reach, 9);
        expect(entry.x + entry.heading.x * reach).toBeCloseTo(hub.x + dock.at.x, 9);
        expect(entry.y + entry.heading.y * reach).toBeCloseTo(hub.y + dock.at.y, 9);
        const spot = dockedSpot(docking, id).at;
        expect(spot.x).toBeCloseTo(entry.x - hub.x, 9);
        expect(spot.y).toBeCloseTo(entry.y - hub.y, 9);
      }
      // The docking scene's paths end at the docked spots, so nothing jumps when it ends.
      const scene = { at: 5, id: "docking" as const, lineDue: false };
      const { duration } = CARTWHEEL_STORY_SHIPS.scenes.docking;
      const ending = storyShips(hub, { stage: 5 }, docking, scene, scene.at + duration - 1e-9);
      for (const entry of ships) {
        expect(gap(ship(ending, entry.id)!, entry), `${entry.id} bay ${bay}`).toBeLessThan(1e-6);
      }
      if (bay) {
        const settled = ship(ships, "visitor-2")!;
        expect(headingIndex(16, settled.heading)).toBe(8);
        for (const elapsed of [7.51, 8, 8.49, 9.99]) {
          const approaching = ship(
            storyShips(hub, { stage: 5 }, docking, scene, scene.at + elapsed),
            "visitor-2",
          )!;
          expect(headingIndex(16, approaching.heading)).toBe(8);
        }
        expect(headingIndex(16, ship(ending, "visitor-2")!.heading)).toBe(8);
      }
    }
    // Without nose data a pivot stays on its berth point.
    const bare = storyShips(hub, { stage: 5 }, UNDOCKED, undefined, 100);
    expect(ship(bare, "miner")).toMatchObject({
      x: hub.x + docked.hub.miner.at.x,
      y: hub.y + docked.hub.miner.at.y,
    });
    // Art's berths at the hub scale 1.25, world units from the hub pivot: the large wheel's rim
    // 83.895 display px to each side (art/station-redesign.md).
    const close = (point: Vec, x: number, y: number) => {
      expect(point.x).toBeCloseTo(x, 3);
      expect(point.y).toBeCloseTo(y, 3);
    };
    close(docked.hub.miner.at, -41.9475, 41.9475);
    close(docked.hub["visitor-1"].at, 41.9475, -41.9475);
    // Both funded overlay frames author the matching berth at the selected display scale.
    const bay = docked.bay["visitor-2"];
    for (const id of ["outpost-hub-bay-a", "outpost-hub-bay-b"]) {
      const frame = manifest.assets.find((asset) => asset.id === id)!;
      expect(frame.berths).toHaveLength(1);
      const berth = frame.berths![0]!;
      // The row's pivot is the hub's (0.5, 168 / 288) rounded to five places.
      expect(bay.at.x - bay.at.y).toBeCloseTo(
        (berth.x / frame.width - frame.pivot.x) * frame.displayWidth!,
        2,
      );
      expect((bay.at.x + bay.at.y) / 2).toBeCloseTo(
        (berth.y / frame.height - frame.pivot.y) * frame.displayHeight!,
        2,
      );
      const dx = bay.heading.x - bay.heading.y;
      const dy = (bay.heading.x + bay.heading.y) / 2;
      const length = Math.hypot(dx, dy);
      const outwardLength = Math.hypot(...berth.outward);
      expect(dx / length).toBeCloseTo(-berth.outward[0] / outwardLength, 9);
      expect(dy / length).toBeCloseTo(-berth.outward[1] / outwardLength, 9);
    }
    // The bay docks only the waiting second visitor; the miner and the first visitor stay.
    expect(docked.bay.miner).toEqual(docked.hub.miner);
    expect(docked.bay["visitor-1"]).toEqual(docked.hub["visitor-1"]);
    expect(docked.hub["visitor-2"]).toMatchObject({ at: CARTWHEEL_STORY_SHIPS.hold["visitor-2"] });
    expect(docked.bay["visitor-2"].moored).toBeUndefined();
  });

  it("moor at the holding distance on different sides, out of the docked hub's widest view", () => {
    const { buoys, destinations, hold } = CARTWHEEL_STORY_SHIPS;
    expect(destinations).toEqual(buoys);
    for (const point of Object.values(buoys)) {
      expect(gap(point, { x: 0, y: 0 })).toBeCloseTo(HOLDING_DISTANCE, 9);
    }
    // They lie across the hub from each other.
    expect(gap(buoys.miner, buoys.visitors)).toBeGreaterThan(HOLDING_DISTANCE);
    for (const point of [...Object.values(buoys), ...Object.values(hold)]) {
      expect(onScreen(WIDEST_VIEW, { x: 0, y: 0 }, { ...point, radius: STORY_DRAWN_HALF })).toBe(
        false,
      );
    }
    // Each ship waits in the open middle of its rocks.
    expect(gap(hold.miner, buoys.miner)).toBeLessThan(100);
    expect(gap(hold["visitor-1"], buoys.visitors)).toBeLessThan(100);
    expect(gap(hold["visitor-2"], buoys.visitors)).toBeLessThan(100);
    // The visitors' frames do not overlap on screen.
    const width = manifest.assets.find(({ id }) => id === "craft-visitor1-0")!.displayWidth!;
    const [a, b] = [hold["visitor-1"], hold["visitor-2"]];
    expect(Math.hypot(a.x - a.y - (b.x - b.y), (a.x + a.y - b.x - b.y) / 2)).toBeGreaterThan(width);
  });

  it("use Art's craft sizes, buoy moorings and 16 headings per story craft", () => {
    const craft = manifest.assets.filter((asset) => asset.craft && STORY_CRAFT.test(asset.id));
    expect(Math.max(...craft.map((asset) => asset.displayWidth! / 2))).toBe(STORY_DRAWN_HALF);
    for (const name of Object.values(STORY_SHIP_CRAFT)) {
      expect(craft.filter((asset) => asset.craft === name)).toHaveLength(16);
    }
    const buoy = manifest.assets.find((asset) => asset.id === "mooring-buoy-a")!;
    expect({ height: buoy.height, width: buoy.width }).toEqual(MOORING_BUOY.frame);
    expect(buoy.pivot).toEqual(MOORING_BUOY.pivot);
    expect(buoy.displayWidth! / buoy.width).toBe(MOORING_BUOY.displayScale);
    expect(buoy.moorings).toEqual(
      ["right", "left", "back"].map(
        (tip) => MOORING_BUOY.moorings[tip as keyof typeof MOORING_BUOY.moorings],
      ),
    );
  });

  it("snaps headings to 16 drawn directions", () => {
    const snapped = drawnHeading({ x: Math.cos(0.3), y: Math.sin(0.3) });
    expect(Math.atan2(snapped.y, snapped.x)).toBeCloseTo((Math.PI * 2) / 16, 12);
    expect(drawnHeading({ x: 0, y: -1 })).toMatchObject({ y: -1 });
  });

  it("keeps the hub worn until Hub repairs is funded, and adds the bay once it is funded", () => {
    const cost = (id: string) => PROJECTS[2]!.find((project) => project.id === id)!.cost;
    const progress = (donated: Record<string, number>) => ({
      donated,
      resolved: true,
      revealed: [],
    });
    expect(hubWorn(progress({}))).toBe(true);
    expect(hubWorn(progress({ dockingBay: cost("dockingBay") }))).toBe(true);
    expect(hubWorn(progress({ hubRepairs: 1 }))).toBe(true);
    expect(hubWorn(progress({ hubRepairs: cost("hubRepairs") }))).toBe(false);
    expect(hubBay(progress({ dockingBay: 1 }))).toBe(false);
    expect(hubBay(progress({ dockingBay: cost("dockingBay") }))).toBe(true);
  });
});
