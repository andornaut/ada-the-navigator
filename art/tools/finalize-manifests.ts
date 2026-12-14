import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import order from "../sources/manifest-order.json" with { type: "json" };
import { editManifest, GALAXIES, readManifest } from "./manifest.ts";

const files = ["core", ...GALAXIES] as const;

const coreLinks = {
  spacePalette: "/art/space-palette.json",
  storyCompositions: "/art/story-compositions.json",
  storyOvernight: "/art/story-overnight.json",
  storyTransition: "/art/story-transition.json",
};

type RowOrder = string | (string | number)[];

function orderedIds(rows: readonly RowOrder[]): string[] {
  return rows.flatMap((row) => {
    if (typeof row === "string") return [row];
    const [prefix, first, count, width, suffix] = row;
    if (
      typeof prefix !== "string" ||
      typeof first !== "number" ||
      typeof count !== "number" ||
      typeof width !== "number" ||
      typeof suffix !== "string"
    ) {
      throw new Error("Invalid art manifest ID range");
    }
    return Array.from(
      { length: count },
      (_, index) => prefix + String(first + index).padStart(width, "0") + suffix,
    );
  });
}

/** Restore the shipped serialization order after all manifest writers finish a fresh build. */
function finalize() {
  const completed = files.map((file) => {
    const manifest = readManifest(file);
    if (file === "core") {
      for (const [key, path] of Object.entries(coreLinks)) {
        if (
          (manifest[key] !== undefined && manifest[key] !== path) ||
          !existsSync(fileURLToPath(new URL(`../../public${path}`, import.meta.url)))
        ) {
          throw new Error(`Invalid Core manifest link ${key}: ${path}`);
        }
        manifest[key] = path;
      }
    }

    const source = order[file];
    const ids = orderedIds(source.ids);
    const rows = new Map(manifest.assets.map((row) => [row.id, row]));
    const missing = ids.filter((id) => !rows.has(id));
    const expected = new Set(ids);
    const extra = [...rows.keys()].filter((id) => !expected.has(id));
    if (
      missing.length ||
      extra.length ||
      expected.size !== ids.length ||
      rows.size !== manifest.assets.length
    ) {
      throw new Error(
        `Cannot finalize ${file} manifest (missing: ${missing.join(", ")}; extra: ${extra.join(", ")})`,
      );
    }
    const actualKeys = Object.keys(manifest).sort();
    const expectedKeys = source.fields.toSorted();
    if (actualKeys.join("\0") !== expectedKeys.join("\0")) {
      throw new Error(`Cannot finalize ${file} manifest keys: ${actualKeys.join(", ")}`);
    }
    manifest.assets = ids.map((id) => {
      const row = rows.get(id)!;
      if (!("path" in row) || typeof row.path !== "string" || row.path.length === 0) {
        throw new Error(`Cannot finalize pathless ${file} manifest row: ${id}`);
      }
      return row;
    });
    return {
      file,
      values: source.fields.map((key) => [key, manifest[key]] as const),
    };
  });
  // Check every completed manifest before writing any of them.
  for (const { file, values } of completed) {
    editManifest(file, (manifest) => {
      for (const key of Object.keys(manifest)) delete manifest[key];
      Object.assign(manifest, Object.fromEntries(values));
    });
  }
}

if (import.meta.main) finalize();
