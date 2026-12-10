import { clamp01 } from "@andornaut/game-kit/runtime/numbers";
import { pageToGame } from "@andornaut/game-kit/runtime/view/pagePoint";
import { describe, expect, it } from "vitest";

import { TOUCH_STICK } from "../ui/layout/touchControls.ts";
import { ControlState, MOVE_STICK_GEOMETRY, stickVector } from "./state.ts";

const zero = { x: 0, y: 0 };

// A key down as the window delivers it to the held keys.
function press(controls: ControlState, code: string, repeat = false) {
  return controls.keys.down({ code, preventDefault() {}, repeat });
}

describe("independent twin stick ownership", () => {
  it("keeps each side and its owner when fingers cross, cancel or attempt to replace a thumb", () => {
    const controls = new ControlState();
    controls.down("move", 1, { x: 100, y: 100 });
    controls.down("aim", 2, { x: 600, y: 100 });
    controls.down("move", 3, zero);
    controls.move(3, { x: 800, y: 800 });
    expect(controls.sample().move).toEqual(zero);
    controls.move(1, { x: 700, y: 100 });
    controls.move(2, { x: 20, y: 100 });
    expect(controls.sample()).toEqual({ aim: { x: -1, y: 0 }, move: { x: 1, y: 0 }, use: false });
    controls.release(1);
    expect(controls.sample()).toEqual({ aim: { x: -1, y: 0 }, move: zero, use: false });
    controls.release(2);
    expect(controls.sample().aim).toEqual(zero);
  });

  it("keeps centred aim neutral and normalizes diagonals without coupling movement to aim", () => {
    const controls = new ControlState();
    controls.down("aim", 1, { x: 500, y: 100 });
    controls.move(1, { x: 502, y: 102 });
    press(controls, "KeyW");
    press(controls, "KeyD");
    controls.setEnabled(true);
    const sample = controls.sample();
    expect(sample.aim).toEqual(zero);
    expect(Math.hypot(sample.move.x, sample.move.y)).toBeCloseTo(1);
    press(controls, "ArrowLeft");
    expect(controls.sample().aim).toEqual({ x: -1, y: 0 });
    press(controls, "ArrowRight");
    expect(controls.sample().aim).toEqual(zero);
  });

  it("consumes contextual use once and rejects unavailable or repeated presses", () => {
    const controls = new ControlState();
    press(controls, "Space");
    expect(controls.sample().use).toBe(false);
    controls.keys.up({ code: "Space" });
    controls.setUseAvailable(true);
    press(controls, "Space");
    expect(controls.sample().use).toBe(true);
    expect(controls.sample().use).toBe(false);
    press(controls, "Space", true);
    expect(controls.sample().use).toBe(false);
    controls.keys.up({ code: "Space" });
    press(controls, "Space");
    expect(controls.sample().use).toBe(true);
    controls.requestUse();
    controls.setUseAvailable(false);
    expect(controls.sample().use).toBe(false);
  });

  it("clears input across a modal and requires fresh presses after closing", () => {
    const controls = new ControlState();
    controls.setUseAvailable(true);
    press(controls, "KeyW");
    controls.requestUse();
    controls.down("aim", 1, zero);
    controls.move(1, { x: 100, y: 0 });
    controls.openModal();
    press(controls, "ArrowRight");
    controls.down("move", 2, zero);
    expect(controls.sample()).toEqual({ aim: zero, move: zero, use: false });
    controls.closeModal();
    controls.move(1, { x: 200, y: 0 });
    press(controls, "KeyW", true);
    expect(controls.sample()).toEqual({ aim: zero, move: zero, use: false });
    controls.keys.up({ code: "KeyW" });
    press(controls, "KeyW");
    expect(controls.sample().move).toEqual({ x: 0, y: -1 });
  });

  it("clears pending use and held input on blur/reset and disable without resurrecting them", () => {
    const controls = new ControlState();
    controls.setUseAvailable(true);
    press(controls, "KeyD");
    controls.requestUse();
    controls.reset();
    expect(controls.sample()).toEqual({ aim: zero, move: zero, use: false });
    controls.down("aim", 1, zero);
    controls.move(1, { x: 100, y: 100 });
    controls.setEnabled(false);
    press(controls, "KeyW");
    controls.requestUse();
    controls.setEnabled(true);
    controls.move(1, { x: 200, y: 200 });
    expect(controls.sample()).toEqual({ aim: zero, move: zero, use: false });
  });

  it("applies radial dead zone and bounded proportional deflection", () => {
    const geometry = { deadZone: 5, reach: 25 };
    expect(stickVector(geometry, { x: 3, y: 4 })).toEqual(zero);
    expect(stickVector(geometry, { x: 15, y: 0 })).toEqual({ x: 0.5, y: 0 });
    const diagonal = stickVector(geometry, { x: 100, y: 100 });
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1);
    expect(() => new ControlState({ deadZone: 25, reach: 25 })).toThrow(/geometry/);
  });
});

