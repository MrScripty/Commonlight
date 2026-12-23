import { defineConfig, devices } from "@playwright/test";
import { CAMERA_FEED } from "./tests/camera-feed";

/** Tests the built site under the same sub-path GitHub Pages uses. */
export default defineConfig({
  testDir: "./tests",
  globalSetup: "./tests/camera-feed.ts",
  outputDir: "../test-results/studio",
  fullyParallel: true,
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 40_000 },
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "../playwright-report/studio" }],
  ],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:5181/Commonlight/",
    trace: "retain-on-failure",
    permissions: ["camera"],
    launchOptions: {
      args: [
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
        `--use-file-for-fake-video-capture=${CAMERA_FEED}`,
      ],
    },
  },
  webServer: {
    command:
      "npx vite preview --config studio/vite.config.mts --base /Commonlight/",
    cwd: "..",
    url: "http://127.0.0.1:5181/Commonlight/",
    reuseExistingServer: false,
  },
});
