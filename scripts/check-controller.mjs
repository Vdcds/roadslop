import { launchGameBrowser } from "./game-browser.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const output = "/tmp/afterglow-qa";
await mkdir(output, { recursive: true });
const browser = await launchGameBrowser();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const button = (name) => page.getByRole("button", { name, exact: true });
const shot = async (name) =>
  page.screenshot({ path: output + "/" + name + ".png" });
const setPad = async (values = {}, x = 0) =>
  page.evaluate(
    ({ values, x }) => {
      window.pad.axes[0] = x;
      window.pad.buttons.forEach((b, i) => {
        b.value = values[i] ?? 0;
        b.pressed = b.value >= 0.5;
      });
    },
    { values, x },
  );
const frames = () =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
      ),
  );
const tap = async (i) => {
  await setPad({ [i]: 1 });
  await frames();
  await setPad();
  await frames();
};
try {
  await page.addInitScript(() => {
    window.pad = {
      mapping: "standard",
      connected: true,
      vibrationActuator: {
        playEffect: async (type, options) => {
          window.rumble = { type, options };
        },
      },
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      axes: [0, 0, 0, 0],
    };
    navigator.getGamepads = () => [window.pad.connected ? window.pad : null];
  });
  await page.goto(process.env.GAME_URL ?? "http://localhost:5173/", {
    waitUntil: "networkidle",
  });
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator("[data-controller]").waitFor();
  await page.waitForTimeout(700);
  await shot("pad-menu");
  await tap(15);
  assert.equal(
    await button("Just cruise").evaluate((b) => b === document.activeElement),
    true,
  );
  await tap(14);
  await tap(0);
  await button("Pause drive").waitFor();
  await tap(2);
  await page
    .locator(".ring-counter span")
    .filter({ hasText: /^1 ring$/ })
    .waitFor();
  await setPad({ 7: 0.8, 0: 1 }, -0.45);
  await page.waitForFunction(
    () => Number(document.querySelector(".speed strong")?.textContent) > 18,
  );
  await page.locator(".boost.active").waitFor();
  await shot("pad-boost");
  await setPad({ 6: 1 });
  await page.waitForTimeout(200);
  await shot("pad-braking");
  await page.waitForFunction(
    () => Number(document.querySelector(".speed strong")?.textContent) === 0,
  );
  await setPad();
  await setPad({ 7: 1 }, 1);
  await page.waitForFunction(() => window.rumble?.type === "dual-rumble");
  assert.ok(await page.evaluate(() => window.rumble.options.duration > 0));
  await setPad();
  await tap(11);
  await page.waitForFunction(
    () => Number(document.querySelector(".speed strong")?.textContent) === 0,
  );
  await tap(3);
  await page.getByText("Hood", { exact: true }).waitFor();
  await tap(9);
  await page.getByRole("dialog").waitFor();
  await shot("pad-options");
  await tap(13);
  await tap(13);
  await tap(13);
  const camera = page.getByLabel("Camera", { exact: true });
  assert.ok(await camera.evaluate((el) => el === document.activeElement));
  await tap(15);
  assert.equal(await camera.inputValue(), "Cockpit");
  for (let i = 0; i < 6; i++) await tap(13);
  const density = page.getByLabel("Traffic density");
  const before = Number(await density.inputValue());
  await tap(14);
  assert.ok(Number(await density.inputValue()) < before);
  await tap(1);
  await button("Pause drive").waitFor();
  await page.evaluate(() => (window.pad.connected = false));
  await page.getByRole("dialog").waitFor();
  await page.evaluate(() => (window.pad.connected = true));
  await frames();
  await tap(9);
  await button("Pause drive").waitFor();
  await button("Enter fullscreen").click();
  await page.waitForFunction(
    () => document.fullscreenElement === document.documentElement,
  );
  await button("Exit fullscreen").waitFor();
  await page.keyboard.press("Alt+Enter");
  await page.waitForFunction(() => !document.fullscreenElement);
  await page.keyboard.press("Escape");
  await button("Enter fullscreen").click();
  await button("Exit fullscreen").click();
  await page.waitForFunction(() => !document.fullscreenElement);
  await button("Back to the road").click();
  await page.waitForTimeout(1400);
  await shot("pad-cockpit");
  assert.deepEqual(errors, []);
  console.log(
    "Gamepad start, menus, driving, pause, disconnect, reconnect and fullscreen passed",
  );
} catch (e) {
  await shot("pad-failure").catch(() => {});
  console.log(
    errors,
    await page.evaluate(() => document.activeElement.outerHTML.slice(0, 120)),
  );
  throw e;
} finally {
  await page.close();
  await browser.close();
}
