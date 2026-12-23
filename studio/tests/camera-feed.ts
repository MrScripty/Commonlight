import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";

export const CAMERA_FEED = path.join(
  tmpdir(),
  "commonlight-studio-tests",
  "camera.mjpeg",
);

/** One JPEG is a valid single-frame MJPEG file, which Chromium loops. */
export default async function makeCameraFeed() {
  await mkdir(path.dirname(CAMERA_FEED), { recursive: true });
  await sharp(path.join(__dirname, "../src/samples/a2.jpg"))
    .resize(1280, 960, { fit: "contain", background: "#8a8d88" })
    .jpeg()
    .toFile(CAMERA_FEED);
}
