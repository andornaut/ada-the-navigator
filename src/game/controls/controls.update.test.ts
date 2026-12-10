import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import ts from "typescript";
import { expect, it, vi } from "vitest";

import { ControlState } from "../../input/state.ts";
import { createUpdateOffer, type UpdateOffer } from "../../pwa/updateOffer.ts";

const source = ts.createSourceFile(
  "controls.ts",
  readFileSync(new URL("./index.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const factory = source.statements.find(
  (node): node is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(node) && node.name?.text === "createControls",
)!;
const setup = factory.body!.statements.filter((statement) => {
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.some((declaration) =>
      [
        "creatingUpdate",
        "modalOpen",
        "navigationCovered",
        "syncNavigationEntry",
        "update",
      ].includes(declaration.name.getText(source)),
    );
  }
  if (ts.isFunctionDeclaration(statement)) {
    return statement.name?.text === "syncModal";
  }
  return (
    ts.isExpressionStatement(statement) &&
    ts.isBinaryExpression(statement.expression) &&
    statement.expression.left.getText(source) === "creatingUpdate"
  );
});
const adapter = ts.transpileModule(
  [
    "let disposed = false;",
    ...setup.map((statement) => statement.getText(source)),
    "({ dispose() { disposed = true; update?.dispose(); } })",
  ].join("\n"),
  { compilerOptions: { target: ts.ScriptTarget.ES2023 } },
).outputText;

// The overlay: a Station layer that holds the focus, its confirm layer after it, and the update
// layer that the offer opens.
class FakeElement {
  hidden = false;
  parentElement: unknown = null;
  closest(): FakeElement {
    return this;
  }
}

function overlay() {
  const children: FakeElement[] = [];
  const root = {
    append: vi.fn(),
    children,
    classList: { toggle: vi.fn() },
    insertBefore: vi.fn(),
    get lastElementChild() {
      return children.at(-1);
    },
  };
  for (let index = 0; index < 3; index++) {
    const layer = new FakeElement();
    layer.parentElement = root;
    children.push(layer);
  }
  return { focused: children[1]!, root };
}

function harness(cached: boolean, root = overlay().root, activeElement: unknown = null) {
  const state = new ControlState();
  const save = vi.fn();
  const offer = createUpdateOffer();
  const next = { dismiss: vi.fn(), updateNow: vi.fn(async () => {}), version: "next" };
  if (cached) {
    offer.offer(next);
  }
  let owned = false;
  const onPauseChange = vi.fn<(paused: boolean) => void>(() => expect(owned).toBe(true));
  const pauseButton = { hidden: true, inert: false };
  const closed = { isOpen: () => false };
  const owner = runInNewContext(adapter, {
    HTMLElement: FakeElement,
    achievements: closed,
    cheats: closed,
    createUpdateCard(
      _root: unknown,
      _host: unknown,
      card: { onOpenChange(open: boolean): void },
      bridge: UpdateOffer,
    ) {
      let open = false;
      const dispose = bridge.subscribe(({ visible }) => {
        if (open !== visible) {
          open = visible;
          card.onOpenChange(open);
        }
      });
      return { dispose, isOpen: () => open };
    },
    desktop: { reset: vi.fn() },
    document: { activeElement },
    enabled: true,
    exitButton: undefined,
    host: undefined,
    inCurrentView: () => true,
    navigation: { setMode: vi.fn() },
    options: { onPauseChange, update: { offer } },
    pausable: true,
    pause: { ...closed, mapOpen: () => false, menuOpen: () => false },
    pauseButton,
    queueMicrotask,
    resource: closed,
    returnToPause: undefined,
    settings: { ...closed, root },
    state,
    status: { setShown: vi.fn() },
    weaponDetail: closed,
    weapons: { setEnabled: vi.fn() },
  }) as { dispose(): void };
  owned = true;
  return { next, offer, onPauseChange, owner, pauseButton, save, state };
}

it("synchronizes a cached ready offer once the scene owns its controls", async () => {
  const f = harness(true);
  expect(f.onPauseChange).not.toHaveBeenCalled();
  await Promise.resolve();
  expect(f.onPauseChange.mock.calls).toEqual([[true]]);
  expect(f.pauseButton.inert).toBe(true);
  expect(f.state.accepts()).toBe(false);
  f.offer.dismiss();
  expect(f.onPauseChange.mock.calls).toEqual([[true], [false]]);
  expect(f.pauseButton.inert).toBe(false);
  expect(f.state.accepts()).toBe(true);
  expect(f.next.dismiss).toHaveBeenCalledOnce();
  expect(f.next.updateNow).not.toHaveBeenCalled();
  expect(f.save).not.toHaveBeenCalled();
});

it("pauses active controls synchronously when the verified offer arrives", async () => {
  const f = harness(false);
  expect(f.state.accepts()).toBe(true);
  f.offer.offer(f.next);
  expect(f.onPauseChange.mock.calls).toEqual([[true]]);
  expect(f.state.accepts()).toBe(false);
  expect(f.next.updateNow).not.toHaveBeenCalled();
  f.offer.accept(f.save);
  expect(f.next.updateNow).toHaveBeenCalledExactlyOnceWith(f.save);
  await Promise.resolve();
  expect(f.onPauseChange.mock.calls).toEqual([[true], [false]]);
});

it("ignores a queued cached replay after its controls have been disposed", async () => {
  const f = harness(true);
  f.owner.dispose();
  await Promise.resolve();
  expect(f.onPauseChange).not.toHaveBeenCalled();
});

it("leaves the focused layer in place as the offer opens", () => {
  const { focused, root } = overlay();
  const order = [...root.children];
  const f = harness(false, root, focused);
  f.offer.offer(f.next);
  expect(f.onPauseChange.mock.calls).toEqual([[true]]);
  expect(root.append).not.toHaveBeenCalled();
  expect(root.insertBefore).not.toHaveBeenCalled();
  expect(root.children).toEqual(order);
});
