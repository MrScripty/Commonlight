import { clamp, type Plane, type Raster } from "./raster";

/** Visitor adjustments, each -1..1 with 0 meaning the automatic result. */
export type Adjust = { brightness: number; warmth: number };
export const NO_ADJUST: Adjust = { brightness: 0, warmth: 0 };
/** Linear-light multipliers for red, green and blue. */
export type Correction = readonly [number, number, number];

const linear = Float32Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});
const encode = (v: number) =>
  v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
const luminance = (r: number, g: number, b: number) =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;

/** How much of the measured colour cast is removed. Some of the room's mood stays. */
const CAST_REMOVED = 0.7;
/** Limits on red gain over blue gain. Warming is held back most, because a blue
 * room is often a screen or window that isn't lighting the person at all. */
const MOST_COOLING = 0.55,
  MOST_WARMING = 1.3;
const MID_GREY = 0.17;

function percentile(sorted: Float32Array, at: number) {
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * at))]!;
}

/**
 * Measures the room's light, never the person's skin. Colour cast comes from
 * background pixels, and brightness from the whole scene. The person is read
 * only to stop highlights clipping. Skin has no target tone here, so this must
 * not be "improved" by exposing for the face.
 */
export function measure(photo: Raster, person: Plane): Correction {
  const size = photo.width * photo.height;
  if (person.data.length !== size)
    throw new RangeError("The photo and matte must be the same size.");
  const sums = [0, 0, 0];
  let room = 0,
    weights = 0;
  const scene = new Float32Array(size);
  const subject: number[] = [];
  for (let i = 0; i < size; i++) {
    const r = photo.data[i * 4]!,
      g = photo.data[i * 4 + 1]!,
      b = photo.data[i * 4 + 2]!;
    const lr = linear[r]!,
      lg = linear[g]!,
      lb = linear[b]!;
    scene[i] = luminance(lr, lg, lb);
    if (person.data[i]! > 0.9) subject.push(Math.max(lr, lg, lb));
    // Clipped and near-black pixels no longer carry the light's colour.
    const high = Math.max(r, g, b);
    if (person.data[i]! < 0.1 && high < 250 && high > 12) {
      // Greyer surfaces show the light; vivid ones mostly show their own paint.
      const weight = (1 - (high - Math.min(r, g, b)) / high) ** 2;
      sums[0]! += lr * weight;
      sums[1]! += lg * weight;
      sums[2]! += lb * weight;
      weights += weight;
      room++;
    }
  }
  let gains = [1, 1, 1];
  // Too little visible room gives no honest reading, so the colour is left alone.
  if (room > size * 0.08 && weights > 0) {
    const light = sums.map((sum) => sum / Math.max(weights, 1e-6));
    const grey = luminance(light[0]!, light[1]!, light[2]!);
    gains = light.map((channel) =>
      clamp((grey / Math.max(channel, 1e-4)) ** CAST_REMOVED, 0.7, 1.5),
    );
    const warming = gains[0]! / gains[2]!;
    const excess = Math.sqrt(
      warming / clamp(warming, MOST_COOLING, MOST_WARMING),
    );
    gains = [gains[0]! / excess, gains[1]!, gains[2]! * excess];
    const level = luminance(gains[0]!, gains[1]!, gains[2]!);
    gains = gains.map((gain) => gain / level);
  }
  scene.sort();
  const middle = Math.max(percentile(scene, 0.5), 1e-3);
  let exposure = clamp((MID_GREY / middle) ** 0.4, 0.85, 1.6);
  if (subject.length) {
    const bright = percentile(Float32Array.from(subject).sort(), 0.97);
    exposure = Math.min(
      exposure,
      Math.max(0.85, 0.82 / Math.max(bright, 1e-3)),
    );
  }
  return [gains[0]! * exposure, gains[1]! * exposure, gains[2]! * exposure];
}

/** The shared finish: soft highlights, gentle contrast, slightly calm colour. */
export function grade(
  image: Raster,
  correction: Correction,
  adjust: Adjust,
): Raster {
  const lift = 2 ** (adjust.brightness * 0.8);
  const warm = [1 + adjust.warmth * 0.14, 1, 1 - adjust.warmth * 0.18];
  const curves = correction.map((gain, c) =>
    Float32Array.from({ length: 256 }, (_, i) => {
      let v = linear[i]! * gain * lift * warm[c]!;
      // Rolls off above 70% instead of clipping.
      if (v > 0.7) v = 0.7 + 0.3 * (1 - Math.exp(-(v - 0.7) / 0.3));
      const shown = encode(v);
      return shown + 0.1 * (shown - 0.5) * shown * (1 - shown) * 4 * 0.6;
    }),
  );
  const out = new Uint8ClampedArray(image.data.length);
  for (let i = 0; i < out.length; i += 4) {
    const r = curves[0]![image.data[i]!]!,
      g = curves[1]![image.data[i + 1]!]!,
      b = curves[2]![image.data[i + 2]!]!;
    const y = luminance(r, g, b);
    out[i] = (y + (r - y) * 0.94) * 255;
    out[i + 1] = (y + (g - y) * 0.94) * 255;
    out[i + 2] = (y + (b - y) * 0.94) * 255;
    out[i + 3] = image.data[i + 3]!;
  }
  return { data: out, width: image.width, height: image.height };
}
