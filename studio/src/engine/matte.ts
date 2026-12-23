import { boxBlur, clamp, type Plane, type Raster } from "./raster";
import type { Contact } from "./frame";

/** MODNet works best with the short side near 512 and both sides in 32s. */
export function matteSize(width: number, height: number, short = 512) {
  const scale = short / Math.min(width, height);
  const fit = (side: number) =>
    Math.max(32, Math.round((side * scale) / 32) * 32);
  return { width: fit(width), height: fit(height) };
}

export function matteInput(raster: Raster): Float32Array {
  const size = raster.width * raster.height;
  const input = new Float32Array(size * 3);
  for (let i = 0; i < size; i++)
    for (let c = 0; c < 3; c++)
      input[size * c + i] = raster.data[i * 4 + c]! / 127.5 - 1;
  return input;
}

/** Keeps only the shape joined to the sitter's face, dropping passers-by. */
export function keepSubject(
  matte: Plane,
  seed: { x: number; y: number },
): Plane {
  const { width, height, data } = matte;
  const kept = new Float32Array(data.length);
  const start =
    clamp(Math.round(seed.y), 0, height - 1) * width +
    clamp(Math.round(seed.x), 0, width - 1);
  const stack = [start];
  const seen = new Uint8Array(data.length);
  seen[start] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    kept[i] = data[i]!;
    const x = i % width;
    for (const next of [
      x > 0 ? i - 1 : -1,
      x < width - 1 ? i + 1 : -1,
      i - width,
      i + width,
    ])
      if (
        next >= 0 &&
        next < data.length &&
        !seen[next] &&
        data[next]! > 0.04
      ) {
        seen[next] = 1;
        stack.push(next);
      }
  }
  return { width, height, data: kept };
}

/** Finds sides of the matte where a meaningful length of the person is cut. */
export function edgeContact(matte: Plane): Contact {
  const { width, height, data } = matte;
  const inset = 2;
  let left = 0,
    right = 0,
    top = 0;
  for (let y = 0; y < height; y++) {
    if (data[y * width + inset]! > 0.5) left++;
    if (data[y * width + width - 1 - inset]! > 0.5) right++;
  }
  for (let x = 0; x < width; x++) if (data[inset * width + x]! > 0.5) top++;
  return {
    left: left > height * 0.02,
    right: right > height * 0.02,
    top: top > width * 0.02,
  };
}

/**
 * Hair and soft edges contain some of the old room. This estimates the
 * person's own colour there (Germer et al.'s blur-fusion method) so the old
 * background doesn't glow around them. Solid areas are returned untouched.
 */
export function cleanEdges(
  image: Raster,
  alpha: Plane,
  radius: number,
): Raster {
  const { width, height } = image;
  const size = width * height;
  const out = new Uint8ClampedArray(image.data);
  const a = alpha.data;
  const inverse = new Float32Array(size);
  for (let i = 0; i < size; i++) inverse[i] = 1 - a[i]!;
  const plane = (data: Float32Array): Plane => ({ width, height, data });
  const near = boxBlur(alpha, radius).data;
  const far = boxBlur(plane(inverse), radius).data;
  const front = new Float32Array(size),
    back = new Float32Array(size);
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < size; i++) {
      const value = image.data[i * 4 + c]!;
      front[i] = value * a[i]!;
      back[i] = value * inverse[i]!;
    }
    const person = boxBlur(plane(front), radius).data;
    const room = boxBlur(plane(back), radius).data;
    for (let i = 0; i < size; i++) {
      const cover = a[i]!;
      if (cover <= 0.004 || cover >= 0.985) continue;
      const f = person[i]! / (near[i]! + 1e-4),
        b = room[i]! / (far[i]! + 1e-4);
      out[i * 4 + c] =
        f + cover * (image.data[i * 4 + c]! - cover * f - (1 - cover) * b);
    }
  }
  for (let i = 0; i < size; i++) out[i * 4 + 3] = Math.round(a[i]! * 255);
  return { data: out, width, height };
}
