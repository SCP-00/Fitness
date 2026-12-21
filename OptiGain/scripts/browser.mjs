import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { preview } from "./preview.mjs";

// Orden de preferencia: CHROME_PATH, Chromium de Playwright y navegadores del sistema.
function findBrowser() {
  const local =
    process.env.USERPROFILE +
    "/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe";
  const candidates = [
    process.env.CHROME_PATH,
    local,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}

export async function run(check) {
  const executablePath = findBrowser();
  if (!executablePath)
    throw Error(
      "No hay navegador para las pruebas. Instala Chrome o Edge, o define CHROME_PATH.",
    );
  const browser = await chromium.launch({ executablePath });
  const server = preview(0);
  await new Promise((r) => server.once("listening", r));
  try {
    await check(browser, "http://127.0.0.1:" + server.address().port);
  } finally {
    await browser.close();
    server.close();
  }
}
