// Update observer support: hash a staged update archive from the bytes of its original transfers.
// The observer attaches each Chrome DevTools Protocol session that carries the archive parts (the
// page's and the service worker's) before staging starts. Each part's response streams to the
// observer as it arrives (Network.streamResourceContent), so nothing is read back from the
// inspector cache afterwards, nothing is fetched again and the renderer, service worker and
// caches see the same transfers.
import { createHash } from "node:crypto";

/** A build's whole-build archive: its part paths in part order, byte size and SHA-256. */
export interface ExpectedArchive {
  readonly byteSize: number;
  readonly paths: readonly string[];
  readonly sha256: string;
}

/** One observed transfer of an archive part, its bytes in arrival order. */
export interface CapturedTransfer {
  readonly chunks: readonly Uint8Array[];
  readonly error?: string;
  readonly finished: boolean;
  readonly path: string;
}

/** The CDP session surface the capture uses, as Playwright's CDPSession provides it. */
export interface CaptureSession {
  on(event: string, handler: (params: unknown) => void): unknown;
  off(event: string, handler: (params: unknown) => void): unknown;
  send(
    method: "Network.streamResourceContent",
    params: { requestId: string },
  ): Promise<{ bufferedData: string }>;
}

/**
 * The archive from its parts' captured bytes, in archive part order: each part's size and
 * SHA-256, then the whole archive's. Throws when a part is missing, transferred more than once,
 * failed or incomplete, or when the combined size or hash differs from the build's archive.
 */
export function combineArchiveParts(
  expected: ExpectedArchive,
  captured: readonly CapturedTransfer[],
) {
  const hash = createHash("sha256");
  let byteSize = 0;
  const parts = expected.paths.map((path) => {
    const transfers = captured.filter((transfer) => transfer.path === path);
    if (transfers.length !== 1) {
      throw new Error(`Archive part ${path} has ${transfers.length} transfers, not one`);
    }
    const transfer = transfers[0]!;
    if (transfer.error !== undefined || !transfer.finished) {
      throw new Error(`Archive part ${path} did not finish: ${transfer.error ?? "incomplete"}`);
    }
    const part = createHash("sha256");
    let size = 0;
    for (const chunk of transfer.chunks) {
      hash.update(chunk);
      part.update(chunk);
      size += chunk.length;
    }
    byteSize += size;
    return { byteSize: size, path, sha256: part.digest("hex") };
  });
  const sha256 = hash.digest("hex");
  if (byteSize !== expected.byteSize || sha256 !== expected.sha256) {
    throw new Error(
      `Captured archive ${sha256} (${byteSize} bytes) is not ${expected.sha256} ` +
        `(${expected.byteSize} bytes)`,
    );
  }
  return { byteSize, parts, sha256 };
}

interface LiveTransfer {
  buffered: Buffer | null;
  readonly chunks: Buffer[];
  error?: string;
  finished: boolean;
  readonly path: string;
}

/** Captures the original transfers of `expected`'s parts on `origin` from each attached session. */
export function archiveCapture(origin: string, expected: ExpectedArchive) {
  const transfers: LiveTransfer[] = [];
  const capture = {
    /** Subscribes to one CDP session with Network enabled; returns a detach function. */
    attach(session: CaptureSession): () => void {
      const live = new Map<string, LiveTransfer>();
      const on = <T>(event: string, handler: (params: T) => void) => {
        const listener = handler as (params: unknown) => void;
        session.on(event, listener);
        return () => session.off(event, listener);
      };
      const stops = [
        on<{ requestId: string; response: { url: string } }>(
          "Network.responseReceived",
          ({ requestId, response }) => {
            const url = new URL(response.url);
            if (url.origin !== origin || !expected.paths.includes(url.pathname)) {
              return;
            }
            // The bytes buffered before streaming starts come back with the command; later ones
            // arrive as dataReceived events, which may precede that reply.
            const transfer: LiveTransfer = {
              buffered: null,
              chunks: [],
              finished: false,
              path: url.pathname,
            };
            live.set(requestId, transfer);
            transfers.push(transfer);
            session
              .send("Network.streamResourceContent", { requestId })
              .then(({ bufferedData }) => {
                transfer.buffered = Buffer.from(bufferedData, "base64");
              })
              .catch((error: unknown) => {
                transfer.error = `streamResourceContent: ${String(error)}`;
              });
          },
        ),
        on<{ data?: string; requestId: string }>("Network.dataReceived", ({ data, requestId }) => {
          // Without streaming, dataReceived carries only lengths.
          if (data) {
            live.get(requestId)?.chunks.push(Buffer.from(data, "base64"));
          }
        }),
        on<{ requestId: string }>("Network.loadingFinished", ({ requestId }) => {
          const transfer = live.get(requestId);
          if (transfer) {
            transfer.finished = true;
          }
        }),
        on<{ errorText: string; requestId: string }>(
          "Network.loadingFailed",
          ({ errorText, requestId }) => {
            const transfer = live.get(requestId);
            if (transfer) {
              transfer.error = errorText;
            }
          },
        ),
      ];
      return () => stops.forEach((stop) => stop());
    },
    /** Each transfer seen so far, its bytes in arrival order after any buffered prefix. */
    transfers(): CapturedTransfer[] {
      return transfers.map(({ buffered, chunks, error, finished, path }) => {
        const streamless = buffered === null && error === undefined && finished;
        const failure = streamless ? "streaming never started" : error;
        return {
          chunks: buffered === null ? chunks : [buffered, ...chunks],
          finished,
          path,
          ...(failure === undefined ? {} : { error: failure }),
        };
      });
    },
    /** The verified archive; see combineArchiveParts. */
    verify() {
      return combineArchiveParts(expected, capture.transfers());
    },
  };
  return capture;
}
