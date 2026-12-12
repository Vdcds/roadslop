import { chromium } from "playwright";

// On macOS an installed Chrome can leave its crash reporter holding the
// Playwright pipe after the browser exits. Prefer the isolated test build.
export async function launchGameBrowser() {
  const options = {
    headless: true,
    args: ["--enable-webgl", "--ignore-gpu-blocklist"],
  };
  if (process.platform === "darwin" && !process.env.GAME_BROWSER) {
    try {
      return await chromium.launch({
        ...options,
        args: [...options.args, "--enable-gpu", "--use-angle=metal"],
      });
    } catch (error) {
      if (!String(error).includes("Executable doesn't exist")) throw error;
    }
  }
  return chromium.launch({
    ...options,
    channel: process.env.GAME_BROWSER ?? "chrome",
  });
}
