import { afterEach, describe, expect, it, vi } from "vitest";

import { markerFootprints, trackFootprintMotion } from "./markerFootprints.ts";

/** A page host whose layout reads are counted, with the observers a browser gives it. */
function page() {
  const reads = { count: 0 };
  let pending: Partial<MutationRecord>[] = [];
  const listeners = new Map<string, (event: unknown) => void>();
  const measured = (className: string) => ({
    className,
    closest: (selector: string) => (selector.split(",").includes(`.${className}`) ? {} : null),
    getAttribute: () => null,
    getBoundingClientRect: () => {
      reads.count++;
      return { height: 20, left: 10, top: 10, width: 40, x: 10, y: 10 };
    },
    getClientRects: () => {
      reads.count++;
      return [{}];
    },
  });
  const pill = measured("ada-status");
  const marker = measured("ada-penny-markers");
  vi.stubGlobal("getComputedStyle", () => {
    reads.count++;
    return { display: "block", getPropertyValue: () => "1", opacity: "1", visibility: "visible" };
  });
  const view = {
    MutationObserver: class {
      observe(): void {}
      takeRecords(): Partial<MutationRecord>[] {
        const records = pending;
        pending = [];
        return records;
      }
    },
    addEventListener: () => {},
    getComputedStyle: () => getComputedStyle({} as Element),
  };
  const host = {
    addEventListener: (name: string, listener: (event: unknown) => void) =>
      listeners.set(name, listener),
    getBoundingClientRect: () => {
      reads.count++;
      return { left: 0, top: 0, x: 0, y: 0 };
    },
    ownerDocument: { defaultView: view, documentElement: { getAttribute: () => null } },
  } as unknown as HTMLElement;
  const doc = { querySelectorAll: () => [pill] } as unknown as Document;
  return {
    doc,
    host,
    listeners,
    marker,
    mutate: (record: object) => pending.push(record as Partial<MutationRecord>),
    pill,
    reads,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("marker footprints over frames where nothing moved", () => {
  it("reads layout once and then not at all", () => {
    const f = page();
    const first = markerFootprints(f.doc, f.host);
    const after = f.reads.count;
    expect(after).toBeGreaterThan(0);
    for (let frame = 0; frame < 60; frame++) {
      expect(markerFootprints(f.doc, f.host)).toEqual(first);
    }
    expect(f.reads.count).toBe(after);
  });

  it("returns a list the caller can add to without changing the next frame's", () => {
    const f = page();
    markerFootprints(f.doc, f.host).push({ height: 1, width: 1, x: 0, y: 0 });
    expect(markerFootprints(f.doc, f.host)).toHaveLength(1);
  });

  it("measures again after a change that can move a footprint", () => {
    const f = page();
    markerFootprints(f.doc, f.host);
    const after = f.reads.count;
    f.mutate({ attributeName: "hidden", target: f.pill, type: "attributes" });
    markerFootprints(f.doc, f.host);
    expect(f.reads.count).toBeGreaterThan(after);
  });

  it.each([
    ["a moved marker", "marker", { attributeName: "style", type: "attributes" }],
    ["a meter value", "pill", { attributeName: "aria-valuenow", type: "attributes" }],
    ["the flight coordinates", "pill", { attributeName: "data-x", type: "attributes" }],
    ["a portrait frame", "pill", { attributeName: "data-frame", type: "attributes" }],
  ] as const)("keeps its reading through %s", (_name, target, record) => {
    const f = page();
    markerFootprints(f.doc, f.host);
    const after = f.reads.count;
    f.mutate({ ...record, target: f[target] });
    markerFootprints(f.doc, f.host);
    expect(f.reads.count).toBe(after);
  });

  it("keeps its reading through a new portrait background", () => {
    const f = page();
    markerFootprints(f.doc, f.host);
    const after = f.reads.count;
    f.pill.getAttribute = (() =>
      "background: url(b.png) 0px 0px / 10px; background-position-x: -8px; width: 4px;") as never;
    f.mutate({
      attributeName: "style",
      oldValue: "background: url(a.png) 0px 0px / 10px; background-position-x: 0px; width: 4px;",
      target: f.pill,
      type: "attributes",
    });
    markerFootprints(f.doc, f.host);
    expect(f.reads.count).toBe(after);
  });

  it("keeps its reading through a shield colour pulse, not through another style change", () => {
    const f = page();
    markerFootprints(f.doc, f.host);
    const after = f.reads.count;
    let style = "--shield-mark: #fff; left: 1px;";
    f.pill.getAttribute = (() => style) as never;
    f.mutate({
      attributeName: "style",
      oldValue: "--shield-mark: #000; left: 1px;",
      target: f.pill,
      type: "attributes",
    });
    markerFootprints(f.doc, f.host);
    expect(f.reads.count).toBe(after);
    style = "--shield-mark: #fff; left: 2px;";
    f.mutate({
      attributeName: "style",
      oldValue: "--shield-mark: #fff; left: 1px;",
      target: f.pill,
      type: "attributes",
    });
    markerFootprints(f.doc, f.host);
    expect(f.reads.count).toBeGreaterThan(after);
  });

  it("measures every frame while a tracked animation runs, and stops when it ends", async () => {
    const f = page();
    markerFootprints(f.doc, f.host);
    let finish = () => {};
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    trackFootprintMotion({ finished } as unknown as Animation);
    let before = f.reads.count;
    markerFootprints(f.doc, f.host);
    expect(f.reads.count).toBeGreaterThan(before);
    finish();
    await finished;
    await Promise.resolve();
    markerFootprints(f.doc, f.host);
    before = f.reads.count;
    markerFootprints(f.doc, f.host);
    expect(f.reads.count).toBe(before);
  });
});
