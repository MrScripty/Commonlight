import { useEffect, useRef, useState } from "react";
import { BackdropPicker } from "./BackdropPicker";
import type { Backdrop, BackdropId } from "./backdrops";
import type { Portrait } from "./engine/client";
import type { Adjust } from "./engine/tone";
import { print, toJpeg, type Format } from "./print";
import { Wall } from "./Wall";

const FORMAT_LABELS: Record<Format, string> = {
  square: "Square, for LinkedIn and the member directory",
  portrait: "Tall (4:5), for posts and speaker cards",
};

function Slider({
  label,
  low,
  high,
  value,
  onChange,
}: {
  label: string;
  low: string;
  high: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="adjust">
      <span>{label}</span>
      <input
        type="range"
        min={-100}
        max={100}
        step={5}
        value={Math.round(value * 100)}
        aria-valuetext={
          value === 0
            ? "Automatic"
            : `${Math.abs(Math.round(value * 100))}% ${value < 0 ? low : high}`
        }
        onChange={(event) => onChange(Number(event.target.value) / 100)}
      />
    </label>
  );
}

export function Result({
  portrait,
  backdrop,
  adjust,
  onBackdrop,
  onAdjust,
  onRestart,
}: {
  portrait: Portrait;
  backdrop: Backdrop;
  adjust: Adjust;
  onBackdrop: (id: BackdropId) => void;
  onAdjust: (adjust: Adjust) => void;
  onRestart: () => void;
}) {
  const [format, setFormat] = useState<Format>("square");
  const [failed, setFailed] = useState(false);
  const large = useRef<HTMLCanvasElement>(null),
    round = useRef<HTMLCanvasElement>(null);
  const { cutout, notes } = portrait;
  useEffect(() => {
    if (large.current) print(large.current, cutout, backdrop, format);
    if (round.current) print(round.current, cutout, backdrop, "square", 0.25);
  }, [cutout, backdrop, format]);
  async function save() {
    try {
      const canvas = document.createElement("canvas");
      print(canvas, cutout, backdrop, format);
      const url = URL.createObjectURL(await toJpeg(canvas));
      const link = document.createElement("a");
      link.href = url;
      link.download = `commonlight-${format}.jpg`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setFailed(false);
    } catch (cause) {
      console.error(cause);
      setFailed(true);
    }
  }
  return (
    <>
      <section className="result" aria-labelledby="result-title">
        <div className={`print ${format}`}>
          <canvas ref={large} role="img" aria-label="Your finished portrait" />
        </div>
        <div className="side">
          <h1 id="result-title" tabIndex={-1}>
            Here you are
          </h1>
          {notes.several && (
            <p className="note">
              There was more than one face, so this uses the largest.
            </p>
          )}
          {notes.tight && (
            <p className="note">
              Your photo is cropped close, so the framing is tighter than usual.
              Stepping back from the camera will fix it.
            </p>
          )}
          {notes.soft && (
            <p className="note">
              Your face is small in this photo, so the portrait may look soft.
              Moving closer will fix it.
            </p>
          )}
          <BackdropPicker chosen={backdrop} onChoose={onBackdrop} />
          <fieldset className="adjusts">
            <legend>Fine-tune</legend>
            <Slider
              label="Brightness"
              low="darker"
              high="brighter"
              value={adjust.brightness}
              onChange={(brightness) => onAdjust({ ...adjust, brightness })}
            />
            <Slider
              label="Warmth"
              low="cooler"
              high="warmer"
              value={adjust.warmth}
              onChange={(warmth) => onAdjust({ ...adjust, warmth })}
            />
          </fieldset>
          <fieldset className="formats">
            <legend>Shape</legend>
            {(["square", "portrait"] as const).map((value) => (
              <label key={value}>
                <input
                  type="radio"
                  name="format"
                  checked={format === value}
                  onChange={() => setFormat(value)}
                />
                {FORMAT_LABELS[value]}
              </label>
            ))}
            <figure className="round">
              <canvas
                ref={round}
                role="img"
                aria-label="Your portrait cropped to a circle"
              />
              <figcaption>Where profiles crop to a circle</figcaption>
            </figure>
          </fieldset>
          <div className="actions">
            <button className="primary" onClick={save}>
              Download portrait
            </button>
            <button onClick={onRestart}>Use another photo</button>
          </div>
          {failed && (
            <p role="alert" className="alert">
              The download didn’t start. Press and hold the portrait to save it,
              or try another browser.
            </p>
          )}
        </div>
      </section>
      <section className="together" aria-labelledby="together-title">
        <h2 id="together-title">You, with everyone else</h2>
        <Wall backdrop={backdrop} visitor={cutout} />
      </section>
    </>
  );
}
