/**
 * Rebuilds the demo wall by running the real engine, in a real browser, over
 * the source photos: `npm run studio:samples -- <folder of images>`.
 */
import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { createServer } from "vite";

const [folder, outDir = "studio/src/samples"] = process.argv.slice(2);
if (!folder) throw new Error("Name the folder that holds the source photos.");
const server = await createServer({
  configFile: fileURLToPath(new URL("../vite.config.mts", import.meta.url)),
  server: { port: 0 },
});
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") console.error(message.text());
  });
  await page.goto(server.resolvedUrls!.local[0]!);
  await mkdir(outDir, { recursive: true });
  const names = (await readdir(folder)).filter((name) =>
    /\.(png|jpe?g|webp)$/i.test(name),
  );
  for (const name of names.sort()) {
    const source = await readFile(path.join(folder, name));
    const result = await page.evaluate(async (base64) => {
      const root = "/src/engine/";
      const { models } = (await import(
        /* @vite-ignore */ root + "models.ts"
      )) as typeof import("../src/engine/models");
      const { develop, finish } = (await import(
        /* @vite-ignore */ root + "develop.ts"
      )) as typeof import("../src/engine/develop");
      const blob = await (
        await fetch(`data:image/png;base64,${base64}`)
      ).blob();
      const tools = await models(() => undefined);
      const started = performance.now();
      const developed = await develop(
        await createImageBitmap(blob),
        tools,
        () => undefined,
      );
      const cutout = finish(developed, { brightness: 0, warmth: 0 });
      const took = Math.round(performance.now() - started);
      const canvas = new OffscreenCanvas(cutout.width, cutout.height);
      canvas.getContext("2d")!.drawImage(cutout, 0, 0);
      const bytes = new Uint8Array(
        await (await canvas.convertToBlob()).arrayBuffer(),
      );
      let text = "";
      for (let i = 0; i < bytes.length; i += 0x8000)
        text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return {
        png: btoa(text),
        took,
        notes: developed.notes,
        correction: developed.correction.map((v) => Number(v.toFixed(2))),
      };
    }, source.toString("base64"));
    const id = path.parse(name).name;
    await Promise.all([
      sharp(Buffer.from(result.png, "base64"))
        .resize(720, 900)
        .webp({ quality: 82, alphaQuality: 90 })
        .toFile(path.join(outDir, `${id}-cutout.webp`)),
      sharp(source)
        .jpeg({ quality: 82, mozjpeg: true })
        .toFile(path.join(outDir, `${id}.jpg`)),
    ]);
    console.log(id, `${result.took} ms`, result.notes, result.correction);
  }
} finally {
  await browser.close();
  await server.close();
}
