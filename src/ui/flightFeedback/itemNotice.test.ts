import { afterEach, describe, expect, it, vi } from "vitest";

import paints from "../../../public/art/ship-paint.json";
import { CONTENT } from "../../data/content.ts";
import { ECONOMY } from "../../data/economy.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { SHIPPED_SHIP_SOURCES } from "../../testing/shippedShipSources.ts";
import {
  createItemNotices,
  gainNotice,
  NOTICE_ACCENTS,
  noticeDestination,
  noticeLanding,
  NoticeQueue,
} from "./itemNotice.ts";

const LABELS = CONTENT.labels;
const notice = (gain: Parameters<typeof gainNotice>[2]) => gainNotice(LABELS, undefined, gain);
const ammo = notice({ added: 1, kind: "ammo", weapon: "rapidMissile" });
const holodisk = notice({ kind: "holodisk" });
const parts = notice({ aboard: { kind: "carrying", name: "Spare parts" }, kind: "aboard" });

// Steps a queue in 10 ms frames and records each phase's first frame time.
function timeline(queue: NoticeQueue, until: number) {
  const starts: [string, string, number][] = [];
  let key = "";
  for (let at = 0; at <= until; at += 10) {
    const frame = queue.advance(at === 0 ? 0 : 10, true);
    const now = frame ? `${frame.notice.key}:${frame.phase}` : "";
    if (now !== key) {
      key = now;
      if (frame) {
        starts.push([frame.notice.key, frame.phase, at]);
      }
    }
  }
  return starts;
}

describe("item notice wording", () => {
  it("shows a paint scheme's heading-48 shop swatch as its icon, rimmed in its top colour", () => {
    const sources = SHIPPED_SHIP_SOURCES!;
    const swatch = (scheme: string) => sources.ship(scheme, 48)?.url;
    for (const scheme of ECONOMY.paintOrder) {
      const paint = gainNotice(LABELS, swatch, { kind: "paint", scheme: scheme as "cobalt" });
      expect(paint.icon).toEqual({ vector: swatch(scheme) });
      expect(paint.icon).not.toEqual({ vector: uiIconUrl("icon-shop-ship-paint") });
      // The swatch draws the scheme's top and its wing-tip accent.
      const svg = sources.ship(scheme, 48)!.svg;
      const colours = paints.schemes.find(({ id }) => id === scheme)!;
      expect(svg).toContain(`fill="${colours.top}"`);
      expect(svg).toContain(`fill="${colours.accent}"`);
      expect(paint.accent).toBe(ECONOMY.paints[scheme]!.top);
    }
    // Until the materials load, the roller stands in.
    expect(gainNotice(LABELS, () => undefined, { kind: "paint", scheme: "cobalt" }).icon).toEqual({
      vector: uiIconUrl("icon-shop-ship-paint"),
    });
  });

  it("gives each gain Art's icon, accent and landing place", () => {
    expect(NOTICE_ACCENTS).toEqual({
      cargo: "#feae34",
      holodisk: "#e868c8",
      tow: "#b8bfc9",
      weapon: "#bfa06f",
    });
    expect([holodisk.accent, parts.accent, ammo.accent]).toEqual(["#e868c8", "#feae34", "#bfa06f"]);
    expect(notice({ kind: "weapon", weapon: "phaser" }).accent).toBe("#bfa06f");
    expect([holodisk.kind, holodisk.icon, holodisk.target]).toEqual([
      "holodisk",
      { sprite: "icon-holodisk-20" },
      { kind: "none" },
    ]);
    expect([parts.kind, parts.icon, parts.target]).toEqual([
      "cargo",
      { sprite: "icon-cargo-20" },
      { kind: "cargo" },
    ]);
    const tow = notice({ aboard: { kind: "towing", name: "Pod" }, kind: "aboard" });
    expect([tow.kind, tow.icon, tow.accent]).toEqual(["tow", { sprite: "icon-tow-20" }, "#b8bfc9"]);
    expect(ammo.kind).toBe("weapon");
    expect("mask" in ammo.icon && ammo.icon.mask).toContain("rapidMissile");
    expect(ammo.target).toEqual({ kind: "weapon", weapon: "rapidMissile" });
  });

  it("retains levels only on level-specific gains", () => {
    const upgrades = [
      notice({ kind: "level", level: 4, track: "shield" }),
      notice({ kind: "level", level: 2, track: "engine" }),
      notice({ kind: "weaponLevel", level: 3, weapon: "phaser" }),
    ];
    expect(upgrades.map(({ level }) => level)).toEqual([4, 2, 3]);
    expect(
      [ammo, parts, notice({ kind: "weapon", weapon: "phaser" })].map(({ level }) => level),
    ).toEqual([undefined, undefined, undefined]);
  });
});

