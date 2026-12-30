import { afterEach, describe, expect, it, vi } from "vitest";

import { fixtureActionRoot } from "./actions/actionRoot.fixture.ts";
import { adaActions } from "./actions/index.ts";
import { pixels, units } from "./layout/core/css.ts";
import { countSlot, SHIELD_PILL, STATUS_PILL } from "./layout/core/playView.ts";
import { shieldRasterGeometry } from "./layout/shieldGeometry.ts";
import {
  createStatusPill,
  pillCount,
  ShieldBar,
  shieldMarkColour,
  ShieldOreSpendCounter,
  STATUS_COLOURS,
  STATUS_PILL_STYLE,
  STATUS_TIMING,
} from "./statusPill.ts";

const full = {
  capacity: 100,
  level: 1,
  rechargeDelay: 30,
  recharging: false,
  shield: 100,
  sinceDamage: 30,
};

describe("status pill shield bar", () => {
  it("is normal at 25% or more, low above 0 and below 25%, and empty at 0", () => {
    expect(new ShieldBar().update({ ...full, shield: 25 }, 0, false).tone).toBe("normal");
    expect(new ShieldBar().update({ ...full, shield: 24.9 }, 0, false).tone).toBe("low");
    expect(new ShieldBar().update({ ...full, shield: 0 }, 0, false).tone).toBe("empty");
  });

  it("flashes a hit's lost part for 100 ms, then keeps it as the delay part", () => {
    const bar = new ShieldBar();
    bar.update(full, 0, false);
    const hit = bar.update({ ...full, shield: 80 }, 1000, false);
    expect(hit.flash).toEqual({ from: 92.8, to: 116 });
    expect(hit.delay).toEqual({ from: 92.8, to: 116 });
    expect(
      bar.update({ ...full, shield: 80 }, 1000 + STATUS_TIMING.flashMs, false).flash,
    ).toBeNull();
  });

  it("flashes at most once per 334 ms and keeps the delay mark at the value before the first hit", () => {
    const bar = new ShieldBar();
    bar.update(full, 0, false);
    bar.update({ ...full, shield: 80 }, 1000, false);
    const soon = bar.update({ ...full, shield: 60 }, 1200, false);
    expect(soon.flash).toBeNull();
    expect(soon.delay?.from).toBeCloseTo(69.6, 9);
    expect(soon.delay?.to).toBe(116);
    const later = bar.update({ ...full, shield: 50 }, 1000 + STATUS_TIMING.flashEveryMs, false);
    expect(later.flash?.from).toBe(58);
    expect(later.flash?.to).toBeCloseTo(69.6, 9);
    expect(later.delay?.to).toBe(116);
  });

  it("joins a hit to the delay part at once under reduced motion", () => {
    const bar = new ShieldBar();
    bar.update(full, 0, true);
    const hit = bar.update({ ...full, shield: 80 }, 1000, true);
    expect(hit.flash).toBeNull();
    expect(hit.delay).toEqual({ from: 92.8, to: 116 });
  });

  it("clears the delay part when regeneration starts and draws the leading edge until capacity", () => {
    const bar = new ShieldBar();
    bar.update(full, 0, false);
    bar.update({ ...full, shield: 80 }, 1000, false);
    const regen = bar.update({ ...full, recharging: true, shield: 81 }, 4000, false);
    expect(regen.delay).toBeNull();
    expect(regen.edge).toBe(true);
    expect(bar.update(full, 6000, false).edge).toBe(false);
  });

  it("fills the recharge-delay strip while the delay runs, hidden when full or regenerating", () => {
    const fraction = (change: Partial<typeof full>) =>
      new ShieldBar().update({ ...full, ...change }, 0, false).recharge;
    // Damage empties it; it fills until the delay ends. Ore does not extend the delay.
    expect(fraction({ shield: 60, sinceDamage: 0 })).toBe(0);
    expect(fraction({ shield: 60, sinceDamage: 12 })).toBeCloseTo(0.4, 9);
    expect(fraction({ shield: 60, sinceDamage: 30 })).toBeNull();
    expect(fraction({ shield: 0, sinceDamage: 15 })).toBeCloseTo(0.5, 9);
    // Hidden while the shield is full or regenerating, with or without reduced motion.
    expect(fraction({})).toBeNull();
    expect(fraction({ recharging: true, shield: 60, sinceDamage: 31 })).toBeNull();
    expect(
      new ShieldBar().update({ ...full, shield: 60, sinceDamage: 12 }, 0, true).recharge,
    ).toBeCloseTo(0.4, 9);
    expect(STATUS_COLOURS.recharge).toBe("#ead4aa");
  });

  it("resets the same recharge timer on damage without changing reduced-motion progress", () => {
    const bar = new ShieldBar();
    expect(bar.update({ ...full, shield: 60, sinceDamage: 15 }, 0, true).recharge).toBe(0.5);
    expect(bar.update({ ...full, shield: 50, sinceDamage: 0 }, 16, true).recharge).toBe(0);
    expect(bar.update({ ...full, shield: 50, sinceDamage: 30 }, 30_016, true).recharge).toBeNull();
    expect(
      bar.update({ ...full, recharging: true, shield: 51, sinceDamage: 31 }, 31_016, true).recharge,
    ).toBeNull();
  });

  it("hides a zero-delay timer instead of displaying an ore-blocked full strip", () => {
    expect(
      new ShieldBar().update({ ...full, rechargeDelay: 0, shield: 60, sinceDamage: 0 }, 0, false)
        .recharge,
    ).toBeNull();
  });

  it("pulses icon and rim while low, holding the low colour under reduced motion", () => {
    const low = { ...full, shield: 10 };
    expect(new ShieldBar().update(low, 0, false).pulse).toBe(0);
    expect(new ShieldBar().update(low, STATUS_TIMING.pulseMs / 2, false).pulse).toBeCloseTo(1, 12);
    expect(new ShieldBar().update(low, STATUS_TIMING.pulseMs / 2, true).pulse).toBe(0);
    expect(shieldMarkColour("low", 0)).toBe(STATUS_COLOURS.low);
    expect(shieldMarkColour("low", 1)).toBe(STATUS_COLOURS.lowPeak);
    expect(shieldMarkColour("normal", 1)).toBe(STATUS_COLOURS.shield);
  });

  it("draws an empty track with the icon and rim low and no pulse, then refills at once", () => {
    const bar = new ShieldBar();
    bar.update({ ...full, shield: 10 }, 0, false);
    const empty = bar.update({ ...full, shield: 0 }, 500, false);
    expect(empty).toMatchObject({ delay: null, edge: false, fill: 0, flash: null, pulse: 0 });
    expect(shieldMarkColour(empty.tone, empty.pulse)).toBe(STATUS_COLOURS.low);
    const refill = bar.update(full, 600, false);
    expect(refill).toMatchObject({
      delay: null,
      edge: false,
      fill: 116,
      flash: null,
      tone: "normal",
    });
  });

  it("outlines the shield icon and bar in ink on a light field only", () => {
    const light = STATUS_PILL_STYLE.split("}").filter((rule) =>
      rule.includes("[data-field=light]"),
    );
    expect(light).toHaveLength(2);
    const [icon, bar] = light;
    expect(icon).toContain(".ada-shield[data-field=light] .ada-status-mark{");
    // Four chained 1 px shadows grow the icon mask by a square kernel.
    expect(icon!.match(/drop-shadow\(/g)).toHaveLength(4);
    expect(icon).toContain("#181425");
    expect(bar).toContain(".ada-shield[data-field=light] .ada-status-bar{");
    expect(bar).toContain(`0 0 0 ${units(SHIELD_PILL.bar.rim)} #181425`);
    expect(bar).toContain("var(--shield-rim)");
  });
});

describe("status pill count", () => {
  it.each([
    [9999, "9999"],
    [10_000, "10.0k"],
    [99_950, "100k"],
    [9_999_499, "9999k"],
    [9_999_500, "10m"],
    [1e12, "9999m"],
  ])("draws a pill count of %d as %s, in at most five characters", (amount, text) => {
    expect(pillCount(amount)).toBe(text);
    expect(text.length).toBeLessThanOrEqual(5);
  });

  it("draws a fractional count by its whole part and a negative or non-finite one as 0", () => {
    expect(pillCount(9999.9)).toBe("9999");
    expect(pillCount(-5)).toBe("0");
    expect(pillCount(Number.NaN)).toBe("0");
  });

  // A stand-in for the DOM members the pill uses.
  class FakeNode extends EventTarget {
    get parentElement(): FakeNode | null {
      return this.parent ?? null;
    }
    connected = false;
    readonly tag: string;
    constructor(tag = "div") {
      super();
      this.tag = tag;
    }
    get isConnected(): boolean {
      return this.parent?.isConnected ?? this.connected;
    }
    get ownerDocument() {
      return document;
    }
    closest(): FakeNode | null {
      return this.hidden ? this : (this.parent?.closest() ?? null);
    }
    contains(target: unknown): boolean {
      return (
        target === this ||
        (target instanceof FakeNode && Boolean(target.parent) && this.contains(target.parent))
      );
    }
    readonly attributes = new Map<string, string>();
    children: FakeNode[] = [];
    className = "";
    readonly classList = { add: vi.fn(), remove: vi.fn(), toggle: vi.fn() };
    data = "";
    readonly dataset: Record<string, string> = {};
    hidden = false;
    readonly style = { setProperty: vi.fn() } as Record<string, unknown>;
    textContent = "";
    parent?: FakeNode;
    readonly animations: { finish: () => void; frames: unknown; options: unknown }[] = [];
    getBoundingClientRect() {
      return { height: 0, left: 0, top: 0, width: 0, x: 0, y: 0 };
    }
    animate(frames?: unknown, options?: unknown): { cancel: () => void; finished: Promise<void> } {
      let finish!: () => void;
      const finished = new Promise<void>((resolve) => {
        finish = resolve;
      });
      this.animations.push({ finish, frames, options });
      return { cancel: vi.fn(), finished };
    }
    append(...nodes: FakeNode[]): void {
      for (const node of nodes) {
        node.parent = this;
      }
      this.children.push(...nodes);
    }
    replaceChildren(...nodes: FakeNode[]): void {
      for (const child of [...this.children]) {
        child.remove();
      }
      this.append(...nodes);
    }
    remove(): void {
      if (this.parent) {
        this.parent.children = this.parent.children.filter((node) => node !== this);
        delete this.parent;
      }
    }
    matches(selector: string): boolean {
      return selector.split(",").some((part) => {
        const key = part.trim();
        return (
          key === this.tag ||
          (key === '[role="button"]' && this.getAttribute("role") === "button") ||
          (key === "[data-action]" && this.dataset.action !== undefined)
        );
      });
    }
    querySelectorAll(selector: string): FakeNode[] {
      return this.children.flatMap((child) => [
        ...(child.matches(selector) ? [child] : []),
        ...child.querySelectorAll(selector),
      ]);
    }
    getAttribute(name: string): string | null {
      return this.attributes.get(name) ?? null;
    }
    removeAttribute(name: string): void {
      this.attributes.delete(name);
    }
    setAttribute(name: string, value: string): void {
      this.attributes.set(name, value);
    }
    toggleAttribute(name: string, force: boolean): void {
      if (force) {
        this.setAttribute(name, "");
      } else {
        this.removeAttribute(name);
      }
    }
    set type(value: string) {
      this.setAttribute("type", value);
    }
  }
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const pill = (
    animated = false,
    onResource?: (kind: "ore" | "stardust" | "aboard" | "charts", origin: HTMLElement) => void,
    onShield?: (origin: HTMLElement) => void,
    ownership: "rooted" | "unrooted" | "failing" = "rooted",
  ) => {
    vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
    vi.stubGlobal("document", {
      createElement: (tag: string) => new FakeNode(tag),
      createElementNS: () => new FakeNode(),
      createTextNode: () => new FakeNode(),
      defaultView: {
        HTMLElement: FakeNode,
        Node: FakeNode,
        getComputedStyle: () => ({ getPropertyValue: () => "1" }),
      },
    });
    const parent = new FakeNode();
    parent.connected = true;
    if (ownership !== "unrooted") {
      fixtureActionRoot(parent);
    }
    if (ownership === "failing") {
      vi.spyOn(adaActions(parent as unknown as HTMLElement), "assertBound").mockImplementation(
        () => {
          throw new Error("Discrete control has no action binding");
        },
      );
    }
    const status = createStatusPill(parent as unknown as HTMLElement, {
      ...(onResource ? { onResource } : {}),
      ...(onShield ? { onShield } : {}),
      reducedMotion: () => !animated,
      shieldLabel: "Shield",
      shieldLevelLabel: "Level {level}",
    });
    const root = parent.children[0]!;
    const within = (node: FakeNode): FakeNode[] => [node, ...node.children.flatMap(within)];
    const slot = (kind: string) =>
      within(root).find((node) => node.className.includes(`ada-status-${kind}-slot`))!;
    const count = (kind: string) => slot(kind).children[0]!;
    const resource = (kind: string) =>
      root.children.find((node) => node.dataset.action === `resource-${kind}`)!;
    return { count, parent, resource, root, shield: parent.children[1]!, slot, status };
  };

  it("rolls back the connected status and Shield surfaces when the live root audit fails", () => {
    const append = vi.spyOn(FakeNode.prototype, "append");
    const remove = vi.spyOn(FakeNode.prototype, "removeEventListener");
    try {
      expect(() =>
        pill(
          false,
          () => {},
          () => {},
          "failing",
        ),
      ).toThrow("no action binding");
      const index = append.mock.calls.findIndex(([root]) => root?.className === "ada-status");
      const parent = append.mock.contexts[index] as FakeNode;
      const [root, shield] = append.mock.calls[index]!;
      expect(parent.children).toEqual([]);
      const actions = adaActions(parent as unknown as HTMLElement);
      for (const node of [root!, shield!]) {
        expect(node.parentElement).toBeNull();
        expect(actions.resolveHold(node as unknown as HTMLElement)).toBeNull();
      }
      expect(
        remove.mock.calls.some(
          ([type], i) => remove.mock.contexts[i] === shield && type === "pointerdown",
        ),
      ).toBe(true);
    } finally {
      remove.mockRestore();
      append.mockRestore();
    }
  });

  it("paints the Shield and resource presses from the action root's shared press", () => {
    const { parent, resource, shield, status } = pill(
      false,
      () => {},
      () => {},
    );
    status.setShown(true);
    const actions = adaActions(parent as unknown as HTMLElement);
    for (const control of [shield, resource("stardust")]) {
      expect(control.getAttribute("data-ui-press-feedback")).toBe("owned");
      const end = actions.resolveHold(control as unknown as HTMLElement)?.beginPressFeedback?.();
      expect(control.getAttribute("data-ui-pressed")).toBe("");
      end?.();
      expect(control.getAttribute("data-ui-pressed")).toBeNull();
    }
    status.dispose();
  });

  it("styles the pill's press visuals from the shared press state, never native :active", () => {
    const style = STATUS_PILL_STYLE.replace(/forced-colors:active/gu, "");
    expect(style).not.toContain(":active");
    expect(style).toContain(
      '.ada-controls .ada-status button.ada-resource:where(:not(:disabled,[aria-disabled="true"]))' +
        "[data-ui-pressed] :is(.ada-status-stardust,.ada-status-cargo,.ada-status-slot){",
    );
    expect(style).toMatch(/button\.ada-shield[^{]*\[data-ui-pressed\] \.ada-status-shield\{/u);
  });

  it("requires a live root for Shield but allows a connected passive status pill", () => {
    expect(() => pill(false, undefined, () => {}, "unrooted")).toThrow("No live action root");
    const { root, shield, status } = pill(false, undefined, undefined, "unrooted");
    expect(root.querySelectorAll('[role="button"], [data-action]')).toEqual([]);
    expect(shield.tag).toBe("div");
    status.dispose();
  });

  it("makes the whole shield a dialog button and stops its press before flight input", () => {
    const onShield = vi.fn();
    const { parent, shield, status } = pill(false, undefined, onShield);
    expect(shield.getAttribute("type")).toBe("button");
    expect(shield.getAttribute("aria-label")).toBe("Shield");
    expect(shield.getAttribute("aria-haspopup")).toBe("dialog");
    const press = new Event("pointerdown");
    const stop = vi.spyOn(press, "stopPropagation");
    shield.dispatchEvent(press);
    expect(stop).toHaveBeenCalledOnce();
    shield.dispatchEvent(new Event("click"));
    expect(shield.hidden).toBe(true);
    expect(onShield).not.toHaveBeenCalled();
    status.setShown(true);
    const click = new Event("click");
    const stopClick = vi.spyOn(click, "stopPropagation");
    shield.dispatchEvent(click);
    expect(stopClick).toHaveBeenCalledOnce();
    expect(onShield).toHaveBeenCalledExactlyOnceWith(shield);
    expect(shield.dataset.action).toBe("shield-details");
    expect(shield.children).toHaveLength(5);
    expect(shield.children[0]?.getAttribute("aria-hidden")).toBe("true");
    expect(shield.children[1]?.getAttribute("role")).toBe("meter");
    const held = adaActions(parent as unknown as HTMLElement).resolveHold(
      shield as unknown as HTMLElement,
    );
    expect(held?.rule.holdMs).toBe(500);
    held?.activate();
    expect(onShield).toHaveBeenCalledTimes(2);
    status.dispose();
    expect(
      adaActions(parent as unknown as HTMLElement).resolveHold(shield as unknown as HTMLElement),
    ).toBeNull();
    expect(held?.available()).toBe(false);
    held?.activate();
    shield.dispatchEvent(new Event("click"));
    expect(onShield).toHaveBeenCalledTimes(2);
  });

  it("paints only upgraded Shield levels without replacing the original action", () => {
    const { shield, status } = pill(false, undefined, vi.fn());
    const pips = shield.children.find((node) => node.className === "ada-level-pips")!;
    const view = {
      ...full,
      aboard: null,
      lightField: false,
      ore: 0,
      oreLabel: "Ore",
      sinceDamage: 15,
      stardust: 0,
      stardustLabel: "Stardust",
    };
    for (const [level, marks] of [
      [1, 0],
      [2, 2],
      [3, 3],
      [4, 4],
      [5, 1],
      [1, 0],
    ] as const) {
      status.setStatus({ ...view, level }, 1000);
      expect(pips.children).toHaveLength(marks);
      expect(pips.hidden).toBe(level === 1);
      expect(pips.getAttribute("aria-hidden")).toBe("true");
      expect(shield.getAttribute("aria-description")).toBe(`Level ${level}`);
      expect(shield.dataset.action).toBe("shield-details");
    }
    status.dispose();
  });

  it("paints one complete pill in every shield state and keeps the empty track dark", () => {
    const { shield, status } = pill();
    const drawing = shield.children.at(-1)!;
    const part = (name: string) =>
      drawing.children.find((node) => node.getAttribute("data-part") === name)!;
    const view = {
      ...full,
      aboard: null,
      lightField: false,
      ore: 0,
      oreLabel: "Ore",
      sinceDamage: 15,
      stardust: 0,
      stardustLabel: "Stardust",
    };
    for (const [remaining, background] of [
      [60, STATUS_COLOURS.panel],
      [10, STATUS_COLOURS.lowPanel],
      [0, STATUS_COLOURS.lowPanel],
    ] as const) {
      status.setStatus({ ...view, shield: remaining }, 1000);
      expect(part("pill").getAttribute("fill")).toBe(background);
      expect(part("pill").getAttribute("height")).toBe("28");
      expect(part("pill").getAttribute("width")).toBe("156");
      expect(part("shared-background").getAttribute("fill")).toBe(STATUS_COLOURS.rechargeEdge);
      expect(part("shared-background").getAttribute("height")).toBe("16");
      expect(
        drawing.children.some(
          (node) =>
            node.getAttribute("data-part") === "main-track" ||
            node.getAttribute("data-part") === "timer-track",
        ),
      ).toBe(false);
      expect(drawing.children.filter((node) => node.getAttribute("width") === "156")).toEqual([
        part("pill"),
      ]);
      expect(part("timer-fill").getAttribute("fill")).toBe(STATUS_COLOURS.recharge);
    }
    status.setStatus({ ...view, shield: 60, sinceDamage: 0 }, 2000);
    expect(part("timer-fill").getAttribute("width")).toBe("0");
    expect(part("timer-border").getAttribute("d")).not.toBe("");
    status.setStatus({ ...view, shield: 60, sinceDamage: full.rechargeDelay - 0.001 }, 2500);
    expect(part("timer-fill").getAttribute("x")).toBe("28");
    expect(part("timer-fill").getAttribute("width")).toBe("120");
    expect(part("timer-fill").getAttribute("data-capacity-end")).toBe("148");
    expect(part("fill").getAttribute("data-capacity-start")).toBe("30");
    expect(part("fill").getAttribute("data-capacity-end")).toBe("146");
    status.setStatus({ ...view, shield: 60, sinceDamage: full.rechargeDelay }, 2600);
    expect(part("timer-fill").getAttribute("width")).toBe("0");
    expect(part("timer-border").getAttribute("d")).toBe("");
    status.setStatus({ ...view, shield: 100 }, 3000);
    expect(part("timer-border").getAttribute("d")).toBe("");
    status.setStatus({ ...view, recharging: true, shield: 61 }, 4000);
    expect(part("timer-border").getAttribute("d")).toBe("");
  });

  it("hides elapsed ore-blocked HUD tracks and restores only a new hit timer", () => {
    const { shield, status } = pill();
    const view = {
      ...full,
      aboard: null,
      lightField: false,
      ore: 0,
      oreLabel: "Ore",
      shield: 60,
      shieldOreSpent: 0,
      sinceDamage: 31,
      stardust: 0,
      stardustLabel: "Stardust",
    };
    const track = shield.children.find((node) => node.className === "ada-status-recharge-track")!;
    status.setStatus(view, 0);
    expect(track.hidden).toBe(true);
    status.setStatus({ ...view, ore: 1, recharging: true }, 1);
    expect(track.hidden).toBe(true);
    status.setStatus(view, 2);
    expect(track.hidden).toBe(true);
    status.setStatus({ ...view, shield: 59, sinceDamage: 0 }, 3);
    expect(track.hidden).toBe(false);
    expect(track.children[0]!.style.width).toBe(pixels(0));
    status.setStatus({ ...view, shield: 59, sinceDamage: 12 }, 4);
    expect(track.hidden).toBe(false);
    const width = track.children[0]!.style.width;
    status.setStatus({ ...view, ore: 1, shield: 59, sinceDamage: 12 }, 5);
    expect(track.children[0]!.style.width).toBe(width);
    status.setStatus({ ...view, shield: 59, sinceDamage: 12 }, 6);
    expect(track.children[0]!.style.width).toBe(width);
    status.setStatus({ ...view, shield: 59, sinceDamage: full.rechargeDelay }, 7);
    expect(track.hidden).toBe(true);
    status.dispose();
  });

  it("renders a separate level 3 timer track, including an empty track after damage", () => {
    const level = 3;
    const { shield, status } = pill();
    const view = {
      ...full,
      aboard: null,
      level,
      lightField: false,
      ore: 0,
      oreLabel: "Ore",
      shield: 60,
      shieldOreSpent: 0,
      sinceDamage: 15,
      stardust: 0,
      stardustLabel: "Stardust",
    };
    const meter = shield.children[1]!;
    const track = shield.children.find((node) => node.className === "ada-status-recharge-track")!;
    expect(meter.children).not.toContain(track);
    const fill = track.children[0]!;
    status.setStatus(view, 0);
    expect(track.hidden).toBe(false);
    const g = shieldRasterGeometry(1, 1, { x: 0, y: 0 }, level);
    expect(track.style.top).toBe(pixels(g.timer.y - g.edge));
    expect(track.style.left).toBe(pixels(g.timer.x - g.edge));
    expect(track.style.width).toBe(pixels(g.timer.width + 2 * g.edge));
    expect(track.style.height).toBe(pixels(g.timer.height + 2 * g.edge));
    expect(fill.style.width).toBe(pixels(g.timer.width * 0.5));
    status.setStatus({ ...view, sinceDamage: 0 }, 16);
    expect(track.hidden).toBe(false);
    expect(fill.style.width).toBe(pixels(0));
    status.setStatus({ ...view, shield: 100 }, 32);
    expect(track.hidden).toBe(true);
    status.setStatus({ ...view, recharging: true }, 48);
    expect(track.hidden).toBe(true);
  });

  it("shows an abbreviated count and its exact accessible label", () => {
    const amount = 1_234_567_890;
    const shown = "1235m";
    const exact = "1,234,567,890";
    const { count, status } = pill();
    const view = {
      aboard: null,
      capacity: 100,
      level: 1,
      lightField: false,
      ore: amount,
      oreLabel: "Ore",
      rechargeDelay: 30,
      recharging: false,
      shield: 100,
      sinceDamage: 30,
      stardust: amount,
      stardustLabel: `${exact} Stardust`,
    };
    status.setStatus(view, 0);
    for (const kind of ["stardust", "ore"]) {
      expect(count(kind).children[0]!.data).toBe(shown);
      expect(shown.length).toBeLessThanOrEqual(5);
    }
    expect(count("stardust").getAttribute("aria-label")).toBe(`${exact} Stardust`);
    expect(count("ore").getAttribute("aria-label")).toBe(exact);
  });

  it("shows every paid batch and final remainder exactly once under reduced motion", async () => {
    const reduced = true;
    for (const remainder of [1, 7, 10]) {
      for (const end of ["full", "exhausted", "interrupted"] as const) {
        const { slot, status } = pill(!reduced);
        const view = {
          ...full,
          aboard: null,
          lightField: false,
          ore: 100,
          oreLabel: "Ore",
          recharging: true,
          shield: 50,
          shieldOreSpent: 0,
          stardust: 0,
          stardustLabel: "0 Stardust",
        };
        const tick = () =>
          slot("ore").children.find((node) => node.className === "ada-status-tick");
        status.setStatus(view, 0);
        for (const total of [10, 20, 30]) {
          status.setStatus({ ...view, ore: 100 - total, shieldOreSpent: total }, total);
        }
        const total = 30 + remainder;
        const ended = {
          ...view,
          ore: end === "exhausted" ? 0 : 100 - total,
          recharging: false,
          shield: end === "full" ? view.capacity : 50,
          shieldOreSpent: total,
          sinceDamage: end === "interrupted" ? 0 : view.sinceDamage,
        };
        status.setStatus(ended, 40);
        status.setStatus(ended, 41);
        const shown: string[] = [];
        for (let n = 0; tick() && n < 10; n++) {
          const node = tick()!;
          shown.push(node.textContent);
          node.animations[0]!.finish();
          // Each animation schedules the next queued debit in a microtask.
          // eslint-disable-next-line no-await-in-loop
          await Promise.resolve();
        }
        expect(shown).toEqual(["−10", "−10", "−10", `−${remainder}`]);
        expect(shown.reduce((sum, value) => sum - Number(value?.replace("−", "-")), 0)).toBe(total);
        expect(tick()).toBeUndefined();
        status.setStatus(ended, 42);
        expect(tick()).toBeUndefined();
        status.setStatus({ ...ended, recharging: true, shield: 50 }, 43);
        status.setStatus({ ...ended, recharging: false, shieldOreSpent: total + 3 }, 44);
        expect(tick()!.textContent).toBe("−3");
        status.resetShieldOreSpent(500);
        status.setStatus({ ...ended, shieldOreSpent: 500 }, 45);
        expect(tick()).toBeUndefined();
        status.dispose();
      }
    }
  });

  it("clears queued paid batches when a different flight total is loaded", async () => {
    const { slot, status } = pill();
    const view = {
      ...full,
      aboard: null,
      lightField: false,
      ore: 100,
      oreLabel: "Ore",
      recharging: true,
      shield: 50,
      shieldOreSpent: 0,
      stardust: 0,
      stardustLabel: "Stardust",
    };
    const tick = () => slot("ore").children.find((node) => node.className === "ada-status-tick");
    status.setStatus(view, 0);
    status.setStatus({ ...view, ore: 63, recharging: false, shieldOreSpent: 37 }, 16);
    const first = tick()!;
    expect(first.textContent).toBe("−10");
    status.resetShieldOreSpent(503);
    status.setStatus({ ...view, ore: 63, shieldOreSpent: 503 }, 32);
    first.animations[0]!.finish();
    await Promise.resolve();
    expect(tick()).toBeUndefined();
    status.setStatus({ ...view, ore: 61, recharging: false, shieldOreSpent: 505 }, 48);
    expect(tick()!.textContent).toBe("−2");
    status.dispose();
  });

  it.each([false, true])(
    "ticks only explicit paid ore, including the last ore, with reduced motion %s",
    (reduced) => {
      const { count, shield, slot, status } = pill(!reduced);
      const view = {
        ...full,
        aboard: null,
        lightField: false,
        ore: 20,
        oreLabel: "Ore",
        shieldOreSpent: 90,
        stardust: 0,
        stardustLabel: "0 Stardust",
      };
      const tick = () => slot("ore").children.find((node) => node.className === "ada-status-tick");
      status.setStatus(view, 0);
      expect(tick()).toBeUndefined();
      // Deposits and a depletion penalty lower cargo without a paid-recharge total change.
      status.setStatus({ ...view, ore: 10 }, 16);
      status.setStatus({ ...view, ore: 1, shield: 0 }, 32);
      expect(tick()).toBeUndefined();
      expect(shield.dataset.tone).toBe("empty");
      status.setStatus({ ...view, ore: 0, shieldOreSpent: 100 }, 48);
      expect(tick()!.textContent).toBe("−10");
      expect(slot("ore").hidden).toBe(false);
      expect(count("ore").children[0]!.data).toBe("0");
      expect(count("ore").animations).toHaveLength(0);
      const animation = tick()!.animations[0]!;
      expect(animation.options).toEqual({
        duration: 900,
        fill: "forwards",
      });
      expect(animation.frames).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ offset: (reduced ? 750 : 600) / 900, opacity: 1 }),
          expect.objectContaining({
            offset: 1,
            translate: reduced ? "0 0px" : `0 ${units(-STATUS_PILL.tick.rise)}`,
          }),
        ]),
      );
      // Loading another cumulative total is a baseline, not a debit animation.
      status.resetShieldOreSpent(500);
      status.setStatus({ ...view, ore: 0, shieldOreSpent: 500 }, 64);
      expect(tick()).toBeUndefined();
      expect(slot("ore").hidden).toBe(false);
    },
  );

  it("keeps resource counters visible without pickup feedback while towing", () => {
    const aboard = { kind: "towing", label: "Towing: Craft" } as const;
    const { count, slot, status } = pill();
    for (const [time, amount] of [
      [0, 0],
      [16, 5],
      [10_000, 5],
      [20_000, 0],
    ] as const) {
      status.setStatus(
        {
          ...full,
          aboard,
          lightField: false,
          ore: amount,
          oreLabel: "Ore",
          shieldOreSpent: 0,
          stardust: amount,
          stardustLabel: "Stardust",
        },
        time,
      );
      for (const kind of ["ore", "stardust"]) {
        expect(slot(kind).hidden).toBe(false);
        expect(count(kind).children[0]!.data).toBe(String(amount));
      }
    }
  });

  it("keeps zero ore visible after the final debit animation finishes", async () => {
    const { count, slot, status } = pill();
    const view = {
      ...full,
      aboard: null,
      lightField: false,
      ore: 10,
      oreLabel: "Ore",
      shieldOreSpent: 0,
      stardust: 0,
      stardustLabel: "Stardust",
    };
    status.setStatus(view, 0);
    status.setStatus({ ...view, ore: 0, shieldOreSpent: 10 }, 16);
    const tick = slot("ore").children.find((node) => node.className === "ada-status-tick")!;
    tick.animations[0]!.finish();
    await Promise.resolve();
    status.setStatus({ ...view, ore: 0, shieldOreSpent: 10 }, 10_000);
    expect(slot("ore").children).not.toContain(tick);
    expect(slot("ore").hidden).toBe(false);
    expect(count("ore").children[0]!.data).toBe("0");
  });

  it("registers every HUD hit alias with the same stable resource origin and disposes them", () => {
    const onResource = vi.fn();
    const { count, parent, resource, slot, status } = pill(false, onResource);
    status.setShown(true);
    status.setStatus(
      {
        ...full,
        aboard: { kind: "carrying", label: "Carrying: Supplies" },
        lightField: false,
        ore: 1,
        oreLabel: "Ore",
        stardust: 0,
        stardustLabel: "Stardust",
      },
      0,
    );
    // Each resource is one Kit button: its icon, slot and count resolve to it.
    const aliases = [
      ["stardust", resource("stardust"), resource("stardust")],
      ["stardust", slot("stardust"), resource("stardust")],
      ["stardust", count("stardust"), resource("stardust")],
      ["ore", resource("ore").children[0]!, resource("ore")],
      ["ore", slot("ore"), resource("ore")],
      ["ore", count("ore"), resource("ore")],
      ["aboard", resource("aboard"), resource("aboard")],
    ] as const;
    const actions = adaActions(parent as unknown as HTMLElement);
    for (const [kind, target, origin] of aliases) {
      const action = actions.resolveHold(target as unknown as HTMLElement)!;
      expect(action.available()).toBe(true);
      action.activate();
      expect(onResource).toHaveBeenLastCalledWith(kind, origin);
      // No separate hold: a held press runs the same activation.
      action.hold!();
      expect(onResource).toHaveBeenLastCalledWith(kind, origin);
    }
    expect(onResource).toHaveBeenCalledTimes(aliases.length * 2);
    status.dispose();
    for (const [, target] of aliases) {
      target.dispatchEvent(new Event("click"));
      expect(actions.resolveHold(target as unknown as HTMLElement)).toBeNull();
    }
    expect(onResource).toHaveBeenCalledTimes(aliases.length * 2);
  });

  it("shows and activates the exact chart count only while charts remain", () => {
    const onResource = vi.fn();
    const { count, resource, status } = pill(false, onResource);
    status.setShown(true);
    const view = {
      ...full,
      aboard: null,
      lightField: false,
      ore: 1,
      oreLabel: "Ore",
      stardust: 0,
      stardustLabel: "Stardust",
    };
    status.setStatus(view, 0);
    const button = resource("charts");
    expect(button.hidden).toBe(true);
    status.setStatus(
      { ...view, charts: { count: 3, label: "Unsold charts: 3", questId: "charts:1" } },
      1,
    );
    expect(button.hidden).toBe(false);
    expect(button.getAttribute("aria-label")).toBe("Unsold charts: 3");
    expect(count("charts").children[0]!.data).toBe("×3");
    button.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    button.dispatchEvent(new Event("click", { bubbles: true }));
    expect(onResource).toHaveBeenCalledExactlyOnceWith("charts", button);
    status.setStatus(view, 2);
    expect(button.hidden).toBe(true);
  });

  it("activates each resource once from its HUD pointer target", () => {
    const onResource = vi.fn();
    const { resource, status } = pill(false, onResource);
    status.setShown(true);
    status.setStatus(
      {
        ...full,
        aboard: { kind: "carrying", label: "Carrying: Supplies" },
        lightField: false,
        ore: 1,
        oreLabel: "Ore",
        stardust: 0,
        stardustLabel: "Stardust",
      },
      0,
    );
    for (const kind of ["ore", "stardust", "aboard"] as const) {
      // A press anywhere on the resource lands on its button: the fake has no bubbling.
      const action = resource(kind);
      const target = action;
      expect(action.getAttribute("aria-haspopup")).toBe("dialog");
      const pointer = new Event("pointerdown", { bubbles: true });
      target.dispatchEvent(pointer);
      const click = new Event("click", { bubbles: true });
      target.dispatchEvent(click);
      expect(onResource).toHaveBeenLastCalledWith(kind, action);
    }
    expect(onResource).toHaveBeenCalledTimes(3);
  });

  it.each([
    [9999, "+9999", false, 900],
    [10_000_000, "+10m", true, 1050],
  ] as const)(
    "shows gain %d as %s for 1200 ms with reduced motion %s",
    (gain, text, reduced, hold) => {
      const { slot, status } = pill(!reduced);
      const view = (amount: number) => ({
        aboard: null,
        capacity: 100,
        level: 1,
        lightField: false,
        ore: amount + 1,
        oreLabel: "Ore",
        rechargeDelay: 30,
        recharging: false,
        shield: 100,
        sinceDamage: 30,
        stardust: amount,
        stardustLabel: `${amount} Stardust`,
      });
      status.setStatus(view(0), 0);
      status.setStatus(view(gain), 16);
      for (const kind of ["stardust", "ore"]) {
        const tick = slot(kind).children.find((node) => node.className === "ada-status-tick");
        expect(tick?.textContent).toBe(text);
        expect(tick?.getAttribute("aria-hidden")).toBe("true");
        expect(tick?.animations[0]?.options).toEqual({ duration: 1200, fill: "forwards" });
        expect(tick?.animations[0]?.frames).toContainEqual(
          expect.objectContaining({ offset: hold / 1200, opacity: 1 }),
        );
      }
    },
  );

  it.each([false, true])(
    "holds a visit's cost until it settles, then ticks it once as the count runs down, reduced %s",
    (reduced) => {
      const { count, slot, status } = pill(!reduced);
      const show = (settled: boolean, nowMs: number, id = 1) =>
        status.setStatus(
          {
            aboard: null,
            capacity: 100,
            level: 1,
            lightField: false,
            ore: 0,
            oreLabel: "Ore",
            rechargeDelay: 30,
            recharging: false,
            shield: 100,
            sinceDamage: 30,
            stardust: 40,
            stardustLabel: "40 Stardust",
            visitCost: { id, ore: 60, settled, stardust: 0 },
          },
          nowMs,
        );
      const ore = () => count("ore").children[0]!.data;
      const ticks = (kind: "ore" | "stardust") =>
        slot(kind)
          .children.filter((node) => node.className === "ada-status-tick")
          .map((node) => node.textContent);
      show(false, 0);
      expect(ore()).toBe("60");
      expect(slot("ore").hidden).toBe(false);
      expect(ticks("ore")).toEqual([]);
      show(true, 1000);
      expect(ticks("ore")).toEqual(["−60"]);
      expect(ticks("stardust")).toEqual([]);
      show(true, 1300);
      expect(ore()).toBe(reduced ? "0" : "30");
      show(true, 1600);
      expect(ore()).toBe("0");
      expect(ticks("ore")).toEqual(["−60"]);
    },
  );

  it("sizes each count's slot to the count, at least one digit, in tabular figures", () => {
    const style = (selector: string) =>
      STATUS_PILL_STYLE.split("}").find((part) => part.includes(`${selector}{`));
    expect(style(".ada-status-slot")).toContain(`width:${units(STATUS_PILL.minCount)}`);
    expect(style(".ada-status-slot")).not.toContain("transition:");
    expect(style(".ada-status-count")).toContain("font-variant-numeric:tabular-nums");
    const view = (stardust: number) => ({
      aboard: null,
      capacity: 100,
      level: 1,
      lightField: false,
      ore: 0,
      oreLabel: "Ore",
      rechargeDelay: 30,
      recharging: false,
      shield: 100,
      sinceDamage: 30,
      stardust,
      stardustLabel: `${stardust} Stardust`,
    });
    for (const [stardust, shown] of [
      [0, "0"],
      [42, "42"],
      [9_999_499, "9999k"],
    ] as const) {
      // A fresh pill each time, so no gain animates.
      const { slot, status } = pill();
      status.setStatus(view(stardust), 0);
      // The right edge snaps with the count: the slot's width changes in the same update.
      expect(slot("stardust").style.width).toBe(units(countSlot(shown)));
    }
    // A falling count narrows its slot at once, with no gain to animate.
    const { slot, status } = pill();
    status.setStatus(view(999_999_999), 0);
    status.setStatus(view(7), 16);
    expect(slot("stardust").style.width).toBe(units(countSlot("7")));
  });
});

