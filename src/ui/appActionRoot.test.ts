import { afterEach, expect, it, vi } from "vitest";

import { requiredLoading, requiredReady } from "../loading/required.ts";
import { createAdaActionRoot } from "./actions/actionRoot.ts";
import { enterPressView } from "./actions/pressScope.ts";

class Element extends EventTarget {
  parentElement: Element | null = null;
  isConnected = true;
  hidden = false;
  inert = false;
  readonly ownerDocument: FixtureDocument;
  constructor(ownerDocument: FixtureDocument) {
    super();
    this.ownerDocument = ownerDocument;
  }
  contains(target: unknown): boolean {
    return (
      target === this ||
      (target instanceof Element &&
        Boolean(target.parentElement && this.contains(target.parentElement)))
    );
  }
  matches() {
    return false;
  }
  closest(): Element | null {
    return this.hidden || this.inert ? this : (this.parentElement?.closest() ?? null);
  }
  getAttribute() {
    return null;
  }
}
class FixtureDocument extends EventTarget {
  hidden = false;
  hitTarget: Element | null = null;
  activeElement: Element | null = null;
  elementFromPoint() {
    return this.hitTarget;
  }
  defaultView = Object.assign(new EventTarget(), {
    Element,
    HTMLButtonElement: class {},
    HTMLElement: Element,
    Node: Element,
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    performance: { now: () => Date.now() },
    setTimeout: (callback: () => void, delay: number) => setTimeout(callback, delay),
  });
}
afterEach(() => vi.useRealTimers());

it("shares App and child foreground ownership with actual required-resource and disposal fences", () => {
  vi.useFakeTimers();
  const document = new FixtureDocument();
  const app = new Element(document),
    controls = new Element(document),
    start = new Element(document),
    dialog = new Element(document),
    close = new Element(document);
  controls.parentElement = app;
  start.parentElement = app;
  dialog.parentElement = controls;
  close.parentElement = dialog;
  const html = (node: Element) => node as unknown as HTMLElement;
  let status: "ready" | "loading" = "ready";
  const unobserve = requiredLoading.observe({ retry: async () => {}, status: () => status });
  const attach = (node: Element) =>
    createAdaActionRoot(
      {
        required: {
          ready: requiredReady,
          subscribe: (invalidate) => requiredLoading.subscribe(invalidate),
        },
        unit: () => 1,
      },
      html(node),
    );
  const outer = attach(app),
    inner = attach(controls);
  const background = vi.fn(),
    foreground = vi.fn();
  const stopA = outer.bind({ activate: background, available: () => true }, html(start)),
    stopB = inner.bind({ activate: foreground, available: () => true }, html(close));
  const activate = (root: typeof outer, node: Element) => {
    const action = root.resolveForeground(html(node));
    action?.activate();
    return action !== null;
  };
  const event = (type: string, target: Element) => {
    const value = new Event(type, { cancelable: true });
    Object.defineProperties(
      value,
      Object.fromEntries(
        Object.entries({
          button: 0,
          clientX: 0,
          clientY: 0,
          detail: type === "click" ? 1 : 0,
          isPrimary: true,
          pointerId: 7,
          target,
        }).map(([key, property]) => [key, { value: property }]),
      ),
    );
    return value;
  };
  const down = (target: Element) => {
    document.dispatchEvent(event("pointerdown", target));
    app.dispatchEvent(event("pointerdown", target));
    if (controls.contains(target)) {
      controls.dispatchEvent(event("pointerdown", target));
    }
  };
  const release = (target: Element) => {
    document.dispatchEvent(event("pointerup", target));
    const click = event("click", target);
    app.dispatchEvent(click);
    if (!click.defaultPrevented && controls.contains(target)) {
      controls.dispatchEvent(click);
    }
    if (!click.defaultPrevented) {
      target.dispatchEvent(click);
    }
    return click;
  };
  expect(requiredReady()).toBe(true);
  down(start);
  const leave = enterPressView(html(controls), html(dialog));
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(500);
  expect(background).not.toHaveBeenCalled();
  expect(release(start).defaultPrevented).toBe(true);
  expect(activate(outer, start)).toBe(false);
  down(close);
  vi.advanceTimersByTime(500);
  expect(foreground).toHaveBeenCalledOnce();
  expect(release(close).defaultPrevented).toBe(true);
  expect(foreground).toHaveBeenCalledOnce();
  leave();
  down(start);
  status = "loading";
  requiredLoading.invalidate();
  expect(requiredReady()).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  status = "ready";
  requiredLoading.invalidate();
  vi.advanceTimersByTime(500);
  expect(release(start).defaultPrevented).toBe(true);
  expect(background).not.toHaveBeenCalled();
  down(start);
  outer.dispose();
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(500);
  expect(activate(outer, start)).toBe(false);
  expect(background).not.toHaveBeenCalled();
  // A nested root outlives its disposed parent until its own disposal.
  inner.dispose();
  expect(activate(inner, close)).toBe(false);
  expect(foreground).toHaveBeenCalledOnce();
  stopA();
  stopB();
  unobserve();
  requiredLoading.dispose();
});

