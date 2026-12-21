"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function setup(pages, assets = {}, initialHeld = [0, 0], initialPressed = [0, 0]) {
  const imageCalls = [], textCalls = [], buttonCalls = [], coloredTextCalls = [], fillCalls = [];
  const ctx = {
    fillStyle: "",
    fillRect(...args) { fillCalls.push({ style: this.fillStyle, args }); },
    drawImage(...args) { imageCalls.push(args); },
    getImageData() { return { data: new Uint8ClampedArray(0) }; },
    putImageData() {},
  };
  const context = vm.createContext({
    GBC_W: 160,
    GBC_H: 144,
    settings: { lang: 0 },
    assets,
    screen: "game",
    input: { pressed: initialPressed, held: initialHeld },
    BTN: { A: 16, B: 32 },
    ctx,
    testPages: pages,
    wrapText: (text, maxWidth) => {
      const lines = [];
      let line = "";
      for (const word of text.split(" ")) {
        const candidate = line ? `${line} ${word}` : word;
        if (line && candidate.length * 8 > maxWidth) {
          lines.push(line);
          line = word;
        } else {
          line = candidate;
        }
      }
      if (line) lines.push(line);
      return lines;
    },
    textWidth: (text) => text.length * 8,
    drawText: (target, text, x, y) => textCalls.push([text, x, y]),
    drawShopButtonIcon: (target, button, x, y) => buttonCalls.push([button, x, y]),
    drawShopFont8: (target, text, x, y, color) => coloredTextCalls.push([text, x, y, color]),
    sfx() {},
  });
  const source = fs.readFileSync(path.join(__dirname, "..", "js", "cinematics.js"), "utf8");
  vm.runInContext(source, context);
  vm.runInContext(`
    registerCinematics({ "test-scene": { pages: testPages } });
    startCinematic("test-scene");
  `, context);
  return {
    run: (code) => vm.runInContext(code, context),
    imageCalls,
    textCalls,
    buttonCalls,
    coloredTextCalls,
    fillCalls,
  };
}

test("las imagenes cinematicas llenan el ancho y empiezan en la esquina superior", () => {
  const image = { width: 160, height: 72 };
  const state = setup([{ image: "frame", text: { es: "Texto" } }], { frame: image });
  state.run("drawCinematic(ctx)");

  assert.equal(state.imageCalls.length, 1);
  assert.equal(state.imageCalls[0][0], image);
  assert.deepEqual(JSON.parse(JSON.stringify(state.imageCalls[0].slice(1))), [0, 0, 160, 72]);
});

test("la guia muestra A/continuar y B/saltar, con el contador solo en escenas de varias paginas", () => {
  const multiPage = setup([{ text: "" }, { text: "" }]);
  multiPage.run("drawCinematic(ctx)");

  assert.deepEqual(JSON.parse(JSON.stringify(multiPage.buttonCalls)), [["a", 0, 120], ["b", 90, 120]]);
  assert.ok(multiPage.textCalls.some(([text, x, y]) => text === "CONTINUAR" && x === 18 && y === 128));
  assert.ok(multiPage.textCalls.some(([text, x, y]) => text === "SALTAR" && x === 108 && y === 128));
  assert.deepEqual(JSON.parse(JSON.stringify(multiPage.coloredTextCalls)), [["1/2", 128, 8, "#55742a"]]);

  const singlePage = setup([{ text: "" }]);
  singlePage.run("drawCinematic(ctx)");
  assert.equal(singlePage.coloredTextCalls.length, 0);
});

test("A acelera mucho el texto y soltarlo no lo completa", () => {
  const state = setup([{ text: "ABCDEFGHIJKL" }, { text: "NEXT" }]);
  for (let i = 0; i < 5; i++) state.run("updateCinematic()");
  state.run("drawCinematic(ctx)");
  assert.ok(state.textCalls.some(([text, , y]) => text === "A" && y === 82));

  state.run("input.held[0] = BTN.A; input.pressed[0] = BTN.A");
  for (let i = 0; i < 4; i++) {
    state.run("updateCinematic()");
    state.run("input.pressed[0] = 0");
  }
  state.textCalls.length = 0;
  state.run("drawCinematic(ctx)");
  assert.ok(state.textCalls.some(([text, , y]) => text === "ABCDEFGH" && y === 82));

  state.run("input.held[0] = 0; updateCinematic()");
  state.textCalls.length = 0;
  state.run("drawCinematic(ctx)");
  assert.ok(state.textCalls.some(([text, , y]) => text === "ABCDEFGHI" && y === 82));
  assert.equal(state.run("cinematic.page"), 0);

  for (let i = 0; i < 28; i++) state.run("updateCinematic()");
  assert.equal(state.run("cinematic.revealed"), 12);
  state.run("input.held[0] = BTN.A; input.pressed[0] = BTN.A; updateCinematic()");
  assert.equal(state.run("cinematic.page"), 1);
});

test("la velocidad normal revela un 20% mas de texto", () => {
  const state = setup([{ text: "ABCDEFGHIJKL" }]);
  for (let i = 0; i < 25; i++) state.run("updateCinematic()");
  assert.equal(state.run("cinematic.revealed"), 6);
});

test("B salta la cinemática aunque el texto siga apareciendo", () => {
  const state = setup([{ text: "ABCDEFGHIJKL" }]);
  state.run("input.pressed[0] = BTN.B; updateCinematic()");
  assert.equal(state.run("cinematic"), null);
  assert.equal(state.run("screen"), "game");
});

