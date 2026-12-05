export type DialogueIcon = "cargo" | "holodisk" | "ore" | "stardust" | "towing";

export interface DialogueInlineIcon {
  readonly start: number;
  readonly end: number;
  readonly icon: DialogueIcon;
}

export type DialogueText =
  string | { readonly text: string; readonly icons: readonly DialogueInlineIcon[] };
