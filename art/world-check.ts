import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

import paths from "./build-paths.json" with { type: "json" };
import { GALAXIES, manifestUrl, readManifest } from "./tools/manifest.ts";

const producers = [
  "stations",
  "friendly",
  "cartwheel-props",
  "whirlpool",
  "feature-trails",
  "smoke-bank",
  "spent-rocks",
  "hull-scrap",
  "needle-channels",
  "needle-sky",
  "job-art",
  "allies",
  "aboard",
];
const homes = ["core", ...GALAXIES] as const;
const manifests = homes.map((home) => "public" + manifestUrl(home));
// Backdrop consumes the band when it builds the Needle lattice.
const band = "public/art/needle/band.json";
const shared = [...manifests, band];
const outputs = paths.world.filter((path) => !shared.includes(path));
const worldUrls = new Set(paths.world.map((path) => path.slice("public".length)));
const sources = [
  ".prettierrc",
  "art/sources/archie-heavy-packing.json",
  "art/sources/whale-metadata.json",
  "art/tools/aboard-title-ship.ts",
  "art/tools/aboard.ts",
  "art/tools/allies.ts",
  "art/tools/capital-tops.ts",
  "art/tools/cartwheel-props.ts",
  "art/tools/crafts.ts",
  "art/tools/debris-sheets.ts",
  "art/tools/debris.ts",
  "art/tools/enemy-outline.ts",
  "art/tools/enemy-size.ts",
  "art/tools/feature-trails.ts",
  "art/tools/fleet-models.ts",
  "art/tools/fleet.ts",
  "art/tools/friend-stories.ts",
  "art/tools/friendly-craft-models.ts",
  "art/tools/friendly-craft.ts",
  "art/tools/friendly-models.ts",
  "art/tools/friendly-projects.ts",
  "art/tools/friendly-whale-models.ts",
  "art/tools/friendly-whales.ts",
  "art/tools/friendly.ts",
  "art/tools/galaxy-landmarks.ts",
  "art/tools/heavies.ts",
  "art/tools/heavy-restraint.ts",
  "art/tools/hull-roots.ts",
  "art/tools/hull-scrap.ts",
  "art/tools/job-art.ts",
  "art/tools/manifest.ts",
  "art/tools/needle-channels.ts",
  "art/tools/needle-common.ts",
  "art/tools/needle-sky.ts",
  "art/tools/nose.ts",
  "art/tools/oklab.ts",
  "art/tools/paint.ts",
  "art/tools/palette.ts",
  "art/tools/projection.ts",
  "art/tools/projects.ts",
  "art/tools/retaliator-models.ts",
  "art/tools/shard-geometry.ts",
  "art/tools/shard-palette-pack.ts",
  "art/tools/sheet-grid.ts",
  "art/tools/ship-model.ts",
  "art/tools/ship-paths.ts",
  "art/tools/ship-surface.ts",
  "art/tools/silhouette.ts",
  "art/tools/smoke-bank.ts",
  "art/tools/solid.ts",
  "art/tools/spent-rocks.ts",
  "art/tools/sprite-sheet.ts",
  "art/tools/station-models.ts",
  "art/tools/stations.ts",
  "art/tools/visible.ts",
  "art/tools/whirlpool.ts",
  "public/art/andromeda/enemies/hostileStationGarnet-hardpoints.json",
  "public/art/asteroids.json",
  "public/art/cartwheel/enemies/hostileStationClaim-hardpoints.json",
  "public/art/cartwheel/enemies/platformWheel-hardpoints.json",
  "public/art/cartwheel/ore-field.json",
  "public/art/enemies/archie-hardpoints.json",
  "public/art/enemies/fleetCapital-hardpoints.json",
  "public/art/enemies/fleetCapitalBroad-hardpoints.json",
  "public/art/enemies/fleetCapitalCrossbow-hardpoints.json",
  "public/art/enemies/fleetCapitalForked-hardpoints.json",
  "public/art/enemies/fleetCapitalManta-hardpoints.json",
  "public/art/enemies/fleetCapitalOutrigger-hardpoints.json",
  "public/art/enemies/fleetFighter-jets.json",
  "public/art/enemies/fleetFrigate-hardpoints.json",
  "public/art/enemies/fleetFrigateTwin-hardpoints.json",
  "public/art/enemies/fleetInterceptor-jets.json",
  "public/art/enemies/fleetRetaliator-hardpoints.json",
  "public/art/enemies/fleetRetaliator-jets.json",
  "public/art/enemies/fleetRetaliatorCargoHauler-hardpoints.json",
  "public/art/enemies/fleetRetaliatorCargoHauler-jets.json",
  "public/art/enemies/fleetRetaliatorMiningFreighter-hardpoints.json",
  "public/art/enemies/fleetRetaliatorMiningFreighter-jets.json",
  "public/art/enemies/fleetSwarm-jets.json",
  "public/art/enemies/hostileStationCoral-hardpoints.json",
  "public/art/galaxies.json",
  "public/art/ore-nugget.json",
  "public/art/quantum-jump.json",
  "public/art/ship-jets.json",
  "public/art/ship-materials.json",
  "public/art/ship-nose.json",
  "public/art/space-palette.json",
  "public/art/stardust.json",
  "public/art/title-screen.json",
  "src/art/jetGeometry.ts",
  "src/art/shipJets.ts",
  "src/data",
  "src/lib",
  "src/lib/svgText.ts",
  "src/model",
];
const inputs = ["art/build-paths.json", "art/world-check.ts", band, ...sources];

