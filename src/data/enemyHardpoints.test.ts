import { describe, expect, it } from "vitest";

import archieFile from "../../public/art/enemies/archie-hardpoints.json";
import capitalFile from "../../public/art/enemies/fleetCapital-hardpoints.json";
import frigateFile from "../../public/art/enemies/fleetFrigate-hardpoints.json";
import exported from "../../tools/enemy-hardpoints.json";
import { enemyCatalog, type EnemyDefinition } from "./enemyCatalog.ts";
import { exportHardpoints } from "./enemyHardpoints.ts";

interface ArtFile {
  fill: string[];
  frame: number;
  hardpoints: { aim?: string; id: string; role: string }[];
  tiers: { mounts: Record<string, { armed: true } | null>; positions: number[] }[];
  weaponTops: Record<string, { aim: string; top: string }>;
}
const art: Record<"capital" | "frigate", ArtFile> = {
  capital: capitalFile as ArtFile,
  frigate: frigateFile as ArtFile,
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
    "arms each %s mount where Art arms it at every tier, and Art draws a top for each weapon",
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
          expect(catalog[id] !== null, `${id} ${tier.positions.join("-")}`).toBe(
            tier.mounts[id] !== null,
          );
        }
      });
      // The core capital serves Hammer and the ordinary Sunflower loadouts.
      const required =
        archetype === "capital"
          ? ["chargedLance", "laser", "rapidMissile", "scattershot"]
          : ["laser", "heavyMissile"];
      expect(Object.keys(file.weaponTops)).toEqual(expect.arrayContaining(required));
    },
  );

  it("gives Archie's capital the capital's mounts and tiers", () => {
    const archie = archieFile as ArtFile;
    expect(archie.fill).toEqual(art.capital.fill);
    expect(archie.tiers).toEqual(art.capital.tiers);
    expect(archie.weaponTops).toEqual({
      chargedLance: { aim: "target", top: "lance" },
      mineLayer: { aim: "aft", top: "hopper" },
      multiLaser: { aim: "target", top: "triple" },
      scattershot: { aim: "target", top: "spread" },
    });
  });
});
