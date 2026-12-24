import { expect, it } from "vitest";

import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import type { EnemyActorKind } from "../data/enemyActors.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import { ROUTE, type RoutePosition } from "../data/galaxies.ts";
import { createEnemy } from "./ai/index.ts";
import { type Parts, partsReach, worldParts } from "./convex.ts";
import { enemyDrawnReach, enemyHull, enemyPartOutline } from "./enemyBody.ts";

const TURNS = Array.from({ length: 16 }, (_, index) => {
  const angle = (index * Math.PI) / 8;
  return { x: Math.cos(angle), y: Math.sin(angle) };
});

it.each(Object.keys(enemyCatalog) as EnemyActorKind[])(
  "bounds every drawn piece of a %s at any heading, aim and damage",
  (archetype) => {
    const reachOf = (parts: Parts | null) => (parts ? partsReach(worldParts(parts)) : 0);
    ROUTE.forEach((galaxy, index) => {
      const position = (index + 1) as RoutePosition;
      for (const id of ["pack:0,0#1:0", "pack:1,2#1:0", "named"]) {
        const enemy = createEnemy(
          enemyActorDefinition(galaxy, archetype, id, 1),
          { archetype, id, packId: null, phase: 0, weaponLevel: 1 },
          { x: 0, y: 0 },
        );
        const bound = enemyDrawnReach(position, enemy);
        let farthest = 0;
        for (const facing of TURNS) {
          farthest = Math.max(farthest, reachOf(enemyHull({ ...enemy, facing }, position)));
          for (const aim of TURNS) {
            for (const hp of [0, 1]) {
              const hardpoints = enemy.hardpoints.map((part) => ({ ...part, aim, hp }));
              for (const part of hardpoints) {
                const outline = enemyPartOutline(
                  position,
                  { ...enemy, aim, facing, hardpoints },
                  part.id,
                );
                farthest = Math.max(farthest, reachOf(outline));
              }
            }
          }
        }
        expect(bound === null).toBe(enemyHull(enemy, position) === null);
        expect(bound ?? 0).toBeGreaterThanOrEqual(farthest);
      }
    });
  },
);
