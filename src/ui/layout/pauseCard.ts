import { UI_SCOPE } from "./core/index.ts";

const PAUSE_COLUMNS = `${UI_SCOPE} [data-dialog="pause"] > .ui-modal-body > .ui-modal-content
  > .ada-stack > .ui-layout-columns`;

/** Two stable, equal-width action columns, with native reading order down each column. */
export const PAUSE_GRID_STYLE = `
${PAUSE_COLUMNS} > .ui-layout-stack{
  grid-template-columns:minmax(0,1fr)
}
`;
