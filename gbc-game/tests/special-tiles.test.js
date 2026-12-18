"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function setup() {
  const context = vm.createContext({ console });
  vm.runInContext(`
    const CFG = { ultimateChargeFrames: 3, specialDamage: 1, specialTickFrames: 30,
      specialExplosionFrameTicks: 12, bulletSpeed: 3 * 256, hurtFlash: 6,
      maxSprites: 40, maxSpritesPerLine: 10 };
    const CAMPAIGN_TIME_LIMIT_FRAMES = Math.round((9 * 60 + 59) * 59.73);
    const CAMPAIGN_TIME_BONUS_FRAMES = Math.floor(30 * 59.73);
    let campaignTimeRemaining = 1000;
    function storyModeActive() { return true; }
    const BTN = { SELECT: 128 };
    const input = { pressed: [0, 0] };
    const GBC_W = 160, GBC_H = 144;
    const ctx = { clearRect() {}, fillRect() {}, save() {}, restore() {}, beginPath() {},
      rect() {}, clip() {}, moveTo() {}, lineTo() {}, closePath() {}, translate() {}, scale() {}, drawImage() {} };
    const gbc = { ctx };
    const window = {};
    const document = { getElementById() { return {}; } };
    const lv = () => 0, specialSize = () => 3;
    let specialFrames = () => 240;
    const specialDamage = () => 1, ultimateCooldownFrames = () => CFG.ultimateChargeFrames;
    const moveCooldownFrames = () => CFG.teleportCooldown;
    const sounds = [], itemHits = [];
    function sfx(name) { sounds.push(name); }
    function checkBulletHitItems(x, y) { itemHits.push([x, y]); }
    function hitBulletBarrier() {}
    function damageEnemy(e, n) { e.hp -= n; }
    let luckyBoxes = [], barrierHit = new Map(), tileOffX = new Map(), tileOffY = new Map();
    let wallShake = 0, screen = "game", shop = null;
  `, context);
  for (const name of ["utils.js", "state.js", "tiles.js", "physics.js", "entities.js", "render.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", name), "utf8"), context);
  }
  vm.runInContext(`
    MAP_W = 20; MAP_H = 15;
    fondoLayer = Array(MAP_W * MAP_H).fill(49);
    itemsLayer = Array(MAP_W * MAP_H).fill(-1);
    fondoAttrs = Array(MAP_W * MAP_H).fill(0);
    itemsAttrs = Array(MAP_W * MAP_H).fill(0);
    assets = { tilesetImage: {}, pickupTileset: {}, playerImage: {} };
    assets.biomeTilesets = [assets.tilesetImage];
    drawHud = () => {};
    const actualDrawMapTile = drawMapTile;
    const draws = [];
    drawMapTile = (ctx, tx, ty, id, attr, hit, dy, dx, hitImage, image) =>
      draws.push({ tx, ty, id, attr, image });
  `, context);
  return (code) => vm.runInContext(code, context);
}

test("los ocho premios usan sus tiles de origen y sprites sin alterar colisiones", () => {
  const run = setup();
  run(`
    const urban = {};
    assets.biomeTilesets = [urban];
    const copied = [], canvases = [];
    document.createElement = () => {
      const canvas = { width: 0, height: 0 };
      const ctx = {
        globalCompositeOperation: "source-over",
        drawImage(...args) { copied.push({ canvas, operation: this.globalCompositeOperation, args }); },
        getImageData(x, y, width, height) {
          const data = new Uint8ClampedArray(width * height * 4);
          for (let i = 0; i < data.length; i += 4) data.set([85, 116, 42, 255], i);
          if (width === 8) data.set([122, 149, 58, 255], 0);
          return { data };
        },
        putImageData(image) { canvas.pixels = new Uint8ClampedArray(image.data); }
      };
      canvas.getContext = () => ctx;
      canvases.push(canvas);
      return canvas;
    };
    initPickupTiles();
    gbc.mapTile = [Array(300).fill(0)]; gbc.mapAttr = [Array(300).fill(0)];
  `);
  assert.equal(run("copied.filter(c => c.args[0] === urban && c.args[3] === 8 && c.args[4] === 8).map(c => (c.args[2] / 8) * 32 + c.args[1] / 8).join(',')"), "152,153,154,155,151,150,151,152");
  assert.equal(run("copied.some(c => c.operation === 'destination-in')"), false);
  for (let i = 0; i < 8; i++) {
    run(`assets.tilesetImage = urban; setItemTile(0, LUCKY_DROPS[${i}])`);
    assert.equal(run("itemsLayer[0]"), [152, 153, 154, 155, 151, 160, 161, 162][i]);
    assert.equal(run(`gbc.mapTile[0][0] === ${i === 1 ? "PICKUP.coin" : "fondoLayer[0]"}`), true);
    assert.equal(run("getCellCollision(0, 0)"), 0);
  }
});

