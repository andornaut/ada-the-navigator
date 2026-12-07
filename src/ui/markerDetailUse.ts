/** A live flight action offered by the marker whose details are open. */
export interface MarkerDetailUse {
  readonly label: () => string | null;
  readonly reason?: (() => string | null) | undefined;
  readonly run: () => void;
}
