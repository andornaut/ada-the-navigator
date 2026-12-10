import { centredAt } from "@andornaut/game-kit/runtime/rect";
import { chromePixel } from "@andornaut/game-kit/runtime/ui/vectorChrome";
import { logicalView, NO_INSETS } from "@andornaut/game-kit/runtime/view/playView";
import { describe, expect, it } from "vitest";

import { SCREEN } from "../data/screen.ts";
import { ControlState, MOVE_STICK_GEOMETRY, STICK_GEOMETRY, stickVector } from "../input/state.ts";
import { NOTCH } from "../testing/deviceViews.ts";
import { stickTargets, TOUCH_STICK } from "./layout/touchControls.ts";
import { STICK_DEPTHS, stickViews } from "./sticks.ts";
import {
  MOVE_KNOB_REACH,
  SPEED_LINE_CAP,
  SPEED_LINE_CAPSULE,
  speedLineLayers,
  speedLinePlacement,
  TOUCH_CHROME_COLOURS,
  TOUCH_CHROME_FRAME,
  TOUCH_KNOB_FRAME,
  TOUCH_RING_OUTER_RADIUS,
  touchChromeLayers,
} from "./touchChrome.ts";

const layout = {
  height: 360,
  insets: NO_INSETS,
  visibility: { aim: true, move: true },
  visible: true,
  width: 720,
};
// Move travel for a deflection: past the dead zone, a share of the remaining reach.
const travel = (strength: number) =>
  MOVE_STICK_GEOMETRY.deadZone +
  strength * (MOVE_STICK_GEOMETRY.reach - MOVE_STICK_GEOMETRY.deadZone);
const knobCentre = (point: { x: number; y: number }) => ({
  x: point.x + (TOUCH_KNOB_FRAME - 1) / 2,
  y: point.y + (TOUCH_KNOB_FRAME - 1) / 2,
});

const RING = { height: TOUCH_CHROME_FRAME, width: TOUCH_CHROME_FRAME };

describe("joystick placement", () => {
  it("rests both same-sized rings from the outer edges, mirrored across the view", () => {
    const views = stickViews(layout, new ControlState());
    expect(views.move?.ring).toEqual(centredAt(RING, { x: 116, y: 273 }));
    expect(views.aim?.ring).toEqual(centredAt(RING, { x: 603, y: 273 }));
    expect(views.move?.ringPose).toBe("rest");
    expect(views.move?.knobPose).toBe("rest");
    expect(knobCentre(views.move!.knob)).toEqual({ x: 116, y: 273 });
  });

  it("keeps both DOM targets concentric with their drawn rings on the notched phone", () => {
    const { insets, view } = NOTCH;
    const views = stickViews(
      { ...view, insets, visibility: layout.visibility, visible: true },
      new ControlState(),
    );
    const targets = stickTargets(view, insets);
    for (const side of ["move", "aim"] as const) {
      const ring = views[side]!.ring;
      const target = targets[side];
      expect(target.x + target.width / 2).toBe(ring.x + TOUCH_CHROME_FRAME / 2);
      expect(target.y + target.height / 2).toBe(ring.y + TOUCH_CHROME_FRAME / 2);
      expect(target.width).toBe(TOUCH_CHROME_FRAME);
    }
  });

  it("omits a side hidden by its setting and both while controls do not show", () => {
    const hidden = stickViews(
      { ...layout, visibility: { aim: true, move: false } },
      new ControlState(),
    );
    expect(hidden.move).toBeUndefined();
    expect(hidden.aim).toBeDefined();
    expect(stickViews({ ...layout, visible: false }, new ControlState())).toEqual({});
  });
});