test("las palabras aparecen desde el principio en su linea definitiva", () => {
  const state = setup([{ text: "AAA BBBBBBBBBBBBBB" }]);
  for (let i = 0; i < 25; i++) state.run("updateCinematic()");
  state.run("drawCinematic(ctx)");

  assert.ok(state.textCalls.some(([text, , y]) => text === "AAA" && y === 82));
  assert.ok(state.textCalls.some(([text, , y]) => text === "B" && y === 90));
  assert.ok(!state.textCalls.some(([text]) => text === "AAA B"));
});

test("el texto que supera cuatro lineas continua en otra pagina con la misma imagen", () => {
  const image = { width: 160, height: 72 };
  const words = [
    "AAAAAAAAAAAAAAAA", "BBBBBBBBBBBBBBBB", "CCCCCCCCCCCCCCCC",
    "DDDDDDDDDDDDDDDD", "EEEEEEEEEEEEEEEE",
  ];
  const state = setup([{
    image: "scene",
    text: { es: words.join(" "), en: words.join(" ") },
    effect: "fade-in",
  }], { scene: image });

  assert.equal(state.run("cinematic.pages.length"), 2);
  assert.equal(state.run("cinematic.pages[0].effect"), "fade-in");
  assert.equal(state.run("cinematic.pages[1].effect"), undefined);
  assert.equal(state.run("cinematic.pages[1].image"), "scene");
  state.run("cinematic.revealed = 100; drawCinematic(ctx)");
  assert.ok(state.textCalls.some(([text, , y]) => text === words[0] && y === 82));
  assert.ok(state.textCalls.some(([text, , y]) => text === words[3] && y === 106));
  assert.equal(state.imageCalls[0][0], image);

  state.run("input.pressed[0] = BTN.A; updateCinematic()");
  state.textCalls.length = 0;
  state.imageCalls.length = 0;
  state.run("cinematic.revealed = 100; drawCinematic(ctx)");
  assert.equal(state.run("cinematic.page"), 1);
  assert.ok(state.textCalls.some(([text, , y]) => text === words[4] && y === 82));
  assert.equal(state.imageCalls[0][0], image);

  const fadeOut = setup([{
    image: "scene",
    text: { es: words.join(" "), en: words.join(" ") },
    effect: "fade-out",
  }], { scene: image });
  assert.equal(fadeOut.run("cinematic.pages[0].effect"), undefined);
  assert.equal(fadeOut.run("cinematic.pages[1].effect"), "fade-out");
});

test("el fade recorre las paletas de Game Boy durante un maximo de un segundo", () => {
  const state = setup([{ text: "Texto de prueba" }, { text: "Otra pagina" }]);
  const sourcePixels = [
    122, 149, 58, 255,
    85, 116, 42, 255,
    42, 78, 25, 255,
    15, 56, 15, 255,
  ];
  const palettes = [
    [[15, 56, 15], [15, 56, 15], [15, 56, 15], [15, 56, 15]],
    [[42, 78, 25], [15, 56, 15], [15, 56, 15], [15, 56, 15]],
    [[85, 116, 42], [42, 78, 25], [15, 56, 15], [15, 56, 15]],
    [[122, 149, 58], [85, 116, 42], [42, 78, 25], [15, 56, 15]],
  ];

  palettes.forEach((palette, stage) => {
    const mappedPixels = state.run(`(() => {
      const imageData = { data: new Uint8ClampedArray([${sourcePixels.join(",")}]) };
      applyCinematicPaletteFade(imageData, ${stage});
      return Array.from(imageData.data).join(",");
    })()`);
    const expectedPixels = palette.reduce((pixels, color) => pixels.concat(color, 255), []);
    assert.deepEqual(mappedPixels.split(",").map(Number), expectedPixels);
  });

  for (const [tick, stage] of [[0, 0], [19, 0], [20, 1], [39, 1], [40, 2], [59, 2], [60, 3]]) {
    state.run(`cinematic.fadeTicks = ${tick}`);
    assert.equal(state.run("cinematicFadeStage()"), stage);
  }
});

test("fade-in se aplica al entrar en una pagina y fade-out antes de avanzar", () => {
  const fadeIn = setup([{ text: "", effect: "fade-in" }, { text: "" }]);
  assert.equal(fadeIn.run("cinematicFadeStage()"), 0);
  for (let i = 0; i < 60; i++) fadeIn.run("updateCinematic()");
  assert.equal(fadeIn.run("cinematicFadeStage()"), 3);

  const fadeOut = setup([{ text: "", effect: "fade-out" }, { text: "" }]);
  fadeOut.run("input.pressed[0] = BTN.A; updateCinematic()");
  assert.equal(fadeOut.run("cinematic.page"), 0);
  assert.equal(fadeOut.run("cinematic.transition"), "fade-out");
  assert.equal(fadeOut.run("cinematicFadeStage()"), 3);
  for (let i = 0; i < 60; i++) {
    fadeOut.run("input.pressed[0] = 0; updateCinematic()");
  }
  assert.equal(fadeOut.run("cinematic.page"), 1);
  assert.equal(fadeOut.run("cinematic.transition"), null);
  assert.equal(fadeOut.run("cinematicFadeStage()"), 3);
});