test("los premios de caja mantienen sus efectos y el mana da un uso de ultimate", () => {
  const run = setup();
  run(`
    CFG.shieldFrames = 300;
    const maxHp = () => 10;
    const p = { hp: 1, coins: 0, ultCharges: 0, crystals: 0, shield: 0, keys: 0, grenades: 0, tpCharges: 0 };
    gbc.mapTile = [Array(300).fill(0)]; gbc.mapAttr = [Array(300).fill(0)];
    for (const item of LUCKY_DROPS) { itemsLayer[0] = item; collectPickup(p, 0); }
  `);
  assert.equal(run("[p.hp,p.coins,p.ultCharges,p.crystals,p.shield,p.keys,p.grenades,p.tpCharges].join(',')"), "2,1,1,0,300,1,1,1");
  assert.equal(run("campaignTimeRemaining"), 1000 + Math.floor(30 * 59.73));
  assert.equal(run("itemsLayer[0]"), -1);
});

test("la bonificacion del reloj no supera el limite de campaña", () => {
  const run = setup();
  run(`
    campaignTimeRemaining = CAMPAIGN_TIME_LIMIT_FRAMES - 10;
    gbc.mapTile = [Array(300).fill(0)];
    gbc.mapAttr = [Array(300).fill(0)];
    itemsLayer[0] = PICKUP.clock;
    collectPickup({ hp: 1 }, 0);
  `);
  assert.equal(run("campaignTimeRemaining"), run("CAMPAIGN_TIME_LIMIT_FRAMES"));
});

test("las cargas de teletransporte se acumulan hasta nueve", () => {
  const run = setup();
  run(`
    const p = { tpCharges: 8 };
    itemsLayer[0] = PICKUP.teleport;
    collectPickup(p, 0);
    itemsLayer[0] = PICKUP.teleport;
    collectPickup(p, 0);
  `);
  assert.equal(run("p.tpCharges"), 9);
  assert.equal(run("LUCKY_DROPS.includes(PICKUP.teleport)"), true);
});

test("la ultimate empieza sin cargas, gana una cada 59 segundos y se guarda hasta nueve", () => {
  const run = setup();
  run(`
    CFG.ultimateChargeFrames = Math.round(59 * 59.73);
    const chargeFrames = CFG.ultimateChargeFrames;
    const p = { ch: { ult: "area" }, ultCharges: 0, ultCooldown: chargeFrames };
    for (let i = 0; i < chargeFrames - 1; i++) updateUltimateCharge(p);
    const beforeReady = [p.ultCharges, p.ultCooldown];
    updateUltimateCharge(p);
    const firstCharge = [p.ultCharges, p.ultCooldown];
    p.ultCharges = 8; p.ultCooldown = 1;
    updateUltimateCharge(p);
    for (let i = 0; i < 10; i++) updateSpecial(p, 0);
  `);
  assert.equal(run("beforeReady.join(',')"), "0,1");
  assert.equal(run("firstCharge[0]"), 1);
  assert.equal(run("firstCharge[1]"), run("CFG.ultimateChargeFrames"));
  assert.equal(run("[p.ultCharges,p.ultCooldown].join(',')"), "9,0");

  run(`
    const q = { ch: { ult: "area" }, ultCharges: 9, ultCooldown: 0,
      x: 32 << 8, y: 32 << 8, facing: 5 };
    updateSpecial(q, BTN.SELECT);
    updateSpecial(q, 0);
  `);
  assert.equal(run("q.ultCharges"), 8);
  assert.equal(run("q.ultCooldown"), run("CFG.ultimateChargeFrames"));
});

test("recoger el reloj por colisión añade tiempo en Single Player", () => {
  const run = setup();
  run(`
    const p = { x: 0, y: 0 };
    campaignTimeRemaining = 1000;
    itemsLayer[MAP_W] = PICKUP.clock;
    collectPlayerPickups(p);
  `);
  assert.equal(run("campaignTimeRemaining"), 1000 + Math.floor(30 * 59.73));
  assert.equal(run("itemsLayer[MAP_W]"), -1);
});

test("los corazones acumulan vida hasta 99, aunque supere el máximo inicial", () => {
  const run = setup();
  run(`
    const p = { hp: 4 };
    itemsLayer[0] = PICKUP.heart;
    collectPickup(p, 0);
  `);
  assert.equal(run("p.hp"), 5);
  run("p.hp = 98; itemsLayer[0] = PICKUP.heart; collectPickup(p, 0)");
  assert.equal(run("p.hp"), 99);
  run("itemsLayer[0] = PICKUP.heart; collectPickup(p, 0)");
  assert.equal(run("p.hp"), 99);
});

