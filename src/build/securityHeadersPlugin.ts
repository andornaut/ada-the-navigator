import { TRANSPORT_FILE_RULES } from "@andornaut/game-kit/build/securityHeaders";
import * as kit from "@andornaut/game-kit/build/securityHeadersPlugin";
import type { Plugin } from "vite";

import {
  BASE_DIRECTIVES,
  COMMON_RULE,
  FILE_RULES,
  HASHED_ASSET_PATH,
  PAGE_RULES,
} from "./securityPolicy.ts";

const HEADING =
  "Written by the build from src/build/securityPolicy.ts, Game Kit's transport file rules and " +
  "the hashes of each page's inline blocks.";

// The kit's security headers plugin with the game's policy (securityPolicy.ts): writes
// dist/_headers with the common headers on every path, a year's caching for hashed build output,
// the kit's transport file rules and a Content-Security-Policy per page rule. Fails the build for
// an unhashed file under the hashed asset path.
export function securityHeadersPlugin(): Plugin {
  return kit.securityHeadersPlugin({
    base: BASE_DIRECTIVES,
    fileRules: [COMMON_RULE, ...FILE_RULES, ...TRANSPORT_FILE_RULES],
    hashedAssetPath: HASHED_ASSET_PATH,
    heading: HEADING,
    pageRules: PAGE_RULES,
  });
}
