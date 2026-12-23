import { FACE_INPUT, mainFace, scaleFace } from "./face";
import {
  FACE_HEIGHT,
  fitFrame,
  idealFrame,
  PORTRAIT,
  type Rect,
} from "./frame";
import { cleanEdges, edgeContact, keepSubject, matteSize } from "./matte";
import type { Notes, Step } from "./messages";
import type { Models } from "./models";
import { PortraitError, type Plane, type Raster } from "./raster";
import { grade, measure, type Adjust, type Correction } from "./tone";

/** Everything needed to re-finish a portrait without cutting it out again. */
export type Developed = {
  person: Raster;
  frame: Rect;
  correction: Correction;
  notes: Notes;
};

/** Room kept around the frame, for reading its light and sliding the frame. */
const MARGIN = 0.25;

function surface(width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context)
    throw new PortraitError(
      "unsupported",
      "This browser can’t edit photos. Try a current version of Chrome, Edge, Firefox or Safari.",
    );
  context.imageSmoothingQuality = "high";
  return { canvas, context };
}

function sample(
  source: CanvasImageSource,
  from: Rect,
  width: number,
  height: number,
): Raster {
  const { context } = surface(width, height);
  context.drawImage(
    source,
    from.x,
    from.y,
    from.width,
    from.height,
    0,
    0,
    width,
    height,
  );
  return context.getImageData(0, 0, width, height);
}

function enlarge(plane: Plane, width: number, height: number): Plane {
  const small = surface(plane.width, plane.height);
  const pixels = small.context.createImageData(plane.width, plane.height);
  for (let i = 0; i < plane.data.length; i++) {
    pixels.data[i * 4] = plane.data[i]! * 255;
    pixels.data[i * 4 + 3] = 255;
  }
  small.context.putImageData(pixels, 0, 0);
  const large = sample(
    small.canvas,
    { x: 0, y: 0, width: plane.width, height: plane.height },
    width,
    height,
  );
  const data = new Float32Array(width * height);
  for (let i = 0; i < data.length; i++) data[i] = large.data[i * 4]! / 255;
  return { data, width, height };
}

export async function develop(
  photo: ImageBitmap,
  { faces, matte }: Models,
  onStep: (step: Step) => void,
): Promise<Developed> {
  onStep("finding");
  const fit = FACE_INPUT / Math.max(photo.width, photo.height);
  const square = surface(FACE_INPUT, FACE_INPUT);
  square.context.drawImage(photo, 0, 0, photo.width * fit, photo.height * fit);
  const found = await faces(
    square.context.getImageData(0, 0, FACE_INPUT, FACE_INPUT),
  );
  const nearest = mainFace(found);
  if (!nearest)
    throw new PortraitError(
      "no-face",
      "No face found. Use a photo where you face the camera, with your whole head in view.",
    );
  const face = scaleFace(nearest, 1 / fit, 0, 0);
  const ideal = idealFrame(face);

  onStep("cutting");
  const left = Math.max(0, ideal.x - ideal.width * MARGIN),
    top = Math.max(0, ideal.y - ideal.height * MARGIN);
  const area: Rect = {
    x: left,
    y: top,
    width: Math.min(photo.width, ideal.x + ideal.width * (1 + MARGIN)) - left,
    height: Math.min(photo.height, ideal.y + ideal.height * (1 + MARGIN)) - top,
  };
  const small = matteSize(area.width, area.height);
  const view = sample(photo, area, small.width, small.height);
  const toSmall = small.width / area.width;
  const local = scaleFace(face, toSmall, area.x, area.y);
  const mask = keepSubject(await matte(view), {
    x: local.x + local.width / 2,
    y: local.y + local.height / 2,
  });
  const touching = edgeContact(mask);
  const at = (value: number) => Math.abs(value) < 1;
  const frame = fitFrame(ideal, photo, {
    left: touching.left && at(area.x),
    right: touching.right && at(area.x + area.width - photo.width),
    top: touching.top && at(area.y),
  });

  onStep("matching");
  // The area is sampled at the size it will be printed, so it's scaled once.
  const zoom = PORTRAIT.width / frame.width;
  const width = Math.round(area.width * zoom),
    height = Math.round(area.height * zoom);
  const person = cleanEdges(
    sample(photo, area, width, height),
    enlarge(mask, width, height),
    Math.round(PORTRAIT.width / 40),
  );
  return {
    person,
    frame: {
      x: (area.x - frame.x) * zoom,
      y: (area.y - frame.y) * zoom,
      width,
      height,
    },
    correction: measure(view, mask),
    notes: {
      tight: frame.tight,
      several: found.length > 1,
      soft: face.height < FACE_HEIGHT / 2.5,
    },
  };
}

export function finish(developed: Developed, adjust: Adjust): ImageBitmap {
  const { person, frame, correction } = developed;
  const finished = grade(person, correction, adjust);
  const print = surface(PORTRAIT.width, PORTRAIT.height);
  print.context.putImageData(
    new ImageData(finished.data, finished.width, finished.height),
    Math.round(frame.x),
    Math.round(frame.y),
  );
  return print.canvas.transferToImageBitmap();
}
