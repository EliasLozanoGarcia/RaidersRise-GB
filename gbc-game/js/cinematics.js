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
const CINEMATIC_TEXT_TILES_PER_SECOND = 12;
const CINEMATIC_TEXT_HOLD_MULTIPLIER = 4;
const CINEMATIC_TICKS_PER_SECOND = 59.73;
const CINEMATIC_FADE_TICKS = Math.ceil(CINEMATIC_TICKS_PER_SECOND);
const CINEMATIC_PALETTE = [
  [122, 149, 58],
  [85, 116, 42],
  [42, 78, 25],
  [15, 56, 15],
];
const CINEMATIC_FADE_PALETTES = [
  [3, 3, 3, 3],
  [2, 3, 3, 3],
  [1, 2, 3, 3],
  [0, 1, 2, 3],
];

function registerCinematics(scenes, images = {}) {
  if (scenes && typeof scenes === "object") Object.assign(CINEMATICS, scenes);
  if (images && typeof images === "object") Object.assign(CINEMATIC_IMAGES, images);
}

let cinematic = null;

function startCinematic(id, done = () => {}) {
  const scene = CINEMATICS[id];
  if (!scene || !scene.pages || !scene.pages.length) { done(); return false; }
  cinematic = {
    id, scene, pages: paginateCinematicPages(scene.pages),
    page: 0, done, revealed: 0, revealProgress: 0, fadeTicks: 0, transition: null,
  };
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

function cinematicPageText(page) {
  const text = typeof page.text === "string" ? page.text : page.text && page.text[settings.lang ? "en" : "es"];
  return typeof text === "string" ? text.normalize("NFC") : "";
}

function cinematicWrappedLines(text) {
  const sourceCharacters = Array.from(text);
  let searchFrom = 0;
  return wrapText(text, 136).map((line) => {
    const lineCharacters = Array.from(line);
    let lineStart = searchFrom;
    while (lineStart + lineCharacters.length <= sourceCharacters.length &&
        !lineCharacters.every((character, index) => sourceCharacters[lineStart + index] === character)) {
      lineStart++;
    }
    searchFrom = lineStart + lineCharacters.length;
    return { text: line, start: lineStart, end: searchFrom };
  });
}

function paginateCinematicPages(pages) {
  return pages.flatMap((page) => {
    const text = cinematicPageText(page);
    const lines = cinematicWrappedLines(text);
    if (lines.length <= 4) return [page];

    const characters = Array.from(text);
    const pagesForText = [];
    for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 4) {
      const lineChunk = lines.slice(lineIndex, lineIndex + 4);
      const chunkText = characters.slice(lineChunk[0].start, lineChunk[lineChunk.length - 1].end).join("");
      pagesForText.push({
        ...page,
        text: chunkText,
        sound: lineIndex === 0 ? page.sound : undefined,
        effect: lineIndex === 0 && page.effect === "fade-in" ? "fade-in" :
          lineIndex + 4 >= lines.length && page.effect === "fade-out" ? "fade-out" : undefined,
      });
    }
    return pagesForText;
  });
}

function cinematicVisibleLines(text, revealed) {
  return cinematicWrappedLines(text).map(({ text: line, start }) => {
    const lineCharacters = Array.from(line);
    const visibleCount = Math.max(0, Math.min(lineCharacters.length, revealed - start));
    return lineCharacters.slice(0, visibleCount).join("");
  });
}

function cinematicFadeStage() {
  const page = cinematic.pages[cinematic.page];
  const fadesIn = page.effect === "fade-in" || (!page.effect && cinematic.page === 0);
  if (cinematic.transition !== "fade-out" && !fadesIn) return CINEMATIC_FADE_PALETTES.length - 1;
  const stageDuration = CINEMATIC_FADE_TICKS / (CINEMATIC_FADE_PALETTES.length - 1);
  return Math.min(CINEMATIC_FADE_PALETTES.length - 1, Math.floor(cinematic.fadeTicks / stageDuration));
}

function applyCinematicPaletteFade(imageData, stage) {
  const fadePalette = CINEMATIC_FADE_PALETTES[stage];
  const pixels = imageData.data;
  for (let offset = 0; offset < pixels.length; offset += 4) {
    if (pixels[offset + 3] === 0) continue;

    let nearestIndex = 0;
    let nearestDistance = Infinity;
    for (let paletteIndex = 0; paletteIndex < CINEMATIC_PALETTE.length; paletteIndex++) {
      const color = CINEMATIC_PALETTE[paletteIndex];
      const red = pixels[offset] - color[0];
      const green = pixels[offset + 1] - color[1];
      const blue = pixels[offset + 2] - color[2];
      const distance = red * red + green * green + blue * blue;
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = paletteIndex;
      }
    }

    const color = CINEMATIC_PALETTE[fadePalette[nearestIndex]];
    pixels[offset] = color[0];
    pixels[offset + 1] = color[1];
    pixels[offset + 2] = color[2];
  }
}