test("el dash recoge monedas y objetos por el recorrido y respeta las monedas pendientes", () => {
  const run = setup();
  run(`
    BTN.UP = 1; BTN.DOWN = 2; BTN.LEFT = 4; BTN.RIGHT = 8; BTN.A = 16; BTN.B = 32;
    input.held = [0]; input.pressed = [BTN.B];
    CFG.teleportCooldown = 40; CFG.shieldFrames = 300;
    const maxHp = () => 10;
    setItemTile = (idx, tile) => { itemsLayer[idx] = tile; };
    const p = { id: 0, ch: { dash: true }, x: 32 << 8, y: 20 << 8, facing: 5,
      active: true, hp: 5, coins: 0, keys: 0, shield: 0, tpCooldown: 0, inv: 0 };
    itemsLayer[4 * MAP_W + 5] = PICKUP.coin;
    itemsLayer[4 * MAP_W + 6] = PICKUP.key;
    itemsLayer[4 * MAP_W + 7] = PICKUP.coin;
    coinAnim.set(4 * MAP_W + 7, { delay: 10, fall: false });
    updatePlayer(p);
    input.pressed[0] = 0;
    for (let i = 0; i < 10; i++) updatePlayer(p);
  `);
  assert.equal(run("p.coins"), 1);
  assert.equal(run("p.keys"), 1);
  assert.equal(run("itemsLayer[4 * MAP_W + 7]"), run("PICKUP.coin"));
  run("coinAnim.get(4 * MAP_W + 7).fall = true; updatePlayer(p)");
  assert.equal(run("p.coins"), 2);
});

test("las explosiones usan directamente el tileset Urban", () => {
  const run = setup();
  run(`
    const urban = {};
    assets.biomeTilesets = [urban];
    players = [{ id: 0, ch: { ult: "area", img: "playerImage" }, x: 32 << 8, y: 32 << 8,
      facing: 5, row: 0, ultCharges: 1, active: true, hp: 100, shield: 1 }];
    updateSpecial(players[0], BTN.SELECT); updateSpecial(players[0], 0);
  `);
  run("assets.tilesetImage = urban; draws.length = 0; render()");
  assert.equal(run("draws.some(d => d.id === 156 && d.image === urban)"), true);
  run(`
    itemsLayer[0] = PICKUP.key;
    draws.length = 0;
    drawSpecialTile(ctx, { tx: 0, ty: 0, id: 124, attr: 0 }, 156, 0, false, null, urban);
  `);
  assert.equal(run("draws.some(d => d.id === 156 && d.image === urban)"), true);
  assert.equal(run("draws.filter(d => d.id === 156).length"), 1);
});

test("selecciona extremos, bordes y esquinas volteadas para cada forma", () => {
  const run = setup();
  const tile = (x, y, w, h) => JSON.parse(run(`JSON.stringify(specialMarkerTile(${x},${y},${w},${h}))`));
  assert.deepEqual([tile(0, 0, 3, 1), tile(1, 0, 3, 1), tile(2, 0, 3, 1)],
    [{ id: 90, attr: 0 }, { id: 91, attr: 0 }, { id: 90, attr: 32 }]);
  assert.deepEqual([tile(0, 0, 1, 3), tile(0, 1, 1, 3), tile(0, 2, 1, 3)],
    [{ id: 89, attr: 0 }, { id: 121, attr: 0 }, { id: 89, attr: 64 }]);
  assert.deepEqual([tile(0, 0, 3, 3), tile(2, 0, 3, 3), tile(0, 2, 3, 3), tile(2, 2, 3, 3)],
    [{ id: 122, attr: 0 }, { id: 122, attr: 32 }, { id: 122, attr: 64 }, { id: 122, attr: 96 }]);
  assert.deepEqual([tile(0, 1, 3, 3), tile(2, 1, 3, 3), tile(1, 0, 3, 3), tile(1, 2, 3, 3), tile(1, 1, 3, 3)],
    [{ id: 92, attr: 0 }, { id: 92, attr: 32 }, { id: 123, attr: 0 }, { id: 123, attr: 64 }, { id: 124, attr: 0 }]);
});

test("solo marca celdas dentro del mapa sin colision total ni media en ninguna capa", () => {
  const run = setup();
  run("fondoLayer[1] = 0; itemsLayer[1] = 8; itemsLayer[20] = 0; itemsLayer[21] = 8; fondoLayer[2] = 8");
  assert.equal(run("JSON.stringify(specialMarkerCells({tx:-1,ty:-1,w:4,h:3}).map(c => [c.tx,c.ty]))"),
    "[[0,0],[2,1]]");
});

