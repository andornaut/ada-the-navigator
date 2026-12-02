// The action footer's faces (src/ui/actionFooter.ts and the Kit card's pinned footer). Each face
// wraps its native button, which alone owns the press target. The face fills its arranged slot
// and keeps its max-content size during the Kit's measurement pass.
export const ACTION_FOOTER_STYLE = `
.ada-action-footer > .ui-action::before{
  pointer-events:none
}
.ada-footer-face:not([hidden]){
  display:flex
}
.ada-action-footer:not([data-ui-action-measuring]) > .ui-action > .ui-standard-button{
  width:100%;
  height:100%
}
`;
