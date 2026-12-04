import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  cycles,
  layerFindings,
  layerOf,
  LAYERS,
  readImports,
  runtimeCycleFindings,
  runtimeEdges,
  specifiers,
} from "../../tools/imports-check.ts";

const layer = (name: string) => LAYERS.findIndex((candidate) => candidate.name === name);

describe("specifiers", () => {
  it("lists relative imports, re-exports, dynamic imports and inline types", () => {
    expect(
      specifiers(
        [
          'import { a } from "./a.ts";',
          'import type { B } from "../b.ts";',
          'import { type C, type D } from "./c.ts";',
          'import { type E, e } from "./e.ts";',
          'export { f } from "./f.ts";',
          'export type * from "./g.ts";',
          'export { type K } from "./k.ts";',
          'const h = await import("./h.ts");',
          'type I = import("./i.ts").I;',
          'import style from "./j.css?inline";',
          'import { join } from "node:path";',
          'import Phaser from "phaser";',
        ].join("\n"),
      ),
    ).toEqual([
      { specifier: "./a.ts", typeOnly: false },
      { specifier: "../b.ts", typeOnly: true },
      { specifier: "./c.ts", typeOnly: false },
      { specifier: "./e.ts", typeOnly: false },
      { specifier: "./f.ts", typeOnly: false },
      { specifier: "./g.ts", typeOnly: true },
      { specifier: "./k.ts", typeOnly: false },
      { specifier: "./h.ts", typeOnly: false },
      { specifier: "./i.ts", typeOnly: true },
      { specifier: "./j.css", typeOnly: false },
    ]);
  });
});

describe("cycles", () => {
  it("reports each strongly connected component once and ignores unknown targets", () => {
    const graph = new Map([
      ["a", ["b", "outside"]],
      ["b", ["c"]],
      ["c", ["a", "d"]],
      ["d", ["e"]],
      ["e", ["d"]],
      ["f", ["f"]],
      ["g", ["a"]],
    ]);
    expect(cycles(graph)).toEqual([["d", "e"], ["a", "b", "c"], ["f"]]);
  });

  it("reports runtime cycles and lets type-only imports close a cycle within a layer", () => {
    const value = (target: string) => ({ target, typeOnly: false });
    const type = (target: string) => ({ target, typeOnly: true });
    const graph = new Map([
      ["src/model/a.ts", [value("src/model/b.ts")]],
      ["src/model/b.ts", [type("src/model/a.ts")]],
      ["src/model/c.ts", [value("src/model/d.ts")]],
      ["src/model/d.ts", [value("src/model/c.ts")]],
    ]);
    expect(runtimeCycleFindings(graph)).toEqual([
      "src/model/c.ts is in a runtime import cycle",
      "src/model/d.ts is in a runtime import cycle",
    ]);
  });

  it("counts an inline type import as runtime, so it closes a runtime cycle", () => {
    const edges = (source: string) =>
      specifiers(source).map(({ specifier, typeOnly }) => ({
        target: `src/model/${specifier.slice(2)}`,
        typeOnly,
      }));
    const graph = new Map([
      ["src/model/a.ts", edges('import { b } from "./b.ts";')],
      ["src/model/b.ts", edges('import { type A } from "./a.ts";')],
      ["src/model/c.ts", edges('import { d } from "./d.ts";')],
      ["src/model/d.ts", edges('import type { C } from "./c.ts";')],
    ]);
    expect(runtimeCycleFindings(graph)).toEqual([
      "src/model/a.ts is in a runtime import cycle",
      "src/model/b.ts is in a runtime import cycle",
    ]);
  });
});