describe("touch layout keys", () => {
  const key = (code: string, extra: { repeat?: boolean; target?: unknown } = {}) => {
    const event = {
      code,
      defaultPrevented: false,
      ...extra,
      preventDefault() {
        event.defaultPrevented = true;
      },
    };
    return event;
  };

  it("requests Use on Space's first press only, and only while the touch layout plays", () => {
    let touch = true;
    const controls = new ControlState(undefined, { spaceUse: () => touch });
    controls.setUseAvailable(true);
    expect(controls.keys.down(key("Space"))).toBe(true);
    expect(controls.keys.down(key("Space", { repeat: true }))).toBe(false);
    expect(controls.keys.down(key("Space"))).toBe(false);
    expect(controls.sample().use).toBe(true);
    expect(controls.sample().use).toBe(false);
    controls.keys.up({ code: "Space" });
    touch = false;
    expect(controls.keys.down(key("Space"))).toBe(true);
    expect(controls.sample().use).toBe(false);
  });

  it("prevents every admitted key, repeats included, and leaves refused keys alone", () => {
    let ready = false;
    const controls = new ControlState(undefined, { accepts: () => ready });
    const early = key("KeyW");
    controls.keys.down(early);
    expect(early.defaultPrevented).toBe(false);
    ready = true;
    const repeat = key("KeyW", { repeat: true });
    expect(controls.keys.down(repeat)).toBe(false);
    expect(repeat.defaultPrevented).toBe(true);
    const other = key("KeyQ");
    controls.keys.down(other);
    expect(other.defaultPrevented).toBe(false);
    expect(controls.sample().move).toEqual(zero);
  });

  it("leaves a key down on a button to the button but keeps a held key as focus moves", () => {
    const controls = new ControlState();
    const button = { closest: (selector: string) => (selector.includes("button") ? {} : null) };
    const field = { closest: (selector: string) => (selector.includes("input") ? {} : null) };
    expect(controls.keys.down(key("KeyD", { target: button }))).toBe(false);
    expect(controls.keys.down(key("KeyW"))).toBe(true);
    controls.keys.focus(button);
    expect(controls.sample().move).toEqual({ x: 0, y: -1 });
    controls.keys.focus(field);
    expect(controls.sample().move).toEqual(zero);
  });
});

describe("move stick travel in logical px", () => {
  it("reaches full speed 65 logical px out past a 2.4 dead zone", () => {
    expect(MOVE_STICK_GEOMETRY).toEqual({ deadZone: 2.4, reach: 65 });
    expect(MOVE_STICK_GEOMETRY.reach).toBe(TOUCH_STICK.moveReach);
    expect(MOVE_STICK_GEOMETRY.deadZone).toBe(TOUCH_STICK.moveDeadZone);
  });

  // A canvas showing the 720x360 view at s CSS px per logical px.
  it.each([
    [1, 0],
    [2, 0],
    [1.0833, 90],
    [2.6667, -90],
  ] as const)("scales its reach with the view at s %s, frame turn %s", (s, turn) => {
    const size = { height: 360, width: 720 };
    const box =
      turn === 0
        ? { height: 360 * s, width: 720 * s, x: 30, y: 20 }
        : { height: 720 * s, width: 360 * s, x: 30, y: 20 };
    const origin = { x: 200, y: 150 };
    for (const logical of [2, 10, 21.2, 40, 65, 90]) {
      const controls = new ControlState();
      controls.down("move", 1, pageToGame(turn, box, size, origin));
      // The thumb travels logical px, s CSS px each, across the shown frame.
      const along = turn === 0 ? { x: logical * s, y: 0 } : { x: 0, y: logical * s };
      controls.move(
        1,
        pageToGame(turn, box, size, { x: origin.x + along.x, y: origin.y + along.y }),
      );
      const move = controls.sample().move;
      expect(Math.hypot(move.x, move.y)).toBeCloseTo(clamp01((logical - 2.4) / (65 - 2.4)), 9);
    }
  });
});

describe("left stick analog throttle", () => {
  it.each([0, 0.1, 0.5, 1, 2])("maps radial travel to bounded strength %s", (strength) => {
    const controls = new ControlState();
    const geometry = MOVE_STICK_GEOMETRY;
    const travel =
      strength === 0
        ? geometry.deadZone
        : geometry.deadZone + strength * (geometry.reach - geometry.deadZone);
    controls.down("move", 1, { x: 100, y: 80 });
    controls.move(1, { x: 100 + travel, y: 80 });
    expect(controls.sample().move.x).toBeCloseTo(Math.min(1, strength), 12);
    expect(controls.sample().move.y).toBe(0);
    controls.release(1);
    expect(controls.sample().move).toEqual(zero);
  });

  it.each([0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 3])(
    "retains half throttle in direction %s without normalizing it to full speed",
    (angle) => {
      const controls = new ControlState();
      controls.down("move", 1, zero);
      const half =
        MOVE_STICK_GEOMETRY.deadZone +
        (MOVE_STICK_GEOMETRY.reach - MOVE_STICK_GEOMETRY.deadZone) / 2;
      controls.move(1, { x: Math.cos(angle) * half, y: Math.sin(angle) * half });
      const move = controls.sample().move;
      expect(Math.hypot(move.x, move.y)).toBeCloseTo(0.5, 12);
      expect(move.x).toBeCloseTo(Math.cos(angle) * 0.5, 12);
      expect(move.y).toBeCloseTo(Math.sin(angle) * 0.5, 12);
    },
  );

  it("keeps the left dead zone radial and independent of aim and keyboard", () => {
    const controls = new ControlState();
    controls.down("move", 1, zero);
    controls.down("aim", 2, { x: 500, y: 0 });
    controls.move(1, { x: 1.44, y: 1.92 });
    controls.move(2, { x: 505, y: 0 });
    expect(controls.sample()).toEqual({ aim: zero, move: zero, use: false });
    controls.move(1, { x: 33.7, y: 0 });
    controls.move(2, { x: 521.5, y: 0 });
    const sample = controls.sample();
    expect(sample.aim).toEqual({ x: 0.5, y: 0 });
    expect(sample.move.x).toBeCloseTo(0.5, 12);
    expect(sample.move.y).toBe(0);
    controls.release(1);
    expect(controls.sample().aim).toEqual({ x: 0.5, y: 0 });
    press(controls, "KeyW");
    press(controls, "KeyD");
    expect(Math.hypot(controls.sample().move.x, controls.sample().move.y)).toBeCloseTo(1);
  });
});
