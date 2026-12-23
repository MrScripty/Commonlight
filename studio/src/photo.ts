import { PortraitError } from "./engine/raster";

const MOST_BYTES = 40 * 1024 * 1024;
const LEAST_SIDE = 300;

/** Opens a chosen photo upright, or explains why it can't be used. */
export async function openPhoto(file: Blob): Promise<ImageBitmap> {
  if (file.size > MOST_BYTES)
    throw new PortraitError(
      "unreadable",
      "That file is over 40 MB. Choose a smaller photo.",
    );
  let photo: ImageBitmap;
  try {
    photo = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new PortraitError(
      "unreadable",
      "This browser can’t open that file. Choose a JPEG, PNG or WebP photo.",
    );
  }
  if (Math.min(photo.width, photo.height) < LEAST_SIDE) {
    photo.close();
    throw new PortraitError(
      "too-small",
      "That photo is too small. Choose one at least 300 pixels on each side.",
    );
  }
  return photo;
}
