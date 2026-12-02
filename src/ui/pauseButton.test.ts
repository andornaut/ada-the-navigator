import { afterEach, expect, it, vi } from "vitest";

import * as actionBinding from "./actions/actionBinding.ts";
import { bindAdaActionRoot } from "./actions/holdActionsAdapter.ts";
import { enterPressView } from "./actions/pressScope.ts";
import { Element, FixtureDocument } from "./hudDisc.fixture.ts";
import { activateNavigation, createNavigationButton } from "./navigationButton.ts";
import { createHudNavigationButton } from "./pauseButton.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("holds the actual navigation button once and suppresses release click using the shared dispatcher", () => {
  vi.useFakeTimers();
  const document = new FixtureDocument();
  vi.stubGlobal("document", document);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
  const root = new Element(document);
  root.connected = true;
  let pausable = true;
  const pause = vi.fn();
  const menu = vi.fn();
  let ready = true;
  let requiredChanged = () => {};
  const attachment = bindAdaActionRoot(
    {
      guard: { gate: { accepts: () => true, capture: () => () => true } },
      requiredReady: () => ready,
      subscribeRequired: (changed) => {
        requiredChanged = changed;
        return () => {};
      },
    },
    root as unknown as HTMLElement,
  );
  const navigation = createNavigationButton(
    root as unknown as HTMLElement,
    { menu: "Menu", pause: "Pause" },
    () => activateNavigation({ mapOpen: false, menu, pausable, pause }, navigation.button),
  );
  const button = navigation.button as unknown as Element;
  expect(button.className.split(" ")).toEqual(expect.arrayContaining(["ada-pause", "ui-hud-disc"]));
  // The Kit disc's face shows Art's faces.
  expect(button.children[0]?.className).toContain("ui-hud-disc-face");
  expect(button.children[0]?.hidden).toBe(false);
  button.hidden = false;
  const event = (type: string) => {
    const e = new Event(type, { cancelable: true });
    for (const [key, value] of Object.entries({
      button: 0,
      clientX: 0,
      clientY: 0,
      detail: 1,
      isPrimary: true,
      pointerId: 7,
      target: button,
    })) {
      Object.defineProperty(e, key, { value });
    }
    return e;
  };
  const down = () => {
    document.dispatchEvent(event("pointerdown"));
    root.dispatchEvent(event("pointerdown"));
  };
  down();
  vi.advanceTimersByTime(500);
  expect(pause).toHaveBeenCalledOnce();
  document.dispatchEvent(event("pointerup"));
  const click = event("click");
  root.dispatchEvent(click);
  if (!click.defaultPrevented) {
    button.dispatchEvent(click);
  }
  expect(click.defaultPrevented).toBe(true);
  expect(pause).toHaveBeenCalledOnce();
  down();
  pausable = false;
  navigation.setMode("menu");
  vi.advanceTimersByTime(500);
  expect(menu).toHaveBeenCalledOnce();
  expect(pause).toHaveBeenCalledOnce();
  document.dispatchEvent(event("pointerup"));
  ready = false;
  requiredChanged();
  button.dispatchEvent(new Event("click", { cancelable: true }));
  down();
  vi.advanceTimersByTime(500);
  expect(menu).toHaveBeenCalledOnce();
  ready = true;
  requiredChanged();
  button.hidden = true;
  down();
  vi.advanceTimersByTime(500);
  expect(menu).toHaveBeenCalledOnce();
  button.hidden = false;
  const dialog = new Element(document);
  root.append(dialog);
  const leave = enterPressView(root as unknown as HTMLElement, dialog as unknown as HTMLElement);
  down();
  vi.advanceTimersByTime(500);
  expect(menu).toHaveBeenCalledOnce();
  leave();
  const keyboard = new Event("click");
  button.dispatchEvent(keyboard);
  expect(menu).toHaveBeenCalledTimes(2);
  const remove = vi.spyOn(button, "removeEventListener");
  navigation.dispose();
  expect(remove).toHaveBeenCalledWith("click", expect.any(Function), true);
  for (const type of ["pointerdown", "pointerup", "pointercancel", "pointerleave"]) {
    expect(remove).not.toHaveBeenCalledWith(type, expect.any(Function));
  }
  expect(vi.getTimerCount()).toBe(0);
  button.dispatchEvent(new Event("click"));
  expect(menu).toHaveBeenCalledTimes(2);
  attachment.dispose();
});

