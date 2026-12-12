import { launchGameBrowser } from "./game-browser.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const output = "/tmp/afterglow-qa";
await mkdir(output, { recursive: true });
const browser = await launchGameBrowser();
const errors = [];
try {
  for (const control of ["keyboard", "mouse", "controller", "touch"]) {
    const touch = control === "touch";
    const page = await browser.newPage(
      touch
        ? {
            viewport: { width: 390, height: 844 },
            hasTouch: true,
            isMobile: true,
          }
        : { viewport: { width: 1440, height: 900 } },
    );
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    if (control === "controller")
      await page.addInitScript(() => {
        navigator.getGamepads = () => [
          {
            mapping: "standard",
            axes: [0],
            buttons: Array.from({ length: 18 }, (_, i) => ({
              value: 0,
              pressed: i === 2 && window.fire,
            })),
          },
        ];
      });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const shot = async (name) => {
      await page.waitForTimeout(950);
      await page.screenshot({ path: output + "/pulse-" + name + ".png" });
    };
    await page.goto(process.env.GAME_URL ?? "http://localhost:5173/", {
      waitUntil: "networkidle",
    });
    await page.locator(".loading").waitFor({ state: "detached" });
    if (control === "keyboard") {
      await shot("menu");
      await page.locator(".time-trial").click();
    } else if (touch) await button("Start driving").tap();
    else await button("Start driving").click();
    await page.locator(".ring-counter").waitFor();
    await page.waitForTimeout(650);
    if (control === "keyboard") {
      assert.equal(await page.locator(".ring-counter kbd").innerText(), "Space");
      await page.keyboard.down("f");
      await page.locator(".rpm .lit").nth(10).waitFor();
      await page.keyboard.up("f");
      await page.waitForTimeout(500);
      assert.equal(await page.locator(".ring-counter span").innerText(), "0 rings");
      await page.keyboard.press("Space");
    }
    if (control === "mouse") await page.mouse.click(600, 400);
    if (control === "controller")
      await page.evaluate(() => {
        window.fire = true;
      });
    if (touch) await button("Fire pulse").tap();
    await page
      .locator(".ring-counter span")
      .filter({ hasText: /^1 ring$/ })
      .waitFor();
    console.log(control, "popped one ring");
    if (control === "keyboard") {
      await page.getByText("150 pts", { exact: true }).waitFor();
      await page.keyboard.down("Space");
      for (const view of ["chase", "hood", "cockpit", "cinematic"]) {
        if (view !== "chase") await page.keyboard.press("c");
        await shot(view);
      }
      await page.keyboard.up("Space");
      await page.keyboard.press("Escape");
      const toggle = page.getByLabel("Roof pulse cannon & rings");
      await toggle.uncheck();
      await button("Back to the road").click();
      await page.locator(".ring-counter").waitFor({ state: "detached" });
      await page.reload({ waitUntil: "networkidle" });
      await button("Start driving").click();
      await page.keyboard.press("Escape");
      await toggle.waitFor();
      assert.equal(await toggle.isChecked(), false);
      await toggle.check();
      await button("Back to the road").click();
      await page.locator(".ring-counter").waitFor();
    }
    if (touch) {
      await shot("portrait");
      await page.setViewportSize({ width: 844, height: 390 });
      await shot("landscape");
      const gas = await button("throttle").boundingBox();
      const counter = await page.locator(".ring-counter").boundingBox();
      assert.ok(
        counter.y >= gas.y + gas.height,
        "Ring count stays below the pedals",
      );
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
