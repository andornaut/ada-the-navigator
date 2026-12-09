// A computed style value on a test page's <html> without safe-area insets: the turned-frame
// stylesheet's --inset-* as 0px, which Game Kit readFrameInsets reads, and "" for any other
// property.
export function noFrameInset(name: string): string {
  return name.startsWith("--inset-") ? "0px" : "";
}
