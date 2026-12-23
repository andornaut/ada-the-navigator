import { afterEach, expect, it, vi } from "vitest";

import { VIEW_SCALE_EVENT } from "../layout/core/index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it("holds between view changes and rises on a resize or a view-scale change", async () => {
  const listeners = new Map<string, () => void>();
  vi.stubGlobal("addEventListener", (name: string, listener: () => void) =>
    listeners.set(name, listener),
  );
  const { viewEpoch } = await import("./viewEpoch.ts");
  const first = viewEpoch();
  expect(viewEpoch()).toBe(first);
  listeners.get("resize")!();
  const resized = viewEpoch();
  expect(resized).toBeGreaterThan(first);
  listeners.get(VIEW_SCALE_EVENT)!();
  expect(viewEpoch()).toBeGreaterThan(resized);
});

it("rises on every call where nothing can report a view change", async () => {
  const { viewEpoch } = await import("./viewEpoch.ts");
  expect(viewEpoch()).toBeLessThan(viewEpoch());
});
