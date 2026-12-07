import { afterEach, expect, it, vi } from "vitest";

import { createFpsCounter } from "./fpsCounter.ts";

afterEach(() => {
  vi.useRealTimers();
});

it("shows rounded FPS, preserves an active interval, and removes the readout on disposal", () => {
  vi.useFakeTimers();
  const element = {
    className: "",
    hidden: false,
    ownerDocument: { defaultView: { clearInterval, setInterval } },
    remove: vi.fn(),
    setAttribute: vi.fn(),
    textContent: "",
  };
  const host = { append: vi.fn(), ownerDocument: { createElement: () => element } };
  const sample = vi.fn(() => 59.6);
  const { dispose, readout, set } = createFpsCounter(host as unknown as HTMLElement, sample);

  expect(host.append).toHaveBeenCalledExactlyOnceWith(readout);
  expect(element.className).toBe("ada-fps");
  expect(element.setAttribute).toHaveBeenCalledExactlyOnceWith("aria-hidden", "true");
  expect(element.hidden).toBe(true);
  vi.advanceTimersByTime(500);
  expect(sample).not.toHaveBeenCalled();

  set(true);
  expect(element.hidden).toBe(false);
  expect(element.textContent).toBe("60 FPS");
  vi.advanceTimersByTime(250);
  set(true);
  expect(sample).toHaveBeenCalledOnce();
  sample.mockReturnValue(47.4);
  vi.advanceTimersByTime(250);
  expect(sample).toHaveBeenCalledTimes(2);
  expect(element.textContent).toBe("47 FPS");

  set(false);
  expect(element.hidden).toBe(true);
  vi.advanceTimersByTime(500);
  expect(sample).toHaveBeenCalledTimes(2);
  set(true);
  expect(sample).toHaveBeenCalledTimes(3);
  dispose();
  set(true);
  vi.advanceTimersByTime(500);
  expect(sample).toHaveBeenCalledTimes(3);
  expect(element.hidden).toBe(true);
  expect(element.remove).toHaveBeenCalledOnce();
});
