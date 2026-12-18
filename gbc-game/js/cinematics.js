"use strict";
/* Reproductor de escenas: texto dinamico, una imagen grande y sonido. */

const CINEMATICS = {
  "kathy-01-intro": { pages: [
    { image: "", text: { es: "La ciudad vuelve a llenarse de criaturas.", en: "The city is filling with creatures again." }, sound: "open" },
    { image: "", text: { es: "Kathy tendra que abrirse paso y encontrar la salida.", en: "Kathy must fight her way through and find the exit." }, sound: "hit" },
  ] },
  "kathy-02-intro": { pages: [
    { image: "", text: { es: "Algo se mueve al otro lado de las ruinas.", en: "Something moves beyond the ruins." }, sound: "open" },
  ] },
  "kathy-03-outro": { pages: [
    { image: "", text: { es: "El camino acaba de empezar.", en: "The journey has only just begun." }, sound: "open" },
  ] },
};
const CINEMATIC_IMAGES = {};
const CINEMATIC_IMAGE_HEIGHT = 72;

function registerCinematics(scenes, images = {}) {
  if (scenes && typeof scenes === "object") Object.assign(CINEMATICS, scenes);
  if (images && typeof images === "object") Object.assign(CINEMATIC_IMAGES, images);
}

let cinematic = null;

function startCinematic(id, done = () => {}) {
  const scene = CINEMATICS[id];
  if (!scene || !scene.pages || !scene.pages.length) { done(); return false; }
  cinematic = { id, scene, page: 0, done };
  screen = "cinematic";
  return true;
}

function finishCinematic() {
  if (!cinematic) return;
  const done = cinematic.done;
  cinematic = null;
  screen = "game";
  done();
}

function updateCinematic() {
  if (!cinematic) { screen = "game"; return; }
  const pressed = input.pressed[0] | input.pressed[1];
  if (pressed & BTN.B) { finishCinematic(); return; }
  if (!(pressed & BTN.A)) return;
  const page = cinematic.scene.pages[cinematic.page];
  if (page.sound) sfx(page.sound);
  if (++cinematic.page >= cinematic.scene.pages.length) finishCinematic();
}

function drawCinematic(ctx) {
  ctx.fillStyle = "#0f380f";
  ctx.fillRect(0, 0, GBC_W, GBC_H);
  const page = cinematic.scene.pages[cinematic.page];
  const image = page.image && ((typeof assets !== "undefined" && assets[page.image]) || CINEMATIC_IMAGES[page.image]);
  if (image) {
    ctx.drawImage(image, 0, 0, GBC_W, CINEMATIC_IMAGE_HEIGHT);
  } else {
    ctx.fillStyle = "#2a4e19";
    ctx.fillRect(0, 0, GBC_W, CINEMATIC_IMAGE_HEIGHT);
  }
  const text = typeof page.text === "string" ? page.text : page.text[settings.lang ? "en" : "es"];
  const lines = wrapText(text || "", 136);
  ctx.fillStyle = "#0f380f";
  ctx.fillRect(4, 76, GBC_W - 8, 44);
  lines.slice(0, 4).forEach((line, i) => drawText(ctx, line, 12, 82 + i * 8));
  drawText(ctx, `${cinematic.page + 1}/${cinematic.scene.pages.length}`, 136, GBC_H - 10);
  drawText(ctx, "F CONTINUAR", 8, GBC_H - 10);
}
