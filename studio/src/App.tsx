import { useEffect, useRef, useState } from "react";
import { backdropById, type BackdropId } from "./backdrops";
import { BackdropPicker } from "./BackdropPicker";
import { Camera } from "./Camera";
import { PortraitEngine, type Portrait, type Progress } from "./engine/client";
import type { Step } from "./engine/messages";
import { PortraitError } from "./engine/raster";
import { NO_ADJUST, type Adjust } from "./engine/tone";
import { openPhoto } from "./photo";
import { Result } from "./Result";
import { SAMPLES } from "./samples";
import { Wall } from "./Wall";

type View =
  | { kind: "home" }
  | { kind: "camera" }
  | { kind: "working"; progress: Progress }
  | { kind: "result"; portrait: Portrait };

const STEPS: Record<Step, string> = {
  loading: "Getting the photo tools (first time only)",
  finding: "Finding your face",
  cutting: "Clearing the background",
  matching: "Matching the light",
};
const SOURCE = "https://github.com/MrScripty/Commonlight";

export function App() {
  const [view, setView] = useState<View>({ kind: "home" });
  const [problem, setProblem] = useState("");
  const [backdropId, setBackdropId] = useState<BackdropId>("ridge");
  const [adjust, setAdjust] = useState<Adjust>(NO_ADJUST);
  const engine = useRef<PortraitEngine>(undefined);
  /** Counts chosen photos, so a slow file can't replace a newer choice. */
  const attempt = useRef(0);
  const wanted = useRef<Adjust>(NO_ADJUST);
  const adjusting = useRef(false);
  const main = useRef<HTMLElement>(null);
  const backdrop = backdropById(backdropId);

  useEffect(() => {
    const owned = new PortraitEngine();
    engine.current = owned;
    return () => owned.close();
  }, []);
  const portrait = view.kind === "result" ? view.portrait : undefined;
  useEffect(() => () => portrait?.cutout.close(), [portrait]);
  useEffect(() => {
    document.documentElement.dataset.ink = backdrop.ink;
    document.documentElement.style.setProperty("--page", backdrop.page);
  }, [backdrop]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    main.current?.querySelector<HTMLElement>("h1")?.focus();
  }, [view.kind]);

  async function start(open: () => Promise<ImageBitmap>) {
    const mine = ++attempt.current;
    const current = () => mine === attempt.current;
    setProblem("");
    setView({ kind: "working", progress: { step: "loading" } });
    try {
      const photo = await open();
      if (!current() || !engine.current) return photo.close();
      wanted.current = NO_ADJUST;
      setAdjust(NO_ADJUST);
      const outcome = await engine.current.develop(
        photo,
        NO_ADJUST,
        (progress) => current() && setView({ kind: "working", progress }),
      );
      if (outcome.kind === "superseded" || !current()) return;
      if (outcome.kind === "failed") throw outcome.error;
      setView({ kind: "result", portrait: outcome.portrait });
    } catch (cause) {
      if (!current()) return;
      if (!(cause instanceof PortraitError)) console.error(cause);
      setProblem(
        cause instanceof PortraitError
          ? cause.message
          : "That photo couldn’t be opened. Try a different one.",
      );
      setView({ kind: "home" });
    }
  }
  function cancel() {
    attempt.current++;
    engine.current?.close();
    setView({ kind: "home" });
  }
  /** Dragging sends many values; only the newest waits while one is drawn. */
  async function changeAdjust(next: Adjust) {
    setAdjust(next);
    wanted.current = next;
    if (adjusting.current) return;
    adjusting.current = true;
    const mine = attempt.current;
    try {
      let drawn: Adjust | undefined;
      while (drawn !== wanted.current && engine.current) {
        drawn = wanted.current;
        const outcome = await engine.current.adjust(drawn);
        if (mine !== attempt.current) {
          if (outcome.kind === "done") outcome.portrait.cutout.close();
          return;
        }
        if (outcome.kind === "failed") {
          setProblem(outcome.error.message);
          setView({ kind: "home" });
        }
        if (outcome.kind !== "done") return;
        setView({ kind: "result", portrait: outcome.portrait });
      }
    } finally {
      adjusting.current = false;
    }
  }
  const chooseFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void start(() => openPhoto(file));
  };
  const trySample = () =>
    void start(async () => {
      const response = await fetch(SAMPLES[0]!.photo);
      if (!response.ok) throw new Error("Sample photo failed to load.");
      return openPhoto(await response.blob());
    });

  return (
    <>
      <header>
        <a href="./" className="name">
          Commonlight
        </a>
        <a href={SOURCE}>Source code</a>
      </header>
      <main ref={main}>
        {view.kind === "home" && (
          <>
            <section className="hero">
              <div className="side">
                <h1 tabIndex={-1}>One light for everyone</h1>
                <p>
                  Take a photo wherever you are. Commonlight puts it in the same
                  frame, on the same backdrop, in the same light as everyone
                  else’s, so BC + AI members look like one community.
                </p>
                {problem && (
                  <p role="alert" className="alert">
                    {problem}
                  </p>
                )}
                <div className="actions">
                  <button
                    className="primary"
                    onClick={() => {
                      setProblem("");
                      setView({ kind: "camera" });
                    }}
                  >
                    Take a photo
                  </button>
                  <label className="button">
                    Upload a photo
                    <input type="file" accept="image/*" onChange={chooseFile} />
                  </label>
                  <button className="plain" onClick={trySample}>
                    Try it with a sample
                  </button>
                </div>
                <p className="promise">
                  Your photo never leaves this device. All the editing happens
                  in your browser.
                </p>
              </div>
              <div className="show">
                <Wall backdrop={backdrop} />
                <BackdropPicker chosen={backdrop} onChoose={setBackdropId} />
              </div>
            </section>
            <section className="facts">
              <div>
                <h2>What changes</h2>
                <p>
                  Your eyes land in the same spot in every portrait. The room
                  behind you becomes a shared backdrop. Orange kitchens and
                  green offices are brought back to neutral.
                </p>
              </div>
              <div>
                <h2>What doesn’t</h2>
                <p>
                  Your face. Nothing is generated or redrawn. The colour match
                  reads the light in the room, not your skin, and never aims
                  anyone at a standard skin tone.
                </p>
              </div>
              <div>
                <h2>Who’s in the pictures</h2>
                <p>
                  Nobody real. These eight people were made with an image
                  generator, so no one’s photo is used without asking. The
                  “after” versions came from the same tool you’d use here.
                </p>
              </div>
            </section>
          </>
        )}
        {view.kind === "camera" && (
          <Camera
            onPhoto={(photo) => void start(() => Promise.resolve(photo))}
            onFail={(message) => {
              setProblem(message);
              setView({ kind: "home" });
            }}
            onClose={() => setView({ kind: "home" })}
          />
        )}
        {view.kind === "working" && (
          <section className="working">
            <h1 tabIndex={-1}>Making your portrait</h1>
            <p role="status">{STEPS[view.progress.step]}</p>
            <progress
              aria-label="Photo tools downloaded"
              hidden={view.progress.step !== "loading"}
              value={view.progress.fraction ?? 0}
            />
            <button onClick={cancel}>Cancel</button>
          </section>
        )}
        {view.kind === "result" && (
          <Result
            portrait={view.portrait}
            backdrop={backdrop}
            adjust={adjust}
            onBackdrop={setBackdropId}
            onAdjust={(next) => void changeAdjust(next)}
            onRestart={() => {
              attempt.current++;
              setView({ kind: "home" });
            }}
          />
        )}
      </main>
      <footer>
        <p>
          An independent prototype made for BC + AI members. It isn’t an
          official BC + AI tool.
        </p>
        <a href="./third-party.txt">Licences</a>
      </footer>
    </>
  );
}
