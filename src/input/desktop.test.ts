import { describe, expect, it, onTestFinished, vi } from "vitest";

import { bindDesktopInput } from "../game/controls/desktopDom.ts";
import {
  DESKTOP_FLIGHT_BINDINGS,
  DESKTOP_MENU_BINDINGS,
  DesktopControlState,
  indexDesktopBindings,
  isMenuExitKey,
} from "./desktop.ts";
import { ControlState } from "./state.ts";

const frame = { ship: { x: 310, y: 170 } };
const neutral = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, turn: 0 };

function fresh() {
  return new DesktopControlState(() => true);
}

// A key down as the window delivers it to the held keys; returns whether it newly held the key.
function press(state: DesktopControlState, code: string, repeat = false) {
  return state.keys.down({ code, preventDefault() {}, repeat });
}

describe("desktop binding registration", () => {
  it("resolves keyboard and mouse aliases to the same Use declaration", () => {
    const { keys, mouseButtons } = indexDesktopBindings("flight", DESKTOP_FLIGHT_BINDINGS);
    for (const code of ["Enter", "KeyE", "KeyF"]) {
      expect(keys.get(code)).toBe(DESKTOP_FLIGHT_BINDINGS.use);
    }
    expect(mouseButtons.get(2)).toBe(DESKTOP_FLIGHT_BINDINGS.use);
    expect(mouseButtons.has(1)).toBe(false);
  });

  it("rejects overlapping physical keys and mouse buttons before binding listeners", () => {
    expect(() =>
      indexDesktopBindings("flight", {
        ...DESKTOP_FLIGHT_BINDINGS,
        other: { keys: ["ArrowUp"], trigger: "press" },
      }),
    ).toThrow("Duplicate flight key: ArrowUp");
    expect(() =>
      indexDesktopBindings("flight", {
        ...DESKTOP_FLIGHT_BINDINGS,
        other: { mouseButtons: [0], trigger: "press" },
      }),
    ).toThrow("Duplicate flight mouse button: 0");
  });

  it("keeps the physical menu Exit shortcut out of flight and rejects repeats and conflicts", () => {
    const flight = indexDesktopBindings("flight", DESKTOP_FLIGHT_BINDINGS);
    expect(flight.keys.has("KeyQ")).toBe(false);
    expect(isMenuExitKey({ code: "KeyQ", repeat: false })).toBe(true);
    expect(isMenuExitKey({ code: "KeyQ", repeat: true })).toBe(false);
    expect(isMenuExitKey({ code: "KeyE", repeat: false })).toBe(false);
    expect(() =>
      indexDesktopBindings("menu", {
        ...DESKTOP_MENU_BINDINGS,
        other: { keys: ["KeyQ"], trigger: "held" },
      }),
    ).toThrow("Duplicate menu key: KeyQ");
  });
});

