import type { EdgeBox } from "@andornaut/game-kit/runtime/rect";
import { NO_INSETS } from "@andornaut/game-kit/runtime/view/playView";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NOTCH_VIEW } from "../testing/deviceViews.ts";
import { playLayout, VIEW_SCALE_EVENT, viewProperties } from "./layout/core/index.ts";
import { markerFootprints, trackFootprintMotion } from "./markerFootprints.ts";

/** A page host whose layout reads are counted, with the observers a browser gives it. */
function page() {
  const reads = { count: 0 };
  let pending: Partial<MutationRecord>[] = [];
  const listeners = new Map<string, (event: unknown) => void>();
  const viewListeners = new Map<string, () => void>();
  const hostAt = { left: 0, top: 0 };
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
    addEventListener: (name: string, listener: () => void) => viewListeners.set(name, listener),
    getComputedStyle: () => getComputedStyle({} as Element),
  };
  const host = {
    addEventListener: (name: string, listener: (event: unknown) => void) =>
      listeners.set(name, listener),
    getBoundingClientRect: () => {
      reads.count++;
      return { left: hostAt.left, top: hostAt.top, x: hostAt.left, y: hostAt.top };
    },
    ownerDocument: { defaultView: view, documentElement: { getAttribute: () => null } },
  } as unknown as HTMLElement;
  const doc = { querySelectorAll: () => [pill] } as unknown as Document;
  return {
    doc,
    host,
    hostAt,
    listeners,
    marker,
    mutate: (record: object) => pending.push(record as Partial<MutationRecord>),
    pill,
    reads,
    viewListeners,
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

  it("reads again when the notched view's insets arrive, by each way they are reported", () => {
    const size = { height: NOTCH_VIEW.viewport.height, width: NOTCH_VIEW.viewport.width };
    const properties = (insets: EdgeBox) =>
      viewProperties(playLayout(insets, size))
        .map(([name, value]) => `${name}: ${value};`)
        .join(" ");
    const plain = properties(NO_INSETS);
    const notched = properties(NOTCH_VIEW.cssInsets);
    // The insets change the view properties, so the view-scale bridge writes them on the host
    // and sends the view-scale event.
    expect(notched).not.toBe(plain);
    const reports: readonly ((f: ReturnType<typeof page>) => void)[] = [
      (f) => f.viewListeners.get(VIEW_SCALE_EVENT)!(),
      (f) => f.viewListeners.get("resize")!(),
      (f) => {
        Object.assign(f.host, { closest: () => null, getAttribute: () => notched });
        f.mutate({ attributeName: "style", oldValue: plain, target: f.host, type: "attributes" });
      },
    ];
    for (const report of reports) {
      const f = page();
      const [before] = markerFootprints(f.doc, f.host);
      const after = f.reads.count;
      f.hostAt.left = NOTCH_VIEW.cssInsets.left;
      markerFootprints(f.doc, f.host);
      expect(f.reads.count).toBe(after);
      report(f);
      const [moved] = markerFootprints(f.doc, f.host);
      expect(f.reads.count).toBeGreaterThan(after);
      expect(moved!.x).toBe(before!.x - NOTCH_VIEW.cssInsets.left);
    }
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
