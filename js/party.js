// GitHub Pages can't send anti-framing headers, so hide the page if another site frames it.
if (window.top !== window.self) document.documentElement.hidden = true;

// Background bubbles, shared by every page that wants them.
export function bubbles(count = 18) {
  const floor = document.getElementById("floor");
  for (let i = 0; i < count; i++) {
    const b = document.createElement("span");
    b.className = "bubble";
    const size = 6 + Math.random() * 20;
    b.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size}px;` +
      `animation-duration:${9 + Math.random() * 14}s;animation-delay:-${Math.random() * 20}s`;
    floor.appendChild(b);
  }
}
export const DRINKS = {
  beer: { name: "Beer", tone: "#ffb627" },
  wine: { name: "Wine", tone: "#ff4d6d" },
  cocktails: { name: "Cocktails", tone: "#ff3d9a" },
  spirits: { name: "Spirits", tone: "#c58bff" },
  soft: { name: "Mocktails and soft", tone: "#c8ff47" },
  mixed: { name: "A bit of everything", tone: "#2ee6ff" }
};
