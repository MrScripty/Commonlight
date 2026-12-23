import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

const sample = (id: string) => path.join(__dirname, `../src/samples/${id}.jpg`);
const finished = (page: Page) =>
  expect(page.getByRole("heading", { name: "Here you are" })).toBeFocused();
const upload = (page: Page, file: Parameters<Page["setInputFiles"]>[1]) =>
  page.getByLabel("Upload a photo").setInputFiles(file);

async function download(page: Page) {
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download portrait" }).click();
  const file = await waiting;
  return { name: file.suggestedFilename(), path: await file.path() };
}
const corner = async (file: string) =>
  sharp(file)
    .extract({ left: 4, top: 4, width: 1, height: 1 })
    .raw()
    .toBuffer();

test.beforeEach(async ({ page }) => {
  // Records camera tracks so tests can prove the camera light goes off.
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices;
    const open = devices.getUserMedia.bind(devices);
    const tracks: MediaStreamTrack[] = [];
    Object.assign(window, { cameraTracks: tracks });
    devices.getUserMedia = async (constraints) => {
      const stream = await open(constraints);
      tracks.push(...stream.getTracks());
      return stream;
    };
  });
});
const cameraStates = (page: Page) =>
  page.evaluate(() =>
    (
      window as unknown as { cameraTracks: MediaStreamTrack[] }
    ).cameraTracks.map((track) => track.readyState),
  );

test("a sample becomes both downloads without anything leaving the site", async ({
  page,
  baseURL,
}) => {
  const outside: string[] = [],
    problems: string[] = [];
  page.context().on("request", (request) => {
    const url = request.url();
    if (!url.startsWith("blob:") && !url.startsWith("data:"))
      if (!url.startsWith(baseURL!) || request.method() !== "GET")
        outside.push(`${request.method()} ${url}`);
  });
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  await page.goto("./");
  await page.getByRole("button", { name: "Try it with a sample" }).click();
  await finished(page);

  const square = await download(page);
  expect(square.name).toBe("commonlight-square.jpg");
  expect(await sharp(square.path).metadata()).toMatchObject({
    format: "jpeg",
    width: 1080,
    height: 1080,
  });
  await page.getByLabel(/^Tall/).check();
  const tall = await download(page);
  expect(tall.name).toBe("commonlight-portrait.jpg");
  expect(await sharp(tall.path).metadata()).toMatchObject({
    format: "jpeg",
    width: 1080,
    height: 1350,
  });
  expect(outside).toEqual([]);
  expect(problems).toEqual([]);
});

test("the page's own policy blocks sending data to another site", async ({
  page,
}) => {
  await page.goto("./");
  const blocked = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener("securitypolicyviolation", (event) =>
          resolve(event.effectiveDirective),
        );
        fetch("https://example.com/", { method: "POST", mode: "no-cors" }).then(
          () => resolve("sent"),
          () => undefined,
        );
      }),
  );
  expect(blocked).toBe("connect-src");
});

test("an uploaded photo takes the chosen backdrop and adjustments", async ({
  page,
}) => {
  await page.goto("./");
  await upload(page, sample("a6"));
  await finished(page);
  const pale = await download(page);
  await page.getByLabel("Harbour").check();
  await expect(page.locator("html")).toHaveAttribute("data-ink", "light");
  const dark = await download(page);
  const [before] = await corner(pale.path),
    [after] = await corner(dark.path);
  expect(before! - after!).toBeGreaterThan(80);

  const brightness = page.getByLabel("Brightness");
  await brightness.focus();
  await page.keyboard.press("End");
  await expect(brightness).toHaveAttribute("aria-valuetext", "100% brighter");
  await expect
    .poll(async () => {
      const brighter = await download(page);
      const [was, now] = await Promise.all(
        [dark, brighter].map(async ({ path: file }) => {
          const { channels } = await sharp(file)
            .extract({ left: 440, top: 380, width: 200, height: 200 })
            .stats();
          return channels[0]!.mean;
        }),
      );
      return now! - was!;
    })
    .toBeGreaterThan(10);
});

test("starting over during an adjustment stays on the first page", async ({
  page,
}) => {
  await page.goto("./");
  await upload(page, sample("a5"));
  await finished(page);
  await page.getByLabel("Warmth").focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Home");
  await page.getByRole("button", { name: "Use another photo" }).click();
  await expect(
    page.getByRole("heading", { name: "One light for everyone" }),
  ).toBeFocused();
  await page.waitForTimeout(1500);
  await expect(
    page.getByRole("button", { name: "Take a photo" }),
  ).toBeVisible();
});

test("photos that can't work explain why and leave a way forward", async ({
  page,
}) => {
  await page.goto("./");
  const blank = (width: number) =>
    sharp({
      create: { width, height: width, channels: 3, background: "#7a8c99" },
    })
      .png()
      .toBuffer();
  const alert = page.getByRole("alert");
  await upload(page, {
    name: "notes.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("not a photo"),
  });
  await expect(alert).toContainText("can’t open that file");
  await upload(page, {
    name: "tiny.png",
    mimeType: "image/png",
    buffer: await blank(120),
  });
  await expect(alert).toContainText("too small");
  await upload(page, {
    name: "wall.png",
    mimeType: "image/png",
    buffer: await blank(800),
  });
  await expect(alert).toContainText(/face/i);
  await upload(page, sample("a7"));
  await finished(page);
  await expect(alert).toHaveCount(0);
});

test("cancelling while the tools load allows another try", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try it with a sample" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("button", { name: "Take a photo" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Try it with a sample" }).click();
  await finished(page);
});

test("a failed model download can be retried", async ({ page }) => {
  await page.context().route(/modnet.*\.onnx/, (route) => route.abort());
  await page.goto("./");
  await page.getByRole("button", { name: "Try it with a sample" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.context().unroute(/modnet.*\.onnx/);
  await page.getByRole("button", { name: "Try it with a sample" }).click();
  await finished(page);
});

test("works by keyboard and fits a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("./");
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
  expect(await overflow()).toBeLessThanOrEqual(0);
  await page.getByLabel("Ridge").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByLabel("Harbour")).toBeChecked();
  const wipe = page.getByLabel("Compare before and after");
  await wipe.focus();
  await page.keyboard.press("Home");
  await expect(wipe).toHaveAttribute("aria-valuetext", "0% after");
  const start = page.getByRole("button", { name: "Try it with a sample" });
  await start.focus();
  await page.keyboard.press("Enter");
  await finished(page);
  expect(await overflow()).toBeLessThanOrEqual(0);
});

test("a blocked camera points to uploading instead", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("Denied", "NotAllowedError"));
  });
  await page.goto("./");
  await page.getByRole("button", { name: "Take a photo" }).click();
  await expect(page.getByRole("alert")).toContainText("blocking the camera");
  await expect(page.getByLabel("Upload a photo")).toBeEnabled();
});

test("a camera photo becomes a portrait and the camera turns off", async ({
  page,
}) => {
  await page.goto("./");
  const open = page.getByRole("button", { name: "Take a photo" });
  await open.click();
  const shutter = page.getByRole("button", { name: "Take photo" });
  await expect(shutter).toBeEnabled();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect.poll(() => cameraStates(page)).toEqual(["ended"]);
  await open.click();
  await shutter.click();
  await finished(page);
  expect(await cameraStates(page)).toEqual(["ended", "ended"]);
});
