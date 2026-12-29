import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";

import {
  createSourceFile,
  isFunctionDeclaration,
  isVariableStatement,
  type Node,
  ScriptTarget,
  type SourceFile,
} from "typescript";
import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import { enemyActorAvailable, type EnemyActorKind } from "../data/enemyActors.ts";
import type { EnemyDefinition } from "../data/enemyCatalog.ts";
import { enemyAssetKey, INDUSTRIAL_BODY_KEYS, PHANTOM_FLAGSHIP_ID } from "../data/enemyIdentity.ts";
import type { GalaxyNumber, Vec, WeaponLevel } from "../data/types.ts";
import { createEnemy, enemyEffects, type EnemyState, stepEnemy } from "../model/ai/index.ts";
import { enemyEquipmentDefinition } from "../model/enemyEquipment.ts";
import { GameModel } from "../model/game/gameModel.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { supportEntropy } from "../testing/launch.ts";

interface Heavy {
  archetype: EnemyActorKind;
  destroyed?: boolean;
  fire?: readonly string[];
  id?: string;
  screen: Vec;
  setup?: (enemy: EnemyState) => void;
  weaponLevel?: WeaponLevel;
}
type Fixture = (
  galaxy: GalaxyNumber,
  heavies: readonly Heavy[],
  pickups?: readonly Vec[],
) => string;

/** A top-level declaration's source without its `export`, to evaluate inside a function body. */
function declared(source: SourceFile, name: string): string {
  const node = source.statements.find(
    (statement: Node) =>
      (isFunctionDeclaration(statement) && statement.name?.text === name) ||
      (isVariableStatement(statement) &&
        statement.declarationList.declarations.some(
          (declaration) => declaration.name.getText(source) === name,
        )),
  );
  assert.ok(node, `production ${name} declaration exists`);
  return node.getText(source).replace(/^export /u, "");
}

/** Evaluate only the actual fixture and projection declarations, never the browser runner. */
function fixtureFactory() {
  const script = createSourceFile(
    "browser-captures.mjs",
    readFileSync(new URL("../../tools/browser-captures.mjs", import.meta.url), "utf8"),
    ScriptTarget.Latest,
    true,
  );
  const declaration = script.statements.find(
    (node) => isFunctionDeclaration(node) && node.name?.text === "heavyFixture",
  );
  assert.ok(declaration, "production heavyFixture declaration exists");
  const support = createSourceFile(
    "browser-support.mjs",
    readFileSync(new URL("../../tools/browser-support.mjs", import.meta.url), "utf8"),
    ScriptTarget.Latest,
    true,
  );
  const projection = support.statements
    .filter(isVariableStatement)
    .flatMap((node) => node.declarationList.declarations)
    .find((node) => node.name.getText(support) === "toWorld")?.initializer;
  assert.ok(projection, "production toWorld declaration exists");
  const batch = createSourceFile(
    "browser-captures-batch.mjs",
    readFileSync(new URL("../../tools/browser-captures-batch.mjs", import.meta.url), "utf8"),
    ScriptTarget.Latest,
    true,
  );
  const weapons = ["UNARMED_PARTS", "destroyWeapons", "assertWeaponsDestroyed"]
    .map((name) => declared(batch, name))
    .join("\n");
  const definitions: EnemyDefinition[] = [];
  const recordedCreate: typeof createEnemy = (definition, identity, position) => {
    definitions.push(definition);
    return createEnemy(definition, identity, position);
  };
  const build = compileFunction(
    `const toWorld = ${projection.getText(support)}; ${weapons}
    return { assertWeaponsDestroyed, fixture: ${declaration.getText(script)} };`,
    [
      "assert",
      "GameModel",
      "CONTENT",
      "supportEntropy",
      "onFixedLayouts",
      "SAVE_RESTORE",
      "restoreSave",
      "enemyActorDefinition",
      "enemyActorAvailable",
      "createEnemy",
      "enemyEffects",
    ],
  );
  const built = build(
    assert,
    GameModel,
    CONTENT,
    supportEntropy,
    onFixedLayouts,
    SAVE_RESTORE,
    restoreSave,
    enemyActorDefinition,
    enemyActorAvailable,
    recordedCreate,
    enemyEffects,
  ) as {
    assertWeaponsDestroyed: (serialized: string, ids: readonly string[]) => void;
    fixture: Fixture;
  };
  return { ...built, definitions };
}

it("keeps default capture IDs, legacy level one and canonical restore/pickup correspondence", () => {
  const { definitions, fixture } = fixtureFactory();
  const serialized = fixture(
    1,
    [{ archetype: "frigate", screen: { x: -170, y: -20 } }],
    [{ x: 0, y: 70 }],
  );
  const saved = JSON.parse(serialized);
  const restored = restoreSave(serialized)!;
  expect(restored).toEqual(saved);
  const actor = restored.flight!.objects.find((object) => object.enemy)!;
  expect(actor.id).toBe("browser-art:frigate:-170");
  expect(actor.enemy!.weaponLevel).toBe(1);
  expect(definitions[0]).toBe(enemyEquipmentDefinition(1, actor.enemy!));
  expect(restored.flight!.objects.some((object) => object.id === "browser-art:upgrade:0")).toBe(
    true,
  );
});