test("Kathy y Kurt marcan hasta soltar Select, explotan y conservan su dano", () => {
  const run = setup();
  run(`
    players = [{ id: 0, ch: { ult: "burst" }, x: 32 << 8, y: 32 << 8,
      facing: 5, ultCharges: 1, active: true, hp: 10, shield: 0 }];
    updateSpecial(players[0], BTN.SELECT);
    const sp = players[0].sp;
    enemies = [{ x: (sp.tx * 8) << 8, y: (sp.ty * 8) << 8, box: {x:0,y:0,w:8,h:8}, hp: 10 }];
  `);
  assert.equal(run("players[0].sp.state"), "aim");
  assert.equal(run("players[0].sp.w"), 2);
  assert.equal(run("players[0].sp.h"), 5);
  assert.equal(run("enemies[0].hp"), 10);
  run("updateSpecial(players[0], 0)");
  assert.equal(run("enemies[0].hp"), 7);
  assert.equal(run("specialExplosions[0].cells.length"), 10);
  assert.equal(run("players[0].ultCharges"), 0);
  run(`
    players[0].ch.ult = "area"; players[0].sp = null; players[0].ultCharges = 1;
    updateSpecial(players[0], BTN.SELECT);
    enemies[0].x = (players[0].sp.tx * 8) << 8;
    enemies[0].y = (players[0].sp.ty * 8) << 8;
    updateSpecial(players[0], 0);
  `);
  assert.equal(run("enemies[0].hp"), 7);
  run("for (let i = 0; i < 30; i++) updateSpecial(players[0], 0)");
  assert.equal(run("enemies[0].hp"), 6);
  assert.equal(run("specialExplosions.length"), 1);
});

test("las cuatro diagonales generan areas inclinadas con los cuatro bordes y dano coherente", () => {
  for (const ult of ["area", "burst"]) for (const facing of [0, 2, 4, 6]) {
    const run = setup();
    run(`
      const p = { id: 0, ch: { ult: "${ult}" }, x: 64 << 8, y: 48 << 8,
        facing: ${facing}, ultCharges: 1, active: true, hp: 100, shield: 1 };
      players = [p];
      updateSpecial(p, BTN.SELECT);
      const a = p.sp.diagonal;
      const cells = diagonalCells(a);
    `);
    assert.equal(run("!!a"), true);
    assert.equal(run("[0,32,64,96].every(attr => cells.some(c => c.id === 88 && c.attr === attr))"), true);
    assert.equal(run("cells.some(c => c.id === 124)"), true);
    run(`
      const inside = cells.find(c => c.id === 124);
      const corner = { x: Math.floor((a.minU + a.minV) / 2) * 8, y: Math.floor((a.minU - a.maxV) / 2) * 8 };
      enemies = [
        { x: (inside.tx * 8 + 3) << 8, y: (inside.ty * 8 + 3) << 8, box: {x:0,y:0,w:2,h:2}, hp: 10 },
        { x: corner.x << 8, y: corner.y << 8, box: {x:0,y:0,w:1,h:1}, hp: 10 }
      ];
      specialHit(p, p.sp, 3, false);
    `);
    assert.equal(run("enemies[0].hp"), 7);
    assert.equal(run("enemies[1].hp"), 10);
    assert.equal(run("new Set(itemHits.map(v => v.join(','))).size"), run("cells.filter(c => c.tx >= 0 && c.ty >= 0 && c.tx < MAP_W && c.ty < MAP_H).length"));
  }
});

test("los triangulos diagonales y el dano coinciden pixel a pixel", () => {
  const run = setup();
  run(`
    const p = { id: 0, ch: { ult: "area" }, x: 64 << 8, y: 48 << 8, facing: 4, ultCharges: 1 };
    updateSpecial(p, BTN.SELECT);
    const cells = diagonalCells(p.sp.diagonal);
  `);
  assert.equal(run(`
    (() => {
      for (const cell of cells) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const flippedX = cell.attr & 32 ? 7 - x : x;
        const flippedY = cell.attr & 64 ? 7 - y : y;
        const visible = cell.id === 124 || flippedX + flippedY >= 7;
        const e = { x: (cell.tx * 8 + x) << 8, y: (cell.ty * 8 + y) << 8,
          box: {x:0,y:0,w:1,h:1}, hp: 10 };
        enemies = [e];
        specialHit(p, p.sp, 1, false);
        if ((e.hp < 10) !== visible) return false;
      }
      return true;
    })()
  `), true);
});

test("la explosion de Kurt y el area activa de Kathy conservan la forma diagonal", () => {
  const run = setup();
  run(`
    players = [{ id: 0, ch: { ult: "burst", img: "playerImage" }, x: 64 << 8, y: 48 << 8,
      facing: 4, row: 0, ultCharges: 1, active: true, hp: 100, shield: 1 }];
    updateSpecial(players[0], BTN.SELECT);
    const expected = specialMarkerCells(players[0].sp).map(c => [c.tx,c.ty].join(',')).sort().join(';');
    updateSpecial(players[0], 0);
  `);
  assert.equal(run("specialExplosions[0].cells.map(c => [c.tx,c.ty].join(',')).sort().join(';')"), run("expected"));
  run(`
    players[0].ch.ult = "area"; players[0].sp = null; players[0].ultCharges = 1;
    updateSpecial(players[0], BTN.SELECT); updateSpecial(players[0], 0);
    draws.length = 0; render();
  `);
  assert.equal(run("specialMarkerCells(players[0].sp).every(c => draws.some(d => d.tx === c.tx && d.ty === c.ty && d.id === 156))"), true);
});

