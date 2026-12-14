import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { editManifest, GALAXIES, manifestUrl, readManifest } from "./manifest.ts";
import { json } from "./projection.ts";

const ORE_NUGGET = "ore-nugget";
const MANIFESTS = ["core", ...GALAXIES] as const;

function initializeManifests(): void {
  const targets = MANIFESTS.map((id) => ({
    id,
    path: fileURLToPath(new URL(`../../public${manifestUrl(id)}`, import.meta.url)),
  }));
  const installed = targets.find(({ path }) => existsSync(path));
  if (installed) throw new Error(`Cannot initialize over installed manifest: ${installed.id}`);
  const galaxies = Object.fromEntries(GALAXIES.map((id) => [id, manifestUrl(id)]));
  for (const { id, path } of targets) {
    const schema = { version: 1, assets: [] };
    const contents =
      id === "core"
        ? {
            version: schema.version,
            ui: { manifest: "/art/ui/manifest.json", basePath: "/art/ui/" },
            galaxies,
            assets: schema.assets,
          }
        : schema;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, json(contents), { flag: "wx" });
  }
}

/** Restore the Core slot weapons will fill after the fleet has placed its rows. */
function seedOreNuggetSlot(): void {
  editManifest("core", (manifest) => {
    if (manifest.assets.some(({ id }) => id === ORE_NUGGET)) return;
    // World runs later. During the fleet pass, the next shipped row already
    // available after this slot is the first cargo hauler frame.
    const next = ["craft-miner-0", "enemy-retaliatorCargoHauler-0"]
      .map((successor) => manifest.assets.findIndex(({ id }) => id === successor))
      .find((index) => index !== -1);
    if (next === undefined) throw new Error("Core is missing the ore-nugget slot successor");
    manifest.assets.splice(next, 0, { id: ORE_NUGGET });
  });
}

function checkManifestSlots(): void {
  const row = readManifest("core").assets.find(({ id }) => id === ORE_NUGGET);
  if (!row || !("path" in row) || row.path !== "/art/ore-nugget.png") {
    throw new Error("Core is missing the generated ore-nugget row");
  }
  for (const file of MANIFESTS) {
    for (const row of readManifest(file).assets) {
      if (!("path" in row) || typeof row.path !== "string" || row.path === "") {
        throw new Error(`Unfilled art manifest row in ${file}: ${row.id}`);
      }
    }
  }
}

if (import.meta.main) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === "--initialize" && rest.length === 0) initializeManifests();
  else if (mode === "--ore-nugget" && rest.length === 0) seedOreNuggetSlot();
  else if (mode === "--check" && rest.length === 0) checkManifestSlots();
  else
    throw new Error(
      "Usage: node art/tools/core-manifest-seed.ts (--initialize | --ore-nugget | --check)",
    );
}
