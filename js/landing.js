import { bubbles, DRINKS } from "./party.js";
bubbles(24);

// Each drink has its own glass outline; the same path clips the liquid.
const MUG = "M62 70H170V285Q170 300 155 300H77Q62 300 62 285Z";
const GLASSES = {
  beer: [MUG, MUG + "M170 110H195Q215 110 215 135V205Q215 232 190 232H170", "Cold ones after class."],
  wine: ["M65 50H175Q185 185 120 190Q55 185 65 50Z", "M65 50H175Q185 185 120 190Q55 185 65 50ZM120 190V290M75 295H165", "Slow evenings and long talks."],
  cocktails: ["M35 70H205L120 180Z", "M35 70H205L120 180ZM120 180V290M75 295H165", "Something colourful for a big night."],
  spirits: ["M60 130H180L168 295H72Z", "M60 130H180L168 295H72Z", "Small pours. Pace yourself and drink water."],
  soft: ["M70 55H170L155 300H85Z", "M70 55H170L155 300H85ZM135 55L180 12", "No alcohol, same good company."]
};
const picker = document.getElementById("picker");

function show(key) {
  const [clip, outline, note] = GLASSES[key];
  document.getElementById("bowlShape").setAttribute("d", clip);
  document.getElementById("outline").setAttribute("d", outline);
  document.getElementById("bar").style.setProperty("--liquid", DRINKS[key].tone);
  document.getElementById("drinkNote").textContent = note;
  const pour = document.getElementById("pour");
  pour.classList.remove("pour");
  void pour.getBoundingClientRect(); // restart the pouring animation
  pour.classList.add("pour");
  picker.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.key === key));
}

Object.keys(GLASSES).forEach(key => {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.key = key;
  button.textContent = DRINKS[key].name;
  button.addEventListener("click", () => show(key));
  picker.appendChild(button);
});
show("cocktails");
