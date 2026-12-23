import { useEffect, useRef, useState } from "react";
import type { Backdrop } from "./backdrops";
import { print } from "./print";
import { SAMPLES, type Sample } from "./samples";

function Tile({
  photo,
  cutout,
  backdrop,
  label,
}: {
  photo?: string;
  cutout: ImageBitmap | string;
  backdrop: Backdrop;
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement>();
  useEffect(() => {
    if (typeof cutout !== "string") return;
    let wanted = true;
    const next = new Image();
    next.src = cutout;
    next.decode().then(
      () => wanted && setImage(next),
      // The original photo stays visible, so a missing cut-out isn't blank.
      (cause: unknown) => console.error("Sample cut-out failed", cause),
    );
    return () => {
      wanted = false;
    };
  }, [cutout]);
  const source = typeof cutout === "string" ? image : cutout;
  useEffect(() => {
    if (canvas.current && source)
      print(canvas.current, source, backdrop, "portrait", 0.4);
  }, [source, backdrop]);
  return (
    <li className="tile">
      {photo && <img src={photo} alt="" />}
      <canvas ref={canvas} role="img" aria-label={label} />
    </li>
  );
}

/** Everyone under the same light, with a control to see how they arrived. */
export function Wall({
  backdrop,
  visitor,
}: {
  backdrop: Backdrop;
  visitor?: ImageBitmap;
}) {
  const [shown, setShown] = useState(100);
  const others: readonly Sample[] = visitor ? SAMPLES.slice(1) : SAMPLES;
  return (
    <div
      className={visitor ? "wall" : "wall arriving"}
      style={{ "--shown": `${shown}%` } as React.CSSProperties}
    >
      <ul>
        {visitor && (
          <Tile cutout={visitor} backdrop={backdrop} label="Your portrait" />
        )}
        {others.map((sample) => (
          <Tile
            key={sample.id}
            photo={sample.photo}
            cutout={sample.cutout}
            backdrop={backdrop}
            label={`Sample portrait, originally taken in ${sample.place}`}
          />
        ))}
      </ul>
      <label className="wipe">
        <span>Before</span>
        <input
          type="range"
          min={0}
          max={100}
          value={shown}
          aria-label="Compare before and after"
          aria-valuetext={`${shown}% after`}
          onChange={(event) => setShown(Number(event.target.value))}
        />
        <span>After</span>
      </label>
    </div>
  );
}
