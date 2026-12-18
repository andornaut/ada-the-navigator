import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import { refusalPose } from "@andornaut/game-kit/runtime/ui/refusal";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { touchControlsActive, useDiscShown } from "../../input/coarsePointer.ts";
import { units } from "../../ui/layout/core/css.ts";
import { stickTargets, useDiscLayout, usePressed } from "../../ui/layout/touchControls.ts";
import { REFUSAL_CUE } from "../../ui/refusal.ts";

const source = ts.createSourceFile(
  "controls.ts",
  readFileSync(new URL("./index.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
function actual(name: string): ts.ArrowFunction {
  let found: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) {
      found = node.initializer as ts.ArrowFunction;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!found) {
    throw new Error(`Missing actual presentation ${name}`);
  }
  return found;
}
function render(
  enabled: boolean,
  covered: boolean,
  fine = false,
  map = false,
  background = false,
  {
    desktop = false,
    maxTouchPoints = 0,
    now = 0,
    reduced = false,
    refusedAt = undefined as number | undefined,
  } = {},
) {
  const target = { hidden: false, inert: false };
  const button = Object.assign(
    { hidden: false, inert: false, style: { left: "" } },
    { matches: () => false },
  );
  const navigation = { setMode: vi.fn() };
  const status = { setShown: vi.fn() };
  const notices = { update: vi.fn() };
  const weapons = { setShown: vi.fn(), updateFeedback: vi.fn() };
  const use = { setPressed: vi.fn(), setRefused: vi.fn() };
  const pauseButton = { hidden: true, inert: false };
  const context = createContext({
    REFUSAL_CUE,
    cheats: { refresh: vi.fn() },
    context: { action: "dock" },
    desktopBinding: { active: () => desktop, touchActive: () => false },
    enabled,
    // The start screen's Exit disc exists only where Exit shows.
    exitButton: undefined,
    inCurrentView: () => !background,
    modalOpen: () => covered,
    navigation,
    noticePlaces: () => ({ x: 0, y: 0 }),
    notices,
    now: () => now,
    pausable: !map,
    pause: { mapOpen: () => map },
    pauseButton,
    reducedMotion: reduced,
    refusalPose,
    settings: { joystickTargets: [target] },
    status,
    touchControlsActive,
    units,
    use,
    useButton: button,
    useDiscShown,
    useHeld: false,
    useLayout: { frame: { x: 40, y: 300 } },
    useRefused: refusedAt,
    useShown: false,
    weapons,
    window: { matchMedia: () => ({ matches: !fine }), navigator: { maxTouchPoints } },
  });
  const statements = [...(actual("draw").body as ts.Block).statements];
  const end = statements.findIndex((node) => node.getText(source).startsWith("const size ="));
  if (end < 0) {
    throw new Error("Missing touch geometry boundary");
  }
  const code = `const syncNavigationEntry = ${actual("syncNavigationEntry").getText(source)};\n${statements
    .slice(0, end)
    .map((node) => node.getText(source))
    .join("\n")}`;
  runInContext(
    ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2023 } }).outputText,
    context,
  );
  return { button, navigation, notices, pauseButton, status, target, use, weapons };
}

describe("actual controls paint under modal covers", () => {
  it.each([false, true])("retains navigation and HUD paint while covered=%s", (covered) => {
    const view = render(true, covered);
    expect(view.pauseButton.hidden).toBe(false);
    expect(view.pauseButton.inert).toBe(covered);
    expect(view.navigation.setMode).toHaveBeenCalledWith("pause");
    expect(view.status.setShown).toHaveBeenCalledWith(true);
    expect(view.notices.update).toHaveBeenCalledWith(0, true, { x: 0, y: 0 });
    expect(view.weapons.setShown).toHaveBeenCalledWith(true);
    expect(view.target).toEqual({ hidden: false, inert: covered });
    expect(view.button).toMatchObject({ hidden: false, inert: covered });
  });
  it("does not reveal scene-ineligible flight controls behind a story modal", () => {
    const view = render(false, true);
    expect(view.status.setShown).toHaveBeenCalledWith(false);
    expect(view.weapons.setShown).toHaveBeenCalledWith(false);
    expect(view.target.hidden).toBe(true);
    expect(view.button.hidden).toBe(true);
  });
  it("keeps desktop touch chrome absent while retaining its HUD", () => {
    const view = render(true, true, true);
    expect(view.status.setShown).toHaveBeenCalledWith(true);
    expect(view.target.hidden).toBe(true);
    expect(view.button.hidden).toBe(true);
  });
  it("keeps Use visible when a touchscreen with a mouse or keyboard is in desktop input mode", () => {
    const view = render(true, false, true, false, false, { desktop: true, maxTouchPoints: 1 });
    expect(view.target.hidden).toBe(true);
    expect(view.button).toMatchObject({ hidden: false, inert: false });
  });
  it("retains the Menu pose behind the full-screen Map and blocks its action", () => {
    const view = render(true, true, false, true);
    expect(view.navigation.setMode).toHaveBeenCalledWith("menu");
    expect(view.pauseButton).toEqual({ hidden: false, inert: true });
    expect(view.status.setShown).toHaveBeenCalledWith(false);
    expect(view.weapons.setShown).toHaveBeenCalledWith(false);
    expect(view.target.hidden).toBe(true);
    expect(view.button.hidden).toBe(true);
  });
});

