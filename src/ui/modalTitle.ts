/** Fit at the title's final width, before its measured height is handed to the card. */
export function fitModalTitle(title: HTMLElement): void {
  delete title.dataset.titleOverflow;
  if (title.hidden || !title.textContent?.trim()) {
    return;
  }
  const style = getComputedStyle(title);
  const lineHeight = parseFloat(style.lineHeight);
  const height = parseFloat(style.height);
  // Computed line boxes can differ from the CSS line height by a subpixel.
  if (height > lineHeight * 2 + 0.5) {
    title.dataset.titleOverflow = String(Math.ceil((height - 0.5) / lineHeight));
  }
}
