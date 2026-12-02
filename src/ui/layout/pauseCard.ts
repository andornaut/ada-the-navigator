import { COMPACT_VIEWPORT, units } from "./css.ts";
import { UI_SCOPE } from "./tokens.ts";

// On a compact viewport the Pause grid's capped labels sit this far lower.
const CAP_LABEL_DROP = 1;
const PAUSE_COLUMNS = `${UI_SCOPE} [data-dialog="pause"] > .ui-modal-body > .ui-modal-content
  > .ada-stack > .ui-layout-columns`;

/** Two stable, equal-width action columns, with native reading order down each column. */
export const PAUSE_GRID_STYLE = `
${PAUSE_COLUMNS} > .ui-layout-stack{
  grid-template-columns:minmax(0,1fr)
}
@media ${COMPACT_VIEWPORT}{
  ${PAUSE_COLUMNS} .ada-pause-cap-label{transform:translateY(${units(CAP_LABEL_DROP)})}
}
`;