it("fences direct activation on an ancestor's required resources, hidden or inert scopes and disposal", () => {
  const document = new FixtureDocument();
  const app = new Element(document),
    scope = new Element(document),
    button = new Element(document);
  scope.parentElement = app;
  button.parentElement = scope;
  const html = (node: Element) => node as unknown as HTMLElement;
  let ready = false;
  const outer = createAdaActionRoot(
    { required: { ready: () => ready, subscribe: () => () => {} }, unit: () => 1 },
    html(app),
  );
  const inner = createAdaActionRoot({}, html(scope));
  const run = vi.fn();
  const stop = inner.bind({ activate: run, available: () => true }, html(button));
  const activate = () => {
    const action = inner.resolveForeground(html(button));
    if (action === null || !action.available()) {
      return false;
    }
    action.activate();
    return true;
  };
  expect(activate()).toBe(false);
  ready = true;
  scope.hidden = true;
  expect(activate()).toBe(false);
  scope.hidden = false;
  scope.inert = true;
  expect(activate()).toBe(false);
  scope.inert = false;
  expect(activate()).toBe(true);
  expect(run).toHaveBeenCalledOnce();
  inner.dispose();
  expect(activate()).toBe(false);
  expect(run).toHaveBeenCalledOnce();
  stop();
  outer.dispose();
});

it("consumes a native touch that opens a modal before compatibility activation", () => {
  const document = new FixtureDocument();
  const app = new Element(document);
  const opener = new Element(document);
  const dialog = new Element(document);
  const control = new Element(document);
  opener.parentElement = app;
  dialog.parentElement = app;
  control.parentElement = dialog;
  const html = (element: Element) => element as unknown as HTMLElement;
  const actions = createAdaActionRoot(
    { pointerRelease: { pointerTarget: document as unknown as Document }, unit: () => 1 },
    html(app),
  );
  let leave: (() => void) | undefined;
  const unbind = actions.bind(
    { activate: () => (leave = enterPressView(html(app), html(dialog))), available: () => true },
    html(opener),
  );
  const dispatch = (type: string, target: Element) => {
    const event = new Event(type, { cancelable: true });
    const path: EventTarget[] = [];
    for (let node: Element | null = target; node; node = node.parentElement) {
      path.push(node);
    }
    path.push(document, document.defaultView);
    Object.defineProperties(event, {
      button: { value: 0 },
      changedTouches: { value: [{ identifier: 3 }] },
      clientX: { value: 41 },
      clientY: { value: 82 },
      composedPath: { value: () => path },
      detail: { value: type === "click" ? 1 : 0 },
      isPrimary: { value: true },
      isTrusted: { value: true },
      pointerId: { value: 7 },
      pointerType: { value: "touch" },
      target: { value: target },
      touches: { value: [{ identifier: 3 }] },
    });
    document.hitTarget = target;
    document.dispatchEvent(event);
    return event;
  };
  try {
    dispatch("pointerdown", opener);
    dispatch("touchstart", opener);
    dispatch("pointerup", opener);
    expect(leave).toBeDefined();
    expect(dispatch("touchend", opener).defaultPrevented).toBe(true);
    expect(dispatch("click", control).defaultPrevented).toBe(true);
    // A fresh touch in the opened modal is admitted.
    dispatch("pointerdown", control);
    dispatch("touchstart", control);
    dispatch("pointerup", control);
    expect(dispatch("touchend", control).defaultPrevented).toBe(false);
    expect(dispatch("click", control).defaultPrevented).toBe(false);
    // Both native cancellation signals discard the recorded touch and release witness.
    for (const cancellation of ["pointercancel", "touchcancel"]) {
      dispatch("pointerdown", control);
      dispatch("touchstart", control);
      leave?.();
      dispatch(cancellation, control);
      dispatch("pointerup", control);
      expect(dispatch("touchend", control).defaultPrevented).toBe(false);
      expect(dispatch("click", opener).defaultPrevented).toBe(false);
      dispatch("pointerdown", opener);
      dispatch("touchstart", opener);
      dispatch("pointerup", opener);
      dispatch("touchend", opener);
    }
  } finally {
    leave?.();
    unbind();
    actions.dispose();
  }
});
