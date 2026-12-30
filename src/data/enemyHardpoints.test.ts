import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import archieFile from "../../public/art/enemies/archie-hardpoints.json";
import capitalFile from "../../public/art/enemies/fleetCapital-hardpoints.json";
import frigateFile from "../../public/art/enemies/fleetFrigate-hardpoints.json";
import exported from "../../tools/enemy-hardpoints.json";
import { heavyRoster } from "../testing/heavyRoster.ts";
import { enemyCatalog, type EnemyDefinition } from "./enemyCatalog.ts";
import { exportHardpoints } from "./enemyHardpoints.ts";

interface ArtFile {
  fill: string[];
  frame: number;
  hardpoints: { aim?: string; capped?: boolean; id: string; role: string }[];
  tiers: { mounts: Record<string, { armed: true } | null>; positions: number[] }[];
  weaponTops: Record<string, { aim: string; top: string }>;
}
const art: Record<"capital" | "frigate", ArtFile> = {
  capital: capitalFile as ArtFile,
  frigate: frigateFile as ArtFile,
};

/** The hardpoints file of a frigate or capital hull design; Archie's has no fleet name. */
const hullFile = (assetKey: string): ArtFile => {
  const file =
    assetKey === "archie" ? assetKey : `fleet${assetKey[0]!.toUpperCase()}${assetKey.slice(1)}`;
  const url = new URL(`../../public/art/enemies/${file}-hardpoints.json`, import.meta.url);
  return JSON.parse(readFileSync(url, "utf8")) as ArtFile;
};

describe("hardpoint export for Art", () => {
  it("matches the catalog's frigate and capital layouts and Art's retaliator mount", () => {
    // Regenerate tools/enemy-hardpoints.json from exportHardpoints() after a layout change.
    expect(exported).toEqual(exportHardpoints());
  });

  it.each(["frigate", "capital"] as const)(
    "lists every %s hardpoint with Art's id and role, and every mount at Art's offset",
    (archetype) => {
      const file = art[archetype];
      const listed = exportHardpoints().archetypes[archetype]!.hardpoints;
      // The export omits the fixed front Lasers, whose offsets the fleet's files carry.
      expect(listed.map((part) => part.id).sort()).toEqual(
        file.hardpoints
          .filter((part) => part.aim !== "facing")
          .map((part) => part.id)
          .sort(),
      );
      for (const part of listed) {
        expect(part.role).toBe(file.hardpoints.find(({ id }) => id === part.id)!.role);
      }
      const definition: EnemyDefinition = enemyCatalog[archetype];
      for (const id of file.fill) {
        const offset = definition.mounts!.offsets[id]!;
        expect(listed.find((part) => part.id === id)!.offset, id).toEqual([offset.x, offset.y]);
      }
    },
  );

  it.each(["frigate", "capital"] as const)(
    "arms each %s mount only where Art lets a ship of the class's own hull arm it",
    (archetype) => {
      const file = art[archetype];
      const mounts = (enemyCatalog[archetype] as EnemyDefinition).mounts!;
      expect(mounts.fill).toEqual(file.fill);
      expect(mounts.tiers.map((tier) => tier.positions)).toEqual(
        file.tiers.map((tier) => tier.positions),
      );
      file.tiers.forEach((tier, index) => {
        const catalog = mounts.tiers[index]!.mounts;
        for (const id of file.fill) {
          if (catalog[id] !== null) {
            expect(tier.mounts[id], `${id} ${tier.positions.join("-")}`).not.toBeNull();
          }
        }
      });
    },
  );

  it("draws a top on each frigate's and capital's own hull for every turret weapon it carries", () => {
    for (const { archetype, definition, name } of heavyRoster()) {
      if (archetype !== "capital" && archetype !== "frigate") {
        continue;
      }
      const { weaponTops } = hullFile(definition.assetKey ?? archetype);
      for (const part of definition.hardpoints) {
        if (part.kind === "weapon" && !part.fixed) {
          expect(Object.keys(weaponTops), `${name} ${part.id}`).toContain(part.fire.weapon);
        }
      }
    }
  });

  it("draws a capped plate on every mount a frigate or capital leaves unarmed", () => {
    for (const { archetype, definition, name } of heavyRoster()) {
      if (archetype !== "capital" && archetype !== "frigate") {
        continue;
      }
      const { fill, hardpoints } = hullFile(definition.assetKey ?? archetype);
      const armed = new Set(definition.hardpoints.map(({ id }) => id));
      const drawn = new Set(hardpoints.filter(({ capped }) => capped).map(({ id }) => id));
      const unarmed = fill.filter((id) => !armed.has(id));
      expect(
        unarmed.filter((id) => !drawn.has(id)),
        name,
      ).toEqual([]);
    }
  });

  it("gives Archie's capital the other capitals' mounts and tiers", () => {
    const archie = archieFile as ArtFile;
    const manta = hullFile("capitalManta");
    expect(archie.fill).toEqual(manta.fill);
    expect(archie.tiers).toEqual(manta.tiers);
  });

  it("lets only Hammer's hull arm its claws at positions 1 and 2", () => {
    const early = (key: string) =>
      hullFile(key)
        .tiers.filter(({ positions }) => positions[0]! <= 2)
        .flatMap(({ mounts }) => ["claw-left", "claw-right"].map((id) => mounts[id]));
    expect(early("capital")).toEqual([{ armed: true }, { armed: true }]);
    expect(early("capitalManta")).toEqual([null, null]);
    expect(hullFile("capital").weaponTops.multiLaser).toEqual({ aim: "target", top: "triple" });
  });
});
