import * as ort from "onnxruntime-web/wasm";
import runtimeUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import faceUrl from "../models/yunet.onnx?url";
import matteUrl from "../models/modnet.onnx?url";
import { decodeFaces, FACE_INPUT, faceInput, type Face } from "./face";
import { matteInput } from "./matte";
import { PortraitError, type Plane, type Raster } from "./raster";

/** Used only to draw the progress bar; the served file is always read in full. */
const MATTE_BYTES = 6_632_188;

ort.env.wasm.wasmPaths = { wasm: runtimeUrl };
// GitHub Pages can't send the headers that browser threads require.
ort.env.wasm.numThreads = 1;

async function download(url: string, onBytes?: (total: number) => void) {
  const response = await fetch(url);
  if (!response.ok || !response.body)
    throw new Error(`Model download failed (${response.status}).`);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    total += value.length;
    onBytes?.(total);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

export type Models = {
  faces(image: Raster): Promise<Face[]>;
  matte(image: Raster): Promise<Plane>;
};

async function load(onFraction: (fraction: number) => void): Promise<Models> {
  const open = async (bytes: Promise<Uint8Array>) =>
    ort.InferenceSession.create(await bytes, { executionProviders: ["wasm"] });
  const [finder, cutter] = await Promise.all([
    open(download(faceUrl)),
    open(
      download(matteUrl, (total) =>
        onFraction(Math.min(1, total / MATTE_BYTES)),
      ),
    ),
  ]);
  const image = (data: Float32Array, height: number, width: number) =>
    new ort.Tensor("float32", data, [1, 3, height, width]);
  return {
    async faces(raster) {
      const outputs = await finder.run({
        input: image(faceInput(raster), FACE_INPUT, FACE_INPUT),
      });
      return decodeFaces(
        Object.fromEntries(
          Object.entries(outputs).map(([name, tensor]) => [
            name,
            { data: tensor.data as Float32Array },
          ]),
        ),
      );
    },
    async matte(raster) {
      const { width, height } = raster;
      const { output } = await cutter.run({
        input: image(matteInput(raster), height, width),
      });
      const data = output?.data;
      if (!(data instanceof Float32Array) || data.length !== width * height)
        throw new Error("Unexpected cut-out model output.");
      return { data, width, height };
    },
  };
}

let ready: Promise<Models> | undefined;
/** Loads once per visit. A failed download can be tried again. */
export function models(onFraction: (fraction: number) => void) {
  ready ??= load(onFraction).catch((cause: unknown) => {
    ready = undefined;
    console.error(cause);
    throw new PortraitError(
      "unavailable",
      "The photo tools didn’t finish loading. Check your connection, then try again.",
    );
  });
  return ready;
}
