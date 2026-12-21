"use strict";
/* Personajes, mejoras y tienda. */

// ------------------------------------------------------------ Mejoras (tienda entre niveles)
let upg = {};
const lv = (k) => upg[k] || 0;
// Personajes: hp/speed son multiplicadores sobre Kathy; ammo multiplica el cargador.
// Personajes. Para anadir uno: nueva entrada aqui + su hoja de sprites en loader_dmg.js + su imagen en HIT_SPRITES (main.js)
// + su retrato y posicion en ROSTER_PORTRAITS (js/menus.js).
// ui = barras 1-5 de los menus; info = textos de la ficha en es/en.
const CHARS = [
  { name: "KATHY", img: "playerImage", hp: 256, speed: 256, ammo: 256, weapon: "rocket", ult: "area",
    ui: { spd: 3, hp: 3, dmg: 3 },
    info: { es: { weapon: "Bazuca con explosion que dana a los enemigos cercanos.", special: "Area 3x3 con dano continuo." },
            en: { weapon: "Bazooka whose blast hurts nearby enemies.", special: "3x3 area with continuous damage." } } },
  { name: "KURT", img: "kurtImage", hp: 384, speed: 205, ammo: 922, delay: 4, dash: true, weapon: "gun", ult: "burst",
    ui: { spd: 2, hp: 5, dmg: 5 },
    info: { es: { weapon: "Ametralladora, 15 balas por segundo con dispersion. Mucha vida, pero lento.", special: "Area 5x2 con dano x3 instantaneo." },
            en: { weapon: "Machine gun, 15 bullets per second with spread. Lots of HP, but slow.", special: "5x2 area with instant x3 damage." } } },
  { name: "SKREEK", img: "skreekImage", hp: 320, speed: 294, ammo: 256, delay: 12, dash: true, weapon: "sword", ult: "beam",
    ui: { spd: 4, hp: 4, dmg: 4 },
    info: { es: { weapon: "Espada, 5 golpes por segundo, alcance de 2 tiles. Rapido y resistente.", special: "Proyectil que atraviesa enemigos y se detiene en obstaculos." },
            en: { weapon: "Sword, 5 hits per second, 2 tile reach. Fast and sturdy.", special: "Projectile pierces enemies and stops at obstacles." } } },
];
const chars = [0, 1];
const maxHp = (p) => ((CFG.playerHp * p.ch.hp + 128) >> 8) + lv("hp");
const ammoMax = (p) => (((CFG.ammoMax + 10 * lv("mag")) * p.ch.ammo) + 128) >> 8;
const RATE_MUL = [256, 205, 171, 146, 128]; // 1 / (1 + 0.25 * nivel) en 8.8
const fireDelay = (p) => Math.max(1, mulf(p.ch.delay || CFG.fireDelay, RATE_MUL[lv("rate")]));
const playerSpeed = (p) => mulf(mulf(CFG.playerSpeed, p.ch.speed), 256 + 26 * lv("speed"));
const specialDamage = () => CFG.specialDamage + lv("spDmg");
const specialSize = () => 3 + 2 * lv("spArea");
const specialFrames = () => CFG.specialFrames + 120 * lv("spTime");
const blastRadius = () => CFG.blastRadius + 4 * lv("blast");
const bulletRange = () => CFG.bulletRange + 24 * lv("range");
const reloadFrames = () => mulf(CFG.reloadFrames, 256 - 38 * lv("reload"));
const ultimateCooldownFrames = () => Math.max(1, CFG.ultimateChargeFrames - Math.round(5 * 59.73) * lv("mana"));
const invulnFrames = () => CFG.invuln + 30 * lv("invuln");
const moveCooldownFrames = () => Math.max(0, CFG.teleportCooldown - Math.round(5 * 59.73) * lv("moveCd"));

