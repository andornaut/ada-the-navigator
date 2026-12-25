import { largestLogicalView } from "@andornaut/game-kit/runtime/web/view/layoutViews";

// Base play coordinates match Chibi's landscape view inside the expanded canvas.
export const SCREEN = { height: 360, width: 720 } as const;

/**
 * The most world Ada can see on any supported screen: the largest logical view among Game Kit's
 * landscape layout views, the notched phone's (874x402 CSS, about 782.69x360). Rules that spare
 * what Ada can see judge against it, so nothing in a notched margin vanishes in view.
 */
export const WIDEST_VIEW = largestLogicalView("landscape", SCREEN);

/** Screen px past the view's edge within which an object's outline is still drawn. */
export const DRAW_MARGIN = 60;

/**
 * Screen px past the edge of WIDEST_VIEW within which moving ships and rocks meet other objects, on
 * every device. It covers DRAW_MARGIN and the widest move that parts two objects overlapping as
 * one enters, so neither moves in view.
 */
export const CONTACT_VIEW_MARGIN = 220;