describe("desktop flight controls", () => {
  it.each([
    ["KeyW", "ArrowUp", { x: 0, y: -1 }],
    ["KeyA", "ArrowLeft", { x: -1, y: 0 }],
    ["KeyS", "ArrowDown", { x: 0, y: 1 }],
    ["KeyD", "ArrowRight", { x: 1, y: 0 }],
  ])("makes %s and %s equivalent screen-relative movement without steering", (key, arrow, move) => {
    const state = fresh();
    press(state, key);
    expect(state.sample(frame)).toEqual({ ...neutral, move });
    press(state, arrow);
    state.keys.up({ code: key });
    expect(state.sample(frame)).toEqual({ ...neutral, move });
    state.keys.up({ code: arrow });
    expect(state.sample(frame)).toEqual(neutral);
  });

  it("keeps diagonals normalized and preserves the keyboard throttle modifier", () => {
    const state = fresh();
    press(state, "KeyW");
    press(state, "KeyD");
    const diagonal = state.sample(frame).move;
    expect(diagonal.x).toBeCloseTo(Math.SQRT1_2);
    expect(diagonal.y).toBeCloseTo(-Math.SQRT1_2);
    press(state, "ShiftLeft");
    expect(Math.hypot(...Object.values(state.sample(frame).move))).toBeCloseTo(0.2);
    press(state, "KeyA");
    expect(state.sample(frame).move).toEqual({ x: 0, y: -0.2 });
  });

  it("uses H/L for opposed hull turns without movement or fire", () => {
    const state = fresh();
    press(state, "KeyH");
    expect(state.sample(frame)).toEqual({ ...neutral, turn: -1 });
    press(state, "KeyL");
    expect(state.sample(frame)).toEqual(neutral);
    state.keys.up({ code: "KeyH" });
    expect(state.sample(frame)).toEqual({ ...neutral, turn: 1 });
    state.keys.up({ code: "KeyL" });
    expect(press(state, "KeyJ")).toBe(false);
    expect(press(state, "KeyK")).toBe(false);
    expect(state.sample(frame)).toEqual(neutral);
  });

  it("retains a complete left click for exactly one sample and tracks the held pointer", () => {
    const state = fresh();
    const east = { x: frame.ship.x + 15, y: frame.ship.y };
    state.down(0, 1, east);
    state.up(0, 1);
    expect(state.sample(frame)).toEqual({ ...neutral, aim: { x: 1, y: 0 }, fire: true });
    expect(state.sample(frame)).toEqual(neutral);

    state.down(0, 1, east);
    press(state, "KeyW");
    expect(state.sample(frame)).toEqual({
      ...neutral,
      aim: { x: 1, y: 0 },
      fire: true,
      move: { x: 0, y: -1 },
    });
    state.move(1, { x: frame.ship.x, y: frame.ship.y - 20 });
    expect(state.sample(frame)).toMatchObject({ aim: { x: 0, y: -1 }, fire: true });
    expect(state.sample(frame)).toMatchObject({ aim: { x: 0, y: -1 }, fire: true });
    state.up(0, 1);
    expect(state.sample(frame)).toEqual({ ...neutral, move: { x: 0, y: -1 } });
  });

  it("fires with Space on the nose and right presses never aim or fire", () => {
    const state = fresh();
    state.down(2, 1, { x: 400, y: 100 });
    expect(state.sample(frame)).toEqual(neutral);
    press(state, "Space");
    state.up(2, 1);
    expect(state.sample(frame)).toEqual({ ...neutral, fire: true });
    expect(state.sample(frame)).toEqual({ ...neutral, fire: true });
    state.keys.up({ code: "Space" });
    expect(state.sample(frame)).toEqual(neutral);
    press(state, "Space");
    state.keys.up({ code: "Space" });
    expect(state.sample(frame)).toEqual({ ...neutral, fire: true });
    expect(state.sample(frame)).toEqual(neutral);
  });

  it("rejects blocked input and requires fresh presses after modal, blur or mode reset", () => {
    let accepts = true;
    const state = new DesktopControlState(() => accepts);
    press(state, "KeyW");
    state.down(2, 1, { x: 500, y: 100 });
    accepts = false;
    state.reset();
    press(state, "Space");
    state.down(0, 2, { x: 500, y: 100 });
    expect(state.sample(frame)).toEqual({
      aim: { x: 0, y: 0 },
      fire: false,
      move: { x: 0, y: 0 },
      turn: 0,
    });
    accepts = true;
    state.move(1, { x: 700, y: 100 });
    press(state, "KeyW", true);
    expect(state.sample(frame)).toEqual(neutral);
    state.keys.up({ code: "KeyW" });
    press(state, "KeyW");
    expect(state.sample(frame).move).toEqual({ x: 0, y: -1 });
  });
});

