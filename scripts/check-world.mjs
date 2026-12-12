import { launchGameBrowser } from "./game-browser.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const browser = await launchGameBrowser();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
const samples = [];
try {
  await page.goto(process.env.GAME_URL ?? "http://localhost:3000/", {
    waitUntil: "networkidle",
  });
  await page.getByRole("button", { name: "Just cruise", exact: true }).click();
  for (let round = 0; round < 2; round++) {
    for (let zone = 0; zone < 6; zone++) {
      await page.evaluate(async (zone) => {
        const moduleURL = (name) =>
          performance
            .getEntriesByType("resource")
            .find((entry) => entry.name.includes(name)).name;
        const { vehicle } = await import(moduleURL("/src/game/simulation.ts"));
        const { useGame } = await import(moduleURL("/src/store/game.ts"));
        vehicle.s = zone * 1200 + 350;
        vehicle.x = 5.25;
        useGame.setState({
          phase: "driving",
          camera: "Chase",
          weather: "Golden hour",
          mode: "Cruise Mode",
        });
      }, zone);
      await page.waitForTimeout(2300);
      const metrics = await page.evaluate(async () => {
        const url = performance
          .getEntriesByType("resource")
          .find((entry) =>
            entry.name.includes("/src/systems/performance.ts"),
          ).name;
        const { renderMetrics } = await import(url);
        return { ...renderMetrics };
      });
      samples.push({ round, zone, ...metrics });
      if (round === 0 && (zone === 1 || zone === 3)) {
        await mkdir("/tmp/afterglow-qa", { recursive: true });
        await page.screenshot({
          path:
            "/tmp/afterglow-qa/" +
            (zone === 1 ? "forest" : "lakeside") +
            ".png",
        });
      }
    }
  }
  const first = samples.filter((sample) => sample.round === 0);
  const repeat = samples.filter((sample) => sample.round === 1);
  assert.ok(
    Math.max(...repeat.map((s) => s.textures)) <=
      Math.max(...first.map((s) => s.textures)) + 2,
    "Texture use should settle after scenery caches warm",
  );
  assert.ok(
    Math.max(...repeat.map((s) => s.geometries)) <=
      Math.max(...first.map((s) => s.geometries)) + 120,
    "Recycled chunks should keep geometry use bounded",
  );
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        passed:
          "All six zones stream and resources remain bounded on a repeated traversal",
        samples,
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
