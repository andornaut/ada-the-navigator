import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import reference from "../sources/story-reference.json" with { type: "json" };
import { readManifest, replaceEntries } from "./manifest.ts";
import { ADA_ROOM_THUMBNAIL } from "./pixel-house.ts";
import type { buildStoryCompositions } from "./story-compositions.ts";

type Compositions = Awaited<ReturnType<typeof buildStoryCompositions>>;

const sleepGlow = "story-ada-room-sleep-glow";
const skywatch = "story-ada-skywatch";
const newScenes = [
  "story-community-garden-rain",
  "story-ada-room-party",
  "story-ada-room-party-glow-1",
  "story-ada-room-party-glow-2",
  "story-ada-room-party-glow-3",
  "story-ada-room-night-glowing",
  "story-ada-room-party-ada",
  "story-schoolyard-friends",
];
const bases: Readonly<Partial<Record<string, string>>> = {
  "story-ada-room-unpolished-cats": "story-ada-room-unpolished",
  "story-front-door-mom": "story-front-door",
  "story-ada-room-recorder-dad": "story-ada-room-recorder",
  "story-ada-room-sleep": "story-ada-room-night",
  "story-ada-room-morning-cats": "story-ada-room-morning",
  "story-ada-room-party-ada": "story-ada-room-party",
};

const registered = new Set([
  ...reference.assets
    .map(({ id }) => id)
    .filter((id) => id !== skywatch && id !== "story-penny-sitting"),
  ...newScenes,
]);

export function storyRegistration() {
  const { assets, storyCompositions, storyOvernight } = readManifest("core");
  const successor = assets.findIndex(({ id }) => id === skywatch);
  return {
    rows: assets.filter(({ id }) => registered.has(id)),
    beforeSkywatch:
      successor < 0
        ? []
        : assets.slice(Math.max(0, successor - registered.size), successor).map(({ id }) => id),
    storyCompositions,
    storyOvernight,
  };
}

export function registerStoryCompositions(input: string, verify = false) {
  const { assets, scenes } = JSON.parse(readFileSync(input, "utf8")) as Compositions;
  const ordered = [
    ...reference.assets
      .map(({ id }) => id)
      .filter((id) => id === sleepGlow || Object.hasOwn(scenes, id)),
    ...newScenes,
  ];
  const owned = new Set(ordered);
  assert.equal(owned.size, ordered.length, "Duplicate story composition order entry");
  for (const id of Object.keys(scenes)) assert(owned.has(id), `Missing registration order: ${id}`);

  const published = new Map(assets.map((asset) => [asset.id, asset]));
  const rows = ordered.map((id) => {
    const scene = scenes[id];
    const asset = published.get(id === sleepGlow ? id : (scene?.base ?? ""));
    assert(asset, `Missing generated story composition asset: ${id}`);
    const { path, width, height, displayWidth, displayHeight, at } = asset;
    const row = { id, path, width, height, displayWidth, displayHeight, facing: "front" };
    if (id === sleepGlow) {
      assert(at, "Missing generated sleep glow position");
      return { ...row, pivot: { x: 0, y: 0 }, at };
    }
    assert(scene?.subject, `Missing generated story subject: ${id}`);
    const base = bases[id];
    return {
      ...row,
      pivot: { x: 0.5, y: 0.5 },
      subject: scene.subject,
      ...(base === undefined ? {} : { base }),
      ...(id === "story-ada-room" ? { thumbnail: ADA_ROOM_THUMBNAIL } : {}),
    };
  });

  const manifest = readManifest("core");
  const successor = manifest.assets.findIndex(({ id }) => id === skywatch);
  assert(successor >= 0, `Missing Core story composition successor: ${skywatch}`);
  if (verify) {
    assert.deepEqual(
      storyRegistration(),
      {
        rows,
        beforeSkywatch: rows.map(({ id }) => id),
        storyCompositions: "/art/story-compositions.json",
        storyOvernight: "/art/story-overnight.json",
      },
      "Story composition Core registrations changed. Run the aggregate art build.",
    );
    return;
  }
  replaceEntries(
    "core",
    (id) => owned.has(id),
    rows,
    (id) => id === skywatch,
  );
}

if (import.meta.main) {
  const [input, ...extra] = process.argv.slice(2);
  assert(input && extra.length === 0, "Pass the generated story-compositions.json");
  registerStoryCompositions(input);
}
