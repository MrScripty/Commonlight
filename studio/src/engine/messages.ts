import type { PortraitErrorCode } from "./raster";
import type { Adjust } from "./tone";

export type Step = "loading" | "finding" | "cutting" | "matching";
export type Notes = {
  /** The photo ends too close to the person to frame them like everyone else. */
  tight: boolean;
  /** More than one face was found; the largest was used. */
  several: boolean;
  /** The face is small in the photo, so the portrait will look soft. */
  soft: boolean;
};
export type Request =
  | { id: number; kind: "develop"; photo: ImageBitmap; adjust: Adjust }
  | { id: number; kind: "adjust"; adjust: Adjust };
export type Reply =
  | { id: number; kind: "progress"; step: Step; fraction?: number }
  | { id: number; kind: "done"; cutout: ImageBitmap; notes: Notes }
  | { id: number; kind: "failed"; code: PortraitErrorCode; message: string };