function advanceCinematicPage(finishFadeOut = false) {
  const page = cinematic.pages[cinematic.page];
  if (!finishFadeOut && page.effect === "fade-out") {
    if (page.sound) sfx(page.sound);
    cinematic.transition = "fade-out";
    cinematic.fadeTicks = CINEMATIC_FADE_TICKS;
    return;
  }
  if (!finishFadeOut && page.sound) sfx(page.sound);
  if (++cinematic.page >= cinematic.pages.length) { finishCinematic(); return; }
  cinematic.transition = null;
  cinematic.fadeTicks = cinematic.pages[cinematic.page].effect === "fade-in"
    ? 0
    : CINEMATIC_FADE_TICKS;
  cinematic.revealed = 0;
  cinematic.revealProgress = 0;
}

function updateCinematic() {
  if (!cinematic) { screen = "game"; return; }
  const pressed = input.pressed[0] | input.pressed[1];
  if (pressed & BTN.B) { finishCinematic(); return; }
  if (cinematic.transition === "fade-out") {
    cinematic.fadeTicks = Math.max(0, cinematic.fadeTicks - 1);
    if (cinematic.fadeTicks === 0) advanceCinematicPage(true);
    return;
  }
  const page = cinematic.pages[cinematic.page];
  if (page.effect === "fade-in" || (!page.effect && cinematic.page === 0)) {
    cinematic.fadeTicks = Math.min(CINEMATIC_FADE_TICKS, cinematic.fadeTicks + 1);
  }
  const aHeld = !!((input.held[0] | input.held[1]) & BTN.A);
  const characterCount = Array.from(cinematicPageText(cinematic.pages[cinematic.page])).length;
  if (cinematic.revealed >= characterCount) {
    if (pressed & BTN.A) advanceCinematicPage();
    return;
  }

  cinematic.revealProgress += CINEMATIC_TEXT_TILES_PER_SECOND *
    (aHeld ? CINEMATIC_TEXT_HOLD_MULTIPLIER : 1) / CINEMATIC_TICKS_PER_SECOND;
  const revealCount = Math.floor(cinematic.revealProgress);
  if (revealCount) {
    cinematic.revealed = Math.min(characterCount, cinematic.revealed + revealCount);
    cinematic.revealProgress -= revealCount;
    if (cinematic.revealed === characterCount) cinematic.revealProgress = 0;
  }
}

function drawCinematic(ctx) {
  ctx.fillStyle = "#0f380f";
  ctx.fillRect(0, 0, GBC_W, GBC_H);
  const page = cinematic.pages[cinematic.page];
  const image = page.image && ((typeof assets !== "undefined" && assets[page.image]) || CINEMATIC_IMAGES[page.image]);
  if (image) {
    ctx.drawImage(image, 0, 0, GBC_W, CINEMATIC_IMAGE_HEIGHT);
  } else {
    ctx.fillStyle = "#2a4e19";
    ctx.fillRect(0, 0, GBC_W, CINEMATIC_IMAGE_HEIGHT);
  }
  const lines = cinematicVisibleLines(cinematicPageText(page), cinematic.revealed);
  ctx.fillStyle = "#0f380f";
  ctx.fillRect(4, 76, GBC_W - 8, 44);
  lines.slice(0, 4).forEach((line, i) => {
    if (line) drawText(ctx, line, 12, 82 + i * 8);
  });
  drawShopButtonIcon(ctx, "a", 0, GBC_H - 24);
  drawText(ctx, "CONTINUAR", 18, GBC_H - 16);
  drawShopButtonIcon(ctx, "b", 90, GBC_H - 24);
  drawText(ctx, "SALTAR", 108, GBC_H - 16);
  if (cinematic.pages.length > 1) {
    const pageNumber = `${cinematic.page + 1}/${cinematic.pages.length}`;
    drawShopFont8(ctx, pageNumber, GBC_W - 8 - textWidth(pageNumber), GBC_H - 24, "#55742a");
  }
  const frame = ctx.getImageData(0, 0, GBC_W, GBC_H);
  applyCinematicPaletteFade(frame, cinematicFadeStage());
  ctx.putImageData(frame, 0, 0);
}