test("Skreek anticipa la trayectoria hasta la pared y dispara al soltar", () => {
  const run = setup();
  run(`
    const p = { id: 0, ch: { ult: "beam" }, x: 16 << 8, y: 32 << 8, facing: 5, ultCharges: 1 };
    itemsLayer[5 * MAP_W + 8] = 0;
    updateSpecial(p, BTN.SELECT);
  `);
  assert.equal(run("bullets.length"), 0);
  assert.equal(run("p.sp.cells.some(c => c.tx >= 8)"), false);
  assert.equal(run("p.sp.cells.at(-1).tx"), 7);
  assert.equal(run("p.sp.cells[0].id"), 90);
  assert.equal(run("p.sp.cells.at(-1).attr"), 32);
  assert.equal(run("p.sp.beam.life"), 480 << 8);
  run("const expected = JSON.stringify(p.sp.beam); updateSpecial(p, 0)");
  assert.equal(run("JSON.stringify(bullets[0]) === expected"), true);
  assert.equal(run("p.sp"), null);
  assert.equal(run("p.ultCharges"), 0);
  assert.equal(run("specialExplosions.length"), 0);
});

test("el marcador invertido y diagonal sigue la trayectoria real del proyectil", () => {
  const run = setup();
  run(`
    MAP_W = 160; MAP_H = 160;
    fondoLayer = Array(MAP_W * MAP_H).fill(49);
    itemsLayer = Array(MAP_W * MAP_H).fill(-1);
    const p = { id: 0, ch: { ult: "beam" }, x: 640 << 8, y: 640 << 8, facing: 1, ultCharges: 1 };
    updateSpecial(p, BTN.SELECT);
  `);
  assert.equal(run("p.sp.cells[0].attr"), 32);
  assert.equal(run("p.sp.cells.at(-1).attr"), 0);
  run("p.facing = 2; updateSpecial(p, BTN.SELECT)");
  assert.equal(run("p.sp.cells.every(c => specialFloor(c.tx, c.ty))"), true);
  for (const facing of [0, 2, 4, 6]) {
    run(`p.facing = ${facing}; updateSpecial(p, BTN.SELECT)`);
    assert.equal(run("p.sp.cells.length > 0"), true);
    assert.equal(run("[0,32,64,96].every(attr => p.sp.cells.some(c => c.id === 88 && c.attr === attr))"), true);
  }
});

test("el marcador del proyectil atraviesa la colision media y se detiene ante la total", () => {
  const run = setup();
  run(`
    const p = { id: 0, ch: { ult: "beam" }, x: 16 << 8, y: 32 << 8, facing: 5, ultCharges: 1 };
    itemsLayer[5 * MAP_W + 5] = 8;
    fondoLayer[5 * MAP_W + 7] = 8;
    itemsLayer[5 * MAP_W + 10] = 0;
    updateSpecial(p, BTN.SELECT);
  `);
  assert.equal(run("p.sp.cells.some(c => c.tx === 5 || c.tx === 7)"), false);
  assert.equal(run("p.sp.cells.at(-1).tx"), 9);
  assert.equal(run("p.sp.cells.some(c => c.tx >= 10)"), false);
});

test("los especiales de suelo atraviesan obstaculos rectos y diagonales", () => {
  for (const ult of ["area", "burst"]) for (const tile of [0, 8]) for (const facing of [5, 6]) {
    const run = setup();
    run(`
      const p = { id: 0, ch: { ult: "${ult}", img: "playerImage" }, x: 16 << 8, y: 32 << 8,
        facing: ${facing}, row: 0, ultCharges: 1, active: true, hp: 100, shield: 1 };
      players = [p];
      for (let y = 0; y < MAP_H; y++) itemsLayer[y * MAP_W + 4] = ${tile};
      updateSpecial(p, BTN.SELECT);
      const target = specialMarkerCells(p.sp).find(c => c.tx > 4 && (!p.sp.diagonal || c.id === 124));
    `);
    assert.equal(run("!!target"), true, `${ult}, tile ${tile}, facing ${facing}`);
    run(`
      enemies = [{ x: (target.tx * 8 + 3) << 8, y: (target.ty * 8 + 3) << 8,
        box: {x:0,y:0,w:2,h:2}, hp: 10 }];
      const q = { id: 1, ch: { img: "playerImage" }, active: true, hp: 10, shield: 0,
        x: (target.tx * 8 - 4) << 8, y: (target.ty * 8 - 10) << 8, facing: 5, row: 0 };
      players.push(q);
      updateSpecial(p, 0);
      if (p.ch.ult === "area") for (let i = 0; i < 30; i++) updateSpecial(p, 0);
      const enemyHp = enemies[0].hp;
      enemies = [];
      draws.length = 0;
      render();
    `);
    assert.equal(run("enemyHp"), ult === "area" ? 9 : 7);
    assert.equal(run("q.hp"), ult === "area" ? 9 : 10);
    assert.equal(run("itemHits.filter(([x, y]) => x === target.tx * 8 + 4 && y === target.ty * 8 + 4).length"), 1);
    assert.equal(run("draws.some(c => c.tx === target.tx && c.ty === target.ty && c.id >= 156 && c.id <= 159)"), true);
  }
});

