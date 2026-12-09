import { afterEach, expect, it, vi } from "vitest";

import { Element, FixtureDocument } from "../hudDisc.fixture.ts";
import { ADA_ACTION_HOLD_MS, adaActions, createAdaActionRoot } from "./actionRoot.ts";
import { enterPressView } from "./pressScope.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(ready = () => true) {
  const document = new FixtureDocument();
  vi.stubGlobal("document", document);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
  const root = new Element(document);
  root.connected = true;
  const actions = createAdaActionRoot(
    { required: { ready, subscribe: () => () => {} } },
    root as unknown as HTMLElement,
  );
  const control = new Element(document, "button");
  root.append(control);
  const activate = vi.fn();
  const unbind = actions.bind(
    { activate, available: () => true },
    control as unknown as HTMLElement,
  );
  const available = () =>
    actions.resolveHold(control as unknown as HTMLElement)?.available() ?? false;
  return { actions, activate, available, control, document, root, unbind };
}

it("resolves a bound control with Ada's one 500 ms hold rule", () => {
  const { actions, activate, control } = setup();
  expect(ADA_ACTION_HOLD_MS).toBe(500);
  const held = actions.resolveHold(control as unknown as HTMLElement)!;
  expect(held.rule.holdMs).toBe(500);
  expect(held.available()).toBe(true);
  held.activate();
  expect(activate).toHaveBeenCalledOnce();
  actions.dispose();
});

it("fences presses until the required resources are ready", () => {
  let ready = false;
  const { actions, available } = setup(() => ready);
  expect(actions.guard.gate.accepts()).toBe(false);
  expect(available()).toBe(false);
  ready = true;
  expect(actions.guard.gate.accepts()).toBe(true);
  expect(available()).toBe(true);
  actions.dispose();
});

it("admits only controls in the press scope's current view", () => {
  const { actions, available, document, root } = setup();
  const dialog = new Element(document);
  root.append(dialog);
  const leave = enterPressView(root as unknown as HTMLElement, dialog as unknown as HTMLElement);
  expect(available()).toBe(false);
  leave();
  expect(available()).toBe(true);
  actions.dispose();
});

it("finds the live root that owns an element, and none once it is disposed", () => {
  const { actions, control, unbind } = setup();
  expect(adaActions(control as unknown as HTMLElement)).toBe(actions);
  unbind();
  expect(actions.resolveHold(control as unknown as HTMLElement)).toBeNull();
  actions.dispose();
  expect(() => adaActions(control as unknown as HTMLElement)).toThrow("No live action root");
});
