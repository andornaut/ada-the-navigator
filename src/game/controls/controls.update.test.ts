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
        "followModals",
        "leaveModals",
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
    ["creatingUpdate", "followModals"].includes(statement.expression.left.getText(source))
  );
});
const adapter = ts.transpileModule(
  [
    "let disposed = false;",
    ...setup.map((statement) => statement.getText(source)),
    "({ dispose() { disposed = true; leaveModals(); update?.dispose(); } })",
  ].join("\n"),
  { compilerOptions: { target: ts.ScriptTarget.ES2023 } },
).outputText;

// The Kit modal stack over the overlay, as holdModalStack shares it: open cards pause play, and
// every change notifies its subscribers.
function modalStack() {
  const open = new Set<unknown>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  return {
    close(card: unknown) {
      open.delete(card);
      notify();
    },
    isOpen: () => open.size > 0,
    open(card: unknown) {
      open.add(card);
      notify();
    },
    pauses: () => open.size > 0,
    subscribe(listener: () => void) {
      listeners.add(listener);
      listener();
      return () => listeners.delete(listener);
    },
  };
}

function harness(cached: boolean) {
  const state = new ControlState();
  const stack = modalStack();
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
    achievements: closed,
    cheats: closed,
    createUpdateCard(
      _root: unknown,
      _host: unknown,
      card: { onOpenChange(open: boolean): void },
      bridge: UpdateOffer,
    ) {
      // As the Kit card does: the pause hook runs before the card opens on the stack, and its
      // release after the card closes. Update now closes the card while the build switches.
      let open = false;
      const view = {};
      const dispose = bridge.subscribe(({ accepting, visible }) => {
        if (open !== (visible && !accepting)) {
          open = visible && !accepting;
          if (open) {
            card.onOpenChange(true);
            stack.open(view);
          } else {
            stack.close(view);
            card.onOpenChange(false);
          }
        }
      });
      return { dispose, isOpen: () => open };
    },
    desktop: { reset: vi.fn() },
    enabled: true,
    exitButton: undefined,
    host: undefined,
    inCurrentView: () => true,
    modals: { stack },
    navigation: { setMode: vi.fn() },
    options: { onPauseChange, update: { offer } },
    pausable: true,
    pause: { ...closed, mapOpen: () => false, menuOpen: () => false },
    pauseButton,
    queueMicrotask,
    resource: closed,
    returnToPause: undefined,
    settings: { ...closed, root: { classList: { toggle: vi.fn() } } },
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
  // Update now closes the card at once, releasing the pause, and the switch runs with no card.
  f.offer.accept(f.save);
  expect(f.onPauseChange.mock.calls).toEqual([[true], [false]]);
  expect(f.pauseButton.inert).toBe(false);
  expect(f.next.updateNow).toHaveBeenCalledExactlyOnceWith(f.save);
});

it("ignores a queued cached replay after its controls have been disposed", async () => {
  const f = harness(true);
  f.owner.dispose();
  await Promise.resolve();
  expect(f.onPauseChange).not.toHaveBeenCalled();
});
