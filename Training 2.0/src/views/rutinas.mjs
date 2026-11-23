export function render(root) {
  const heading = document.createElement("h1");
  heading.textContent = "Rutinas";
  const status = document.createElement("p");
  status.textContent = "Vista pendiente en el prototipo.";
  root.append(heading, status);
}