describe("layers", () => {
  it("places each area in one layer, lowest first", () => {
    expect(layerOf("src/data/galaxies.ts")).toBe(layer("data"));
    expect(layerOf("src/art/index.ts")).toBe(layer("art"));
    expect(layerOf("src/art/shipJets.ts")).toBe(layer("art"));
    expect(layerOf("src/art/forwardFlightJets.ts")).toBe(layer("art"));
    expect(layerOf("src/saving/index.ts")).toBe(layer("saving"));
    expect(layerOf("src/game/sceneHud.ts")).toBe(layer("scene"));
    expect(layerOf("src/game/renderLoop.ts")).toBe(layer("scene"));
    expect(layerOf("src/game/nested/anotherAdapter.ts")).toBe(layer("scene"));
    expect(layerOf("src/ui/story/storyPresentation.ts")).toBe(layer("ui"));
    expect(layerOf("src/ui/layout/core/tokens.ts")).toBe(layer("layout and input state"));
    expect(layerOf("src/ui/map/layout/mapScreen.ts")).toBe(layer("layout and input state"));
    expect(layerOf("src/ui/map/mapScreen.ts")).toBe(layer("ui"));
    expect(layerOf("src/ui/modal.ts")).toBe(layer("ui"));
    expect(layerOf("src/input/index.ts")).toBe(layer("layout and input state"));
    expect(layerOf("src/input/desktop.ts")).toBe(layer("layout and input state"));
    expect(layerOf("src/game/controls/index.ts")).toBe(layer("scene"));
    expect(layerOf("src/loading/startup.ts")).toBe(layer("platform"));
    expect(layerOf("src/entry/bootstrap.ts")).toBe(layer("entry"));
    expect(layerOf("src/entry/anotherPage.ts")).toBe(layer("entry"));
    expect(layerOf("src/entry/landing.test.ts")).toBe(layer("support"));
    expect(layerOf("src/ui/actions/actionRoot.fixture.ts")).toBe(layer("support"));
    expect(layerOf("src/ui/modal.test.ts")).toBe(layer("support"));
    expect(layerOf("src/unknown.ts")).toBe(-1);
    expect(layer("data")).toBeLessThan(layer("model"));
    expect(layer("model")).toBeLessThan(layer("saving"));
    expect(layer("saving")).toBeLessThan(layer("art"));
    expect(layer("ui")).toBeLessThan(layer("scene"));
  });

  it("refuses imports from a higher layer, type-only ones included, and unplaced modules", () => {
    const graph = new Map([
      [
        "src/data/a.ts",
        [
          { target: "src/model/b.ts", typeOnly: true },
          { target: "src/buildLabel.ts", typeOnly: false },
        ],
      ],
      ["src/data/a.test.ts", [{ target: "src/entry/main.ts", typeOnly: false }]],
      ["src/loading/a.ts", [{ target: "src/entry/bootstrap.ts", typeOnly: false }]],
      ["src/art/a.ts", [{ target: "src/game/nested/b.ts", typeOnly: true }]],
      ["src/ui/card.ts", [{ target: "src/ui/actions/actionRoot.fixture.ts", typeOnly: false }]],
      ["src/extra.ts", []],
    ]);
    expect(layerFindings(graph)).toEqual([
      "src/data/a.ts (data) imports src/model/b.ts (model)",
      "src/loading/a.ts (platform) imports src/entry/bootstrap.ts (entry)",
      "src/art/a.ts (art) imports src/game/nested/b.ts (scene)",
      "src/ui/card.ts (ui) imports src/ui/actions/actionRoot.fixture.ts (support)",
      "src/extra.ts is in no layer",
    ]);
  });

  it("allows public entries and internal imports but catches private imports across areas", () => {
    const graph = new Map<string, ReturnType<typeof readImports>>();
    const add = (path: string, source: string) => graph.set(path, readImports(path, source));
    add(
      "src/ui/pause/pauseCard.ts",
      [
        'import { createQuestsScreen } from "../quests/index.ts";',
        'import type { QuestFlightLogEntry } from "../quests/questsBodyTree.ts";',
        'import { paint } from "../ship/index.ts";',
        'import type { ShipView } from "../ship/shipCard.ts";',
        'export { shade } from "./pauseStyles.ts";',
      ].join("\n"),
    );
    add("src/ui/quests/questsScreen.ts", 'import { questsBodyTree } from "./questsBodyTree.ts";');
    add(
      "src/ui/station/station.ts",
      [
        'import { createDialoguePanel } from "../conversation/index.ts";',
        'import type { DialogueSpeaker } from "../conversation/dialoguePanel.ts";',
      ].join("\n"),
    );
    add(
      "src/ui/recovery.ts",
      [
        'import {bindAdaRecoveryActionRoot} from "./actions/index.ts";',
        'import {rootPressGuard} from "./actions/pressScope.ts";',
      ].join("\n"),
    );
    add("src/game/scene.ts", 'const art = import("../art/shipJets.ts");');
    add("src/ui/modal.test.ts", 'import { paint } from "./ship/shipCard.ts";');

    expect(layerFindings(graph)).toEqual([
      "src/ui/pause/pauseCard.ts imports src/ui/quests/questsBodyTree.ts directly. Use src/ui/quests/index.ts",
      "src/ui/pause/pauseCard.ts imports src/ui/ship/shipCard.ts directly. Use src/ui/ship/index.ts",
      "src/ui/station/station.ts imports src/ui/conversation/dialoguePanel.ts directly. " +
        "Use src/ui/conversation/index.ts",
      "src/ui/recovery.ts imports src/ui/actions/pressScope.ts directly. Use src/ui/actions/index.ts",
      "src/game/scene.ts imports src/art/shipJets.ts directly. Use src/art/index.ts",
    ]);
  });

  it("enforces separate Local Map UI and layout entries", () => {
    const graph = new Map<string, ReturnType<typeof readImports>>();
    const add = (path: string, source: string) => graph.set(path, readImports(path, source));
    add(
      "src/ui/pause/pauseCard.ts",
      [
        'import { createMapScreen } from "../map/index.ts";',
        'import { fitRegion } from "../map/layout/index.ts";',
        'import { createMapScreen } from "../map/mapScreen.ts";',
        'import { fitRegion } from "../map/layout/mapScreen.ts";',
      ].join("\n"),
    );
    add(
      "src/ui/map/mapScreen.ts",
      [
        'import { mapChromeTrees } from "./mapChromeTree.ts";',
        'import { fitRegion } from "./layout/index.ts";',
        'import { fogStampBounds } from "./layout/mapFog.ts";',
      ].join("\n"),
    );
    add(
      "src/ui/map/layout/index.ts",
      [
        'export { fogStampBounds } from "./mapFog.ts";',
        'export { fitRegion } from "./mapScreen.ts";',
        'export { createMapScreen } from "../index.ts";',
      ].join("\n"),
    );

    expect(layerFindings(graph)).toEqual([
      "src/ui/pause/pauseCard.ts imports src/ui/map/layout/mapScreen.ts directly. " +
        "Use src/ui/map/layout/index.ts",
      "src/ui/pause/pauseCard.ts imports src/ui/map/mapScreen.ts directly. Use src/ui/map/index.ts",
      "src/ui/map/mapScreen.ts imports src/ui/map/layout/mapFog.ts directly. " +
        "Use src/ui/map/layout/index.ts",
      "src/ui/map/layout/index.ts (layout and input state) imports src/ui/map/index.ts (ui)",
    ]);
  });

  it("loads project Vite plugins through the build entry", () => {
    const source = readFileSync(new URL("../../vite.config.ts", import.meta.url), "utf8");
    expect(readImports("vite.config.ts", source)).toEqual([
      { target: "src/build/index.ts", typeOnly: true },
    ]);
  });

  it("loads save codecs and integrity checks without loading chapter or flight runtimes", () => {
    const root = fileURLToPath(new URL("../..", import.meta.url));
    // The runtime edges of readGraph's sources (src/ and tools/ modules), read only for the
    // modules this walk reaches rather than for the whole repository.
    const edges = (path: string): readonly string[] => {
      if (
        !/^(?:src|tools)\/.*\.(?:mjs|mts|ts)$/u.test(path) ||
        /\.d\.m?ts$/u.test(path) ||
        !existsSync(join(root, path))
      ) {
        return [];
      }
      const imports = readImports(path, readFileSync(join(root, path), "utf8"));
      return runtimeEdges(new Map([[path, imports]])).get(path)!;
    };
    const reached = new Set<string>();
    const visit = (path: string): void => {
      if (reached.has(path)) {
        return;
      }
      reached.add(path);
      for (const target of edges(path)) {
        visit(target);
      }
    };
    visit("src/saving/index.ts");

    expect(reached).toContain("src/saving/codec.ts");
    expect(reached).toContain("src/saving/integrity.ts");
    expect(reached).toContain("src/model/enemyBeamState.ts");
    expect(reached).toContain("src/model/needle/state/index.ts");
    expect([...reached].filter((path) => path.startsWith("src/model/andromeda/")).sort()).toEqual([
      "src/model/andromeda/places/index.ts",
      "src/model/andromeda/state/index.ts",
    ]);
    const gameplayEntries = [
      "src/model/andromeda/index.ts",
      "src/model/andromeda/runtime.ts",
      "src/model/flight/index.ts",
      "src/model/flight/enemyBeams.ts",
      "src/model/game/chapters.ts",
      "src/model/game/gameModel.ts",
      "src/model/game/index.ts",
      "src/model/hostileStations/materialization/index.ts",
      "src/model/needle/runtime/index.ts",
      "src/model/phantom/chapter.ts",
      "src/model/phantom/index.ts",
    ];
    expect(gameplayEntries.filter((path) => reached.has(path))).toEqual([]);
  });
});
