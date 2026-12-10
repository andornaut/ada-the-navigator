/**
 * A title spoken or shown as body text, as a sentence: a closing period unless it already ends
 * in sentence punctuation (gameplay/player-copy.md). An empty title stays empty.
 */
export function sentence(title: string): string {
  return title === "" || /[.?!]$/u.test(title) ? title : `${title}.`;
}
