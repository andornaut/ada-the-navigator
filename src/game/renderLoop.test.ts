import { expect, it, vi } from "vitest";

import { setRendering } from "./renderLoop.ts";

function game() {
  const calls: string[] = [];
  type Step = (time: number, delta: number) => void;
  const step = vi.fn<Step>(() => calls.push("render"));
  const subject = {
    headlessStep: vi.fn<Step>(() => calls.push("headless")),
    loop: { callback: step },
    step,
  };
  return { calls, scene: { mapCoversFlight: vi.fn(() => false) }, subject };
}

it("runs headless frames while rendering is off and full frames once it is back on", () => {
  const { calls, scene, subject } = game();
  setRendering(subject, scene, false);
  subject.loop.callback(0, 16);
  subject.loop.callback(16, 16);
  setRendering(subject, scene, true);
  subject.loop.callback(32, 16);
  expect(calls).toEqual(["headless", "headless", "render"]);
  expect(subject.headlessStep).toHaveBeenLastCalledWith(16, 16);
  expect(subject.step).toHaveBeenLastCalledWith(32, 16);
});

it("picks up map taps between steps, including the first frame after closing", () => {
  const { calls, scene, subject } = game();
  setRendering(subject, scene, true);
  const frame = subject.loop.callback;
  frame(0, 16);
  scene.mapCoversFlight.mockReturnValue(true);
  frame(16, 16);
  frame(32, 16);
  scene.mapCoversFlight.mockReturnValue(false);
  frame(48, 16);
  expect(calls).toEqual(["render", "headless", "headless", "render"]);
  expect(subject.step).toHaveBeenLastCalledWith(48, 16);
});

it("keeps the same loop callback while the setting is unchanged", () => {
  const { scene, subject } = game();
  setRendering(subject, scene, false);
  const headless = subject.loop.callback;
  setRendering(subject, scene, false);
  expect(subject.loop.callback).toBe(headless);
  setRendering(subject, scene, true);
  const render = subject.loop.callback;
  setRendering(subject, scene, true);
  expect(subject.loop.callback).toBe(render);
  expect(render).not.toBe(headless);
});
