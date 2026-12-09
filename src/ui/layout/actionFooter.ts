import { DIALOGUE_CHOICE_STACK_CLASS } from "@andornaut/game-kit/runtime/web/ui/dom/dialoguePanel";

// The action footer's faces (src/ui/actionFooter.ts, the Kit card's pinned footer and the Kit
// dialogue choice stack). Each face wraps its native button, which alone owns the press target.
// The face fills its arranged slot and keeps its max-content size during the Kit's measurement
// pass.
const FOOTER = `:is(.ada-action-footer,.${DIALOGUE_CHOICE_STACK_CLASS})`;

export const ACTION_FOOTER_STYLE = `
${FOOTER} > .ui-action::before{
  pointer-events:none
}
.ada-footer-face:not([hidden]){
  display:flex
}
${FOOTER}:not([data-ui-action-measuring]) > .ui-action > .ui-standard-button{
  width:100%;
  height:100%
}
`;
