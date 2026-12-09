import type { ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import { pagerSize } from "@andornaut/game-kit/runtime/ui/pager";
import type { PagerView } from "@andornaut/game-kit/runtime/web/ui/dom/pager";

/**
 * Arranges a shown pager at its natural width, Previous, the page count and Next 8 px apart, and
 * returns its size, or undefined while its parts have no layout.
 */
export function fitPager(pager: PagerView): ButtonSize | undefined {
  const sizes = pager.measure();
  if ([sizes.previous, sizes.count, sizes.next].some((size) => !size.width || !size.height)) {
    return undefined;
  }
  const size = pagerSize(sizes);
  pager.arrange({ press: { margin: 0 }, sizes, width: size.width });
  return size;
}
