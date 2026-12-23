import { paintBackdrop, type Backdrop } from "./backdrops";
import { PORTRAIT, SQUARE } from "./engine/frame";

export type Format = "square" | "portrait";
export const FORMATS = {
  square: { x: SQUARE.x, y: SQUARE.y, width: SQUARE.size, height: SQUARE.size },
  portrait: { x: 0, y: 0, width: PORTRAIT.width, height: PORTRAIT.height },
} as const;

/** Puts a cut-out person on a backdrop. Screen and downloads both use this. */
export function print(
  canvas: HTMLCanvasElement,
  cutout: CanvasImageSource,
  backdrop: Backdrop,
  format: Format,
  scale = 1,
) {
  const { x, y, width, height } = FORMATS[format];
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable.");
  context.scale(scale, scale);
  context.translate(-x, -y);
  paintBackdrop(context, backdrop);
  context.imageSmoothingQuality = "high";
  context.drawImage(cutout, 0, 0, PORTRAIT.width, PORTRAIT.height);
}

export function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("JPEG export failed.")),
      "image/jpeg",
      0.93,
    ),
  );
}
