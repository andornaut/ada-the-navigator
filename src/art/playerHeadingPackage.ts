import { isRecord } from "@andornaut/game-kit/runtime/json";
import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";

import { readShipHeadingContract, SHIP_HEADINGS } from "../model/index.ts";

/** Validates every declared directional player frame group before loading a player art package. */
export function hasPlayerHeadingPackage(paints: readonly string[], value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }
  const root = value;
  if (
    root.version !== 1 ||
    !readShipHeadingContract(root.shipHeadings) ||
    !Array.isArray(root.assets)
  ) {
    return false;
  }
  const groups = new Map<string, Set<number>>();
  let legacyThrustAlias = false;
  let classicAlias = false;
  for (const asset of root.assets as unknown[]) {
    if (!isRecord(asset)) {
      return false;
    }
    const frame = asset;
    if (typeof frame.id !== "string") {
      return false;
    }
    if (frame.id === "ship") {
      if (classicAlias || frame.directionIndex !== 40 || frame.paint !== undefined) {
        return false;
      }
      classicAlias = true;
    }
    legacyThrustAlias ||= frame.id === "ship-thrust";
    const match = /^ship-(?:([a-z][a-z0-9-]*)-)?(\d+)$/u.exec(frame.id);
    if (!match) {
      continue;
    }
    const group = match[1] ?? "idle";
    const index = frame.directionIndex;
    if (
      !Number.isInteger(index) ||
      (index as number) < 0 ||
      (index as number) >= SHIP_HEADINGS ||
      Number(match[2]) !== index ||
      (group === "idle" || group === "thrust" ? frame.paint !== undefined : frame.paint !== group)
    ) {
      return false;
    }
    const indices = getOrInsertComputed(group, () => new Set<number>(), groups);
    if (indices.has(index as number)) {
      return false;
    }
    indices.add(index as number);
  }
  // A package can omit the retired thrust family, but cannot contain a partial family.
  const thrust = groups.get("thrust");
  groups.delete("thrust");
  const required = ["idle", ...paints];
  return (
    classicAlias &&
    (thrust ? thrust.size === SHIP_HEADINGS : !legacyThrustAlias) &&
    groups.size === required.length &&
    required.every((group) => groups.get(group)?.size === SHIP_HEADINGS)
  );
}
