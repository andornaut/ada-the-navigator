import { logicalView } from "@andornaut/game-kit/runtime/view/playView";
import { layoutViews } from "@andornaut/game-kit/test/layoutViews";

// Base play coordinates match Chibi's landscape view inside the expanded canvas.
export const SCREEN = { height: 360, width: 720 } as const;

/**
 * The most world Ada can see on any supported screen: the widest logical view among Game Kit's
 * landscape layout views, the notched phone's (874x402 CSS, about 782.69x360). Rules that spare
 * what Ada can see judge against it, so nothing in a notched margin vanishes in view.
 */
export const WIDEST_VIEW = layoutViews("landscape", SCREEN)
  .map(({ css }) => logicalView(SCREEN, css))
  .reduce((widest, view) => (view.width > widest.width ? view : widest));