test("el dash protege del dano de especiales rectos y diagonales", () => {
  for (const facing of [5, 6]) {
    const run = setup();
    run(`
      const p = { ch: { ult: "area" }, x: 16 << 8, y: 32 << 8,
        facing: ${facing}, ultCharges: 1, active: true, hp: 10, shield: 1 };
      players = [p];
      updateSpecial(p, BTN.SELECT);
      const target = specialMarkerCells(p.sp)[0];
      const q = { active: true, hp: 10, shield: 0, dash: {},
        x: (target.tx * 8 - 4) << 8, y: (target.ty * 8 - 10) << 8 };
      players.push(q);
      specialHit(p, p.sp, 1, true);
    `);
    assert.equal(run("q.hp"), 10);
    run("q.dash = null; specialHit(p, p.sp, 1, true)");
    assert.equal(run("q.hp"), 9);
  }
});

test("la explosion de la bazuca no dana ni se dibuja detras de una pared", () => {
  const run = setup();
  run(`
    CFG.bulletGroundOffset = 6; CFG.blastFrames = 10;
    const blastRadius = () => 20;
    for (let y = 0; y < MAP_H; y++) itemsLayer[y * MAP_W + 4] = 0;
    enemies = [
      { x: 26 << 8, y: 34 << 8, box: {x:0,y:0,w:2,h:2}, hp: 10 },
      { x: 42 << 8, y: 34 << 8, box: {x:0,y:0,w:2,h:2}, hp: 10 }
    ];
    explode(27, 35);
  `);
  assert.equal(run("enemies[0].hp"), 9);
  assert.equal(run("enemies[1].hp"), 10);
  assert.equal(run("Array.from(blasts.keys()).some(idx => idx % MAP_W > 4)"), false);
});

test("la explosion de la bazuca alcanza enemigos detras de una colision media", () => {
  const run = setup();
  run(`
    CFG.bulletGroundOffset = 6; CFG.blastFrames = 10;
    const blastRadius = () => 20;
    for (let y = 0; y < MAP_H; y++) itemsLayer[y * MAP_W + 4] = 8;
    enemies = [{ x: 42 << 8, y: 34 << 8, box: {x:0,y:0,w:2,h:2}, hp: 10 }];
    explode(27, 35);
  `);
  assert.equal(run("enemies[0].hp"), 9);
  assert.equal(run("Array.from(blasts.keys()).some(idx => idx % MAP_W > 4)"), true);
});

test("la espada no golpea enemigos ni objetos detras de un muro", () => {
  const run = setup();
  run(`
    BTN.A = 1; input.held = [BTN.A, 0];
    const fireDelay = () => 10;
    for (let y = 0; y < MAP_H; y++) itemsLayer[y * MAP_W + 4] = 0;
    players = [{ id: 0, active: true, hp: 10, x: 20 << 8, y: 32 << 8,
      ch: { weapon: "sword", ult: "area" }, facing: 5, cd: 0, reloadT: 0, ultCharges: 1 }];
    enemies = [{ x: 34 << 8, y: 42 << 8, box: {x:0,y:0,w:4,h:4}, hp: 10 }];
    updatePlayer(players[0]);
  `);
  assert.equal(run("players[0].slash"), 4);
  assert.equal(run("enemies[0].hp"), 10);
  assert.equal(run("itemHits.some(([x]) => x >= 40)"), false);
  run(`
    for (let y = 0; y < MAP_H; y++) itemsLayer[y * MAP_W + 4] = 8;
    players[0].cd = 0;
    updatePlayer(players[0]);
  `);
  assert.equal(run("enemies[0].hp"), 9);
  assert.equal(run("itemHits.some(([x]) => x >= 40)"), true);
});

test("la boca del arma no genera proyectiles al otro lado de un muro cercano", () => {
  const run = setup();
  run(`
    BTN.A = 1; input.held = [BTN.A, 0];
    CFG.bulletGroundOffset = 6; CFG.bulletLinger = 4;
    const fireDelay = () => 10, bulletRange = () => 88;
    for (let y = 0; y < MAP_H; y++) itemsLayer[y * MAP_W + 4] = 0;
    players = [{ id: 0, active: true, hp: 10, x: 20 << 8, y: 32 << 8,
      ch: { weapon: "gun", img: "kurtImage", ult: "area" }, facing: 5,
      cd: 0, reloadT: 0, ultCharges: 1, ammo: 10 }];
    updatePlayer(players[0]);
  `);
  assert.equal(run("bullets.length"), 1);
  assert.equal(run("bullets[0].x >> 8"), 32);
  assert.equal(run("bullets[0].linger"), 5);
  assert.equal(run("itemHits.length"), 1);
  run(`
    for (let y = 0; y < MAP_H; y++) itemsLayer[y * MAP_W + 4] = 8;
    bullets = []; players[0].cd = 0; updatePlayer(players[0]);
  `);
  assert.equal(run("bullets[0].x >> 8"), 35);
  assert.equal(run("bullets[0].linger"), undefined);
});

