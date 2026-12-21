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
const RATE_MUL = [256, 205, 171, 146, 128]; // 1 / (1 + 0.25 * nivel) en 8.8
const maxHp = (p) => ((CFG.playerHp * p.ch.hp + 128) >> 8) + upgradeValue("hp", p) * upgradeLevel("hp", p);
const ammoMax = (p) => (((CFG.ammoMax + upgradeValue("mag", p) * upgradeLevel("mag", p)) * p.ch.ammo) + 128) >> 8;
const fireDelay = (p) => {
  const rate = upgradeValue("rate", p) * upgradeLevel("rate", p);
  const multiplier = Math.round((256 * 256) / (256 + Math.round(rate * 256 / 100)));
  return Math.max(1, mulf(p.ch.delay || CFG.fireDelay, multiplier));
};
const playerSpeed = (p) => {
  const multiplier = 256 + Math.round(upgradeValue("speed", p) * 256 / 100) * upgradeLevel("speed", p);
  return mulf(mulf(CFG.playerSpeed, p.ch.speed), multiplier);
};
const specialDamage = (p) => CFG.specialDamage + upgradeValue("spDmg", p) * upgradeLevel("spDmg", p);
const specialSize = (p) => 3 + upgradeValue("spArea", p) * upgradeLevel("spArea", p);
const specialFrames = (p) => CFG.specialFrames +
  Math.round(upgradeValue("spTime", p) * 59.73) * upgradeLevel("spTime", p);
const blastRadius = (p) => CFG.blastRadius + upgradeValue("blast", p) * upgradeLevel("blast", p);
const bulletRange = (p) => CFG.bulletRange + upgradeValue("range", p) * upgradeLevel("range", p);
const reloadFrames = (p) => {
  const multiplier = Math.max(1, 256 - Math.round(upgradeValue("reload", p) * 256 / 100) * upgradeLevel("reload", p));
  return mulf(CFG.reloadFrames, multiplier);
};
const ultimateCooldownFrames = (p) => Math.max(1,
  CFG.ultimateChargeFrames - Math.round(upgradeValue("mana", p) * 59.73) * upgradeLevel("mana", p));
const invulnFrames = (p) => CFG.invuln + upgradeValue("invuln", p) * upgradeLevel("invuln", p);
const moveCooldownFrames = (p) => Math.max(0,
  CFG.teleportCooldown - Math.round(upgradeValue("moveCd", p) * 59.73) * upgradeLevel("moveCd", p));
const teleportDistance = (p) => CFG.teleportDistance + upgradeValue("alcanceMov", p) * upgradeLevel("alcanceMov", p);