// name: texto del tileset (A-Z, �, 0-9); base: coste inicial; step: coste extra por nivel; max: niveles.
const UPGRADE_EFFECT_KEYS = new Set([
  "dmg", "mag", "rate", "speed", "spDmg", "spArea", "spTime", "hp",
  "blast", "range", "reload", "mana", "invuln", "moveCd",
]);
const UPGRADE_EFFECT_MAX_LEVELS = { rate: RATE_MUL.length - 1, reload: 6 };
const UPGRADE_CSV_COLUMNS = ["key", "effect", "name", "value", "base", "step", "max"];
let UPGRADES = [
  { key: "dmg", effect: "dmg", name: "DA\u00d1O BALA", value: "+1", base: 6, step: 4, max: 5 },
  { key: "mag", effect: "mag", name: "CARGADOR", value: "+10", base: 4, step: 2, max: 5 },
  { key: "rate", effect: "rate", name: "CADENCIA", value: "+25", base: 5, step: 3, max: 4 },
  { key: "speed", effect: "speed", name: "VELOCIDAD", value: "+10", base: 4, step: 3, max: 4 },
  { key: "spDmg", effect: "spDmg", name: "DA\u00d1O AREA", value: "+1", base: 6, step: 4, max: 5 },
  { key: "spArea", effect: "spArea", name: "AREA GRANDE", value: "+2", base: 8, step: 6, max: 2 },
  { key: "spTime", effect: "spTime", name: "TIEMPO AREA", value: "+2", base: 5, step: 3, max: 4 },
  { key: "hp", effect: "hp", name: "VIDA MAX", value: "+1", base: 8, step: 6, max: 2 },
  { key: "blast", effect: "blast", name: "EXPLOSION", value: "+4", base: 6, step: 4, max: 3 },
  { key: "range", effect: "range", name: "ALCANCE", value: "+24", base: 3, step: 2, max: 5 },
  { key: "reload", effect: "reload", name: "RECARGA RAP", value: "+15", base: 5, step: 3, max: 4 },
  { key: "mana", effect: "mana", name: "ULTIMATE RAPIDA", value: "+5", base: 5, step: 3, max: 3 },
  { key: "invuln", effect: "invuln", name: "INVULNERAB", value: "+30", base: 4, step: 3, max: 3 },
  { key: "moveCd", effect: "moveCd", name: "MOVE CD", value: "+5", base: 6, step: 4, max: 6 },
];

function parseUpgradeCsv(text) {
  const source = String(text).replace(/^\uFEFF/, "").replace(/^(?:sep=;|sep=,)\r?\n/i, "");
  const firstLine = source.split(/\r?\n/, 1)[0] || "";
  const delimiter = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ";" : ",";
  const records = [];
  let record = [], field = "", quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === "") quoted = true;
    else if (char === delimiter) { record.push(field); field = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i++;
      record.push(field);
      if (record.some((value) => value.trim() !== "")) records.push(record);
      record = []; field = "";
    } else field += char;
  }
  if (quoted) throw new Error("El CSV contiene un campo entre comillas sin cerrar.");
  record.push(field);
  if (record.some((value) => value.trim() !== "")) records.push(record);
  if (!records.length) throw new Error("El CSV está vacío.");

  const headers = records.shift().map((header) => header.trim().toLowerCase());
  if (headers.length !== UPGRADE_CSV_COLUMNS.length ||
      UPGRADE_CSV_COLUMNS.some((column) => !headers.includes(column))) {
    throw new Error(`Las columnas deben ser: ${UPGRADE_CSV_COLUMNS.join(", ")}.`);
  }
  const rows = records.map((values, index) => {
    if (values.length !== headers.length)
      throw new Error(`La fila ${index + 2} tiene ${values.length} columnas; se esperaban ${headers.length}.`);
    const row = Object.fromEntries(headers.map((header, i) => [header, values[i].trim()]));
    const number = (column, minimum) => {
      if (!/^\d+$/.test(row[column])) throw new Error(`Fila ${index + 2}: "${column}" debe ser un entero no negativo.`);
      const parsed = Number(row[column]);
      if (!Number.isSafeInteger(parsed) || parsed < minimum)
        throw new Error(`Fila ${index + 2}: "${column}" debe ser ${minimum === 1 ? "al menos 1" : "un entero válido"}.`);
      return parsed;
    };
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(row.key))
      throw new Error(`Fila ${index + 2}: "key" debe empezar por una letra y solo usar letras, números, guion o guion bajo.`);
    if (!UPGRADE_EFFECT_KEYS.has(row.effect))
      throw new Error(`Fila ${index + 2}: el efecto "${row.effect}" no existe en el juego.`);
    if (!row.name || !row.value) throw new Error(`Fila ${index + 2}: "name" y "value" no pueden estar vacíos.`);
    const upgrade = {
      key: row.key,
      effect: row.effect,
      name: row.name,
      value: row.value,
      base: number("base", 0),
      step: number("step", 0),
      max: number("max", 1),
    };
    const effectMax = UPGRADE_EFFECT_MAX_LEVELS[row.effect];
    if (effectMax !== undefined && upgrade.max > effectMax)
      throw new Error(`Fila ${index + 2}: el máximo de "${row.effect}" no puede superar ${effectMax}.`);
    return upgrade;
  });
  const keys = new Set();
  const maxByEffect = new Map();
  for (const row of rows) {
    if (keys.has(row.key)) throw new Error(`La clave "${row.key}" está repetida.`);
    keys.add(row.key);
    if (maxByEffect.has(row.effect) && maxByEffect.get(row.effect) !== row.max)
      throw new Error(`Las mejoras con efecto "${row.effect}" deben tener el mismo máximo de niveles.`);
    maxByEffect.set(row.effect, row.max);
  }
  return rows;
}

