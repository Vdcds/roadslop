import { launchGameBrowser } from "./game-browser.mjs";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";

const output = "/tmp/afterglow-qa";
await mkdir(output, { recursive: true });
const browser = await launchGameBrowser();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const errors = [];
context.on("page", (page) =>
  page.on("pageerror", (error) => errors.push(error.stack || error.message)),
);
const live = process.env.LIVE_YOUTUBE === "1";
if (!live) {
  // Simulate only the remote service. Real popup, iframe, transport and audio graph.
  await context.route("https://www.youtube.com/**", (route) =>
    route.fulfill({
      contentType: route.request().url().endsWith("iframe_api")
        ? "text/javascript"
        : "text/html",
      body: route.request().url().endsWith("iframe_api")
        ? `
      window.YT={Player:class {
        constructor(frame,{events}){window.testPlayer=this; this.events=events;this.state=-1;this.index=0;setTimeout(()=>events.onReady({target:this}),20)}
        setVolume(v){window.volume=v}
        getPlayerState(){return this.state}
        getVideoData(){return {title:"Track "+this.index}}
        playVideo(){this.state=1;this.events.onStateChange({target:this,data:1})}
        pauseVideo(){this.state=2;this.events.onStateChange({target:this,data:2})}
        nextVideo(){this.index++;this.playVideo()}
        previousVideo(){this.index--;this.playVideo()}
        seekTo(){}
        destroy(){}
      }};
      window.onYouTubeIframeAPIReady();`
        : "",
    }),
  );
}
function tone(name) {
  const bytes = 8000 * 2 * 8;
  const buf = Buffer.alloc(44 + bytes);
  buf.write("RIFF");
  buf.writeUInt32LE(bytes + 36, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(8000, 24);
  buf.writeUInt32LE(16000, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(bytes, 40);
  for (let i = 0; i < bytes / 2; i++)
    buf.writeInt16LE(Math.floor(2000 * Math.sin(i * 0.34558)), 44 + i * 2);
  return { name: name + ".wav", mimeType: "audio/wav", buffer: buf };
}
const page = await context.newPage();
page.setDefaultTimeout(15000);
await page.addInitScript(() => {
  window.Audio = class extends Audio {
    constructor(...args) {
      super(...args);
      window.musicElement = this;
    }
  };
});
// Measure the real stereo bus with a low test tone, independent of speakers.
async function bassLevel() {
  return page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .find((entry) => entry.name.includes("/src/audio/fm.ts"))?.name;
    if (!url) return null; // Production bundles do not expose individual modules.
    const { createFM } = await import(url);
    const ctx = new OfflineAudioContext(1, 44100, 44100);
    const bus = createFM(
      ctx,
      ctx.destination,
      ctx.createBuffer(1, 44100, 44100),
    );
    const tone = ctx.createOscillator(),
      level = ctx.createGain();
    tone.frequency.value = 55;
    level.gain.value = 0.02;
    tone.connect(level).connect(bus.input);
    tone.start();
    const samples = (await ctx.startRendering())
      .getChannelData(0)
      .subarray(22050);
    bus.dispose();
    return Math.sqrt(
      samples.reduce((total, sample) => total + sample ** 2, 0) /
        samples.length,
    );
  });
}
const button = (name) => page.getByRole("button", { name, exact: true });
const shot = (name) => page.screenshot({ path: output + "/" + name + ".png" });
const hud = (title) =>
  page.locator(".music").filter({ hasText: title }).waitFor();
