import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, "..");
const server = spawn("python", ["-m", "http.server", "5281", "--bind", "127.0.0.1"], { cwd: appRoot, stdio: "ignore" });
const entry = "C:/Users/andyh/Documents/Projects/FreeBody/Old/fitness-ecosystem/node_modules/.pnpm/playwright-core@1.62.1/node_modules/playwright-core/index.mjs";
const browserPath = "C:/Users/andyh/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe";
for (let i = 0; i < 40; i += 1) {
  try { if ((await fetch("http://127.0.0.1:5281/")).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 150));
}
const { chromium } = await import(pathToFileURL(entry).href);
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
for (const width of [390, 320]) {
  const page = await browser.newPage({ viewport: { width, height: 844 } });
  await page.goto("http://127.0.0.1:5281/#inicio", { waitUntil: "networkidle" });
  await page.addStyleTag({ path: path.join(appRoot, "src/views/ajustes.css") });
  const boxes = await page.evaluate(() => {
    const pick = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return { h: Math.round(rect.height), top: Math.round(rect.top) };
    };
    return {
      rail: pick(".rail"),
      screen: pick("#screen"),
      view: pick(".org-view"),
      head: pick(".org-home__head"),
      grid: pick(".org-home__grid"),
      hero: pick(".org-hero"),
      minis: pick(".org-minis"),
      mini1: pick(".org-minis > :nth-child(1)"),
      mini2: pick(".org-minis > :nth-child(2)"),
      mini3: pick(".org-minis > :nth-child(3)"),
      mini4: pick(".org-minis > :nth-child(4)"),
      evo: pick(".org-evo"),
      evoBody: pick('[data-role="evo-body"]'),
      evoNote: pick(".org-evo__note"),
      gearList: pick(".org-gear-list"),
      recordList: pick(".org-record__list"),
      streak: pick(".org-streak"),
      heroList: pick('[data-role="hero-list"]'),
      heroActions: pick(".org-hero__actions"),
      scrollH: document.documentElement.scrollHeight,
    };
  });
  console.log(width, JSON.stringify(boxes, null, 2));
  await page.close();
}
await browser.close();
server.kill("SIGTERM");
