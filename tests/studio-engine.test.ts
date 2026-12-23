import assert from "node:assert/strict";
import test from "node:test";
import { BACKDROPS } from "../studio/src/backdrops";
import {
  decodeFaces,
  FACE_INPUT,
  mainFace,
  type Face,
  type FaceOutputs,
} from "../studio/src/engine/face";
import {
  EYES,
  FACE_HEIGHT,
  fitFrame,
  idealFrame,
  PORTRAIT,
} from "../studio/src/engine/frame";
import {
  cleanEdges,
  edgeContact,
  keepSubject,
  matteSize,
} from "../studio/src/engine/matte";
import { boxBlur, type Plane, type Raster } from "../studio/src/engine/raster";
import { grade, measure, NO_ADJUST } from "../studio/src/engine/tone";

const NO_CONTACT = { left: false, right: false, top: false };
type Rgb = readonly [number, number, number];

function raster(
  width: number,
  height: number,
  colour: (x: number, y: number) => Rgb,
): Raster {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      data.set([...colour(x, y), 255], (y * width + x) * 4);
  return { data, width, height };
}
function plane(
  width: number,
  height: number,
  value: (x: number, y: number) => number,
): Plane {
  return {
    width,
    height,
    data: Float32Array.from({ length: width * height }, (_, i) =>
      value(i % width, Math.floor(i / width)),
    ),
  };
}
const face = (x: number, y: number, height: number): Face => ({
  x,
  y,
  width: height * 0.75,
  height,
  score: 0.9,
  eyes: { x: x + height * 0.375, y: y + height * 0.4 },
});

function detectorOutput(
  faces: { stride: number; column: number; row: number; size: number }[],
) {
  const outputs: FaceOutputs = {};
  for (const stride of [8, 16, 32]) {
    const columns = FACE_INPUT / stride;
    const cells = columns * columns;
    const cls = new Float32Array(cells),
      obj = new Float32Array(cells),
      bbox = new Float32Array(cells * 4),
      kps = new Float32Array(cells * 10);
    for (const item of faces.filter((each) => each.stride === stride)) {
      const cell = item.row * columns + item.column;
      cls[cell] = obj[cell] = 0.9;
      bbox[cell * 4 + 2] = bbox[cell * 4 + 3] = Math.log(item.size / stride);
      kps.set([-1, -1, 1, -1], cell * 10);
    }
    outputs[`cls_${stride}`] = { data: cls };
    outputs[`obj_${stride}`] = { data: obj };
    outputs[`bbox_${stride}`] = { data: bbox };
    outputs[`kps_${stride}`] = { data: kps };
  }
  return outputs;
}

test("face detector output decodes to separate faces in input pixels", () => {
  const faces = decodeFaces(
    detectorOutput([
      { stride: 32, column: 10, row: 8, size: 200 },
      { stride: 32, column: 11, row: 8, size: 200 },
      { stride: 8, column: 5, row: 5, size: 40 },
    ]),
  );
  assert.equal(faces.length, 2, "overlapping boxes are one face");
  const main = mainFace(faces)!;
  assert.ok(Math.abs(main.width - 200) < 0.01);
  assert.ok(Math.abs(main.x - (10 * 32 - 100)) < 0.01);
  assert.deepEqual(main.eyes, { x: 320, y: 224 });
  assert.equal(mainFace(decodeFaces(detectorOutput([]))), undefined);
  assert.throws(() => decodeFaces({}), /Unexpected face detector output/);
});

test("every face lands at the same place and size", () => {
  for (const subject of [face(900, 700, 300), face(1500, 1200, 620)]) {
    const frame = idealFrame(subject);
    const scale = PORTRAIT.width / frame.width;
    assert.ok(Math.abs(subject.height * scale - FACE_HEIGHT) < 1e-6);
    assert.ok(Math.abs((subject.eyes.y - frame.y) * scale - EYES.y) < 1e-6);
    assert.ok(Math.abs((subject.eyes.x - frame.x) * scale - EYES.x) < 1e-6);
  }
});

test("framing hides photo edges that cut through the person", () => {
  const subject = face(400, 300, 400);
  const ideal = idealFrame(subject);
  const roomy = fitFrame(ideal, { width: 4000, height: 4000 }, NO_CONTACT);
  assert.deepEqual(roomy, { ...ideal, tight: false });

  const photo = { width: 1100, height: 1250 };
  const contact = { left: true, right: true, top: false };
  const cropped = fitFrame(ideal, photo, contact);
  assert.ok(cropped.x >= -1e-6);
  assert.ok(cropped.x + cropped.width <= photo.width + 1e-6);
  assert.ok(cropped.y + cropped.height <= photo.height + 1e-6);
  assert.ok(
    Math.abs(
      cropped.width / cropped.height - PORTRAIT.width / PORTRAIT.height,
    ) < 1e-9,
  );
  const extreme = fitFrame(ideal, { width: 620, height: 800 }, contact);
  assert.equal(extreme.tight, true);
});