test("el marcador diagonal del proyectil no se prolonga detras de un muro", () => {
  const run = setup();
  run(`
    MAP_W = 40; MAP_H = 40;
    fondoLayer = Array(MAP_W * MAP_H).fill(49);
    itemsLayer = Array(MAP_W * MAP_H).fill(-1);
    for (let y = 0; y < MAP_H; y++) itemsLayer[y * MAP_W + 20] = 0;
    const p = { id: 0, ch: { ult: "beam" }, x: 120 << 8, y: 120 << 8, facing: 6, ultCharges: 1 };
    updateSpecial(p, BTN.SELECT);
  `);
  assert.equal(run("p.sp.cells.length > 0"), true);
  assert.equal(run("p.sp.cells.some(c => c.tx > 20)"), false);
});

test("el marcador diagonal del rayo pasa la colision media y se detiene ante la total", () => {
  const run = setup();
  run(`
    MAP_W = 40; MAP_H = 40;
    fondoLayer = Array(MAP_W * MAP_H).fill(49);
    itemsLayer = Array(MAP_W * MAP_H).fill(-1);
    for (let y = 0; y < MAP_H; y++) {
      itemsLayer[y * MAP_W + 20] = 8;
      itemsLayer[y * MAP_W + 24] = 0;
    }
    const p = { id: 0, ch: { ult: "beam" }, x: 120 << 8, y: 120 << 8, facing: 6, ultCharges: 1 };
    updateSpecial(p, BTN.SELECT);
  `);
  assert.equal(run("p.sp.cells.some(c => c.tx > 20)"), true);
  assert.equal(run("p.sp.cells.some(c => c.tx >= 24)"), false);
});

test("el rayo respeta su alcance de 480 pixeles incluso en un mapa abierto", () => {
  const run = setup();
  run(`
    MAP_W = 100; MAP_H = 15;
    fondoLayer = Array(MAP_W * MAP_H).fill(49);
    itemsLayer = Array(MAP_W * MAP_H).fill(-1);
    const p = { id: 0, ch: { ult: "beam" }, x: 16 << 8, y: 32 << 8, facing: 5, ultCharges: 1 };
    updateSpecial(p, BTN.SELECT);
  `);
  // El proyectil avanza 3 px y desaparece al agotar el alcance, antes de procesar el ultimo paso.
  assert.equal(run("p.sp.cells.at(-1).tx"), 62);
  assert.equal(run("p.sp.cells.some(c => c.tx >= 63)"), false);
});

test("no se inicia un especial sin carga y los proyectiles no crean explosiones", () => {
  const run = setup();
  run(`
    const p = { id: 0, ch: { ult: "beam" }, x: 16 << 8, y: 32 << 8, facing: 5, ultCharges: 0, ultCooldown: 2 };
    updateSpecial(p, BTN.SELECT);
  `);
  assert.equal(run("p.sp"), undefined);
  assert.equal(run("p.ultCharges"), 0);
  run(`
    const q = { id: 1, ch: { ult: "beam" }, x: 32 << 8, y: 48 << 8, facing: 3, ultCharges: 1 };
    p.ultCharges = 1;
    updateSpecial(p, BTN.SELECT); updateSpecial(q, BTN.SELECT);
    updateSpecial(p, 0); updateSpecialExplosions(); updateSpecial(q, 0);
  `);
  assert.equal(run("bullets.length"), 2);
  assert.equal(run("specialExplosions.length"), 0);
});

test("Kathy reproduce la explosion en bucle mientras el area esta activa y respeta mejoras de duracion", () => {
  const run = setup();
  run(`
    specialFrames = () => 270;
    players = [{ id: 0, ch: { ult: "area", img: "playerImage" }, x: 32 << 8, y: 32 << 8,
      facing: 5, row: 0, ultCharges: 1, active: true, hp: 100, shield: 1 }];
    updateSpecial(players[0], BTN.SELECT);
    updateSpecial(players[0], 0);
    const cell = specialMarkerCells(players[0].sp)[0];
  `);
  for (let tick = 0; tick < 270; tick++) {
    run("draws.length = 0; render()");
    assert.equal(run("draws.filter(c => c.tx === cell.tx && c.ty === cell.ty).at(-1).id"),
      156 + Math.floor(tick / 12) % 4);
    run("updateSpecial(players[0], 0)");
  }
  assert.equal(run("players[0].sp"), null);
  run("draws.length = 0; render()");
  assert.equal(run("draws.filter(c => c.tx === cell.tx && c.ty === cell.ty).at(-1).id"), 49);
});

