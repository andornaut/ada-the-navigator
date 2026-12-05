// The on-screen controls' names in player copy (gameplay/player-copy.md): a {move}, {aim} or {use}
// token in a line becomes this name followed by the control's icon (src/ui/controlHelp/controlHelp.ts).
export const CONTROL_WORDS = {
  aim: "right stick",
  move: "left stick",
  use: "Use",
} as const;

export type HelpControl = "aim" | "move" | "use";
export const HELP_CONTROLS: readonly HelpControl[] = ["move", "aim", "use"];

/** Each control's name, written before its icon. */
export type ControlWords = Readonly<Record<HelpControl, string>>;

export type ControlHelpPart =
  | { readonly kind: "text"; readonly text: string }
  | { readonly control: HelpControl; readonly kind: "control" | "controlIcon" };

const isControl = (token: string): token is HelpControl =>
  (HELP_CONTROLS as readonly string[]).includes(token);

/** Text runs and control tokens. In live dialogue, unknown tokens can be literal place names. */
export function controlHelpParts(
  text: string,
  allowLiteralTokens = false,
): readonly ControlHelpPart[] {
  const parts: ControlHelpPart[] = [];
  let start = 0;
  for (const match of text.matchAll(/\{([^{}]+)\}/gu)) {
    if (match.index > start) {
      parts.push({ kind: "text", text: text.slice(start, match.index) });
    }
    const control = match[1]!;
    if (control === "useIcon") {
      parts.push({ control: "use", kind: "controlIcon" });
    } else if (isControl(control)) {
      parts.push({ control, kind: "control" });
    } else if (allowLiteralTokens) {
      parts.push({ kind: "text", text: match[0] });
    } else {
      throw new Error(`Unknown control help token ${control}`);
    }
    start = match.index + match[0].length;
  }
  if (start < text.length) {
    parts.push({ kind: "text", text: text.slice(start) });
  }
  return parts;
}
