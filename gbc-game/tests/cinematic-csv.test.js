"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parseCinematicCsv } = require("../tools/cinematics/csv.js");

test("importa los niveles del CSV de Kathy con sus imagenes y textos", () => {
  const csv = fs.readFileSync(path.join(__dirname, "..", "cinematics", "Cinematicas-Kathy.csv"), "utf8");
  const result = parseCinematicCsv(csv);

  assert.deepEqual(result.levels.map(({ number, id }) => [number, id]), [
    ["1", "kathy-01-intro"],
    ["2", "kathy-02-intro"],
    ["3", "kathy-03-outro"],
    ["4", "kathy-04-intro"],
    ["5", "kathy-05-intro"],
    ["14", "kathy-14-intro"],
  ]);
  assert.equal(result.levels[0].pages.length, 3);
  assert.equal(result.levels[0].pages[0].image, "Kathy_Serious.png");
  assert.equal(result.levels[0].pages[1].image, "Slugs.png");
  assert.match(result.levels[0].pages[0].text.es, /mission\.\.\.\r?\nCreo/);
  assert.equal(result.levels[3].pages[0].text.es, '"Empuja" los COFRES para abrirlos y conseguir más monedas.');
  assert.equal(result.levels[2].pages.length, 2);
  assert.equal(result.levels[4].pages.length, 2);
  assert.equal(result.levels[4].pages[1].image, "");
  assert.equal(result.unsupportedEffects, 0);
  assert.equal(result.levels[0].pages[0].effect, "fade-in");
  assert.equal(result.levels[0].pages[2].effect, "fade-out");
  assert.equal(result.levels[4].pages[1].effect, "fade-out");
  assert.equal(result.levels[5].pages[2].effect, "fade-out");
});

test("admite comas, comillas escapadas y saltos de linea dentro de campos", () => {
  const result = parseCinematicCsv(
    'Nivel,Descripcion fila,Página 1\r\n' +
    '7,Imagen,imagen.png\r\n' +
    ',Texto,"Dice ""hola, Kathy""\r\ny sigue."\r\n'
  );

  assert.equal(result.levels[0].pages[0].text.es, 'Dice "hola, Kathy"\r\ny sigue.');
});

test("rechaza CSV sin las columnas esperadas y comillas sin cerrar", () => {
  assert.throws(() => parseCinematicCsv("Nivel,Texto,Página 1\n"), /columnas/);
  assert.throws(() => parseCinematicCsv('Nivel,Descripcion fila,Página 1\n1,Texto,"abierto'), /comillas/);
});
