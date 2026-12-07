export type DialogueIcon = "cargo" | "holodisk" | "ore" | "stardust" | "towing";

export interface DialogueInlineIcon {
  readonly start: number;
  readonly end: number;
  readonly icon: DialogueIcon;
  /** Overrides the visible wording; the original range remains available to assistive technology. */
  readonly visibleText?: string;
}

export type DialogueText =
  string | { readonly text: string; readonly icons: readonly DialogueInlineIcon[] };
