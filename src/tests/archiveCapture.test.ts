import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";

import { describe, expect, it } from "vitest";

import { archiveCapture, combineArchiveParts } from "../../tools/archive-capture.ts";

const origin = "https://ada.example";
const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const archive = Buffer.from("0123456789abcdefghijklmnopqrstuvwxyz");
const partBytes = [archive.subarray(0, 20), archive.subarray(20)];
const paths = [0, 1].map((index) => `/.game-kit/archive-${sha(archive)}-${index}.bin`);
const expected = { byteSize: archive.length, paths, sha256: sha(archive) };

/** A CDP session double: buffered bytes per request, and every command it was sent. */
class Session extends EventEmitter {
  readonly sent: string[] = [];
  readonly buffered = new Map<string, Buffer>();
  readonly replies: (() => void)[] = [];
  send(method: string, { requestId }: { requestId: string }) {
    this.sent.push(method);
    return new Promise<{ bufferedData: string }>((resolve) => {
      // Replies wait for flush(), so streamed data can arrive before them.
      this.replies.push(() =>
        resolve({
          bufferedData: (this.buffered.get(requestId) ?? Buffer.alloc(0)).toString("base64"),
        }),
      );
    });
  }
  async flush() {
    for (const reply of this.replies.splice(0)) {
      reply();
    }
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
  }
  respond(requestId: string, path: string, at = origin) {
    this.emit("Network.responseReceived", { requestId, response: { url: `${at}${path}` } });
  }
  data(requestId: string, bytes?: Buffer) {
    this.emit("Network.dataReceived", {
      requestId,
      ...(bytes ? { data: bytes.toString("base64") } : {}),
    });
  }
  finish(requestId: string) {
    this.emit("Network.loadingFinished", { requestId });
  }
}

/**
 * Each part transferred once: its first 6 bytes buffered before streaming starts, the rest
 * streamed in two chunks that arrive before the streaming command's reply.
 */
async function transfer(session: Session, order = [0, 1]) {
  for (const index of order) {
    const bytes = partBytes[index]!;
    const id = `r${index}`;
    session.buffered.set(id, bytes.subarray(0, 6));
    session.respond(id, paths[index]!);
    session.data(id);
    session.data(id, bytes.subarray(6, 11));
    session.data(id, bytes.subarray(11));
    session.finish(id);
  }
  await session.flush();
}

describe("update archive capture from the original transfers", () => {
  it("hashes the ordered bytes of each part and the whole archive", async () => {
    const session = new Session();
    const capture = archiveCapture(origin, expected);
    capture.attach(session);
    session.respond("other", "/play/");
    session.respond("elsewhere", paths[0]!, "https://other.example");
    // Parts may arrive in either order; the archive is combined in part order.
    await transfer(session, [1, 0]);
    expect(capture.verify()).toEqual({
      byteSize: archive.length,
      parts: partBytes.map((bytes, index) => ({
        byteSize: bytes.length,
        path: paths[index],
        sha256: sha(bytes),
      })),
      sha256: sha(archive),
    });
    // Only streaming was requested: no inspector read-back and no second fetch.
    expect(session.sent).toEqual([
      "Network.streamResourceContent",
      "Network.streamResourceContent",
    ]);
  });

  it("captures a part carried by another attached session, such as the service worker's", async () => {
    const page = new Session();
    const worker = new Session();
    const capture = archiveCapture(origin, expected);
    capture.attach(page);
    const detach = capture.attach(worker);
    await transfer(worker);
    detach();
    worker.respond("late", paths[0]!);
    expect(capture.verify().sha256).toBe(sha(archive));
  });

  it.each([
    ["a missing part", [0]],
    ["a part transferred twice", [0, 1, 1]],
  ])("refuses %s", async (_, order) => {
    const session = new Session();
    const capture = archiveCapture(origin, expected);
    capture.attach(session);
    await transfer(session, order);
    expect(() => capture.verify()).toThrow(/transfers, not one/u);
  });

  it("refuses a failed, unfinished or unstreamed part and a combined hash or size mismatch", async () => {
    const failed = new Session();
    const capture = archiveCapture(origin, expected);
    capture.attach(failed);
    await transfer(failed, [0]);
    failed.respond("r1", paths[1]!);
    failed.emit("Network.loadingFailed", { errorText: "net::ERR_ABORTED", requestId: "r1" });
    expect(() => capture.verify()).toThrow(/did not finish: net::ERR_ABORTED/u);

    const unfinished = new Session();
    const open = archiveCapture(origin, expected);
    open.attach(unfinished);
    await transfer(unfinished, [0]);
    unfinished.respond("r1", paths[1]!);
    expect(() => open.verify()).toThrow(/did not finish: incomplete/u);

    const unstreamed = new Session();
    const silent = archiveCapture(origin, expected);
    silent.attach(unstreamed);
    await transfer(unstreamed, [0]);
    unstreamed.respond("r1", paths[1]!);
    unstreamed.finish("r1");
    expect(() => silent.verify()).toThrow(/streaming never started/u);

    const parts = partBytes.map((bytes, index) => ({
      chunks: [bytes],
      finished: true,
      path: paths[index]!,
    }));
    expect(() => combineArchiveParts({ ...expected, sha256: "0".repeat(64) }, parts)).toThrow(
      /is not 0{64}/u,
    );
    expect(() => combineArchiveParts({ ...expected, byteSize: 1 }, parts)).toThrow(/1 bytes/u);
  });
});
