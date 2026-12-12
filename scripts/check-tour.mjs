import { launchGameBrowser } from "./game-browser.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const output = "/tmp/afterglow-qa";
await mkdir(output, { recursive: true });
const browser = await launchGameBrowser();
const errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
const click = (name) => page.getByRole("button", { name, exact: true }).click();
const shot = (name) => page.screenshot({ path: output + "/" + name + ".png" });
try {
  await page.goto(process.env.GAME_URL ?? "http://localhost:5173/", {
    waitUntil: "networkidle",
  });
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.waitForTimeout(1200);
  await shot("alpine");
  await click("RS");
  await click("Pearl");
  await shot("sport");
  await click("Soundtrack");
  await page.locator(".stations button").nth(1).click();
  await page.locator(".time-trial").click();
  await page.waitForTimeout(900);
  assert.match(await page.locator(".music").innerText(), /Night Signal/);
  await page.keyboard.press("n");
  assert.match(await page.locator(".music").innerText(), /Evening frequencies/);
  await page.keyboard.press("n");
  await page.keyboard.down("w");
  await page.keyboard.down("Shift");
  await page.waitForTimeout(1900);
  await shot("timed");
  await page.keyboard.up("Shift");
  await page.evaluate(async () => {
    const path = (name) =>
      performance
        .getEntriesByType("resource")
        .find((entry) => entry.name.includes(name)).name;
    const { useGame } = await import(path("/src/store/game.ts"));
    const { vehicle, updateSimulation } = await import(
      path("/src/game/simulation.ts")
    );
    useGame.setState({ density: 0, difficulty: "Scenic" });
    for (let f = 0; f < 2400 && vehicle.distance < 925; f++)
      updateSimulation(1 / 60);
  });
  await shot("split");
  await page.waitForFunction(() =>
    document.querySelector(".challenge b").textContent.includes("2"),
  );
  await page.keyboard.up("w");
  await shot("medal");
  await page.keyboard.press("Escape");
  await click("Main menu");
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".loading").waitFor({ state: "detached" });
  assert.match(await page.locator(".time-trial").innerText(), /Best/);
  for (const name of ["RS", "Pearl"])
    assert.equal(
      await page
        .getByRole("button", { name, exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(2200);
  await shot("tour-mobile");
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(2000);
  await shot("tour-landscape");
  assert.deepEqual(errors, []);
  console.log(
    "Garage, soundtrack, boost, challenge split, saved best and settings passed.",
  );
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
