import { icon } from "./art.js";
const html = document.documentElement;
const saved = localStorage.getItem("fb-theme");
html.dataset.theme = saved === "light" ? "light" : "dark";
export function themeButton() {
  const light = html.dataset.theme === "light";
  const label = light ? "Activar modo oscuro" : "Activar modo claro";
  return `<button type="button" title="${label}" aria-label="${label}" data-theme-toggle>${icon(light ? "moon" : "sun")}</button>`;
}
document.addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>(
    "[data-theme-toggle]",
  );
  if (!b) return;
  const t = html.dataset.theme === "light" ? "dark" : "light";
  localStorage.setItem("fb-theme", t);
  html.dataset.theme = t;
  b.outerHTML = themeButton();
  document
    .querySelector<HTMLButtonElement>("[data-theme-toggle]")
    ?.focus({ preventScroll: true });
});
