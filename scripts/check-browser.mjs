import { launchGameBrowser } from "./game-browser.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const output = "/tmp/afterglow-qa";
await mkdir(output, { recursive: true });
const browser = await launchGameBrowser();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("response", (response) => {
  if (response.status() >= 400)
    errors.push(response.status() + " " + response.url());
});
try {
  await page.goto(process.env.GAME_URL ?? "http://localhost:3000/", {
    waitUntil: "networkidle",
  });
  await page.waitForTimeout(5000);
  const frameSample = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const times = [];
        let last = performance.now();
        function frame(now) {
          times.push(now - last);
          last = now;
          if (times.length < 90) requestAnimationFrame(frame);
          else {
            const gl = document.querySelector("canvas")?.getContext("webgl2");
            const info = gl?.getExtension("WEBGL_debug_renderer_info");
            resolve({
              averageFrameMs: times.reduce((a, b) => a + b, 0) / times.length,
              renderer: info
                ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
                : "unknown",
            });
          }
        }
        requestAnimationFrame(frame);
      }),
  );
  console.log("Browser diagnostic", JSON.stringify(frameSample));
  await page.screenshot({ path: output + "/golden-hour.png" });
  await page.getByRole("button", { name: "Just cruise", exact: true }).click();
  await page.waitForTimeout(1500);
  await page.keyboard.down("w");
  await page.waitForTimeout(2000);
  await page.keyboard.up("w");
  assert.ok(
    Number(await page.locator(".speed strong").innerText()) > 0,
    "The car should move",
  );
  await page.keyboard.press("Escape");
  assert.ok(await page.getByRole("dialog").isVisible());
  const beforePause = await page.locator(".journey strong").innerText();
  await page.waitForTimeout(300);
  assert.equal(await page.locator(".journey strong").innerText(), beforePause);
  await page.getByLabel("Camera", { exact: true }).selectOption("Cinematic");
  await page
    .getByRole("button", { name: "Back to the road", exact: true })
    .click();
  await page.waitForTimeout(1600);
  await page.screenshot({ path: output + "/cinematic.png" });
  await page.keyboard.press("Escape");
  await page.getByLabel("Camera", { exact: true }).selectOption("Cockpit");
  await page.getByLabel("Weather", { exact: true }).selectOption("Light rain");
  await page
    .getByRole("button", { name: "Back to the road", exact: true })
    .click();
  await page.waitForTimeout(5000);
  assert.ok(await page.locator(".windshield-rain").isVisible());
  await page.screenshot({ path: output + "/rain-cockpit.png" });
  await page.keyboard.press("Escape");
  await page.getByLabel("Graphics", { exact: true }).selectOption("Low");
  await page.getByLabel("Camera", { exact: true }).selectOption("Chase");
  await page.getByLabel("Weather", { exact: true }).selectOption("Night");
  await page
    .getByRole("button", { name: "Back to the road", exact: true })
    .click();
  await page.waitForTimeout(4500);
  await page.screenshot({ path: output + "/night.png" });
  await page.keyboard.press("m");
  assert.ok(
    (await page.locator(".music").innerText()).includes("Music paused"),
  );
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: output + "/mobile-settings.png" });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.deepEqual(
    errors,
    [],
    "Browser should have no runtime or asset errors",
  );
  console.log(
    JSON.stringify(
      {
        passed: [
          "drive",
          "pause",
          "cinematic",
          "cockpit rain",
          "quality switch",
          "night",
          "music",
          "mobile settings",
        ],
        errors,
        screenshots: output,
      },
      null,
      2,
    ),
  );
} finally {
  if (errors.length) console.error(JSON.stringify(errors.slice(0, 20)));
  await browser.close();
}
