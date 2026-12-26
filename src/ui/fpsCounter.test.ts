import { FPS_READOUT_CLASS } from "@andornaut/game-kit/runtime/web/ui/dom/fpsReadout";
import { afterEach, expect, it, vi } from "vitest";

import { FPS_READOUT } from "../data/layout.ts";
import { createFpsCounter, FPS_IDLE_TEXT } from "./fpsCounter.ts";
import { UNLISTED_COLOURS } from "./layout/core/index.ts";

afterEach(() => {
  vi.useRealTimers();
});

function fixture() {
  const properties = new Map<string, string>();
  const element = {
    className: "",
    hidden: false,
    remove: vi.fn(),
    setAttribute: vi.fn(),
    style: {
      getPropertyValue: (name: string) => properties.get(name) ?? "",
      setProperty: (name: string, value: string) => properties.set(name, value),
    },
    textContent: "",
  };
  const documentElement = { append: vi.fn() };
  const document = {
    createElement: () => element,
    defaultView: { clearInterval, setInterval },
    documentElement,
  };
  return { document, documentElement, element, properties };
}

it("mounts the Kit readout after the page body with Ada's panel, text and type", () => {
  const f = fixture();
  createFpsCounter(() => 60, f.document as unknown as Document).dispose();
  // The Kit appends it to <html>, outside the turned frame; ui.css places it.
  expect(f.documentElement.append).toHaveBeenCalledExactlyOnceWith(f.element);
  expect(f.element.className).toBe(FPS_READOUT_CLASS);
  expect(f.element.setAttribute).toHaveBeenCalledExactlyOnceWith("aria-hidden", "true");
  expect(Object.fromEntries(f.properties)).toEqual({
    "--ui-fps-readout-font-family": FPS_READOUT.fontFamily,
    "--ui-fps-readout-panel": UNLISTED_COLOURS.fpsPanel.toLowerCase(),
    "--ui-fps-readout-text": UNLISTED_COLOURS.pageText.toLowerCase(),
    "--ui-text-label-line-height": String(FPS_READOUT.label.lineHeight),
    "--ui-text-label-size": String(FPS_READOUT.label.size),
    "--ui-text-label-weight": String(FPS_READOUT.label.weight),
  });
});

it("shows rounded FPS, preserves an active interval, and removes the readout on disposal", () => {
  vi.useFakeTimers();
  const f = fixture();
  const sample = vi.fn(() => 59.6);
  const { dispose, setVisible } = createFpsCounter(sample, f.document as unknown as Document);
  expect(f.element.hidden).toBe(true);
  vi.advanceTimersByTime(500);
  expect(sample).not.toHaveBeenCalled();

  setVisible(true);
  expect(f.element.hidden).toBe(false);
  expect(f.element.textContent).toBe("60 FPS");
  vi.advanceTimersByTime(250);
  setVisible(true);
  expect(sample).toHaveBeenCalledOnce();
  sample.mockReturnValue(47.4);
  vi.advanceTimersByTime(250);
  expect(sample).toHaveBeenCalledTimes(2);
  expect(f.element.textContent).toBe("47 FPS");

  setVisible(false);
  expect(f.element.hidden).toBe(true);
  vi.advanceTimersByTime(500);
  expect(sample).toHaveBeenCalledTimes(2);
  setVisible(true);
  expect(sample).toHaveBeenCalledTimes(3);
  dispose();
  setVisible(true);
  vi.advanceTimersByTime(500);
  expect(sample).toHaveBeenCalledTimes(3);
  expect(f.element.hidden).toBe(true);
  expect(f.element.remove).toHaveBeenCalledOnce();
});

it("shows Idle at once while the loop sleeps and the rate again on waking", () => {
  vi.useFakeTimers();
  const f = fixture();
  const sample = vi.fn(() => 60);
  const counter = createFpsCounter(sample, f.document as unknown as Document);
  counter.setVisible(true);
  expect(sample).toHaveBeenCalledOnce();

  counter.setLoopState("idle");
  expect(f.element.hidden).toBe(false);
  expect(f.element.textContent).toBe(FPS_IDLE_TEXT);
  sample.mockReturnValue(1);
  vi.advanceTimersByTime(5_000);
  expect(f.element.textContent).toBe(FPS_IDLE_TEXT);
  expect(sample).toHaveBeenCalledOnce();

  counter.setLoopState("running");
  expect(f.element.textContent).toBe("1 FPS");
  expect(sample).toHaveBeenCalledTimes(2);
  counter.dispose();
});

it("keeps its last rate while the page is hidden", () => {
  vi.useFakeTimers();
  const f = fixture();
  const sample = vi.fn(() => 58);
  const counter = createFpsCounter(sample, f.document as unknown as Document);
  counter.setVisible(true);
  counter.setLoopState("hidden");
  sample.mockReturnValue(3);
  vi.advanceTimersByTime(5_000);
  expect(f.element.textContent).toBe("58 FPS");
  expect(sample).toHaveBeenCalledOnce();
  counter.dispose();
});

it("shows Idle when first shown on a sleeping loop", () => {
  vi.useFakeTimers();
  const f = fixture();
  const sample = vi.fn(() => 42);
  const counter = createFpsCounter(sample, f.document as unknown as Document);
  counter.setLoopState("idle");
  expect(f.element.hidden).toBe(true);
  counter.setVisible(true);
  expect(f.element.textContent).toBe(FPS_IDLE_TEXT);
  counter.dispose();
});
