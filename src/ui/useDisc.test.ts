import { afterEach, expect, it, vi } from "vitest";

import { ADA_ACTION_HOLD_MS, adaActions, createAdaActionRoot } from "./actions/index.ts";
import { Element, FixtureDocument } from "./hudDisc.fixture.ts";
import { createUseDisc } from "./useDisc.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(admits = true, reduced = { motion: false }) {
  const document = new FixtureDocument();
  vi.stubGlobal("document", document);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
  const root = new Element(document);
  root.connected = true;
  const attachment = createAdaActionRoot({}, root as unknown as HTMLElement);
  const host = new Element(document);
  root.append(host);
  const run = vi.fn();
  const use = createUseDisc(root as unknown as HTMLElement, host as unknown as HTMLElement, {
    available: () => true,
    beforeClick: () => admits,
    current: () => true,
    name: "Use",
    reducedMotion: () => reduced.motion,
    run,
  });
  const button = use.button as unknown as Element;
  const face = (name: string) => button.style.getPropertyValue(name);
  const art = (file: string) => `url("/art/ui/hud-discs/${file}.svg")`;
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
  // No focus face: focus is the Kit's focus ring.
  expect(face("--ui-hud-disc-focus-image")).toBe("");
  expect(face("--ada-hud-disc-refused-image")).toBe(art("use-use-refused"));
  expect(face("--ui-hud-disc-opacity")).toBe("0.85");
  use.dispose();
  expect(face("--ui-hud-disc-image")).toBe("");
  expect(face("--ui-hud-disc-opacity")).toBe("");
  attachment.dispose();
});

it("plays the pressed strip at once under Ada's reduced-motion setting", () => {
  const reduced = { motion: true };
  const { attachment, face, use } = setup(true, reduced);
  expect(face("--ui-hud-disc-pressed-duration")).toBe("0ms");
  reduced.motion = false;
  use.refreshMotion();
  expect(face("--ui-hud-disc-pressed-duration")).toBe("180ms");
  use.dispose();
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
  [true, 1],
  [false, 0],
])(
  "when beforeClick admits a native click (%s), the Kit disc runs Use, else refuses it",
  (admits, runs) => {
    const { attachment, button, run, use } = setup(admits);
    button.hidden = false;
    const click = new Event("click", { cancelable: true });
    Object.defineProperty(click, "target", { value: button });
    button.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(!admits);
    expect(run).toHaveBeenCalledTimes(runs);
    use.dispose();
    const after = new Event("click", { cancelable: true });
    Object.defineProperty(after, "target", { value: button });
    button.dispatchEvent(after);
    expect(run).toHaveBeenCalledTimes(runs);
    attachment.dispose();
  },
);

it("gesture probe: the action root owns the Use disc, so each tap or hold runs Use once", () => {
  const { attachment, button, root, run, use } = setup();
  const resolve = () =>
    adaActions(root as unknown as HTMLElement).resolveHold(button as unknown as HTMLElement);
  expect(resolve()?.available() ?? false).toBe(false);
  button.hidden = false;
  const action = resolve()!;
  expect(action.rule.holdMs).toBe(ADA_ACTION_HOLD_MS);
  expect(action.available()).toBe(true);
  // The dispatcher activates once for a tap's release or a hold's threshold, and never for a drag.
  // Use has no separate hold: a held press runs the same activation.
  action.activate();
  action.hold!();
  expect(run).toHaveBeenCalledTimes(2);
  use.dispose();
  action.activate();
  action.hold!();
  expect(resolve()).toBeNull();
  expect(run).toHaveBeenCalledTimes(2);
  attachment.dispose();
});
