import { EYES, PORTRAIT } from "./engine/frame";

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type BackdropId =
  "ridge" | "harbour" | "glacier" | "moss" | "dusk" | "paper";
export type Backdrop = {
  id: BackdropId;
  name: string;
  /** Page colours while this backdrop is chosen. */
  page: string;
  ink: "dark" | "light";
  /** Edge and centre of the light behind the sitter. */
  edge: string;
  light: string;
};

/** Colours follow the BC + AI design guidelines published 2026-09-07. */
export const BACKDROPS: readonly Backdrop[] = [
  {
    id: "ridge",
    name: "Ridge",
    page: "#dcebf0",
    ink: "dark",
    edge: "#9cc4d6",
    light: "#f3f5ea",
  },
  {
    id: "harbour",
    name: "Harbour",
    page: "#121d31",
    ink: "light",
    edge: "#121d31",
    light: "#48658a",
  },
  {
    id: "glacier",
    name: "Glacier",
    page: "#b9e6f5",
    ink: "dark",
    edge: "#7ccfe9",
    light: "#e3f7fd",
  },
  {
    id: "moss",
    name: "Moss",
    page: "#c3e6cf",
    ink: "dark",
    edge: "#93c9a6",
    light: "#e6f6ea",
  },
  {
    id: "dusk",
    name: "Dusk",
    page: "#ffb08f",
    ink: "dark",
    edge: "#f58a66",
    light: "#ffd9a8",
  },
  {
    id: "paper",
    name: "Paper",
    page: "#f4f4eb",
    ink: "dark",
    edge: "#dcdccf",
    light: "#fbfbf6",
  },
];
export const backdropById = (id: BackdropId): Backdrop =>
  BACKDROPS.find((backdrop) => backdrop.id === id)!;

/** Mountain layers from far to near: base height, roughness and colour. */
const RIDGES = [
  { y: 640, rise: 150, step: 1.1, fill: "#a9c9d6" },
  { y: 790, rise: 170, step: 2.3, fill: "#7fa9bb" },
  { y: 960, rise: 150, step: 3.7, fill: "#54809a" },
  { y: 1130, rise: 120, step: 5.2, fill: "#335a76" },
] as const;

function ridgeline(x: number, seed: number) {
  const t = x / PORTRAIT.width;
  return (
    0.52 * Math.sin(t * 5.1 + seed * 2.7) +
    0.3 * Math.sin(t * 11.3 + seed * 5.3) +
    0.18 * Math.sin(t * 23.9 + seed * 1.9)
  );
}

/** Paints a 4:5 backdrop. The light always sits behind the sitter's head. */
export function paintBackdrop(context: Context, { id, edge, light }: Backdrop) {
  const { width, height } = PORTRAIT;
  const glow = context.createRadialGradient(
    EYES.x,
    EYES.y - 40,
    60,
    EYES.x,
    EYES.y,
    900,
  );
  glow.addColorStop(0, light);
  glow.addColorStop(1, edge);
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);
  if (id !== "ridge") return;
  for (const { y, rise, step, fill } of RIDGES) {
    context.beginPath();
    context.moveTo(0, height);
    for (let x = 0; x <= width; x += 6)
      context.lineTo(x, y - rise * ridgeline(x, step));
    context.lineTo(width, height);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
  }
}
