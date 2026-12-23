import { useEffect, useRef, useState } from "react";
import { CameraController } from "../../lib/camera";

const reason = (cause: unknown) => {
  const name = cause instanceof DOMException ? cause.name : "";
  if (name === "NotAllowedError")
    return "Your browser is blocking the camera. Allow it in the address bar or your settings, or upload a photo.";
  if (name === "NotFoundError")
    return "No camera found. Upload a photo instead.";
  return "The camera didn’t start. Close other apps that use it, or upload a photo.";
};

export function Camera({
  onPhoto,
  onFail,
  onClose,
}: {
  onPhoto: (photo: ImageBitmap) => void;
  onFail: (message: string) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(false);
  const fail = useRef(onFail);
  useEffect(() => {
    fail.current = onFail;
  });
  useEffect(() => {
    const controller = new CameraController();
    let open = true;
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new DOMException("No camera support", "NotSupportedError");
        const stream = await controller.open(() =>
          navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: "user",
              width: { ideal: 1920 },
              height: { ideal: 1440 },
            },
            audio: false,
          }),
        );
        if (!stream || !open || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        if (open) setLive(true);
      } catch (cause) {
        if (open) fail.current(reason(cause));
      }
    })();
    const stop = () => controller.stop();
    window.addEventListener("pagehide", stop);
    return () => {
      open = false;
      stop();
      window.removeEventListener("pagehide", stop);
    };
  }, []);
  async function capture() {
    if (!video.current?.videoWidth) return;
    try {
      onPhoto(await createImageBitmap(video.current));
    } catch (cause) {
      onFail(reason(cause));
    }
  }
  return (
    <section className="camera" aria-labelledby="camera-title">
      <div className="viewfinder">
        <video ref={video} playsInline muted aria-label="Camera preview" />
        <svg viewBox="0 0 400 500" aria-hidden="true">
          <ellipse cx="200" cy="205" rx="82" ry="108" />
          <path d="M40 500c6-92 62-138 160-138s154 46 160 138" />
        </svg>
      </div>
      <div className="side">
        <h1 id="camera-title" tabIndex={-1}>
          Line up your face
        </h1>
        <p>
          Face a window if you can, and keep both shoulders in view. The room
          behind you will be removed.
        </p>
        <div className="actions">
          <button className="primary" disabled={!live} onClick={capture}>
            {live ? "Take photo" : "Starting camera…"}
          </button>
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </section>
  );
}