function serializeUpgradeCsv(upgrades = UPGRADES) {
  const quote = (value) => {
    const text = String(value);
    return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return `\uFEFFsep=;\r\n${UPGRADE_CSV_COLUMNS.join(";")}\r\n` +
    upgrades.map((upgrade) => UPGRADE_CSV_COLUMNS.map((column) => quote(upgrade[column])).join(";")).join("\r\n") +
    "\r\n";
}

async function loadUpgradeCsv() {
  const response = await fetch("content/upgrades.csv");
  if (!response.ok) throw new Error(`No se pudo cargar upgrades.csv (HTTP ${response.status}).`);
  UPGRADES = parseUpgradeCsv(await response.text());
}

const upgradeEffect = (u) => u.effect || u.key;
const upgCost = (u) => u.base + u.step * lv(upgradeEffect(u));
let shop = null, level = 1;
let shopSource = "pause"; // "pause" | "death" | "win" | "story-win"
let shopContinuation = null;
let levelStartUpg = {};
let levelStartResources = [];

function captureLevelStartResources() {
  levelStartResources = players.map((p) => ({
    coins: p.coins, crystals: p.crystals, keys: p.keys, grenades: p.grenades,
    tpCharges: p.tpCharges, ultCharges: p.ultCharges, ultCooldown: p.ultCooldown,
  }));
}

function totalCoins() {
  return players.reduce((n, p) => n + (p.active ? p.coins : 0), 0);
}

function spendCoins(n) {
  for (const p of players) {
    if (!p.active) continue;
    const t = Math.min(p.coins, n);
    p.coins -= t;
    n -= t;
  }
}

function rollOffers() {
  const avail = UPGRADES.filter((u) => lv(upgradeEffect(u)) < u.max);
  const coins = totalCoins();
  const cheap = avail.filter((u) => upgCost(u) <= coins);
  if (!cheap.length) return [];
  const pick = cheap[rnd(cheap.length)];
  const rest = shuffle(avail.filter((u) => u !== pick)).slice(0, 2);
  return shuffle([pick, ...rest]);
}

const shopDefaultSelection = (offers) => Math.max(0, Math.floor((offers.length - 1) / 2));

// "story-win" permite continuar a la cinematica sin avanzar el nivel otra vez.
function openShop(source = "death", continuation = null) {
  shopSource = source; // Guardamos si se abrió por morir ("death") o por ganar ("win")
  shopContinuation = continuation;
  const offers = rollOffers();
  shop = { sel: shopDefaultSelection(offers), offers };
  if (!shop.offers.length) closeShopAndContinue();
}

function closeShopAndContinue() {
  shop = null;
  const continuation = shopContinuation;
  shopContinuation = null;

  if (shopSource === "pause") {
    paused = true;
  } else if (shopSource === "story-win") {
    if (continuation) continuation();
  } else if (shopSource === "win") {
    // Si veníamos de ganar el nivel (llegar al END), SÍ avanzamos al siguiente nivel
    nextLevel();
  } else {
    // Si veníamos de morir, nos quedamos en el mismo nivel reviviendo
    continueGame();
  }
}
function nextLevel() {
  shop = null;
  level++;
  const saved = players.map((p) => ({
    coins: p.coins, crystals: p.crystals, keys: p.keys, grenades: p.grenades,
    tpCharges: p.tpCharges, ultCharges: p.ultCharges, ultCooldown: p.ultCooldown, active: p.active
  }));
  resetGame(true);
  players.forEach((p, i) => {
    p.coins = saved[i].coins; p.crystals = saved[i].crystals; p.keys = saved[i].keys;
    p.grenades = saved[i].grenades; p.tpCharges = saved[i].tpCharges;
    p.ultCharges = saved[i].ultCharges; p.ultCooldown = saved[i].ultCooldown;
    p.active = saved[i].active;
  });
}

function updateShop() {
  const pr = input.pressed[0] | input.pressed[1];
  const n = shop.offers.length;
  if (pr & BTN.LEFT) shop.sel = (shop.sel + n - 1) % n;
  if (pr & BTN.RIGHT) shop.sel = (shop.sel + 1) % n;
  if (pr & BTN.B) { closeShopAndContinue(); return; } // Botón B para salir de la tienda y reanudar
  if (pr & (BTN.A | BTN.START)) {
    const u = shop.offers[shop.sel];
    if (upgCost(u) <= totalCoins()) {
      spendCoins(upgCost(u));
      const effect = upgradeEffect(u);
      upg[effect] = lv(effect) + 1;
      sfx("coin");
      if (effect === "moveCd") {
        for (const p of players) p.tpCooldown = Math.max(0, p.tpCooldown - Math.round(5 * 59.73));
      }
      if (effect === "mana") {
        for (const p of players) p.ultCooldown = Math.max(0, p.ultCooldown - Math.round(5 * 59.73));
      }
      for (const p of players) {
        if (effect === "hp") p.hp = Math.min(99, p.hp + 1);
        if (effect === "mag") p.ammo = ammoMax(p);
      }
      const offers = rollOffers();
      shop = { sel: shopDefaultSelection(offers), offers };
      if (!shop.offers.length) closeShopAndContinue();
    } else {
      sfx("empty");
    }
  }
}
