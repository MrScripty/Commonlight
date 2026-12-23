/** Straight-alpha 8-bit RGBA pixels, row-major from the top left. */
export type Raster = {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
};
/** One value per pixel in 0..1. */
export type Plane = { data: Float32Array; width: number; height: number };

export type PortraitErrorCode =
  "unreadable" | "too-small" | "no-face" | "unsupported" | "unavailable";
/** A failure the visitor can act on. `message` is shown to them as written. */
export class PortraitError extends Error {
  constructor(
    public readonly code: PortraitErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** Separable box blur with clamped edges; cost does not depend on radius. */
export function boxBlur(plane: Plane, radius: number): Plane {
  const { width, height, data } = plane;
  if (radius < 1) return { width, height, data: data.slice() };
  const across = new Float32Array(data.length);
  const out = new Float32Array(data.length);
  const span = radius * 2 + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = data[row]! * (radius + 1);
    for (let i = 1; i <= radius; i++)
      sum += data[row + Math.min(i, width - 1)]!;
    for (let x = 0; x < width; x++) {
      across[row + x] = sum / span;
      sum +=
        data[row + Math.min(x + radius + 1, width - 1)]! -
        data[row + Math.max(x - radius, 0)]!;
    }
  }
  // Column sums are carried a row at a time so memory is read in order.
  const sums = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    let sum = across[x]! * (radius + 1);
    for (let i = 1; i <= radius; i++)
      sum += across[Math.min(i, height - 1) * width + x]!;
    sums[x] = sum;
  }
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const enter = Math.min(y + radius + 1, height - 1) * width;
    const leave = Math.max(y - radius, 0) * width;
    for (let x = 0; x < width; x++) {
      out[row + x] = sums[x]! / span;
      sums[x] = sums[x]! + across[enter + x]! - across[leave + x]!;
    }
  }
  return { width, height, data: out };
}
