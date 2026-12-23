import type { Face } from "./face";
import { clamp } from "./raster";

/**
 * Every portrait is made once at 4:5. The square export is a window into the
 * same picture, so both formats put the same face in the same place.
 */
export const PORTRAIT = { width: 1080, height: 1350 } as const;
export const SQUARE = { x: 0, y: 60, size: 1080 } as const;
/** Where the eyes land, and how tall the detected face is, in PORTRAIT pixels. */
export const EYES = { x: 540, y: 500 } as const;
export const FACE_HEIGHT = 440;
/** Tight photos may be enlarged up to this much to hide where they end. */
const MOST_ZOOM = 1.8;

export type Rect = { x: number; y: number; width: number; height: number };
/** Which edges of the photo cut through the person rather than the room. */
export type Contact = { left: boolean; right: boolean; top: boolean };
export type Frame = Rect & { tight: boolean };

/** The part of the photo that would put this face in the shared position. */
export function idealFrame(face: Face): Rect {
  const scale = face.height / FACE_HEIGHT;
  // Averaging eyes and face box keeps a turned head from drifting sideways.
  const centre = (face.eyes.x + face.x + face.width / 2) / 2;
  return {
    x: centre - EYES.x * scale,
    y: face.eyes.y - EYES.y * scale,
    width: PORTRAIT.width * scale,
    height: PORTRAIT.height * scale,
  };
}

/**
 * Keeps edges that cut through the person outside the frame: first by moving
 * closer around the eyes, then by sliding. The bottom always counts, because
 * a body has to continue out of the picture.
 */
export function fitFrame(
  ideal: Rect,
  photo: { width: number; height: number },
  contact: Contact,
): Frame {
  const across = EYES.x / PORTRAIT.width,
    down = EYES.y / PORTRAIT.height;
  const eyeX = ideal.x + ideal.width * across,
    eyeY = ideal.y + ideal.height * down;
  const room = [(photo.height - eyeY) / (ideal.height * (1 - down))];
  if (contact.left) room.push(eyeX / (ideal.width * across));
  if (contact.right)
    room.push((photo.width - eyeX) / (ideal.width * (1 - across)));
  if (contact.top) room.push(eyeY / (ideal.height * down));
  const wanted = Math.min(1, ...room);
  const size = clamp(wanted, 1 / MOST_ZOOM, 1);
  const width = ideal.width * size,
    height = ideal.height * size;
  let x = eyeX - width * across,
    y = eyeY - height * down;
  if (contact.left && x < 0) x = 0;
  else if (contact.right && x + width > photo.width) x = photo.width - width;
  if (y + height > photo.height) y = photo.height - height;
  return { x, y, width, height, tight: wanted < 1 / MOST_ZOOM };
}