describe("paid shield ore batches", () => {
  it("starts from the loaded total, emits each crossed paid batch once, and resets a new total", () => {
    const counter = new ShieldOreSpendCounter();
    expect(counter.update(29, true)).toBe(0);
    expect(counter.update(30, true)).toBe(0);
    expect(counter.update(30, true)).toBe(0);
    expect(counter.update(39, true)).toBe(10);
    expect(counter.update(60, true)).toBe(20);
    expect(counter.update(0, true)).toBe(0);
    expect(counter.update(9, true)).toBe(0);
    expect(counter.update(10, true)).toBe(10);
    counter.reset(200);
    expect(counter.update(200, true)).toBe(0);
    expect(counter.update(210, true)).toBe(10);
    expect(counter.update(undefined, true)).toBe(0);
    expect(counter.update(900, true)).toBe(0);
  });

  it("flushes only new paid ore after reload, interruptions and resumed batches", () => {
    const counter = new ShieldOreSpendCounter();
    counter.reset(29);
    expect(counter.update(29, false)).toBe(0);
    expect(counter.update(30, true)).toBe(0);
    expect(counter.update(30, false)).toBe(1);
    expect(counter.update(30, false)).toBe(0);
    expect(counter.update(39, true)).toBe(0);
    expect(counter.update(40, true)).toBe(10);
    expect(counter.update(47, false)).toBe(7);
    expect(counter.update(47, false)).toBe(0);
    expect(counter.update(57, true)).toBe(10);
    expect(counter.update(57, false)).toBe(0);
    counter.reset(500);
    expect(counter.update(500, false)).toBe(0);
    expect(counter.update(507, false)).toBe(7);
    expect(counter.update(507, false)).toBe(0);
  });

  it("rejects non-finite, fractional, negative and unsafe totals as baselines", () => {
    const counter = new ShieldOreSpendCounter();
    for (const total of [NaN, Infinity, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(counter.update(total, true)).toBe(0);
      expect(counter.update(100, true)).toBe(0);
    }
  });
});
