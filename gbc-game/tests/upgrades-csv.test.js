"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({ fetch: async () => ({ ok: true, text: async () => "" }) });
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "upgrades.js"), "utf8"), context);
const run = (code) => vm.runInContext(code, context);

test("el CSV se exporta y reimporta con las quince mejoras y todos sus metadatos", () => {
  const upgrades = JSON.parse(run("JSON.stringify(parseUpgradeCsv(serializeUpgradeCsv()))"));
  assert.equal(upgrades.length, 15);
  assert.equal(upgrades[0].name, "VIDA MAX");
  assert.deepEqual(upgrades.map((upgrade) => upgrade.key), [
    "KaHp", "KaSpeed", "KaInvuln", "KaDmg", "KaMag", "KaRate", "KaReload",
    "KaSpDmg", "KaSpArea", "KaSpTime", "KaBlast", "KaRange", "KaMana",
    "KaMoveCd", "KaAlcanceMov",
  ]);
  assert.equal(upgrades[0].effect, "hp");
  assert.equal(upgrades[14].effect, "alcanceMov");
  assert.equal(upgrades[0].character, "Ka");
  assert.equal(upgrades[0].totalCost, 32);
});

test("el CSV permite filas nuevas con ids propios y un efecto existente", () => {
  const rows = run(`parseUpgradeCsv([
    "sep=;",
    "key;effect;name;value;base;step;max",
    "dmg;dmg;DAÑO BALA;+1;6;4;5",
    "dmgPremium;dmg;DAÑO POTENTE;+2;10;5;5"
  ].join("\\r\\n"))`);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].key, "dmgPremium");
});

test("personajes con el mismo efecto mantienen nivel y coste independientes por key", () => {
  const rows = run(`parseUpgradeCsv([
    "key;effect;character;name;value;base;step;max",
    "KaHp;Hp;Ka;VIDA KATHY;1;8;6;4",
    "KuHp;Hp;Ku;VIDA KURT;3;10;7;2"
  ].join("\\r\\n"))`);
  run(`UPGRADES = ${JSON.stringify(rows)}; upg.KaHp = 1; upg.KuHp = 2`);
  assert.equal(run('upgradeAmount("hp", { ch: { name: "KATHY" } })'), 1);
  assert.equal(run('upgradeAmount("hp", { ch: { name: "KURT" } })'), 6);
  assert.equal(run("upgCost(UPGRADES[0])"), 14);
  assert.equal(run("upgCost(UPGRADES[1])"), 24);
});

test("el CSV actual conserva campos auxiliares y valores numéricos de la hoja de cálculo", () => {
  const csv = fs.readFileSync(path.join(__dirname, "..", "content", "upgrades.csv"), "utf8");
  const upgrades = JSON.parse(run(`JSON.stringify(parseUpgradeCsv(${JSON.stringify(csv)}))`));
  assert.equal(upgrades.length, 15);
  assert.deepEqual(upgrades[0], {
    key: "KaHp", effect: "Hp", character: "Ka", name: "VIDA MAX",
    icon: "Personaje", description: "Limite de corazones que  puedes tener",
    value: 1, base: 8, step: 6, max: 4, totalUpgrade: 4, totalCost: 32,
  });
  assert.equal(upgrades[14].effect, "AlcanceMov");
  assert.equal(upgrades[14].value, 1);
  const roundTrip = JSON.parse(run(`JSON.stringify(parseUpgradeCsv(serializeUpgradeCsv(${JSON.stringify(upgrades)})))`));
  assert.equal(roundTrip[0].key, "KaHp");
  assert.equal(roundTrip[0].effect, "Hp");
  assert.equal(roundTrip[0].character, "Ka");
  run(`UPGRADES = parseUpgradeCsv(${JSON.stringify(csv)})`);
  assert.equal(run('upgradeAmount("dmg", { ch: { name: "KATHY" } })'), 0);
  run("upg.KaDmg = 1;");
  assert.equal(run('upgradeAmount("Dmg", { ch: { name: "KATHY" } })'), 2);
  assert.equal(run('upgradeAmount("Dmg", { ch: { name: "KURT" } })'), 0);
  run("globalThis.CFG = { teleportDistance: 2 }; upg.KaAlcanceMov = 1;");
  assert.equal(run('teleportDistance({ ch: { name: "KATHY" } })'), 3);
  assert.equal(run('teleportDistance({ ch: { name: "KURT" } })'), 2);
});

test("el import rechaza ids duplicados, efectos desconocidos y valores inválidos", () => {
  const header = "key;effect;name;value;base;step;max";
  const parse = (row) => run(`parseUpgradeCsv(${JSON.stringify(`${header}\n${row}`)})`);
  assert.throws(() => parse("dmg;dmg;A;+1;6;4;5\ndmg;dmg;B;+1;6;4;5"), /repetida/);
  assert.throws(() => parse("newUpgrade;unknown;A;+1;6;4;5"), /no existe/);
  assert.throws(() => parse("newUpgrade;dmg;A;+1;-1;4;5"), /entero no negativo/);
  assert.throws(() => parse("newUpgrade;dmg;A;+1;6;4;0"), /al menos 1/);
  assert.throws(() => parse("newUpgrade;rate;A;+1;6;4;5"), /no puede superar 4/);
  assert.throws(() => parse("newUpgrade;reload;A;+1;6;4;7"), /no puede superar 6/);
});

test("el CSV escapa delimitadores, comillas y saltos de línea en textos", () => {
  const rows = [{ key: "custom", effect: "dmg", name: 'DAÑO, "PRO"', value: "+1",
    base: 2, step: 1, max: 5 }];
  const parsed = JSON.parse(run(`JSON.stringify(parseUpgradeCsv(serializeUpgradeCsv(${JSON.stringify(rows)})))`));
  assert.equal(parsed[0].name, rows[0].name);
});