try {
  await page.goto(process.env.GAME_URL ?? "http://localhost:5173/", {
    waitUntil: "networkidle",
  });
  await page.locator(".loading").waitFor({ state: "detached" });
  await button("Start driving").click();
  await button("Soundtrack").click();
  await shot("radio-fm");
  const filtered = await bassLevel();
  await button("FM filter on").click();
  const dry = await bassLevel();
  if (filtered !== null)
    assert.ok(dry > 0.01 && filtered > 0 && filtered < dry / 3);
  await button("FM filter off").click();
  await button("YouTube").click();
  await shot("radio-youtube");
  await page
    .getByLabel("YouTube link")
    .fill(
      live
        ? "https://youtu.be/M7lc1UVf-VE"
        : "https://youtu.be/bM7SZ5SBzyY?list=RDbM7SZ5SBzyY",
    );
  await page.getByLabel("Track name (optional)").fill("Night drive");
  const newWindow = page.waitForEvent("popup");
  await button("Save & play ↗").click();
  const popup = await newWindow;
  await popup.waitForLoadState();
  if (live) {
    await popup.waitForFunction(
      () => document.querySelector("#status").textContent === "On air",
    );
    console.log("YouTube status", await popup.locator("#status").textContent());
    assert.equal(await popup.locator("iframe").count(), 1);
    await page.bringToFront();
    await page.keyboard.press("m");
    await popup.waitForFunction(
      () => document.querySelector("#status").textContent === "Paused",
    );
    await page.keyboard.press("m");
    await popup.waitForFunction(
      () => document.querySelector("#status").textContent === "On air",
    );
  } else {
    await hud("Track 0");
    assert.equal(await popup.locator("iframe").count(), 1);
    await page.bringToFront();
    await page.keyboard.press("n");
    await hud("Track 1");
    await page.keyboard.press("Shift+n");
    await hud("Track 0");
    await page.keyboard.press("m");
    await hud("Music paused");
    await popup.waitForFunction(() => window.testPlayer.state === 2);
    await page.keyboard.press("m");
    await hud("Track 0");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor();
    await popup.waitForFunction(() => window.testPlayer.state === 2);
    await button("Back to the road").click();
    await popup.waitForFunction(() => window.testPlayer.state === 1);
    await button("Soundtrack").click();
    await page.getByLabel("Radio volume").fill("0.31");
    await popup.waitForFunction(() => window.volume === 31);
    await page.getByLabel("YouTube link").fill("https://youtu.be/M7lc1UVf-VE");
    await button("Save & play ↗").click();
    await popup.locator('iframe[src*="M7lc1UVf-VE"]').waitFor();
    assert.equal(context.pages().length, 2);
    await hud("Track 0");
    await page.keyboard.press("n");
    await popup.locator('iframe[src*="RDbM7SZ5SBzyY"]').waitFor();
    await hud("Track 0");
    await popup.evaluate(() => window.testPlayer.events.onAutoplayBlocked());
    await hud("Open player");
    await popup.evaluate(() => window.testPlayer.playVideo());
    await hud("Track 0");
  }
  assert.equal(await page.locator("iframe").count(), 0);
  assert.equal(await page.locator("#soundtrack").count(), 0);
  await shot("radio-hud");
  await popup.close();
  await page.bringToFront();
  await hud("Music paused");
  if (!live) {
    await button("Soundtrack").click();
    await button("My music").click();
    await page
      .getByLabel("Add music files")
      .setInputFiles([tone("Amber"), tone("Midnight")]);
    await hud("Amber");
    await page.waitForFunction(
      () =>
        window.musicElement.currentTime > 0.1 && !window.musicElement.paused,
    );
    await shot("radio-local");
    assert.equal(await page.getByText("Cannot play this file").count(), 0);
    await button("Close soundtrack library").click();
    await page.keyboard.press("n");
    await hud("Midnight");
    await page.keyboard.press("Shift+n");
    await hud("Amber");
    await page.setViewportSize({ width: 390, height: 844 });
    await button("Soundtrack").click();
    await button("YouTube").click();
    await button("Night drive").waitFor();
    await shot("radio-mobile");
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      390,
    );
    await button("FM").click();
    await page.locator(".stations button").first().click();
    await hud("Sunset Run");
    await page.reload({ waitUntil: "networkidle" });
    await button("Soundtrack").click();
    await button("YouTube").click();
    await button("Night drive").waitFor();
  }
  assert.deepEqual(errors, []);
  console.log("Radio checks passed");
} catch (e) {
  console.error(errors);
  await shot("radio-failure").catch(() => {});
  throw e;
} finally {
  await browser.close();
}
