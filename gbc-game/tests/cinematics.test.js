"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("las imagenes cinematicas llenan el ancho y empiezan en la esquina superior", () => {
  const image = { width: 160, height: 72 };
  const imageCalls = [];
  const ctx = {
    fillRect() {},
    drawImage(...args) { imageCalls.push(args); },
  };
  const context = vm.createContext({
    GBC_W: 160,
    GBC_H: 144,
    settings: { lang: 0 },
    assets: { frame: image },
    screen: "game",
    ctx,
    wrapText: () => [],
    drawText() {},
  });
  const source = fs.readFileSync(path.join(__dirname, "..", "js", "cinematics.js"), "utf8");
  vm.runInContext(source, context);
  vm.runInContext(`
    registerCinematics({
      "test-scene": { pages: [{ image: "frame", text: { es: "Texto" } }] }
    });
    startCinematic("test-scene");
    drawCinematic(ctx);
  `, context);

  assert.equal(imageCalls.length, 1);
  assert.equal(imageCalls[0][0], image);
  assert.deepEqual(JSON.parse(JSON.stringify(imageCalls[0].slice(1))), [0, 0, 160, 72]);
});
