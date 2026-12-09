import { FNV_BASIS, fnv1a } from "@andornaut/game-kit/runtime/random";
/** A seeded value in [0, 1) from an id such as a ship's or a pack's, fixed for its life. */
export function seeded(id: string, salt: number): number {
  return fnv1a(FNV_BASIS ^ salt, id) / 2 ** 32;
}