describe("left stick deflection display", () => {
  it("draws partial throttle in proportion inside the markers", () => {
    const strength = 0.5;
    const state = new ControlState();
    state.down("move", 1, { x: 100, y: 100 });
    state.move(1, { x: 100 + travel(strength), y: 100 });
    const view = stickViews(layout, state).move!;
    expect(view.ring).toEqual(centredAt(RING, { x: 100, y: 100 }));
    expect(knobCentre(view.knob)).toEqual({
      x: 100 + Math.round(strength * MOVE_KNOB_REACH),
      y: 100,
    });
    expect(view.ringPose).toBe("held-right");
    expect(view.knobPose).toBe("held");
    expect(Math.hypot(state.sample().move.x, state.sample().move.y)).toBeCloseTo(strength, 12);
    state.release(1);
    expect(stickViews(layout, state).move?.knobPose).toBe("rest");
    expect(state.sample().move).toEqual({ x: 0, y: 0 });
  });

  it("lights the left chevron while the stick pushes left and neither inside the dead zone", () => {
    const state = new ControlState();
    state.down("move", 1, { x: 100, y: 100 });
    state.move(1, { x: 90, y: 100 });
    expect(stickViews(layout, state).move?.ringPose).toBe("held-left");
    state.move(1, { x: 101, y: 100 });
    expect(stickViews(layout, state).move?.ringPose).toBe("rest");
    expect(stickViews(layout, state).move?.knobPose).toBe("held");
  });
});

