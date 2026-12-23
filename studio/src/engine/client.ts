import type { Notes, Reply, Request, Step } from "./messages";
import { PortraitError } from "./raster";
import type { Adjust } from "./tone";

export type Progress = { step: Step; fraction?: number };
export type Portrait = { cutout: ImageBitmap; notes: Notes };
/** `superseded` means a newer request replaced this one, so nothing changed. */
export type Outcome =
  | { kind: "done"; portrait: Portrait }
  | { kind: "superseded" }
  | { kind: "failed"; error: PortraitError };

type Pending = {
  id: number;
  settle: (outcome: Outcome) => void;
  onProgress?: (progress: Progress) => void;
};

/** Owns the worker. Only the newest request can produce a portrait. */
export class PortraitEngine {
  private worker: Worker | undefined;
  private sent = 0;
  private pending: Pending | undefined;

  develop(
    photo: ImageBitmap,
    adjust: Adjust,
    onProgress: (progress: Progress) => void,
  ) {
    return this.send({ kind: "develop", photo, adjust }, [photo], onProgress);
  }
  adjust(adjust: Adjust) {
    return this.send({ kind: "adjust", adjust }, []);
  }
  close() {
    this.settle({ kind: "superseded" });
    this.worker?.terminate();
    this.worker = undefined;
  }

  private send(
    request:
      | Omit<Extract<Request, { kind: "develop" }>, "id">
      | Omit<Extract<Request, { kind: "adjust" }>, "id">,
    transfer: Transferable[],
    onProgress?: (progress: Progress) => void,
  ): Promise<Outcome> {
    this.settle({ kind: "superseded" });
    const id = ++this.sent;
    this.worker ??= this.start();
    const worker = this.worker;
    return new Promise((settle) => {
      this.pending = { id, settle, ...(onProgress ? { onProgress } : {}) };
      worker.postMessage({ ...request, id } satisfies Request, transfer);
    });
  }
  private settle(outcome: Outcome) {
    const pending = this.pending;
    this.pending = undefined;
    pending?.settle(outcome);
  }
  private start() {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.id !== this.pending?.id) {
        if (data.kind === "done") data.cutout.close();
        return;
      }
      if (data.kind === "progress") this.pending.onProgress?.(data);
      else if (data.kind === "done")
        this.settle({
          kind: "done",
          portrait: { cutout: data.cutout, notes: data.notes },
        });
      else
        this.settle({
          kind: "failed",
          error: new PortraitError(data.code, data.message),
        });
    };
    worker.onerror = () => {
      worker.terminate();
      this.worker = undefined;
      this.settle({
        kind: "failed",
        error: new PortraitError(
          "unavailable",
          "The photo tools stopped unexpectedly. Your phone or computer may be low on memory. Close other tabs, then try again.",
        ),
      });
    };
    return worker;
  }
}
