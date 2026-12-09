import { lineParts } from "@andornaut/game-kit/runtime/lines";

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
  return lineParts({}, text).map((part): ControlHelpPart => {
    if (part.kind === "text") {
      return part;
    }
    if (part.name === "useIcon") {
      return { control: "use", kind: "controlIcon" };
    }
    if (isControl(part.name)) {
      return { control: part.name, kind: "control" };
    }
    if (allowLiteralTokens) {
      return { kind: "text", text: part.source };
    }
    throw new Error(`Unknown control help token ${part.name}`);
  });
}