describe("right stick display", () => {
  const origin = { x: 500, y: 100 };

  it("centres the aim knob at the dead-zone boundary", () => {
    const distance = STICK_GEOMETRY.deadZone;
    const state = new ControlState();
    state.down("aim", 2, origin);
    state.move(2, { x: origin.x + distance, y: origin.y });
    const view = stickViews(layout, state).aim!;
    expect(knobCentre(view.knob)).toEqual(origin);
    expect(state.stickSample("aim")).toEqual({ x: 0, y: 0 });
    expect(view.line).toBeUndefined();
  });

  it("puts the knob centre on the ring just past the dead zone without changing sampled aim", () => {
    const distance = STICK_GEOMETRY.deadZone + 0.001;
    const state = new ControlState();
    state.down("aim", 2, origin);
    state.move(2, { x: origin.x + distance, y: origin.y });
    const before = state.stickSample("aim");
    const view = stickViews(layout, state).aim!;
    expect(view.ring).toEqual(centredAt(RING, origin));
    expect(knobCentre(view.knob)).toEqual({
      x: origin.x + Math.round(TOUCH_RING_OUTER_RADIUS),
      y: origin.y,
    });
    expect(view.ringPose).toBe("rest");
    expect(view.knobPose).toBe("held");
    expect(state.stickSample("aim")).toEqual(before);
    expect(before.x).toBeCloseTo(stickVector(STICK_GEOMETRY, { x: distance, y: 0 }).x, 12);
    expect(before.y).toBe(0);
    expect(view.line).toBeUndefined();
  });

  it.each([135, 270])(
    "keeps the full visual radius at partial and full aim toward %s degrees",
    (degrees) => {
      const state = new ControlState();
      state.down("aim", 2, origin);
      const angle = (degrees * Math.PI) / 180;
      for (const distance of [STICK_GEOMETRY.deadZone + 0.01, 20, 200]) {
        const offset = { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
        state.move(2, { x: origin.x + offset.x, y: origin.y + offset.y });
        const view = stickViews(layout, state).aim!;
        const knob = knobCentre(view.knob);
        expect(knob).toEqual({
          x: origin.x + Math.round(Math.cos(angle) * TOUCH_RING_OUTER_RADIUS),
          y: origin.y + Math.round(Math.sin(angle) * TOUCH_RING_OUTER_RADIUS),
        });
        expect(
          Math.abs(Math.hypot(knob.x - origin.x, knob.y - origin.y) - TOUCH_RING_OUTER_RADIUS),
        ).toBeLessThanOrEqual(Math.SQRT1_2);
        expect(state.stickSample("aim").x).toBeCloseTo(stickVector(STICK_GEOMETRY, offset).x, 10);
        expect(state.stickSample("aim").y).toBeCloseTo(stickVector(STICK_GEOMETRY, offset).y, 10);
      }
    },
  );

  it("uses the existing input geometry and returns to centre on deadzone entry or release", () => {
    const geometry = { deadZone: 10, reach: 20 };
    const state = new ControlState(geometry);
    state.down("aim", 2, origin);
    state.move(2, { x: origin.x + 8, y: origin.y });
    expect(knobCentre(stickViews(layout, state).aim!.knob)).toEqual(origin);
    state.move(2, { x: origin.x + 10.01, y: origin.y });
    expect(knobCentre(stickViews(layout, state).aim!.knob).x).toBe(
      origin.x + Math.round(TOUCH_RING_OUTER_RADIUS),
    );
    state.move(2, { x: origin.x + 10, y: origin.y });
    expect(knobCentre(stickViews(layout, state).aim!.knob)).toEqual(origin);
    state.release(2);
    const view = stickViews(layout, state).aim!;
    expect(view.knobPose).toBe("rest");
    expect(knobCentre(view.knob)).toEqual({
      x: view.ring.x + (TOUCH_CHROME_FRAME - 1) / 2,
      y: view.ring.y + (TOUCH_CHROME_FRAME - 1) / 2,
    });
    expect(state.sample().aim).toEqual({ x: 0, y: 0 });
  });
});

describe("move ring markers", () => {
  const poseAt = (degrees: number) => {
    const state = new ControlState();
    state.down("move", 1, { x: 100, y: 100 });
    const radians = (degrees * Math.PI) / 180;
    state.move(1, { x: 100 + 15 * Math.cos(radians), y: 100 - 15 * Math.sin(radians) });
    return stickViews(layout, state).move?.ringPose;
  };

  it("lights neither marker for a pure vertical push", () => {
    expect(poseAt(90)).toBe("rest");
    expect(poseAt(-90)).toBe("rest");
  });

  it.each([
    [67, "held-right"],
    [68, "rest"],
    [113, "held-left"],
  ])("at %s degrees from the right shows %s", (degrees, pose) => {
    expect(poseAt(degrees)).toBe(pose);
  });
});

describe("move knob travel", () => {
  it("straddles the renderer's outer ring at full diagonal thrust", () => {
    const degrees = 45;
    const state = new ControlState();
    state.down("move", 1, { x: 200, y: 200 });
    const radians = (degrees * Math.PI) / 180;
    state.move(1, { x: 200 + 180 * Math.cos(radians), y: 200 + 180 * Math.sin(radians) });
    const knob = knobCentre(stickViews(layout, state).move!.knob);
    const distance = Math.hypot(knob.x - 200, knob.y - 200);
    const ring = touchChromeLayers(TOUCH_CHROME_COLOURS, "move", "rest").find(
      (layer) => layer.kind === "ring",
    )!;
    expect(ring.kind).toBe("ring");
    if (ring.kind !== "ring") {
      throw new Error("Missing ring");
    }
    expect(MOVE_KNOB_REACH).toBe(ring.outer);
    expect(Math.abs(distance - ring.outer)).toBeLessThanOrEqual(Math.SQRT1_2);
    // The knob's cream disc, 1 inside its ink disc, straddles the ring's outer edge.
    const knobCore = TOUCH_KNOB_FRAME / 2 - 1;
    expect(distance - knobCore).toBeLessThan(ring.outer);
    expect(distance + knobCore).toBeGreaterThan(ring.outer);
    expect(Math.hypot(state.sample().move.x, state.sample().move.y)).toBeCloseTo(1, 12);
  });

  it.each([0.5, 3])("keeps responsive geometry and releases from strength %s", (strength) => {
    for (const screen of [
      { height: 360, width: 720 },
      { height: 390, width: 844 },
      { height: 844, width: 390 },
    ]) {
      const state = new ControlState();
      const view = logicalView(SCREEN, screen);
      const origin = { x: view.width / 3, y: view.height / 2 };
      state.down("move", 1, origin);
      const distance = strength ? travel(Math.min(1, strength)) * Math.max(1, strength) : 0;
      const pointer = { x: origin.x + distance * 0.6, y: origin.y - distance * 0.8 };
      state.move(1, pointer);
      const knob = knobCentre(stickViews({ ...layout, ...view }, state).move!.knob);
      expect(knob.x).toBe(
        Math.round(origin.x) + Math.round(Math.min(1, strength) * MOVE_KNOB_REACH * 0.6),
      );
      expect(knob.y).toBe(
        Math.round(origin.y) + Math.round(-Math.min(1, strength) * MOVE_KNOB_REACH * 0.8),
      );
      state.release(1);
      expect(stickViews({ ...layout, ...view }, state).move?.line).toBeUndefined();
      expect(state.sample().move).toEqual({ x: 0, y: 0 });
    }
  });
});

describe("speed line", () => {
  it("is absent at rest and present once the thumb leaves the origin", () => {
    const state = new ControlState();
    expect(stickViews(layout, state).move?.line).toBeUndefined();
    expect(stickViews(layout, state).aim?.line).toBeUndefined();
    state.down("move", 1, { x: 100, y: 100 });
    expect(stickViews(layout, state).move?.line).toBeUndefined();
    state.move(1, { x: 101, y: 100 });
    expect(stickViews(layout, state).move?.line).toEqual({
      from: { x: 100, y: 100 },
      to: { x: 101, y: 100 },
    });
  });

  it("runs from the move origin to the thumb at half reach", () => {
    const share = 0.5;
    const drawn = 0.5;
    const state = new ControlState();
    state.down("move", 1, { x: 100, y: 100 });
    state.move(1, { x: 100 + share * MOVE_STICK_GEOMETRY.reach, y: 100 });
    const view = stickViews(layout, state).move!;
    const end = { x: 100 + drawn * MOVE_STICK_GEOMETRY.reach, y: 100 };
    expect(view.line).toEqual({ from: { x: 100, y: 100 }, to: end });
    expect(knobCentre(view.knob).x - 100).toBeLessThanOrEqual(Math.ceil(MOVE_KNOB_REACH));
    expect(speedLinePlacement(view.line!).length).toBe(drawn * MOVE_STICK_GEOMETRY.reach);
  });

  it("stops at the move reach toward a diagonal pointer beyond full speed", () => {
    const state = new ControlState();
    state.down("move", 1, { x: 100, y: 100 });
    state.move(1, { x: 100 - 90, y: 100 + 120 });
    const line = stickViews(layout, state).move!.line!;
    const placement = speedLinePlacement(line);
    expect(line.from).toEqual({ x: 100, y: 100 });
    expect(placement.length).toBeCloseTo(TOUCH_STICK.moveReach, 9);
    expect(placement.angle).toBeCloseTo(Math.atan2(120, -90), 9);
    const full = stickVector(MOVE_STICK_GEOMETRY, { x: line.to.x - 100, y: line.to.y - 100 });
    expect(Math.hypot(full.x, full.y)).toBeCloseTo(1, 9);
  });

  it("holds at 65 while the thumb moves on to 100", () => {
    const state = new ControlState();
    state.down("move", 1, { x: 100, y: 100 });
    state.move(1, { x: 100 + TOUCH_STICK.moveReach, y: 100 });
    expect(stickViews(layout, state).move!.line).toEqual({
      from: { x: 100, y: 100 },
      to: { x: 165, y: 100 },
    });
    state.move(1, { x: 200, y: 100 });
    const line = stickViews(layout, state).move!.line!;
    expect(line).toEqual({ from: { x: 100, y: 100 }, to: { x: 165, y: 100 } });
    expect(speedLinePlacement(line).length).toBe(65);
  });

  it("lies over the ring and under the knob", () => {
    expect(STICK_DEPTHS.ring).toBeLessThan(STICK_DEPTHS.line);
    expect(STICK_DEPTHS.line).toBeLessThan(STICK_DEPTHS.knob);
  });

  it("draws a cream core with an ink fringe on each side and round caps", () => {
    const layers = speedLineLayers(TOUCH_CHROME_COLOURS);
    const cream = [234, 212, 170, 255];
    const ink = [24, 20, 37, 255];
    const mid = { x: SPEED_LINE_CAPSULE.width / 2, y: SPEED_LINE_CAP };
    expect(chromePixel(4, layers, mid)).toEqual(cream);
    expect(chromePixel(4, layers, { x: mid.x, y: mid.y + 1.5 })).toEqual(ink);
    expect(chromePixel(4, layers, { x: mid.x, y: mid.y - 1.5 })).toEqual(ink);
    // The capsule's corners lie outside the round caps.
    expect(chromePixel(4, layers, { x: 0.25, y: 0.25 })[3]).toBe(0);
    expect(SPEED_LINE_CAPSULE).toEqual({ height: 4, width: 6 });
  });
});