test("renderiza cada fotograma de explosion durante 12 ticks y lo elimina tras 48", () => {
  const run = setup();
  run("specialExplosions.push({cells:[{tx:2,ty:2}], age:0})");
  for (let tick = 0; tick < 48; tick++) {
    run("draws.length = 0; render()");
    assert.equal(run("draws.at(-1).id"), 156 + Math.floor(tick / 12));
    run("updateSpecialExplosions()");
  }
  assert.equal(run("specialExplosions.length"), 0);
});

test("la explosion no se dibuja si aparece colision media o total durante el efecto", () => {
  const run = setup();
  run(`
    specialExplosions.push({cells:[{tx:2,ty:2},{tx:3,ty:2},{tx:4,ty:2}], age:0});
    fondoLayer[2 * MAP_W + 2] = 8;
    itemsLayer[2 * MAP_W + 3] = 0;
    render();
  `);
  assert.equal(run("draws.filter(c => c.id === 156).map(c => c.tx).join(',')"), "4");
});

test("las cuatro partes de una lucky block herida usan el tileset aclarado y luego recuperan el original", () => {
  const run = setup();
  run(`
    const pixels = new Uint8ClampedArray(256 * 16 * 4);
    const offset = (y, x) => (y * 256 + x) * 4;
    pixels.set([75,110,26,255, 36,77,29,255, 9,39,15,255, 122,149,58,255, 9,39,15,0], offset(0, 216));
    pixels.set([200,0,0,255], offset(0, 0));
    assets.tilesetImage = { width: 256, height: 16, pixels };
    document.createElement = () => {
      const canvas = {};
      canvas.getContext = () => ({
        drawImage(image) { canvas.data = new Uint8ClampedArray(image.pixels); },
        getImageData() { return { data: canvas.data }; },
        putImageData(image) { canvas.pixels = image.data; }
      });
      return canvas;
    };
    hitImages.luckyTileset = makeLuckyHitImage(assets.tilesetImage);
    hitImages.tileset = { name: "normal-hit" };
    luckyBoxes = [{ tx: 2, ty: 2, alive: true, hit: 6 }];
    itemsLayer[2 * MAP_W + 2] = 27; itemsLayer[2 * MAP_W + 3] = 28;
    itemsLayer[3 * MAP_W + 2] = 59; itemsLayer[3 * MAP_W + 3] = 60;
    itemsLayer[2 * MAP_W + 6] = 19; barrierHit.set(2 * MAP_W + 6, 6);
    const images = [];
    ctx.drawImage = (image) => images.push(image);
    drawMapTile = actualDrawMapTile;
    render();
  `);
  assert.deepEqual(Array.from(run("hitImages.luckyTileset.pixels.slice(offset(0, 216), offset(0, 216) + 20)")),
    [122, 149, 58, 255, 75, 110, 26, 255, 36, 77, 29, 255, 122, 149, 58, 255, 9, 39, 15, 0]);
  assert.deepEqual(Array.from(run("hitImages.luckyTileset.pixels.slice(0, 4)")), [200, 0, 0, 255]);
  assert.equal(run("images.filter(image => image === hitImages.luckyTileset).length"), 4);
  assert.equal(run("images.filter(image => image === hitImages.tileset).length"), 1);
  run("images.length = 0; luckyBoxes[0].hit = 0; render()");
  assert.equal(run("images.includes(hitImages.luckyTileset)"), false);
});

test("los avisos de cristales dibujan sus tiles Urban directamente", () => {
  const run = setup();
  run("assets.biomeTilesets = [{}]; assets.tilesetImage = {}");
  for (const tile of [126, 127]) {
    run(`draws.length = 0; itemsLayer[2 * MAP_W + 2] = ${tile}; render()`);
    assert.equal(run("draws.some(d => d.tx === 2 && d.ty === 2 && d.id === itemsLayer[2 * MAP_W + 2] && d.image === assets.biomeTilesets[0])"), true);
    assert.equal(run("draws.some(d => d.tx === 2 && d.ty === 2 && [30, 31].includes(d.id))"), false);
  }
});

test("dibuja el marcador sobre items sin modificar las capas y lo sustituye por la explosion", () => {
  const run = setup();
  run(`
    itemsLayer[2 * MAP_W + 2] = PICKUP.coin;
    players = [{ active: true, hp: 10, x: 0, y: 0, ch: { img: "playerImage" },
      facing: 0, row: 0, sp: { state: "aim", tx: 2, ty: 2, w: 1, h: 1 } }];
    render();
  `);
  assert.equal(run("draws.filter(c => c.tx === 2 && c.ty === 2).map(c => c.id).join(',')"), "49,153,90");
  run("draws.length = 0; specialExplosions.push({cells:specialMarkerCells(players[0].sp),age:0}); players[0].sp.state = 'active'; players[0].sp.instant = true; render()");
  assert.equal(run("draws.filter(c => c.tx === 2 && c.ty === 2).map(c => c.id).join(',')"), "49,153,156");
  assert.equal(run("itemsLayer[2 * MAP_W + 2]"), 153);
});