// name: texto del tileset (A-Z, �, 0-9); base: coste inicial; step: coste extra por nivel; max: niveles.
const UPGRADE_EFFECT_KEYS = new Set([
  "dmg", "mag", "rate", "speed", "spDmg", "spArea", "spTime", "hp",
  "blast", "range", "reload", "mana", "invuln", "moveCd", "alcanceMov",
]);
const UPGRADE_EFFECT_MAX_LEVELS = { rate: RATE_MUL.length - 1, reload: 6, alcanceMov: 4 };
const UPGRADE_CSV_COLUMNS = [
  "key", "effect", "character", "name", "icon", "description",
  "value", "base", "step", "max", "totalUpgrade", "totalCost",
];
const UPGRADE_CSV_HEADERS = {
  key: "key", effect: "effect", efecto: "effect", character: "character", personaje: "character",
  name: "name", nombre: "name", icon: "icon", icono: "icon",
  description: "description", descripcion: "description",
  value: "value", base: "base", step: "step", max: "max",
  totalupgrade: "totalUpgrade", totalcost: "totalCost",
};
let UPGRADES = [
  { key: "hp", effect: "hp", character: "Kathy", name: "VIDA MAX", icon: "Personaje", description: "Limite de corazones que  puedes tener", value: 1, base: 8, step: 6, max: 4, totalUpgrade: 4, totalCost: 32 },
  { key: "speed", effect: "speed", character: "Kathy", name: "VELOCIDAD PERSONAJE", icon: "Personaje", description: "Velocidad de movimento.", value: 12, base: 6, step: 4, max: 3, totalUpgrade: 36, totalCost: 18 },
  { key: "invuln", effect: "invuln", character: "Kathy", name: "INVULNERAB", icon: "Personaje", description: "Tiempo de invulneravilidad tras recivir daño.", value: 90, base: 12, step: 0, max: 1, totalUpgrade: 90, totalCost: 12 },
  { key: "dmg", effect: "dmg", character: "Kathy", name: "DAÑO BAZOOKA", icon: "Basica", description: "Daño del Misil a cada enemigo entro del area de la explosion.", value: 2, base: 10, step: 10, max: 3, totalUpgrade: 6, totalCost: 40 },
  { key: "mag", effect: "mag", character: "Kathy", name: "CARGADOR BAZOOKA", icon: "Basica", description: "Misiles que puedes disparar antes de tener que recargar.", value: 10, base: 4, step: 2, max: 3, totalUpgrade: 30, totalCost: 10 },
  { key: "rate", effect: "rate", character: "Kathy", name: "CADENCIA BAZOOKA", icon: "Basica", description: "Intervalo de tiempo entre misil y misil.", value: 25, base: 5, step: 3, max: 4, totalUpgrade: 100, totalCost: 17 },
  { key: "reload", effect: "reload", character: "Kathy", name: "RECARGA RAP", icon: "Basica", description: "Velocidad de recarga del bazooka", value: 15, base: 5, step: 3, max: 4, totalUpgrade: 60, totalCost: 17 },
  { key: "spDmg", effect: "spDmg", character: "Kathy", name: "DAÑO AREA", icon: "Abilidad especial", description: "Daño de área de la abilidad especial.", value: 2, base: 12, step: 8, max: 3, totalUpgrade: 6, totalCost: 36 },
  { key: "spArea", effect: "spArea", character: "Kathy", name: "AREA GRANDE", icon: "Abilidad especial", description: "Tamaño del área de la abilidad especial.", value: 2, base: 8, step: 6, max: 2, totalUpgrade: 4, totalCost: 20 },
  { key: "spTime", effect: "spTime", character: "Kathy", name: "TIEMPO AREA", icon: "Abilidad especial", description: "Tiempo del área de la abilidad especial.", value: 2, base: 5, step: 3, max: 4, totalUpgrade: 8, totalCost: 17 },
  { key: "blast", effect: "blast", character: "Kathy", name: "EXPLOSION", icon: "Basica", description: "Aumenta el area de la explosion del bazooka.", value: 4, base: 6, step: 4, max: 3, totalUpgrade: 12, totalCost: 18 },
  { key: "range", effect: "range", character: "Kathy", name: "ALCANCE", icon: "Basica", description: "Distancia a la que pueden llegar los misiles del bazooka.", value: 32, base: 8, step: 6, max: 3, totalUpgrade: 96, totalCost: 26 },
  { key: "mana", effect: "mana", character: "Kathy", name: "ULTIMATE RAPIDA", icon: "Abilidad especial", description: "Velocidad de recarga de la ultimate.", value: 5, base: 5, step: 3, max: 3, totalUpgrade: 15, totalCost: 14 },
  { key: "moveCd", effect: "moveCd", character: "Kathy", name: "MOVE CD", icon: "Abilidad de Movimiento", description: "Reduce el tiempo de cooldown del teleport.", value: 8, base: 12, step: 8, max: 3, totalUpgrade: 24, totalCost: 36 },
  { key: "alcanceMov", effect: "alcanceMov", character: "Kathy", name: "DISTANCIA TELEPORT", icon: "Abilidad de Movimiento", description: "Lo lejos que puedes teletransportarte.", value: 1, base: 6, step: 3, max: 4, totalUpgrade: 4, totalCost: 18 },
];

