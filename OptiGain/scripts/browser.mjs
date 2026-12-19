import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { preview } from "./preview.mjs";
export async function run(check) {
  const local =
    process.env.USERPROFILE +
    "/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe";
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH || (existsSync(local) ? local : undefined),
  });
  const server = preview(0);
  await new Promise((r) => server.once("listening", r));
  try {
    await check(browser, "http://127.0.0.1:" + server.address().port);
  } finally {
    await browser.close();
    server.close();
  }
}