it("resolves Archie's flagship from its final saved identity and level before creating state", () => {
  const { definitions, fixture } = fixtureFactory();
  const restored = restoreSave(
    fixture(6, [
      { archetype: "capital", id: PHANTOM_FLAGSHIP_ID, screen: { x: 150, y: -40 }, weaponLevel: 3 },
    ]),
  )!;
  const actor = restored.flight!.objects.find((object) => object.enemy)!;
  const canonical = enemyEquipmentDefinition(6, actor.enemy!);
  expect(enemyAssetKey(actor.enemy!)).toBe("archie");
  expect(actor.id).toBe(PHANTOM_FLAGSHIP_ID);
  expect(actor.enemy!.id).toBe(actor.id);
  expect(actor.enemy!.weaponLevel).toBe(3);
  expect(actor.hp).toBe(canonical.hp);
  expect(actor.radius).toBe(CONTENT.tuning.flight.shipRadius * canonical.sizeRatio);
  expect(definitions[0]).toBe(canonical);
  expect(canonical).not.toBe(enemyActorDefinition(6, "capital", PHANTOM_FLAGSHIP_ID, 1));
});

it("retains each retaliator hull's variant/cache identity and one canonical Rapid shot per pod", () => {
  const identities = new Map(
    Array.from({ length: 16 }, (_, index) => `fixture-industrial:${index}`).map((id) => [
      enemyAssetKey({ archetype: "retaliator", id }),
      id,
    ]),
  );
  // The Manta gunship and the two industrial bodies roll with equal weight.
  expect([...identities.keys()].sort()).toEqual(["retaliator", ...INDUSTRIAL_BODY_KEYS].sort());
  for (const [variant, id] of identities) {
    const { definitions, fixture } = fixtureFactory();
    const restored = restoreSave(
      fixture(5, [{ archetype: "retaliator", id, screen: { x: -100, y: -40 }, weaponLevel: 3 }]),
    )!;
    const actor = restored.flight!.objects.find((object) => object.enemy)!;
    const enemy = actor.enemy!;
    const canonical = enemyEquipmentDefinition(5, enemy);
    expect(enemyAssetKey(enemy)).toBe(variant);
    expect(enemy.weaponLevel).toBe(3);
    expect(definitions[0]).toBe(canonical);
    // The launcher fires forward only, so the nose starts on Ada, 100 units ahead.
    enemy.facing = { x: 1, y: 0 };
    // Both weapons are due in this step.
    enemy.primaryCooldown = 0.001;
    const intent = stepEnemy(
      canonical,
      {
        adaWidth: CONTENT.tuning.flight.shipRadius * 2,
        aim: 1,
        dt: 1 / 60,
        initialPackSizes: {},
        peers: [enemy],
        player: { x: actor.x + 100, y: actor.y },
        playerTrend: { x: 0, y: 0 },
        playerVelocity: { x: 0, y: 0 },
        routePosition: 1,
        targetable: true,
        view: { bottom: 180, left: 360, right: 360, top: 180 },
        visibility: "visible",
      },
      enemy,
    );
    // One Rapid Missile beside the forward Multi-Laser's fan.
    expect(intent.fire.filter(({ weapon }) => weapon === "rapidMissile")).toHaveLength(1);
    expect(intent.fire.filter(({ weapon }) => weapon === "multiLaser")).toHaveLength(
      canonical.secondFire!.angles.length,
    );
  }
});

it("rejects unavailable actors and post-definition identity or level changes", () => {
  const { fixture } = fixtureFactory();
  expect(() => fixture(1, [{ archetype: "hostileStation", screen: { x: 0, y: 0 } }])).toThrow(
    "available",
  );
  expect(() =>
    fixture(6, [
      {
        archetype: "capital",
        screen: { x: 0, y: 0 },
        setup: (enemy) => {
          enemy.id = PHANTOM_FLAGSHIP_ID;
        },
      },
    ]),
  ).toThrow("identity");
  expect(() =>
    fixture(6, [
      {
        archetype: "capital",
        screen: { x: 0, y: 0 },
        setup: (enemy) => {
          enemy.weaponLevel = 3;
        },
      },
    ]),
  ).toThrow("weaponLevel");
});

it("keeps a destroyed heavy's weapons destroyed after restore, where the stored flag alone does not", () => {
  const { assertWeaponsDestroyed, fixture } = fixtureFactory();
  const restored = restoreSave(
    fixture(1, [{ archetype: "frigate", destroyed: true, screen: { x: -160, y: 130 } }]),
  )!;
  const actor = restored.flight!.objects.find((object) => object.enemy)!;
  const enemy = actor.enemy!;
  expect(enemy.salvaged).toBe(true);
  const intent = stepEnemy(
    enemyEquipmentDefinition(1, enemy),
    {
      adaWidth: CONTENT.tuning.flight.shipRadius * 2,
      aim: 1,
      dt: 1 / 60,
      initialPackSizes: {},
      peers: [enemy],
      player: { x: actor.x + 100, y: actor.y },
      playerTrend: { x: 0, y: 0 },
      playerVelocity: { x: 0, y: 0 },
      routePosition: 1,
      targetable: true,
      view: { bottom: 180, left: 360, right: 360, top: 180 },
      visibility: "visible",
    },
    enemy,
  );
  expect(intent.effects.disabled).toBe(true);
  expect(intent.fire).toEqual([]);
  // The flag the game no longer reads leaves the heavy armed after load.
  const flagged = fixture(1, [
    {
      archetype: "frigate",
      screen: { x: -160, y: 130 },
      setup: (state) => {
        state.disabled = true;
      },
    },
  ]);
  expect(() => assertWeaponsDestroyed(flagged, ["browser-art:frigate:-160"])).toThrow(
    "weapons destroyed",
  );
});