function parseUpgradeCsv(text) {
  let source = String(text).replace(/^\uFEFF/, "");
  const separatorLine = /^sep=([^\r\n]*)\r?\n/i.exec(source);
  let delimiter = separatorLine && separatorLine[1] ? separatorLine[1][0] : "";
  if (separatorLine) source = source.slice(separatorLine[0].length);
  if (!delimiter) {
    const header = source.split(/\r?\n/, 1)[0] || "";
    delimiter = [",", ";", "\t"].sort((a, b) =>
      header.split(b).length - header.split(a).length)[0];
  }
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

  const normalizeHeader = (header) => header.trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const headers = records.shift().map((header) => UPGRADE_CSV_HEADERS[normalizeHeader(header)]);
  const requiredHeaders = ["key", "effect", "name", "value", "base", "step", "max"];
  if (requiredHeaders.some((column) => !headers.includes(column)))
    throw new Error("Faltan columnas necesarias: key, Efecto, Nombre, value, base, step y max.");
  if (new Set(headers.filter(Boolean)).size !== headers.filter(Boolean).length)
    throw new Error("El CSV contiene columnas duplicadas.");
  const rows = records.map((values, index) => {
    if (values.length !== headers.length)
      throw new Error(`La fila ${index + 2} tiene ${values.length} columnas; se esperaban ${headers.length}.`);
    const row = {};
    headers.forEach((header, i) => { if (header) row[header] = values[i].trim(); });
    const number = (column, minimum) => {
      const raw = row[column] || "0";
      if (!/^\+?\d+$/.test(raw)) throw new Error(`Fila ${index + 2}: "${column}" debe ser un entero no negativo.`);
      const parsed = Number(raw.replace(/^\+/, ""));
      if (!Number.isSafeInteger(parsed) || parsed < minimum)
        throw new Error(`Fila ${index + 2}: "${column}" debe ser ${minimum === 1 ? "al menos 1" : "un entero válido"}.`);
      return parsed;
    };
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(row.key))
      throw new Error(`Fila ${index + 2}: "key" debe empezar por una letra y solo usar letras, números, guion o guion bajo.`);
    if (!UPGRADE_EFFECT_KEYS.has(row.effect))
      throw new Error(`Fila ${index + 2}: el efecto "${row.effect}" no existe en el juego.`);
    if (!row.name) throw new Error(`Fila ${index + 2}: "Nombre" no puede estar vacío.`);
    const upgrade = {
      key: row.key,
      effect: row.effect,
      character: row.character || "",
      name: row.name,
      icon: row.icon || "",
      description: row.description || "",
      value: number("value", 1),
      base: number("base", 0),
      step: number("step", 0),
      max: number("max", 1),
      totalUpgrade: number("totalUpgrade", 0),
      totalCost: number("totalCost", 0),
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
    return /[,"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const headers = ["key", "Efecto", "Personaje", "Nombre", "Icono", "Descripcion",
    "value", "base", "step", "max", "Total Upgrade", "Total cost"];
  return `\uFEFFsep=,\r\n${headers.join(",")}\r\n` +
    upgrades.map((upgrade) => UPGRADE_CSV_COLUMNS.map((column) => quote(upgrade[column] ?? "")).join(",")).join("\r\n") +
    "\r\n";
}

async function loadUpgradeCsv() {
  const response = await fetch("content/upgrades.csv");
  if (!response.ok) throw new Error(`No se pudo cargar upgrades.csv (HTTP ${response.status}).`);
  const upgrades = parseUpgradeCsv(await response.text());
  if (!upgrades.length) throw new Error("content/upgrades.csv no contiene mejoras.");
  UPGRADES = upgrades;
}

const upgradeEffect = (u) => u.effect || u.key;
const upgradeRow = (effect) => UPGRADES.find((row) => upgradeEffect(row) === effect);
const upgradeAppliesTo = (effect, player) => {
  const upgrade = upgradeRow(effect);
  return !!upgrade && (!player || !upgrade.character ||
    upgrade.character.trim().toLowerCase() === player.ch.name.trim().toLowerCase());
};
const upgradeLevel = (effect, player) => upgradeAppliesTo(effect, player) ? lv(effect) : 0;
const upgradeValue = (effect, player) => {
  const upgrade = upgradeRow(effect);
  if (!upgrade || !upgradeAppliesTo(effect, player)) return 0;
  const value = Number(String(upgrade.value).replace(/^\+/, ""));
  return Number.isFinite(value) ? value : 0;
};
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
  const avail = UPGRADES.filter((u) => lv(upgradeEffect(u)) < u.max &&
    (!u.character || players.some((p) => p.active && upgradeAppliesTo(upgradeEffect(u), p))));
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
        for (const p of players) if (upgradeAppliesTo(effect, p))
          p.tpCooldown = Math.max(0, p.tpCooldown - Math.round(upgradeValue(effect, p) * 59.73));
      }
      if (effect === "mana") {
        for (const p of players) if (upgradeAppliesTo(effect, p))
          p.ultCooldown = Math.max(0, p.ultCooldown - Math.round(upgradeValue(effect, p) * 59.73));
      }
      for (const p of players) {
        if (effect === "hp" && upgradeAppliesTo(effect, p))
          p.hp = Math.min(99, p.hp + upgradeValue(effect, p));
        if (effect === "mag" && upgradeAppliesTo(effect, p)) p.ammo = ammoMax(p);
      }
      const offers = rollOffers();
      shop = { sel: shopDefaultSelection(offers), offers };
      if (!shop.offers.length) closeShopAndContinue();
    } else {
      sfx("empty");
    }
  }
}