it("does not exempt Map navigation when an actual child foreground covers it", () => {
  const view = render(true, true, false, true, true);
  expect(view.navigation.setMode).toHaveBeenCalledWith("menu");
  expect(view.pauseButton).toEqual({ hidden: false, inert: true });
});

it("keeps navigation inactive behind direct modal scopes outside the controls modal flag", () => {
  const view = render(false, false, true, false, true);
  expect(view.pauseButton).toEqual({ hidden: false, inert: true });
});

describe("the Use disc's refusal cue", () => {
  // The Kit's alternate hold: 3 px left on even steps, right on odd ones.
  it.each([
    [40, true, 37],
    [100, false, 43],
    [200, true, 37],
    [320, false, 40],
  ])("at %i ms shows the refused face %s with the disc at x %d", (elapsed, tinted, x) => {
    const view = render(true, false, false, false, false, { now: 1000 + elapsed, refusedAt: 1000 });
    expect(view.use.setRefused).toHaveBeenLastCalledWith(tinted);
    expect(view.button.style.left).toBe(units(x));
  });

  it("holds the refused face without a shake under reduced motion", () => {
    for (const elapsed of [0, 40, 200, 319]) {
      const view = render(true, false, false, false, false, {
        now: 1000 + elapsed,
        reduced: true,
        refusedAt: 1000,
      });
      expect(view.use.setRefused).toHaveBeenLastCalledWith(true);
      expect(view.button.style.left).toBe(units(40));
    }
  });

  it("rests at its place, unpressed, with no cue played", () => {
    const view = render(true, false);
    expect(view.use.setRefused).toHaveBeenLastCalledWith(false);
    expect(view.use.setPressed).toHaveBeenLastCalledWith(false);
    expect(view.button.style.left).toBe(units(40));
  });
});

describe("Use and aim touches held together", () => {
  // The actual router: a touch on the Use disc's press circle goes to the disc, any other touch
  // on the canvas to the sticks, each pointer on its own.
  function router(useHidden = false) {
    const canvas = { id: "canvas" };
    const useButton = { contains: () => false };
    const size = { height: 720, width: 1280 };
    const insets = { bottom: 0, left: 0, right: 0, top: 0 };
    const context = createContext({
      Node: class {},
      canvas,
      document: { elementFromPoint: () => canvas },
      joystickTarget: () => null,
      onPageControl: () => false,
      parent: {},
      point: (event: { clientX: number; clientY: number }) => ({
        x: event.clientX,
        y: event.clientY,
      }),
      state: { accepts: () => true },
      useButton,
      useLayout: useDiscLayout(size, insets),
      usePressed,
      useShown: !useHidden,
    });
    const code = `this.resolve = ${actual("resolveUsePointer").getText(source)};`;
    runInContext(
      ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2023 } }).outputText,
      context,
    );
    const resolve = (context as unknown as { resolve: (event: unknown) => unknown }).resolve;
    const touch = (x: number, y: number) => resolve({ clientX: x, clientY: y, target: canvas });
    return { insets, size, touch, useButton };
  }

  it("routes a Use touch to the disc and a held aim touch to its stick", () => {
    const { insets, size, touch, useButton } = router();
    const disc = useDiscLayout(size, insets).frame;
    const aim = stickTargets(size, insets).aim;
    const centre = (rect: { height: number; width: number; x: number; y: number }) =>
      [rect.x + rect.width / 2, rect.y + rect.height / 2] as const;
    // Use held: its touch on the disc stays the disc's while the aim touch moves on its stick.
    expect(touch(...centre(disc))).toBe(useButton);
    expect(touch(...centre(aim))).toBeUndefined();
    expect(touch(centre(aim)[0] + 20, centre(aim)[1] - 20)).toBeUndefined();
    expect(touch(...centre(disc))).toBe(useButton);
  });

  it("gives the sticks every touch while the disc is hidden", () => {
    const { insets, size, touch } = router(true);
    const disc = useDiscLayout(size, insets).frame;
    expect(touch(disc.x + disc.width / 2, disc.y + disc.height / 2)).toBeUndefined();
  });
});
