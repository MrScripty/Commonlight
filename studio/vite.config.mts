import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));

/** Licence texts for everything redistributed in the build. */
const LICENCES = [
  [
    "MODNet portrait matting, 8-bit ONNX conversion (huggingface.co/Xenova/modnet at fa2fa546052f)",
    "licences/modnet.LICENSE.txt",
  ],
  [
    "YuNet face detection 2023mar (huggingface.co/opencv/face_detection_yunet at 3cc26e7f1014)",
    "licences/yunet.LICENSE.txt",
  ],
  // The npm package leaves these out, so they are copied from its v1.31.1 tag.
  ["ONNX Runtime Web", "licences/onnxruntime.LICENSE.txt"],
  [
    "ONNX Runtime third-party notices",
    "licences/onnxruntime-ThirdPartyNotices.txt",
  ],
  ["React", "../node_modules/react/LICENSE"],
  ["React DOM", "../node_modules/react-dom/LICENSE"],
  ["Scheduler", "../node_modules/scheduler/LICENSE"],
  ["Instrument Serif", "../node_modules/@fontsource/instrument-serif/LICENSE"],
  ["Geist", "../node_modules/@fontsource-variable/geist/LICENSE"],
] as const;

const licences = (): Plugin => ({
  name: "commonlight-licences",
  apply: "build",
  async generateBundle() {
    const texts = await Promise.all(
      LICENCES.map(async ([title, file]) => {
        const text = await readFile(path.join(root, file), "utf8");
        return `${title}\n${"=".repeat(72)}\n\n${text}`;
      }),
    );
    this.emitFile({
      type: "asset",
      fileName: "third-party.txt",
      source: texts.join("\n\n"),
    });
  },
});

/** The page may only talk to the site that served it. Dev tooling needs more. */
const POLICY = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const contentPolicy = (): Plugin => ({
  name: "commonlight-content-policy",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: { "http-equiv": "Content-Security-Policy", content: POLICY },
      injectTo: "head-prepend",
    },
  ],
});

export default defineConfig({
  root,
  // Relative URLs let the same build work at /Commonlight/ and at a domain root.
  base: "./",
  plugins: [licences(), contentPolicy()],
  build: { outDir: "dist", emptyOutDir: true, assetsInlineLimit: 0 },
  worker: { format: "es" },
  server: { host: "127.0.0.1", port: 5180 },
  preview: { host: "127.0.0.1", port: 5181, strictPort: true },
});