describe("desktop input listeners", () => {
  // EventTarget dispatches the real listeners. The fixture supplies the focused element ancestry
  // that a browser keyboard event would carry to Window.
  class FixtureElement {
    readonly tag: string;
    readonly editable: boolean;
    readonly parent: FixtureElement | undefined;
    constructor(tag: string, editable = false, parent?: FixtureElement) {
      this.tag = tag;
      this.editable = editable;
      this.parent = parent;
    }
    closest(selector: string): FixtureElement | null {
      const selectors = selector.split(",").map((part) => part.trim());
      if (
        selectors.includes(this.tag) ||
        (this.editable && selectors.some((part) => part.startsWith("[contenteditable]")))
      ) {
        return this;
      }
      return this.parent?.closest(selector) ?? null;
    }
  }

  function bind(acceptsPointer?: (event: MouseEvent) => boolean) {
    vi.stubGlobal("Element", FixtureElement);
    const host = new EventTarget();
    const document = Object.assign(new EventTarget(), {
      defaultView: host,
      visibilityState: "visible",
    });
    Object.assign(host, { document });
    const surface = Object.assign(new FixtureElement("canvas"), { ownerDocument: document });
    const controls = new ControlState();
    controls.setUseAvailable(true);
    const accepts = () => controls.accepts();
    const state = new DesktopControlState(accepts);
    const onUse = vi.fn(() => controls.requestUse());
    const binding = bindDesktopInput(
      {
        accepts,
        ...(acceptsPointer ? { acceptsPointer } : {}),
        onModeChange: () => controls.reset(),
        onUse,
        point: () => frame.ship,
        surface: surface as unknown as HTMLElement,
      },
      state,
    );
    onTestFinished(() => {
      binding.dispose();
      vi.unstubAllGlobals();
    });
    const key = (
      type: "keydown" | "keyup",
      code: string,
      target: FixtureElement = surface,
      repeat = false,
      consumed = false,
      flags: Pick<KeyboardEventInit, "altKey" | "ctrlKey" | "metaKey" | "isComposing"> = {},
    ) => {
      const event = new Event(type, { cancelable: true });
      Object.defineProperties(event, {
        code: { value: code },
        repeat: { value: repeat },
        target: { value: target },
      });
      Object.assign(event, flags);
      if (consumed) {
        event.preventDefault();
      }
      host.dispatchEvent(event);
      return event;
    };
    const mouse = (type: "mousedown" | "mouseup", button: number, target = surface) => {
      const event = new Event(type, { cancelable: true });
      Object.defineProperties(event, { button: { value: button }, target: { value: target } });
      host.dispatchEvent(event);
      return event;
    };
    return { binding, controls, document, host, key, mouse, onUse, state, surface };
  }

  it.each(["KeyE", "KeyF", "Enter"])("routes a fresh %s press through Use exactly once", (code) => {
    const { controls, key, onUse, state, surface } = bind();
    expect(key("keydown", code).defaultPrevented).toBe(true);
    expect(onUse).toHaveBeenCalledOnce();
    expect(controls.sample().use).toBe(true);
    expect(controls.sample().use).toBe(false);
    expect(state.sample(frame)).toEqual(neutral);

    key("keydown", code, surface, true);
    key("keydown", code);
    expect(onUse).toHaveBeenCalledOnce();
    expect(controls.sample().use).toBe(false);

    key("keyup", code);
    key("keydown", code, surface, true);
    expect(onUse).toHaveBeenCalledOnce();
    key("keydown", code);
    expect(onUse).toHaveBeenCalledTimes(2);
    expect(controls.sample().use).toBe(true);
  });

  it("leaves a canvas press claimed by Use out of desktop flight", () => {
    const { binding, host, state, surface } = bind((event) => event.clientX !== 50);
    const down = (clientX: number) => {
      const event = new Event("mousedown", { cancelable: true });
      Object.defineProperties(event, {
        button: { value: 0 },
        clientX: { value: clientX },
        target: { value: surface },
      });
      host.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(down(50)).toBe(false);
    expect(binding.active()).toBe(false);
    expect(state.sample(frame)).toEqual(neutral);
    expect(down(100)).toBe(true);
    expect(binding.active()).toBe(true);
    expect(state.sample(frame).fire).toBe(true);
  });

  it("requests Use on fresh right presses only, independent of a held left press", () => {
    const { controls, mouse, onUse, state } = bind();
    mouse("mousedown", 0);
    expect(mouse("mousedown", 2).defaultPrevented).toBe(true);
    expect(controls.sample().use).toBe(true);
    mouse("mousedown", 2);
    expect(onUse).toHaveBeenCalledOnce();
    expect(controls.sample().use).toBe(false);
    expect(state.sample(frame).fire).toBe(true);
    mouse("mouseup", 0);
    expect(state.sample(frame)).toEqual(neutral);
    mouse("mouseup", 2);
    mouse("mousedown", 2);
    expect(onUse).toHaveBeenCalledTimes(2);
    expect(controls.sample().use).toBe(true);
    expect(state.sample(frame)).toEqual(neutral);
  });

  it("does not reroute a foreground-owned key and drops a pending click on cancellation", () => {
    const { controls, host, key, mouse, onUse, state, surface } = bind();
    for (const code of ["Enter", "KeyE", "KeyF", "KeyH", "KeyL", "Space"]) {
      key("keydown", code, surface, false, true);
    }
    mouse("mousedown", 0);
    mouse("mouseup", 0);
    host.dispatchEvent(new Event("pointercancel"));
    expect(state.sample(frame)).toEqual(neutral);
    expect(controls.sample().use).toBe(false);
    expect(onUse).not.toHaveBeenCalled();
  });

  it("leaves focused native buttons and editable elements alone and rejects modal input", () => {
    const { binding, controls, key, onUse, state } = bind();
    const buttonContent = new FixtureElement("span", false, new FixtureElement("button"));
    const editor = new FixtureElement("div", true);
    for (const target of [buttonContent, editor]) {
      expect(key("keydown", "Enter", target).defaultPrevented).toBe(false);
      expect(key("keydown", "KeyE", target).defaultPrevented).toBe(false);
    }
    expect(binding.active()).toBe(false);
    expect(onUse).not.toHaveBeenCalled();

    controls.openModal();
    for (const code of ["Enter", "KeyW", "Space"]) {
      expect(key("keydown", code).defaultPrevented).toBe(false);
    }
    controls.closeModal();
    expect(state.sample(frame)).toEqual(neutral);
    expect(controls.sample().use).toBe(false);
    expect(onUse).not.toHaveBeenCalled();
    key("keydown", "Enter");
    expect(onUse).toHaveBeenCalledOnce();
    expect(controls.sample().use).toBe(true);
  });

  it("leaves modified shortcuts and composition native while still releasing held keys", () => {
    const { binding, key, onUse, state, surface } = bind();
    for (const flags of [
      { altKey: true },
      { ctrlKey: true },
      { metaKey: true },
      { isComposing: true },
    ]) {
      expect(key("keydown", "KeyF", surface, false, false, flags).defaultPrevented).toBe(false);
    }
    expect(binding.active()).toBe(false);
    expect(onUse).not.toHaveBeenCalled();

    key("keydown", "KeyW");
    expect(state.sample(frame).move).toEqual({ x: 0, y: -1 });
    key("keyup", "KeyW", new FixtureElement("input"), false, false, { ctrlKey: true });
    expect(state.sample(frame)).toEqual(neutral);
  });

  it("retains continuous keyboard flight through Use and clears held input on reset and disposal", () => {
    const { binding, controls, document, host, key, onUse, state, surface } = bind();
    const flying = { ...neutral, fire: true, move: { x: 0, y: -0.2 }, turn: -1 };
    for (const code of ["KeyW", "ShiftLeft", "KeyH", "Space"]) {
      expect(key("keydown", code).defaultPrevented).toBe(true);
    }
    expect(state.sample(frame)).toEqual(flying);
    expect(controls.sample().use).toBe(false);
    key("keydown", "KeyE");
    expect(controls.sample().use).toBe(true);
    expect(state.sample(frame)).toEqual(flying);

    document.dispatchEvent(new Event("visibilitychange"));
    expect(state.sample(frame)).toEqual(flying);
    host.dispatchEvent(new Event("pagehide"));
    expect(state.sample(frame)).toEqual(neutral);
    key("keydown", "KeyW");
    key("keydown", "Space");
    expect(state.sample(frame)).toEqual({ ...neutral, fire: true, move: { x: 0, y: -1 } });
    document.visibilityState = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    expect(state.sample(frame)).toEqual(neutral);
    key("keydown", "KeyE", surface, true);
    expect(onUse).toHaveBeenCalledOnce();
    key("keydown", "KeyE");
    expect(onUse).toHaveBeenCalledTimes(2);
    expect(controls.sample().use).toBe(true);

    key("keydown", "Space");
    host.dispatchEvent(new Event("blur"));
    expect(state.sample(frame)).toEqual(neutral);
    key("keydown", "KeyW");
    key("keydown", "Space");
    expect(state.sample(frame)).toEqual({ ...neutral, fire: true, move: { x: 0, y: -1 } });
    binding.dispose();
    expect(state.sample(frame)).toEqual(neutral);
    for (const code of ["Enter", "KeyW", "Space"]) {
      expect(key("keydown", code).defaultPrevented).toBe(false);
    }
    expect(state.sample(frame)).toEqual(neutral);
    expect(onUse).toHaveBeenCalledTimes(2);
  });

  it("fires once for a first Space press however often it repeats, then holds fire while held", () => {
    const { key, state } = bind();
    expect(key("keydown", "Space").defaultPrevented).toBe(true);
    for (let repeat = 0; repeat < 3; repeat++) {
      // The Kit prevents an admitted repeat's default too.
      expect(key("keydown", "Space", undefined, true).defaultPrevented).toBe(true);
    }
    key("keyup", "Space");
    expect(state.sample(frame)).toEqual({ ...neutral, fire: true });
    expect(state.sample(frame)).toEqual(neutral);
    // A repeat whose first press was cleared revives nothing.
    key("keydown", "Space", undefined, true);
    expect(state.sample(frame)).toEqual(neutral);
    key("keydown", "Space");
    expect(state.sample(frame)).toEqual({ ...neutral, fire: true });
    expect(state.sample(frame)).toEqual({ ...neutral, fire: true });
  });

  it("keeps held thrust as focus moves to a control and releases it in text entry or on blur", () => {
    const { binding, document, host, key, state } = bind();
    const focus = (target: FixtureElement) => {
      const event = new Event("focusin");
      Object.defineProperty(event, "target", { value: target });
      document.dispatchEvent(event);
    };
    key("keydown", "KeyW");
    key("keydown", "ShiftLeft");
    const thrust = { ...neutral, move: { x: 0, y: -0.2 } };
    focus(new FixtureElement("button"));
    expect(state.sample(frame)).toEqual(thrust);
    expect(binding.active()).toBe(true);
    // A key down on the focused button is the button's, and the held thrust stays.
    expect(key("keydown", "KeyD", new FixtureElement("button")).defaultPrevented).toBe(false);
    expect(state.sample(frame)).toEqual(thrust);
    focus(new FixtureElement("input"));
    expect(state.sample(frame)).toEqual(neutral);
    key("keydown", "KeyW");
    expect(state.sample(frame).move).toEqual({ x: 0, y: -1 });
    host.dispatchEvent(new Event("blur"));
    expect(state.sample(frame)).toEqual(neutral);
  });

  it("gesture probe: taps, holds, drags, cancels and keys drive flight state and one Use per fresh press", () => {
    const { binding, controls, host, key, mouse, onUse, state, surface } = bind();
    const send = (type: string, properties: Record<string, unknown> = {}) => {
      const event = new Event(type, { cancelable: true });
      Object.defineProperties(
        event,
        Object.fromEntries(
          Object.entries({ target: surface, ...properties }).map(([name, value]) => [
            name,
            { value },
          ]),
        ),
      );
      host.dispatchEvent(event);
      return event;
    };
    // A left tap fires for one sample; a left hold or drag fires while it lasts.
    send("pointerdown", { pointerType: "mouse" });
    mouse("mousedown", 0);
    mouse("mouseup", 0);
    expect(state.sample(frame).fire).toBe(true);
    expect(state.sample(frame)).toEqual(neutral);
    mouse("mousedown", 0);
    for (let step = 0; step < 3; step++) {
      send("mousemove");
      expect(state.sample(frame).fire).toBe(true);
    }
    mouse("mouseup", 0);
    expect(state.sample(frame)).toEqual(neutral);
    expect(onUse).not.toHaveBeenCalled();
    // The right-button Use shortcut requests Use once per fresh press, however long it is held.
    mouse("mousedown", 2);
    send("mousemove");
    send("mousemove");
    mouse("mouseup", 2);
    expect(onUse).toHaveBeenCalledOnce();
    expect(controls.sample().use).toBe(true);
    expect(controls.sample().use).toBe(false);
    // A cancelled press leaves nothing held and requests nothing.
    mouse("mousedown", 0);
    send("pointercancel");
    expect(state.sample(frame)).toEqual(neutral);
    mouse("mouseup", 0);
    // A touch press hands play to the touch controls without input of its own.
    send("pointerdown", { pointerType: "touch" });
    expect([binding.active(), binding.touchActive()]).toEqual([false, true]);
    expect(state.sample(frame)).toEqual(neutral);
    // The Use key requests once per fresh press and never on a repeat; flight keys hold.
    key("keydown", "KeyE");
    key("keydown", "KeyE", surface, true);
    key("keyup", "KeyE");
    key("keydown", "KeyW");
    expect(state.sample(frame).move).toEqual({ x: 0, y: -1 });
    key("keyup", "KeyW");
    expect(state.sample(frame)).toEqual(neutral);
    expect(onUse).toHaveBeenCalledTimes(2);
  });
});
