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
async function state() {
  return page.evaluate(async () => {
    const url = (name) =>
      performance
        .getEntriesByType("resource")
        .find((entry) => entry.name.includes(name)).name;
    const { useGame } = await import(url("/src/store/game.ts"));
    const { vehicle } = await import(url("/src/game/simulation.ts"));
    return {
      phase: useGame.getState().phase,
      distance: vehicle.distance,
      quality: useGame.getState().quality,
      transmission: useGame.getState().transmission,
      x: vehicle.x,
      heading: vehicle.heading,
      speed: vehicle.speed,
      gear: vehicle.gear,
    };
  });
}
async function checkTireContact() {
  const clearances = await page.evaluate(async () => {
    const resource = (name) =>
      performance.getEntriesByType("resource").find((entry) => entry.name.includes(name)).name;
    const { _roots } = await import(resource("/deps/@react-three_fiber.js"));
    const { Box3 } = await import(resource("/deps/three.js"));
    const { terrainY, vehicle } = await import(resource("/src/game/simulation.ts"));
    const { scene } = _roots.get(document.querySelector("canvas")).store.getState();
    scene.updateMatrixWorld(true);
    return ["WheelFrontL", "WheelFrontR", "WheelRearL", "WheelRearR"].map((name) => {
      const wheel = scene.getObjectByName(name);
      if (!wheel) throw new Error(`Could not find ${name} in the loaded GT`);
      const bounds = new Box3().setFromObject(wheel, true);
      const wheelS = vehicle.s - (bounds.min.z + bounds.max.z) * 0.5;
      return { name, clearance: bounds.min.y - terrainY(wheelS) };
    });
  });
  for (const { name, clearance } of clearances) {
    assert.ok(Math.abs(clearance) < 0.025, `${name} tread clearance was ${clearance} m`);
  }
}
try {
  await page.goto(process.env.GAME_URL ?? "http://localhost:3000/", { waitUntil: "networkidle" });
  await page
    .getByRole("button", { name: "Manual · 9 up / 0 down", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Start driving", exact: true })
    .click();
  await page.waitForTimeout(1500);
  await checkTireContact();
  assert.equal((await state()).quality, "Low");
  await page.keyboard.press("9");
  assert.equal((await state()).gear, 2);
  await page.keyboard.press("0");
  assert.equal((await state()).gear, 1);
  await page.keyboard.press("Escape");
  await page.getByLabel("Traffic density", { exact: true }).fill("0");
  await page
    .getByRole("button", { name: "Back to the road", exact: true })
    .click();
  const stationary = await state();
  await page.keyboard.down("d");
  await page.waitForTimeout(500);
  await page.keyboard.up("d");
  assert.equal((await state()).x, stationary.x);
  await page.keyboard.down("w");
  await page.waitForTimeout(2200);
  await page.keyboard.press("9");
  await page.waitForTimeout(1000);
  await page.keyboard.up("w");
  assert.equal((await state()).transmission, "Manual");
  assert.equal((await state()).gear, 2);
  await page.keyboard.press("Escape");
  await page
    .getByLabel("Transmission", { exact: true })
    .selectOption("Automatic");
  await page
    .getByRole("button", { name: "Back to the road", exact: true })
    .click();
  await page.keyboard.down("w");
  await page.keyboard.down("d");
  await page.waitForTimeout(3500);
  await checkTireContact();
  await page.keyboard.up("d");
  await page.keyboard.up("w");
  const boundary = await state();
  assert.ok(
    boundary.x +
      1.25 * Math.abs(Math.cos(boundary.heading)) +
      2.45 * Math.abs(Math.sin(boundary.heading)) <=
      8.051,
  );
  await page.evaluate(async () => {
    const resource = (name) =>
      performance.getEntriesByType("resource").find((entry) => entry.name.includes(name)).name;
    const { useGame } = await import(resource("/src/store/game.ts"));
    const { vehicle, traffic } = await import(resource("/src/game/simulation.ts"));
    vehicle.speed = 49;
    vehicle.x = 4;
    vehicle.heading = 0;
    vehicle.lateralSpeed = 0;
    traffic[0].s = vehicle.s + 5.6;
    traffic[0].lane = 4;
    traffic[0].speed = 10;
    traffic[0].actualSpeed = 10;
    useGame.setState({ density: 1 });
  });
  await page.keyboard.down("w");
  await page.waitForFunction(async () => {
    const resource = (name) =>
      performance.getEntriesByType("resource").find((entry) => entry.name.includes(name)).name;
    const { traffic } = await import(resource("/src/game/simulation.ts"));
    const { _roots } = await import(resource("/deps/@react-three_fiber.js"));
    const { scene } = _roots.get(document.querySelector("canvas")).store.getState();
    const launched = traffic[0].motion?.flight;
    const renderedCar = scene.getObjectByName("Traffic 0");
    return launched?.height > 2 && renderedCar?.position.y > 2;
  });
  const afterImpact = await state();
  assert.equal(afterImpact.phase, "driving");
  await mkdir("/tmp/afterglow-qa", { recursive: true });
  await page.screenshot({ path: "/tmp/afterglow-qa/traffic-launch.png" });
  await page.waitForTimeout(400);
  await page.keyboard.up("w");
  assert.ok((await state()).distance > afterImpact.distance + 5);
  assert.equal(await page.getByRole("dialog").count(), 0);
  await page.keyboard.press("Escape");
  assert.equal((await state()).phase, "paused");
  await page.getByRole("button", { name: "Back to the road", exact: true }).click();
  await page.keyboard.press("r");
  const reset = await state();
  assert.equal(reset.phase, "driving");
  assert.equal(reset.speed, 0);
  await page.waitForTimeout(800);
  await page.screenshot({ path: "/tmp/afterglow-qa/updated-chase.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "/tmp/afterglow-qa/updated-portrait.png" });
  const viewport = await page.evaluate(() => {
    const speed = document
      .querySelector(".speed strong")
      .getBoundingClientRect();
    const canvas = document.querySelector("canvas").getBoundingClientRect();
    return {
      headers: document.querySelectorAll(".topbar").length,
      speedBottom: speed.bottom,
      canvasHeight: canvas.height,
      height: innerHeight,
    };
  });
  assert.equal(viewport.headers, 1);
  assert.ok(viewport.speedBottom <= viewport.height);
  assert.equal(viewport.canvasHeight, viewport.height);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        passed: [
          "manual 9/0 keys",
          "stationary steering",
          "tire contact while stopped and steering",
          "automatic transmission",
          "roadside bounds",
          "traffic launches after a hard impact",
          "driving continues through the impact",
          "reset",
          "portrait layout",
        ],

        errors,
      },
      null,
      2,
    ),
  );
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
