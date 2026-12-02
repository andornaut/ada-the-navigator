import { CAST } from "../data/cast.ts";
import { ARCHIE_NAMED } from "../data/conversations.ts";
import type { KeeperKey } from "../model/keepers.ts";

/** A keeper's existing display name, including the named Archie. */
export function keeperName(key: KeeperKey): string {
  return key === "archie" ? ARCHIE_NAMED.name : CAST[key].name;
}