test("matte keeps the sitter, drops passers-by and reports cut edges", () => {
  const matte = plane(60, 40, (x, y) =>
    (x < 25 && y > 8) || (x > 45 && x < 52 && y > 20) ? 1 : 0,
  );
  const kept = keepSubject(matte, { x: 12, y: 20 });
  assert.equal(kept.data[20 * 60 + 12], 1);
  assert.equal(kept.data[30 * 60 + 48], 0);
  assert.deepEqual(edgeContact(kept), { left: true, right: false, top: false });
  assert.deepEqual(matteSize(3000, 4000), { width: 512, height: 672 });
});

test("edge cleaning removes the old room but never touches solid areas", () => {
  const room: Rgb = [0, 220, 0],
    person: Rgb = [200, 40, 40];
  const alpha = plane(60, 60, (x) => Math.min(1, Math.max(0, (x - 24) / 12)));
  const photo = raster(60, 60, (x) => {
    const a = Math.min(1, Math.max(0, (x - 24) / 12));
    return person.map((v, c) => v * a + room[c]! * (1 - a)) as unknown as Rgb;
  });
  const cleaned = cleanEdges(photo, alpha, 27);
  const at = (x: number) => (30 * 60 + x) * 4;
  const spill = (image: Raster) => image.data[at(29) + 1]! - person[1];
  assert.ok(spill(photo) > 100);
  assert.ok(spill(cleaned) < spill(photo) * 0.25, "most green spill is gone");
  assert.deepEqual(
    [...cleaned.data.subarray(at(50), at(60))],
    [...photo.data.subarray(at(50), at(60))],
  );
});

test("colour matching reads the room and ignores skin tone", () => {
  const person = plane(80, 80, (x, y) => (x > 25 && x < 55 && y > 30 ? 1 : 0));
  const scene = (room: Rgb, skin: Rgb) =>
    raster(80, 80, (x, y) => (person.data[y * 80 + x] ? skin : room));
  const skins: Rgb[] = [
    [60, 38, 28],
    [141, 85, 54],
    [198, 134, 96],
    [226, 180, 150],
  ];
  const [first, ...rest] = skins.map((skin) =>
    measure(scene([190, 150, 105], skin), person),
  );
  for (const other of rest) assert.deepEqual(other, first);
  assert.ok(first![0] < first![2], "an orange room is cooled");
  const neutral = measure(scene([128, 128, 128], skins[1]!), person);
  assert.ok(Math.abs(neutral[0] - neutral[2]) < 1e-6);
  const blue = measure(scene([60, 80, 200], skins[1]!), person);
  assert.ok(blue[0] / blue[2] <= 1.3 + 1e-6, "warming is limited");
  const noRoom = measure(
    scene([20, 90, 200], skins[2]!),
    plane(80, 80, () => 1),
  );
  assert.equal(noRoom[0], noRoom[2], "no visible room means no colour guess");
  assert.throws(
    () =>
      measure(
        scene([1, 1, 1], [1, 1, 1]),
        plane(2, 2, () => 1),
      ),
    /same size/,
  );
});

test("grading keeps tones in order, avoids clipping and keeps transparency", () => {
  const ramp = raster(256, 1, (x) => [x, x, x]);
  ramp.data[3] = 7;
  const graded = grade(ramp, [1.4, 1.4, 1.4], NO_ADJUST);
  for (let x = 1; x < 256; x++)
    assert.ok(graded.data[x * 4]! >= graded.data[(x - 1) * 4]!);
  assert.ok(graded.data[250 * 4]! < 255);
  assert.equal(graded.data[3], 7);
  const mid = 128 * 4;
  const warm = grade(ramp, [1, 1, 1], { brightness: 0, warmth: 1 });
  assert.ok(warm.data[mid]! > warm.data[mid + 2]!);
  const bright = grade(ramp, [1, 1, 1], { brightness: 1, warmth: 0 });
  const dark = grade(ramp, [1, 1, 1], { brightness: -1, warmth: 0 });
  assert.ok(bright.data[mid]! > dark.data[mid]!);
});

test("blur preserves flat areas and matches a direct average", () => {
  const flat = boxBlur(
    plane(9, 7, () => 0.4),
    3,
  );
  for (const value of flat.data) assert.ok(Math.abs(value - 0.4) < 1e-5);
  const source = plane(9, 9, (x, y) => ((x * 7 + y * 13) % 11) / 11);
  let sum = 0;
  for (let y = 2; y <= 6; y++)
    for (let x = 2; x <= 6; x++) sum += source.data[y * 9 + x]!;
  assert.ok(Math.abs(boxBlur(source, 2).data[4 * 9 + 4]! - sum / 25) < 1e-5);
});

test("text stays readable on every backdrop's page colour", () => {
  const luminance = (hex: string) =>
    [1, 3, 5]
      .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, c) => sum + v * [0.2126, 0.7152, 0.0722][c]!, 0);
  // The ink and quiet text colours in studio/src/styles.css.
  const inks = { dark: ["#121d31", "#34415a"], light: ["#ffffff", "#c9d2e0"] };
  for (const { name, page, ink } of BACKDROPS)
    for (const text of inks[ink]) {
      const [high, low] = [luminance(page), luminance(text)].sort(
        (a, b) => b - a,
      ) as [number, number];
      assert.ok((high + 0.05) / (low + 0.05) >= 4.5, `${text} on ${name}`);
    }
});
