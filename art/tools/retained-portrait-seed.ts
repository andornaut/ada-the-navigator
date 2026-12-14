import retained from "../sources/retained-portrait-input.json" with { type: "json" };
import { editManifest, readManifest } from "./manifest.ts";

const homes = ["core", "andromeda"] as const;
const pending = homes.filter((home) => {
  const ids = new Set(readManifest(home).assets.map(({ id }) => id));
  const rows = retained[home];
  const existing = rows.filter(({ id }) => ids.has(id)).length;
  if (existing === rows.length) return false;
  if (existing !== 0) throw new Error(`Incomplete ${home} retained portrait rows`);
  if (ids.size !== 0) throw new Error(`Seed ${home} retained portraits before its producers`);
  return true;
});

for (const home of pending) {
  editManifest(home, (manifest) => {
    manifest.assets.push(...retained[home]);
  });
}
