/**
 * Fictional people made with Z-Image-Turbo, each deliberately photographed in
 * different light. Rebuild the cut-outs with `npm run studio:samples`.
 */
const photos = import.meta.glob<string>("./samples/*.jpg", {
  eager: true,
  query: "?url",
  import: "default",
});
const cutouts = import.meta.glob<string>("./samples/*-cutout.webp", {
  eager: true,
  query: "?url",
  import: "default",
});
const PLACES = {
  a1: "a kitchen at night",
  a2: "an office corridor",
  a3: "a rainy street",
  a4: "a dim bedroom",
  a5: "a forest trail",
  a6: "a bright café",
  a7: "a library",
  a8: "a garage",
} as const;

export type Sample = {
  id: string;
  place: string;
  photo: string;
  cutout: string;
};
export const SAMPLES: readonly Sample[] = Object.entries(PLACES).map(
  ([id, place]) => ({
    id,
    place,
    photo: photos[`./samples/${id}.jpg`]!,
    cutout: cutouts[`./samples/${id}-cutout.webp`]!,
  }),
);