describe("item notice timeline", () => {
  it("fades every notice in and out over 150 in place under reduced motion", () => {
    const queue = new NoticeQueue(() => true);
    queue.push(parts);
    expect(timeline(queue, 1600)).toEqual([
      [parts.key, "appear", 0],
      [parts.key, "hold", 150],
      [parts.key, "fade", 1350],
    ]);
    expect(queue.landed).toEqual([]);
  });

  it("queues gains one at a time, the next 120 after one lands, each holding 600 while others wait", () => {
    const queue = new NoticeQueue(() => false);
    queue.push(parts);
    queue.push(holodisk);
    queue.push(ammo);
    const starts = timeline(queue, 5000).filter(
      ([, phase]) => phase === "appear" || phase === "hold",
    );
    expect(starts).toEqual([
      [parts.key, "appear", 0],
      [parts.key, "hold", 180],
      // Every notice fades in place before the next starts.
      [holodisk.key, "appear", 1200],
      [holodisk.key, "hold", 1380],
      // The last notice holds the full 1200.
      [ammo.key, "appear", 2400],
      [ammo.key, "hold", 2580],
    ]);
  });

  it("ends a hold at 600 when a gain queues during it, or at once past 600", () => {
    const early = new NoticeQueue(() => false);
    early.push(parts);
    early.advance(180 + 200, true);
    early.push(holodisk);
    expect(early.advance(399, true)?.phase).toBe("hold");
    expect(early.advance(1, true)?.phase).toBe("fade");
    const late = new NoticeQueue(() => false);
    late.push(parts);
    late.advance(180 + 900, true);
    late.push(holodisk);
    expect(late.advance(0, true)?.phase).toBe("fade");
  });

  it("merges an identical gain into a waiting or holding notice, restarting the hold", () => {
    const queue = new NoticeQueue(() => false);
    queue.push(ammo);
    queue.advance(180 + 1000, true);
    queue.push(notice({ added: 1, kind: "ammo", weapon: "rapidMissile" }));
    const frame = queue.advance(0, true);
    expect([frame?.count, frame?.phase, frame?.progress]).toEqual([2, "hold", 0]);
    expect(queue.advance(1199, true)?.phase).toBe("hold");
    queue.push(holodisk);
    queue.push(holodisk);
    expect(queue.advance(1, true)?.phase).toBe("fade");
    // Once the fade starts an identical gain queues a new notice.
    queue.push(ammo);
    const after = timeline(queue, 3000).filter(([, phase]) => phase === "appear");
    expect(after.map(([key]) => key)).toEqual([holodisk.key, ammo.key]);
  });

  it("pauses while play is covered and clears on leaving flight", () => {
    const queue = new NoticeQueue(() => false);
    queue.push(parts);
    queue.advance(100, true);
    expect(queue.advance(5000, false)).toMatchObject({ phase: "appear" });
    expect(queue.advance(0, true)?.progress).toBeCloseTo(100 / 180, 9);
    queue.clear();
    expect(queue.advance(1000, true)).toBeNull();
  });
});

describe("item notice geometry", () => {
  it("lands on the cargo icon, a weapon's disc, the shield icon, or the pill's centre", () => {
    const places = {
      cargo: 200,
      leftmostTarget: 400,
      pill: { left: 50.75, width: 219.84 },
      right: 696,
      row: 16.5,
      shield: { x: 297, y: 306 },
      weapons: new Map([["phaser", 520]]),
    };
    expect(noticeDestination(places, { kind: "cargo" })).toBe(200);
    expect(noticeDestination(places, { kind: "weapon", weapon: "phaser" })).toBe(520);
    expect(noticeDestination(places, { kind: "none" })).toBeCloseTo(50.75 + 219.84 / 2, 9);
    expect(noticeDestination(places, { kind: "shield" })).toBe(297);
    expect(noticeLanding(places, { kind: "shield" })).toBe(306);
    expect(noticeLanding(places, { kind: "weapon", weapon: "phaser" })).toBe(16.5);
  });
});

describe("top-centre item notice routing", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("queues no central notice for an ammo refill", () => {
    const nodes: { hidden: boolean }[] = [];
    vi.stubGlobal("document", {
      createElement: () => {
        const node = {
          append: vi.fn(),
          className: "",
          dataset: {},
          hidden: false,
          setAttribute: vi.fn(),
        };
        nodes.push(node);
        return node;
      },
      createTextNode: () => ({ data: "" }),
    });
    const notices = createItemNotices({ prepend: vi.fn() } as unknown as HTMLElement, {
      labels: LABELS,
      onArrive: vi.fn(),
      reducedMotion: () => false,
    });
    notices.push([{ added: 5, kind: "ammo", weapon: "rapidMissile" }]);
    notices.update(0, true, {
      cargo: null,
      leftmostTarget: 400,
      pill: { left: 50, width: 200 },
      right: 700,
      row: 16,
      shield: { x: 300, y: 300 },
      weapons: new Map(),
    });
    expect(nodes[0]!.hidden).toBe(true);
  });
});
