import placement from "../sources/packed-cast-placement.json" with { type: "json" };
import { editManifest, GALAXIES, readManifest } from "./manifest.ts";

// Run after the non-portrait producers have placed the successors in each manifest.
const pending = GALAXIES.map((home) => {
  const assets = [...readManifest(home).assets];
  const recipe = placement[home];
  const ids = recipe.flatMap((block) => block.ids);
  const present = new Set(assets.map(({ id }) => id));
  const existing = ids.filter((id) => present.has(id)).length;
  if (existing === ids.length) return;
  if (existing !== 0) throw new Error(`Incomplete ${home} packed cast slots`);
  for (const { before, ids } of recipe) {
    const at = assets.findIndex(({ id }) => id === before);
    if (at < 0) throw new Error(`Missing ${home} packed cast successor: ${before}`);
    assets.splice(at, 0, ...ids.map((id) => ({ id })));
  }
  return { home, assets };
});

for (const entry of pending) {
  if (!entry) continue;
  editManifest(entry.home, (manifest) => {
    manifest.assets = entry.assets;
  });
}
