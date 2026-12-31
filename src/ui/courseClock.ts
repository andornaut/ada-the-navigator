import { writeHidden } from "@andornaut/game-kit/runtime/web/ui/dom/domWrite";

import { NEEDLE_COURSE_COPY } from "../data/needleCopy.ts";
import { type CourseClock, courseTimeText } from "../model/index.ts";
import { font, HUD_BUTTON, SPACING, STATUS_PILL, TYPE, units } from "./layout/index.ts";
import { STATUS_COLOURS } from "./statusPill.ts";

const { padding, pill } = STATUS_PILL;

// With a best time: the space above the lines and each line's box, which center the figures.
const BEST_CLOCK = { bestLine: 11, timeLine: 18, top: 1 } as const;

// The ring course clock (art/layout.md "HUD and overlays"): beside the status pill in the HUD's top
// row, whose height it keeps, with the best time on a second line.
export const COURSE_CLOCK_STYLE = `
.ada-controls .ada-course-clock{
  position:absolute;
  left:calc(100% + ${units(SPACING.gap)});
  top:0;
  box-sizing:border-box;
  height:${units(pill.height)};
  padding:0 ${units(padding)};
  display:grid;
  grid-template-columns:auto auto;
  align-content:center;
  column-gap:${units(SPACING.markGap)};
  border-radius:${units(pill.radius)};
  background:${STATUS_COLOURS.panel};
  font:${font(TYPE.label)};
  color:${STATUS_COLOURS.count};
  white-space:nowrap;
  pointer-events:none
}
.ada-controls .ada-course-clock[hidden],
.ada-controls .ada-course-clock > [hidden]{display:none}
.ada-controls .ada-course-clock[data-best]{
  top:${units((pill.height - HUD_BUTTON.disc) / 2)};
  height:${units(HUD_BUTTON.disc)};
  padding-top:${units(BEST_CLOCK.top)};
  align-content:start;
  line-height:${units(BEST_CLOCK.timeLine)}
}
.ada-controls .ada-course-clock-best{
  font:${font({ ...TYPE.count, lineHeight: BEST_CLOCK.bestLine })}
}
.ada-controls .ada-course-clock-time{
  text-align:right;
  font-variant-numeric:tabular-nums
}
`;

/** Mounts the clock on the status pill, which places, shows and hides it. */
export function createCourseClock(status: HTMLElement): {
  dispose(): void;
  show(view: CourseClock | null): void;
} {
  const part = (className: string, text = "") => {
    const node = status.ownerDocument.createElement("span");
    node.className = className;
    node.textContent = text;
    return node;
  };
  const root = part("ada-course-clock");
  root.setAttribute("role", "timer");
  root.hidden = true;
  const time = part("ada-course-clock-time");
  const bestLabel = part("ada-course-clock-best", NEEDLE_COURSE_COPY.bestLabel);
  const best = part("ada-course-clock-time ada-course-clock-best");
  root.append(part("ada-course-clock-label", NEEDLE_COURSE_COPY.timeLabel), time, bestLabel, best);
  status.append(root);

  let shownTime: number | undefined;
  let shownBest: number | null | undefined;
  return {
    dispose: () => root.remove(),
    show(view) {
      writeHidden(view === null, root);
      if (!view) {
        return;
      }
      if (view.time !== shownTime) {
        shownTime = view.time;
        time.textContent = courseTimeText(view.time);
      }
      const nextBest = view.best ?? null;
      if (nextBest !== shownBest) {
        shownBest = nextBest;
        root.toggleAttribute("data-best", nextBest !== null);
        bestLabel.hidden = best.hidden = nextBest === null;
        best.textContent = nextBest === null ? "" : courseTimeText(nextBest);
      }
    },
  };
}