it("draws Art's Pause, then Menu, faces and pressed strip on the Kit HUD disc", () => {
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
  const navigation = createNavigationButton(
    root as unknown as HTMLElement,
    { menu: "Menu", pause: "Pause" },
    vi.fn(),
  );
  const button = navigation.button as unknown as Element;
  const face = (name: string) => button.style.getPropertyValue(name);
  const art = (file: string) => `url('/art/ui/hud-discs/${file}.svg')`;
  expect(button.hasAttribute("data-ui-hud-disc-pressed-strip")).toBe(true);
  expect(face("--ui-hud-disc-image")).toBe(art("pause-rest"));
  expect(face("--ui-hud-disc-pressed-strip")).toBe(art("pause-pressed-strip"));
  expect(face("--ui-hud-disc-pressed-frames")).toBe("3");
  expect(face("--ui-hud-disc-pressed-duration")).toBe("180ms");
  expect(face("--ui-hud-disc-disabled-image")).toBe(art("pause-disabled"));
  // A press plays the strip and holds its last frame until release.
  navigation.setPressed(true);
  expect(button.hasAttribute("data-ui-pressed")).toBe(true);
  navigation.setPressed(false);
  expect(button.hasAttribute("data-ui-pressed")).toBe(false);
  navigation.setMode("menu");
  expect(face("--ui-hud-disc-image")).toBe(art("menu-rest"));
  expect(face("--ui-hud-disc-pressed-strip")).toBe(art("menu-pressed-strip"));
  expect(face("--ui-hud-disc-disabled-image")).toBe(art("menu-disabled"));
  expect(button.getAttribute("aria-label")).toBe("Menu");
  // Exit has no disabled face, so the Kit's serves.
  const exit = createHudNavigationButton(
    root as unknown as HTMLElement,
    { action: "exit" },
    "Exit",
    vi.fn(),
  );
  const exitButton = exit.button as unknown as Element;
  expect(exitButton.style.getPropertyValue("--ui-hud-disc-image")).toBe(art("exit-rest"));
  expect(exitButton.style.getPropertyValue("--ui-hud-disc-disabled-image")).toBe("");
  exit.dispose();
  navigation.dispose();
  attachment.dispose();
});

it("audits Pause binding metadata before mounting into a detached parent", () => {
  const document = new FixtureDocument();
  vi.stubGlobal("document", document);
  const parent = new Element(document);
  const root = parent as unknown as HTMLElement;
  const bind = actionBinding.bindAdaAction;
  const omitBinding = vi
    .spyOn(actionBinding, "bindAdaAction")
    .mockImplementationOnce((options, element) => {
      const binding = bind(options, element);
      binding.dispose();
      return binding;
    });
  try {
    expect(() => createHudNavigationButton(root, { action: "pause" }, "Pause", () => {})).toThrow(
      "no registered action binding",
    );
    expect(parent.children).toHaveLength(0);
  } finally {
    omitBinding.mockRestore();
  }
});

it("rolls back a connected Pause button when the live root audit fails", () => {
  const document = new FixtureDocument();
  vi.stubGlobal("document", document);
  const parent = new Element(document);
  parent.connected = true;
  const append = vi.spyOn(parent, "append");
  expect(() =>
    createHudNavigationButton(
      parent as unknown as HTMLElement,
      { action: "pause" },
      "Pause",
      () => {},
    ),
  ).toThrow("no live action root");
  const button = append.mock.calls[0]![0];
  expect(parent.children).toEqual([]);
  expect(button.parentElement).toBeNull();
  expect(() => actionBinding.assertAdaActionMetadata(button as unknown as HTMLElement)).toThrow(
    "no registered action binding",
  );
});
