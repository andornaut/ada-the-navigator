import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import ts from "typescript";
import { expect, it, vi } from "vitest";

import { FeedbackSound } from "../platform/index.ts";
import type { MusicView } from "../platform/music.ts";
import { observeMusic } from "./sceneMusic.ts";

const source = ts.createSourceFile(
  "sceneUi.ts",
  readFileSync(new URL("sceneUi.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);

/** The scene's own callback, by the name it is declared or passed under. */
function callback(name: string, context: object): (...values: unknown[]) => void {
  let found: ts.Expression | undefined;
  const visit = (node: ts.Node) => {
    if (
      (ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node)) &&
      node.name.getText(source) === name &&
      node.initializer &&
      ts.isArrowFunction(node.initializer)
    ) {
      found = node.initializer;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const { outputText } = ts.transpileModule(`(${found!.getText(source)})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2023 },
  });
  return runInContext(outputText, createContext(context)) as (...values: unknown[]) => void;
}

it("stops Music as the page hides, when no further frame runs", () => {
  const update = vi.fn<(view: MusicView) => void>();
  const flight = { galaxy: 1 };
  const scene = {
    controls: { reset: vi.fn() },
    feedbackSound: { music: { update }, stopFlightSounds: vi.fn() },
    model: {
      bossFight: null,
      inDanger: false,
      screen: "space",
      state: { dialogue: null, docked: null, flight, mode: "space" },
    },
    settingsOpen: false,
  };
  callback("hide", {
    flushScene: vi.fn(),
    observeMusic,
    pauseNetworkPlayClock: vi.fn(),
    pausedMapFrames: new WeakMap(),
    scanViews: new WeakMap(),
    scene,
  })();
  expect(update).toHaveBeenCalledExactlyOnceWith({
    boss: null,
    covered: false,
    danger: false,
    flight,
    hidden: true,
    place: "sunflower",
  });
});

it("applies the Music and Sound effects settings independently", () => {
  const feedbackSound = new FeedbackSound();
  const change = callback("onFeedbackChange", {
    scene: {
      cameras: { main: { shakeEffect: { reset: vi.fn() } } },
      feedbackSound,
      reducedMotion: false,
    },
    screenShakes: () => true,
  });
  for (const [music, sound] of [
    [true, false],
    [false, true],
    [false, false],
    [true, true],
  ]) {
    change({ music, reducedMotion: false, sound });
    expect([feedbackSound.music.enabled, feedbackSound.enabled]).toEqual([music, sound]);
  }
});

it("opens audio from the window's gestures and the page's visibility", () => {
  const calls: ts.CallExpression[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(source) === "scene.feedbackSound.keepRunning"
    ) {
      calls.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  expect(calls.map((call) => call.arguments.map((entry) => entry.getText(source)))).toEqual([
    ["window", "document"],
  ]);
});
