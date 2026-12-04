import controlPresentationCss from "@andornaut/game-kit/runtime/web/ui/dom/controlPresentation.css?raw";
import controlsCss from "@andornaut/game-kit/runtime/web/ui/dom/controls.css?raw";

import { font, kitUnits, SPACING, TEXT_TOKENS, TYPE, units } from "./core/index.ts";

export const ADA_CONTROL_PRESENTATION_STYLE = `${controlsCss}\n${controlPresentationCss}
.ada-button-presentation{
  flex-direction:column;
  align-items:stretch;
  align-self:start;
  min-width:0;
  max-width:100%;
  gap:${units(SPACING.markGap)}
}
.ada-button-presentation[data-ui-placement="center"]{
  align-self:center;
  align-items:stretch
}
.ada-button-presentation > .ada-button-reason{
  margin:0;
  font:${font(TYPE.body)};
  color:${TEXT_TOKENS.supporting};
  overflow-wrap:anywhere
}
.ada-page-divider[data-axis="vertical"]{
  width:${kitUnits("--ui-page-divider-thickness")};
  height:auto;
  align-self:stretch
}
`;