function referencesWorld(value: unknown): boolean {
  if (typeof value === "string") return worldUrls.has(value);
  if (value === null || typeof value !== "object") return false;
  return Object.values(value).some(referencesWorld);
}

function registrations() {
  return JSON.stringify(
    homes.map((home) => {
      const { assets, sidecars, ...links } = readManifest(home);
      return {
        assets: assets.filter(referencesWorld),
        links: Object.fromEntries(
          Object.entries(links).filter(([, value]) => referencesWorld(value)),
        ),
        sidecars: Object.fromEntries(
          Object.entries((sidecars ?? {}) as Record<string, Record<string, string>>)
            .map(
              ([craft, paths]) =>
                [
                  craft,
                  Object.fromEntries(
                    Object.entries(paths).filter(([, path]) => referencesWorld(path)),
                  ),
                ] as const,
            )
            .filter(([, paths]) => Object.keys(paths).length),
        ),
      };
    }),
  );
}

function build() {
  console.log("build world");
  const scratch = mkdtempSync(join(tmpdir(), "ada-world-check-"));
  try {
    for (const path of [...sources, ...manifests]) {
      const target = join(scratch, path);
      mkdirSync(dirname(target), { recursive: true });
      cpSync(path, target, { recursive: true });
    }
    for (const path of paths.world) mkdirSync(dirname(join(scratch, path)), { recursive: true });
    symlinkSync(resolve("node_modules"), join(scratch, "node_modules"), "dir");
    for (const name of producers) {
      execFileSync(process.execPath, [`art/tools/${name}.ts`], { cwd: scratch, stdio: "inherit" });
    }
    for (const path of shared) {
      if (!readFileSync(join(scratch, path)).equals(readFileSync(path))) {
        throw new Error(`World rebuild changes ${path}. Run the aggregate world art build.`);
      }
    }
    const actual = readdirSync(join(scratch, "public/art"), {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(scratch, join(entry.parentPath, entry.name)))
      .sort();
    const expected = [
      ...new Set([...sources.filter((path) => path.startsWith("public/art/")), ...paths.world]),
    ].sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error("Staged World output paths differ from art/build-paths.json");
    }
    for (const path of outputs) {
      mkdirSync(dirname(path), { recursive: true });
      cpSync(join(scratch, path), path);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const receipt = "art/world-fingerprints.json";

export function verifySharedArt() {
  const check = (manifest: string, files: readonly string[], phase: string) => {
    const { inputs } = JSON.parse(readFileSync(manifest, "utf8")) as {
      inputs: Record<string, string>;
    };
    for (const path of files) {
      const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
      if (inputs[path] !== hash) {
        throw new Error(
          `Shared art fingerprint changed: ${path}. Run the owning aggregate build, then node art/build.ts --regenerate-all ${phase}.`,
        );
      }
    }
  };
  check(receipt, shared, "world");
  check("art/ship-fingerprints.json", ["public/art/ship-materials.json"], "ship");
}

export function worldPhase(sharedInputs: readonly string[]) {
  return {
    check: { paths: outputs },
    sets: {
      world: {
        build,
        derivedInput: { paths: manifests, read: registrations },
        inputs,
        outputs,
      },
    },
    validation: {
      inputPaths: [...sharedInputs, ...inputs, ...manifests],
      manifest: receipt,
      sharedInputs,
    },
  };
}
