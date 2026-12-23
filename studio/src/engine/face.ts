import type { Raster } from "./raster";

/** YuNet (2023mar) takes a fixed 640 x 640 BGR image with values 0..255. */
export const FACE_INPUT = 640;
const STRIDES = [8, 16, 32] as const;
const MIN_SCORE = 0.65;
const MAX_OVERLAP = 0.3;

export type Point = { x: number; y: number };
export type Face = {
  x: number;
  y: number;
  width: number;
  height: number;
  score: number;
  eyes: Point;
};
export type FaceOutputs = Record<string, { data: Float32Array }>;

export function faceInput(raster: Raster): Float32Array {
  if (raster.width !== FACE_INPUT || raster.height !== FACE_INPUT)
    throw new RangeError("Face detection needs a 640 x 640 image.");
  const size = FACE_INPUT * FACE_INPUT;
  const input = new Float32Array(size * 3);
  for (let i = 0; i < size; i++) {
    input[i] = raster.data[i * 4 + 2]!;
    input[size + i] = raster.data[i * 4 + 1]!;
    input[size * 2 + i] = raster.data[i * 4]!;
  }
  return input;
}

function overlap(a: Face, b: Face) {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  const shared = w * h;
  return shared / (a.width * a.height + b.width * b.height - shared);
}

/** Decodes YuNet's per-stride grids into separate faces, in input pixels. */
export function decodeFaces(outputs: FaceOutputs): Face[] {
  const found: Face[] = [];
  for (const stride of STRIDES) {
    const columns = FACE_INPUT / stride;
    const read = (name: string, perCell: number) => {
      const data = outputs[`${name}_${stride}`]?.data;
      if (data?.length !== columns * columns * perCell)
        throw new RangeError(`Unexpected face detector output: ${name}`);
      return data;
    };
    const cls = read("cls", 1),
      obj = read("obj", 1),
      box = read("bbox", 4),
      key = read("kps", 10);
    for (let cell = 0; cell < columns * columns; cell++) {
      const score = Math.sqrt(
        Math.min(1, Math.max(0, cls[cell]!)) *
          Math.min(1, Math.max(0, obj[cell]!)),
      );
      if (score < MIN_SCORE) continue;
      const column = cell % columns,
        row = Math.floor(cell / columns);
      const width = Math.exp(box[cell * 4 + 2]!) * stride,
        height = Math.exp(box[cell * 4 + 3]!) * stride;
      const at = (i: number, origin: number) =>
        (key[cell * 10 + i]! + origin) * stride;
      found.push({
        x: (column + box[cell * 4]!) * stride - width / 2,
        y: (row + box[cell * 4 + 1]!) * stride - height / 2,
        width,
        height,
        score,
        eyes: {
          x: (at(0, column) + at(2, column)) / 2,
          y: (at(1, row) + at(3, row)) / 2,
        },
      });
    }
  }
  found.sort((a, b) => b.score - a.score);
  const kept: Face[] = [];
  for (const face of found)
    if (kept.every((other) => overlap(face, other) <= MAX_OVERLAP))
      kept.push(face);
  return kept;
}

/** The sitter is the largest face; passers-by are smaller. */
export const mainFace = (faces: Face[]): Face | undefined =>
  faces.reduce<Face | undefined>(
    (best, face) =>
      !best || face.width * face.height > best.width * best.height
        ? face
        : best,
    undefined,
  );

export const scaleFace = (
  face: Face,
  scale: number,
  offsetX: number,
  offsetY: number,
): Face => ({
  x: (face.x - offsetX) * scale,
  y: (face.y - offsetY) * scale,
  width: face.width * scale,
  height: face.height * scale,
  score: face.score,
  eyes: {
    x: (face.eyes.x - offsetX) * scale,
    y: (face.eyes.y - offsetY) * scale,
  },
});
