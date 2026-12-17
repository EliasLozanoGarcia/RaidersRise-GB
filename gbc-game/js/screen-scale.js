"use strict";

const scaleControl = document.getElementById("screen-scale");
const gameScreen = document.getElementById("screen");

const applyDefaultScale = () => {
  scaleControl.value = "3";
  gameScreen.dataset.scale = "3";
};

applyDefaultScale();
if (typeof window !== "undefined") window.addEventListener("pageshow", applyDefaultScale);
if (typeof requestAnimationFrame === "function") requestAnimationFrame(applyDefaultScale);

scaleControl.addEventListener("change", () => {
  gameScreen.dataset.scale = scaleControl.value;
});

// Las flechas, Enter y R deben seguir funcionando en el selector.
for (const event of ["keydown", "keyup"]) {
  scaleControl.addEventListener(event, (e) => e.stopPropagation());
}
