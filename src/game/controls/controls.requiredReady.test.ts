import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import {
  admitsShortcutEvent,
  admitsShortcutTarget,
} from "@andornaut/game-kit/runtime/input/shortcutKeys";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { DESKTOP_SHORTCUT_KEYS, isMenuExitKey } from "../../input/desktop.ts";
import { type ControlSample, ControlState } from "../../input/state.ts";

const source = ts.createSourceFile(
  "controls.ts",
  readFileSync(new URL("./index.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
function actual(name: string, method = false): string {
  let result: ts.Node | undefined;
  const visit = (node: ts.Node): void => {
    if (
      (method && ts.isMethodDeclaration(node) && node.name.getText(source) === name) ||
      (!method && ts.isVariableDeclaration(node) && node.name.getText(source) === name)
    ) {
      result = node;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!result) {
    throw new Error(`Missing actual controls adapter: ${name}`);
  }
  return result.getText(source);
}
function harness(required?: () => boolean) {
  const exit = vi.fn();
  const back = vi.fn(() => false);
  const navigation = vi.fn();
  const desktop = {
    reset: vi.fn(),
    sample: vi.fn(() => ({ aim: { x: 1, y: 0 }, fire: true, move: { x: 0, y: 1 }, turn: 1 })),
  };
  const settings = { root: {} };
  const invalidatePressScope = vi.fn();
  const weapons = { setEnabled: vi.fn() };
  const editable = { closest: () => true };
  const sandbox = createContext({
    ControlState,
    DESKTOP_SHORTCUT_KEYS,
    admitsShortcutEvent,
    admitsShortcutTarget,
    backStack: { anyOpen: () => false, back },
    coarsePointer: () => true,
    consumeContextQuestUse: vi.fn(
      (_resolve: unknown, _open: unknown, sample: ControlSample) => sample,
    ),
    desktop,
    desktopBinding: { active: () => false, touchActive: () => false },
    disposed: false,
    document: { hidden: false },
    exit: {
      activate() {
        exit();
        return true;
      },
    },
    foregroundRoot: { closest: () => null, isConnected: true },
    invalidatePressScope,
    isMenuExitKey,
    menuContext: "start",
    modalOpen: () => false,
    openNavigation: navigation,
    options: { requiredReady: required },
    pause: { openContextQuests: vi.fn() },
    settings,
    weapons,
    window: {},
  });
  const text = [
    "let enabled = true;",
    `const ${actual("state")};`,
    `const ${actual("requiredReady")};`,
    `const ${actual("openContextQuests")};`,
    `const ${actual("reset")};`,
    `const ${actual("keyDown")};`,
    `const ${actual("gameEscape")};`,
    `({keyDown, state, gameEscape, ${actual("sample", true)}, ${actual("setEnabled", true)}})`,
  ].join("\n");
  const adapter = runInContext(
    ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2023 } }).outputText,
    sandbox,
  ) as {
    keyDown(event: object): void;
    state: ControlState;
    gameEscape(): (() => void) | undefined;
    sample(frame?: object): ControlSample;
    setEnabled(value: boolean): void;
  };
  const key = (
    code: string,
    repeat = false,
    target: object | null = null,
    flags: KeyboardEventInit = {},
  ) => {
    const event = { ...flags, code, preventDefault: vi.fn(), repeat, target };
    // The window's keydown listeners in their order: Controls' own, then its held keys'.
    adapter.keyDown(event);
    adapter.state.keys.down(event);
    return event;
  };
  const { state } = adapter;
  return {
    adapter,
    back,
    desktop,
    editable,
    escape: adapter.gameEscape,
    exit,
    invalidatePressScope,
    key,
    navigation,
    settings,
    state,
    weapons,
  };
}

describe("required-entry controls fence", () => {
  it("blocks early Q and Escape before readiness even while gameplay accepts input", () => {
    const h = harness(() => false);
    expect(h.state.accepts()).toBe(true);
    expect(h.key("KeyQ").preventDefault).not.toHaveBeenCalled();
    expect(h.escape()).toBeUndefined();
    expect(h.exit).not.toHaveBeenCalled();
    expect(h.back).not.toHaveBeenCalled();
    expect(h.navigation).not.toHaveBeenCalled();
  });

  it.each([false, true])("preserves ready navigation with callback absent=%s", (absent) => {
    const h = harness(absent ? undefined : () => true);
    h.key("KeyQ");
    h.escape()?.();
    expect(h.exit).toHaveBeenCalledTimes(1);
    expect(h.back).toHaveBeenCalledTimes(1);
    expect(h.navigation).toHaveBeenCalledTimes(1);
    h.key("KeyQ", true);
    h.key("KeyQ", false, h.editable);
    expect(h.exit).toHaveBeenCalledTimes(1);
    expect(h.back).toHaveBeenCalledTimes(1);
  });

  it("uses the live predicate for navigation without requiring gameplay acceptance", () => {
    let ready = false;
    const h = harness(() => ready);
    h.adapter.setEnabled(false);
    h.escape()?.();
    ready = true;
    expect(h.state.accepts()).toBe(false);
    h.escape()?.();
    expect(h.back).toHaveBeenCalledTimes(1);
  });

  it("rejects preentry enabling and requires the existing enable commit after readiness", () => {
    let ready = false;
    const h = harness(() => ready);
    h.adapter.setEnabled(true);
    expect(h.state.accepts()).toBe(false);
    expect(h.weapons.setEnabled).toHaveBeenLastCalledWith(false);
    ready = true;
    expect(h.state.accepts()).toBe(false);
    h.adapter.setEnabled(true);
    expect(h.state.accepts()).toBe(true);
    expect(h.weapons.setEnabled).toHaveBeenLastCalledWith(true);
  });

  it("flushes pending touch, use and desktop input while sampling is not ready", () => {
    let ready = true;
    const h = harness(() => ready);
    h.state.setUseAvailable(true);
    h.key("KeyW");
    h.key("Space");
    ready = false;
    expect(h.adapter.sample({})).toEqual({ aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    expect(h.desktop.sample).not.toHaveBeenCalled();
    expect(h.desktop.reset).toHaveBeenCalledTimes(1);
    expect(h.state.sample().use).toBe(false);
  });

  it("requires a fresh press after blocked keys and modal rearm, then preserves continuous sampling", () => {
    let ready = false;
    const h = harness(() => ready);
    h.key("KeyW");
    h.adapter.sample();
    ready = true;
    h.key("KeyW", true);
    expect(h.adapter.sample().move.y).toBe(0);
    h.key("KeyW");
    expect(h.adapter.sample().move.y).toBe(-1);
    expect(h.adapter.sample().move.y).toBe(-1);
    h.state.openModal();
    h.state.closeModal();
    h.key("KeyW", true);
    expect(h.adapter.sample().move.y).toBe(0);
    h.key("KeyW");
    expect(h.adapter.sample().move.y).toBe(-1);
  });
});

it.each(["altKey", "ctrlKey", "metaKey", "isComposing"] as const)(
  "passes %s through before bare Start Exit or coarse-pointer gameplay handling",
  (flag) => {
    const h = harness(() => true);
    h.state.setUseAvailable(true);
    const flags = { [flag]: true };
    const exit = h.key("KeyQ", false, null, flags);
    const move = h.key("KeyW", false, null, flags);
    const use = h.key("Space", false, null, flags);
    const sample = h.adapter.sample();
    expect({
      exit: h.exit.mock.calls.length,
      move: sample.move,
      prevented: [exit, move, use].map((event) => event.preventDefault.mock.calls.length),
      use: sample.use,
    }).toEqual({ exit: 0, move: { x: 0, y: 0 }, prevented: [0, 0, 0], use: false });
  },
);

it("keeps bare Q, Shift with movement, fresh Space Use and modifier-independent keyup", () => {
  const h = harness(() => true);
  h.state.setUseAvailable(true);
  expect(h.key("KeyQ").preventDefault).toHaveBeenCalledOnce();
  expect(h.exit).toHaveBeenCalledOnce();
  expect(h.key("KeyW", false, null, { shiftKey: true }).preventDefault).toHaveBeenCalledOnce();
  expect(h.key("Space").preventDefault).toHaveBeenCalledOnce();
  expect(h.adapter.sample()).toMatchObject({ move: { x: 0, y: -1 }, use: true });
  const release = { code: "KeyW", ctrlKey: true, isComposing: true };
  h.state.keys.up(release);
  expect(h.adapter.sample()).toMatchObject({ move: { x: 0, y: 0 }, use: false });
});

/** The action root factory Controls passes to createSettings. */
function actualRootFactory(): string {
  let result: ts.Node | undefined;
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(source) === "createSettings" &&
      node.arguments[1] &&
      ts.isObjectLiteralExpression(node.arguments[1])
    ) {
      result = node.arguments[1].properties.find(
        (property): property is ts.PropertyAssignment =>
          ts.isPropertyAssignment(property) && property.name.getText(source) === "actions",
      )?.initializer;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!result) {
    throw new Error("Missing actual controls action root factory");
  }
  return result.getText(source);
}

it("attaches one UI-scoped root with the canonical readiness ports independently of gameplay acceptance", () => {
  let ready = false;
  const subscribe = vi.fn(() => () => {});
  const root = {};
  const created = {};
  const actions = {};
  const createAdaActionRoot = vi.fn(() => actions);
  const sandbox = createContext({
    createAdaActionRoot,
    created,
    document: {},
    options: { requiredReady: () => ready, subscribeRequired: subscribe },
    parent: {},
    root,
    state: { accepts: () => false },
  });
  const made = runInContext(
    ts.transpileModule(`const ${actual("requiredReady")}; (${actualRootFactory()})(root);`, {
      compilerOptions: { target: ts.ScriptTarget.ES2023 },
    }).outputText,
    sandbox,
  );
  expect(made).toBe(actions);
  expect(created).toEqual({ actions });
  expect(createAdaActionRoot).toHaveBeenCalledOnce();
  const [policy, element] = createAdaActionRoot.mock.calls[0] as unknown as [
    {
      allowNonPrimaryTouch: boolean;
      pointerRelease: { pointerTarget: unknown };
      required: { ready: () => boolean; subscribe: typeof subscribe };
      scopeParent: unknown;
    },
    unknown,
  ];
  expect(element).toBe(root);
  expect(policy.allowNonPrimaryTouch).toBe(true);
  expect(policy.pointerRelease.pointerTarget).toBe(sandbox.document);
  expect(policy.scopeParent).toBe(sandbox.parent);
  expect(policy.required.subscribe).toBe(subscribe);
  expect(policy.required.ready()).toBe(false);
  ready = true;
  expect(policy.required.ready()).toBe(true);
});

it("invalidates the existing UI capture scope on reset and enabled-state transitions", () => {
  const h = harness(() => true);
  h.adapter.setEnabled(false);
  expect(h.invalidatePressScope).toHaveBeenCalledExactlyOnceWith(h.settings.root);
  h.adapter.setEnabled(false);
  expect(h.invalidatePressScope).toHaveBeenCalledOnce();
  h.adapter.setEnabled(true);
  expect(h.invalidatePressScope).toHaveBeenCalledTimes(2);
});
