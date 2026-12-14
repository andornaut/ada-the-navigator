// World producers contribute their own entries to one project catalog.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { json } from "./projection.ts";

const path = fileURLToPath(new URL("../../public/art/projects.json", import.meta.url));
const REVEAL = { durationMs: 600, easing: "cubicOut" } as const;

// Keep the authored catalog order even when producers first populate it from scratch.
const PROJECT_ORDER = [
  "greenhouseRing",
  "workshopCrane",
  "salvageBeacons",
  "courierSchool",
  "spareBeacon",
  "channelLights",
  "loomHall",
  "practiceBerth",
  "routeExchange",
] as const;

export function writeProjects(owned: Readonly<Record<string, unknown>>) {
  const current = existsSync(path)
    ? (JSON.parse(readFileSync(path, "utf8")) as { projects?: Record<string, unknown> })
    : {};
  const projects: Record<string, unknown> = { ...current.projects };
  for (const [id, project] of Object.entries(owned)) {
    projects[id] = project;
  }
  const ordered = Object.fromEntries(
    PROJECT_ORDER.filter((id) => Object.hasOwn(projects, id)).map((id) => [id, projects[id]]),
  );
  const text = json({ version: 1, reveal: REVEAL, projects: { ...ordered, ...projects } });
  if (!existsSync(path) || readFileSync(path, "utf8") !== text) {
    writeFileSync(path, text);
  }
}
