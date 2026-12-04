import { afterEach, expect, it, vi } from "vitest";

import { ADA_ACTION_HOLD_MS, resolveAdaHoldAction } from "./actions/actionBinding.ts";
import { bindAdaActionRoot } from "./actions/holdActionsAdapter.ts";
import { Element, FixtureDocument } from "./hudDisc.fixture.ts";
import { createUseDisc } from "./useDisc.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(admits = true) {
  const document = new FixtureDocument();
  vi.stubGlobal("document", document);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
  const root = new Element(document);
  root.connected = true;
  const attachment = bindAdaActionRoot(
    {
      guard: { gate: { accepts: () => true, capture: () => () => true } },
      requiredReady: () => true,
      subscribeRequired: () => () => {},
    },
    root as unknown as HTMLElement,
  );
  const host = new Element(document);
  root.append(host);
  const run = vi.fn();
  const use = createUseDisc(root as unknown as HTMLElement, host as unknown as HTMLElement, {
    available: () => true,
    beforeClick: () => admits,
    current: () => true,
    name: "Use",
    run,
  });
  const button = use.button as unknown as Element;
  const face = (name: string) => button.style.getPropertyValue(name);
  const art = (file: string) => `url('/art/ui/hud-discs/${file}.svg')`;
  return { art, attachment, button, face, host, root, run, use };
}

it("mounts the hidden Use disc in its host as a Kit disc with Art's faces at their opacity", () => {
  const { art, attachment, button, face, host, use } = setup();
  expect(button.parentElement).toBe(host);
  expect(button.className.split(" ")).toEqual(expect.arrayContaining(["ada-use", "ui-hud-disc"]));
  expect(button.hidden).toBe(true);
  expect(button.hasAttribute("data-ui-hud-disc-pressed-strip")).toBe(true);
  expect(face("--ui-hud-disc-image")).toBe(art("use-use-rest"));
  expect(face("--ui-hud-disc-pressed-strip")).toBe(art("use-use-pressed-strip"));
  expect(face("--ui-hud-disc-focus-image")).toBe(art("use-use-focus"));
  expect(face("--ada-hud-disc-refused-image")).toBe(art("use-use-refused"));
  expect(face("--ada-hud-disc-opacity")).toBe("0.85");
  use.dispose();
  expect(face("--ui-hud-disc-image")).toBe("");
  attachment.dispose();
});

it("names the disc and shows each action's faces, a quest's ring alone, and none without one", () => {
  const { art, attachment, button, face, use } = setup();
  use.setAction({ action: "dock", label: "Dock", quest: false });
  expect(button.getAttribute("aria-label")).toBe("Dock");
  expect(button.dataset.use).toBe("dock");
  expect(face("--ui-hud-disc-image")).toBe(art("use-dock-rest"));
  expect(face("--ada-hud-disc-refused-image")).toBe(art("use-dock-refused"));
  use.setAction({ action: "talk", label: "Talk to the crew", quest: true });
  expect(button.getAttribute("aria-label")).toBe("Talk to the crew");
  expect(button.dataset.use).toBe("talk");
  expect(face("--ui-hud-disc-image")).toBe(art("use-quest-rest"));
  use.setAction(undefined);
  expect(button.getAttribute("aria-label")).toBeNull();
  expect(button.dataset.use).toBeUndefined();
  expect(face("--ui-hud-disc-image")).toBe(art("use-use-rest"));
  use.dispose();
  attachment.dispose();
});

it("holds the pressed strip while pressed and shows the refused face only on the cue's beats", () => {
  const { attachment, button, use } = setup();
  use.setPressed(true);
  expect(button.hasAttribute("data-ui-pressed")).toBe(true);
  use.setRefused(true);
  expect(button.hasAttribute("data-use-refused")).toBe(true);
  use.setRefused(false);
  use.setPressed(false);
  expect(button.hasAttribute("data-use-refused")).toBe(false);
  expect(button.hasAttribute("data-ui-pressed")).toBe(false);
  use.dispose();
  use.setPressed(true);
  use.setRefused(true);
  expect(button.hasAttribute("data-ui-pressed")).toBe(false);
  expect(button.hasAttribute("data-use-refused")).toBe(false);
  attachment.dispose();
});

it.each([
  [true, false],
  [false, true],
])(
  "when beforeClick admits a click (%s), leaves it to the Kit, else stops it",
  (admits, stopped) => {
    const { attachment, button, host, run, use } = setup(admits);
    const click = new Event("click", { cancelable: true });
    Object.defineProperty(click, "target", { value: button });
    host.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(stopped);
    // The capture listener only refuses; Use runs from the Kit's own click, never from here.
    expect(run).not.toHaveBeenCalled();
    use.dispose();
    const after = new Event("click", { cancelable: true });
    Object.defineProperty(after, "target", { value: button });
    host.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
    attachment.dispose();
  },
);

it("gesture probe: the registry owns the Use disc, so each tap or hold runs Use once", () => {
  const { attachment, button, root, run, use } = setup();
  const resolve = () =>
    resolveAdaHoldAction(root as unknown as HTMLElement, button as unknown as HTMLElement);
  expect(resolve()?.available()).toBe(false);
  button.hidden = false;
  const action = resolve()!;
  expect(action.rule.holdMs).toBe(ADA_ACTION_HOLD_MS);
  expect(action.hold).toBeUndefined();
  expect(action.available()).toBe(true);
  // The dispatcher activates once for a tap's release or a hold's threshold, and never for a drag.
  action.activate();
  action.activate();
  expect(run).toHaveBeenCalledTimes(2);
  use.dispose();
  action.activate();
  expect(resolve()).toBeNull();
  expect(run).toHaveBeenCalledTimes(2);
  attachment.dispose();
});
