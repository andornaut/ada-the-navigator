// The Kit pager in Ada's buttons (src/ui/pager.ts). Before its first arrangement the page count is
// a block as wide as the pager; it measures at its own width, as the arranged steps do.
export const ADA_PAGER_STYLE = `
.ada-pager > .ui-pager-count:not(.ui-action){
  width:max-content
}
`;
