"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function setup() {
  const context = vm.createContext({ console });
  vm.runInContext(`
    const PICKUP = { heart: 152, coin: 153, mana: 154, clock: 155, teleport: 151, shield: 160, key: 161, grenade: 162 };
    const LUCKY_DROPS = Object.values(PICKUP);
    const VIEW_H = 120, HUD_H = 24, GBC_W = 160;
    const CFG = { ultimateChargeFrames: 1200 };
    const CAMPAIGN_TIME_LIMIT_FRAMES = Math.round((9 * 60 + 59) * 59.73);
    const CAMPAIGN_TIME_BONUS_FRAMES = Math.floor(30 * 59.73);
    let campaignTimeRemaining = CAMPAIGN_TIME_LIMIT_FRAMES;
    function maxHp(player) { return player.maxHp; }
    let frame = 0, level = 16, screen = "game";
    let storyActive = true;
    const storyModeActive = () => storyActive;
    const currentCampaign = () => ({ levels: Array(16) });
    let players = [{
      id: 0, active: true, hp: 9, maxHp: 5, ultCharges: 0, ultCooldown: 1200, coins: 99, crystals: 99,
      tpCooldown: Math.round(30 * 59.73), tpCharges: 0
    }];
    const palette = [0x7a953a, 0x4b6e1a, 0x0f380f, 0x002204];
    const atlasPixels = new Uint8ClampedArray(256 * 64 * 4);
    for (let i = 0; i < 256 * 64; i++) {
      const color = palette[i % 4], p = i * 4;
      atlasPixels[p] = color >> 16; atlasPixels[p + 1] = (color >> 8) & 255;
      atlasPixels[p + 2] = color & 255; atlasPixels[p + 3] = 255;
    }
    const atlas = { width: 256, height: 64, pixels: atlasPixels };
    const font6Image = { width: 64, height: 96, pixels: new Uint8ClampedArray(64 * 96 * 4) };
    const hudPixels = new Uint8ClampedArray(96 * 48 * 4);
    const hudColors = [[15,56,15], [36,77,29], [85,116,42], [122,149,58]];
    for (let y = 0; y < 48; y++) for (let x = 0; x < 96; x++) {
      const color = hudColors[(x + y) % 4], i = (y * 96 + x) * 4;
      hudPixels.set([...color, 255], i);
    }
    const hudTilesImage = { width: 96, height: 48, pixels: hudPixels };
    const assets = { biomeTilesets: [atlas], tilesetImage: {}, pickupTileset: {}, font6Image, hudTilesImage };
    const document = { createElement() {
      const canvas = { width: 0, height: 0 };
      const ctx = {
        createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
        drawImage(image) { if (image && image.pixels) canvas.pixels = new Uint8ClampedArray(image.pixels); },
        getImageData() { return { data: new Uint8ClampedArray(canvas.pixels || []) }; },
        putImageData(data) { canvas.pixels = data.data; },
        clearRect() {}
      };
      canvas.getContext = () => ctx;
      return canvas;
    } };
  `, context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "render.js"), "utf8"), context);
  vm.runInContext(`
    initHud();
    const calls = [];
    drawHudTile = (ctx, id, x, y, attr = 0) => calls.push({ kind: "tile", id, x, y, attr });
    drawHudImage = (ctx, image, sx, sy, x, y, attr = 0) =>
      calls.push({ kind: "image", tile: HUD_IMAGE_TILES.get(image), x, y, attr });
    drawHudFontGlyph = (ctx, glyph, x, y) => calls.push({ kind: "glyph", glyph, x, y });
    drawHudFontText = (ctx, text, x, y, colorMode) => calls.push({ kind: "text", text, x, y, colorMode });
    drawHudFontTokens = (ctx, tokens, x, y, colorMode) =>
      calls.push({ kind: "text", text: tokens.join(""), x, y, colorMode });
    drawHudDarkTile = (ctx, x, y) => calls.push({ kind: "dark", x, y });
    drawHudAbilityIcon = (ctx, ability, ready, x, y) =>
      calls.push({ kind: "ability", ability, ready, x, y });
    drawText = (ctx, text, x, y) => calls.push({ kind: "legacyText", text, x, y });
    const ctx = { fillRect() {} };
  `, context);
  return (code) => vm.runInContext(code, context);
}

test("el HUD muestra vida, monedas, nivel, cuenta atrás y los valores iniciales de habilidades", () => {
  const run = setup();
  run("drawHud(ctx)");
  assert.equal(run("calls.filter(c => c.kind === 'image' && c.tile === HUD_IMAGE_TILES.get(hudTop)).length"), 18);
  assert.equal(run("calls.filter(c => c.kind === 'image' && (HUD_DECOR_VRAM_IDS.includes(c.tile) || HUD_EXTRA_DECOR_VRAM_IDS.includes(c.tile))).length"), 32);
  assert.equal(run("calls.some(c => c.kind === 'image' && HUD_DECOR_VRAM_IDS.includes(c.tile) && c.x === 120 && c.y === 120)"), true);
  assert.equal(run("[32,40].every(x => calls.some(c => c.kind === 'image' && HUD_EXTRA_DECOR_VRAM_IDS.includes(c.tile) && c.x === x && c.y === 120))"), true);
  assert.equal(run("[[48, HUD_DECOR_VRAM_IDS[10]], [96, HUD_DECOR_VRAM_IDS[16]], [104, HUD_DECOR_VRAM_IDS[17]]].every(([x, tile]) => calls.some(c => c.kind === 'image' && c.tile === tile && c.x === x && c.y === 128))"), true);
  assert.equal(run("HUD_IMAGE_BY_TILE.get(HUD_DECOR_VRAM_IDS[0]).pixels[0] === assets.hudTilesImage.pixels[(24 * 96 + 16) * 4]"), true);
  assert.equal(run("HUD_IMAGE_BY_TILE.get(HUD_EXTRA_DECOR_VRAM_IDS[0]).pixels[0] === assets.hudTilesImage.pixels[(24 * 96) * 4]"), true);
  assert.equal(run("calls.filter(c => c.kind === 'text').map(c => c.text).join(',')"), "heart9/5,coin99,LV16/16,9:59,21,30");
  assert.equal(run("calls.find(c => c.kind === 'text' && c.text === 'heart9/5').x"), 4);
  assert.equal(run("calls.find(c => c.kind === 'text' && c.text === 'coin99').x"), 4);
  assert.equal(run("calls.find(c => c.kind === 'text' && c.text === '9:59').x"), 73);
  assert.equal(run("calls.find(c => c.kind === 'text' && c.text === 'LV16/16').x"), 4);
  assert.equal(run("calls.find(c => c.kind === 'text' && c.text === 'LV16/16').colorMode"), "textSecondary");
  assert.equal(run("calls.filter(c => c.kind === 'ability').map(c => `${c.ability}:${c.ready}`).join(',')"), "power:false,move:false");
  assert.equal(run("calls.some(c => c.kind === 'image' && c.tile === HUD_HOURGLASS_TILES && c.x === 64 && c.y === 128 && c.attr === 5)"), true);
  assert.equal(run("calls.some(c => c.kind === 'image' && c.tile === HUD_DECOR_VRAM_IDS[11] && c.x === 56 && c.y === 128 && c.attr === 0)"), true);
  assert.equal(run("calls.some(c => c.kind === 'image' && c.tile === HUD_DECOR_VRAM_IDS[11] && c.x === 104 && c.y === 128 && c.attr === 0x20)"), true);
  assert.equal(run("calls.some(c => c.kind === 'legacyText')"), false);
});

test("los indicadores muestran X1 cuando sus habilidades tienen una carga", () => {
  const run = setup();
  assert.deepEqual(JSON.parse(run("JSON.stringify(hudIconRgbPalette)")), [
    [15,56,15], [36,77,29], [85,116,42], [122,149,58]
  ]);
  run(`
    players[0].ultCharges = 1;
    players[0].tpCooldown = 0;
    calls.length = 0;
    drawHud(ctx);
  `);
  assert.equal(run("calls.filter(c => c.kind === 'text').slice(-2).map(c => c.text).join(',')"), "X1,X1");
  assert.equal(run("calls.filter(c => c.kind === 'text').slice(-2).every(c => c.y === 135)"), true);
  assert.equal(run("calls.filter(c => c.kind === 'ability').map(c => `${c.ability}:${c.ready}`).join(',')"), "power:true,move:true");
  assert.equal(run("hudAbilityImageTiles.power.ready.every(image => HUD_ICON_IMAGE_SET.has(image))"), true);
  assert.equal(run(`
    (() => {
      const bytes = hudAbilityImageBytes.get(hudAbilityImageTiles.power.ready[0]);
      return new Set(Array.from({ length: 64 }, (_, i) => {
        const bit = 7 - (i & 7), row = (i >> 3) * 2;
        return ((bytes[row] >> bit) & 1) | (((bytes[row + 1] >> bit) & 1) << 1);
      })).size;
    })()
  `), 4);
});

test("el indicador de ultimate muestra las cargas y el tiempo hasta la siguiente", () => {
  const run = setup();
  run("players[0].ultCharges = 2; calls.length = 0; drawHud(ctx)");
  assert.equal(run("calls.filter(c => c.kind === 'text').slice(-2)[0].text"), "X2");
  assert.equal(run("calls.filter(c => c.kind === 'ability')[0].ready"), true);

  run("players[0].ultCharges = 0; players[0].ultCooldown = 59.73 * 7; calls.length = 0; drawHud(ctx)");
  assert.equal(run("calls.filter(c => c.kind === 'text').slice(-2)[0].text"), "7");
  assert.equal(run("calls.filter(c => c.kind === 'ability')[0].ready"), false);
});

test("el indicador de movimiento prioriza las cargas y solo muestra X2–X9", () => {
  const run = setup();
  run("players[0].tpCooldown = 1200; players[0].tpCharges = 1; calls.length = 0; drawHud(ctx)");
  assert.equal(run("calls.filter(c => c.kind === 'text').slice(-1)[0].text"), "X1");
  assert.equal(run("calls.filter(c => c.kind === 'ability').slice(-1)[0].ready"), true);

  run("players[0].tpCharges = 2; calls.length = 0; drawHud(ctx)");
  assert.equal(run("calls.filter(c => c.kind === 'text').slice(-1)[0].text"), "X2");
  run("players[0].tpCharges = 9; calls.length = 0; drawHud(ctx)");
  assert.equal(run("calls.filter(c => c.kind === 'text').slice(-1)[0].text"), "X9");

  run("players[0].tpCharges = 0; calls.length = 0; drawHud(ctx)");
  assert.equal(run("calls.filter(c => c.kind === 'text').slice(-1)[0].text"), "20");
});

test("cada número y letra del HUD deja un píxel entre glifos", () => {
  const run = setup();
  assert.equal(run("Object.entries(HUD_FONT_GLYPHS).filter(([token, glyph]) => glyph.width === 6 && token !== ':' && token !== '/').every(([, glyph]) => glyph.advance === 7)"), true);
  assert.equal(run("HUD_FONT_GLYPHS[':'].advance"), 2);
  assert.equal(run("HUD_FONT_GLYPHS['/'].advance"), 5);
  assert.equal(run("HUD_FONT_GLYPHS.LV.advance"), 7);
  const timePositions = run("(() => { let x = 0; return hudFontTokens('10:00').map(token => { const position = x; x += HUD_FONT_GLYPHS[token].advance; return position; }); })()");
  const levelPositions = run("(() => { let x = 0; return hudFontTokens('LV16/16').map(token => { const position = x; x += HUD_FONT_GLYPHS[token].advance; return position; }); })()");
  assert.deepEqual(Array.from(timePositions), [0, 7, 14, 16, 23]);
  assert.deepEqual(Array.from(levelPositions), [0, 7, 14, 21, 26, 33]);
});

test("la Ñ usa el glifo que sigue a la coma en ambas fuentes", () => {
  const run = setup();
  assert.equal(run("textNorm('Ñ')"), "ñ");
  assert.equal(run("FONT_CHARS[64]"), "ñ");
  assert.equal(run("HUD_FONT_GLYPHS['Ñ'].source"), 64);
  assert.deepEqual(Array.from(run("hudFontTokens('Ñ')")), ["Ñ"]);
});

test("el tono central de la moneda se conserva al convertir texto para GBC", () => {
  const run = setup();
  const indices = run(`
    (() => {
      const pixels = new Uint8ClampedArray(8 * 8 * 4);
      const set = (x, color) => pixels.set([...color, 255], x * 4);
      set(0, [122, 149, 58]);
      set(1, [75, 110, 26]);
      const bytes = convert8x8To2bpp(pixels, 8, 0, 0, "textPalette");
      return [0, 1, 2].map(x => ((bytes[0] >> (7 - x)) & 1) | (((bytes[1] >> (7 - x)) & 1) << 1));
    })()
  `);
  assert.deepEqual(Array.from(indices), [1, 2, 0]);
  assert.equal(run(`
    (() => {
      const pixels = new Uint8ClampedArray(8 * 8 * 4);
      pixels.set([122, 149, 58, 255], 0);
      const bytes = convert8x8To2bpp(pixels, 8, 0, 0, "textSecondary");
      return ((bytes[1] >> 7) & 1) << 1 | (bytes[0] >> 7 & 1);
    })()
  `), 2);
});

test("los huecos de los campos numéricos se rellenan con tiles oscuros", () => {
  const run = setup();
  run("drawHud(ctx)");
  assert.equal(run("calls.some(c => c.kind === 'dark' && c.x === 16 && c.y === 120)"), true);
  assert.equal(run("[24,32,40,48].every(x => calls.some(c => c.kind === 'dark' && c.x === x && c.y === 128))"), true);
});

test("la cuenta atrás cambia entre siete estados y se oculta fuera de campaña", () => {
  const run = setup();
  const states = [];
  for (let state = 0; state < 7; state++) {
    const remaining = Math.floor(run("CAMPAIGN_TIME_LIMIT_FRAMES") * (1 - state / 7));
    run(`campaignTimeRemaining = ${remaining}`);
    states.push(run("campaignHudClock().state"));
  }
  assert.deepEqual(states, [0, 1, 2, 3, 4, 5, 6]);
  run("storyActive = false");
  assert.equal(run("campaignHudClock()"), null);
});

test("el bonus de reloj aumenta el tiempo por debajo del limite", () => {
  const run = setup();
  run("campaignTimeRemaining -= Math.floor(60 * 59.73); campaignTimeRemaining += CAMPAIGN_TIME_BONUS_FRAMES");
  assert.equal(run("campaignHudClock().text"), "9:29");
  assert.equal(run("campaignHudClock().state"), 0);
});

test("el reloj parpadea una vez por segundo al minuto y dos veces por segundo en los diez segundos finales", () => {
  const run = setup();
  const remaining = Math.round(59 * 59.73);
  run(`campaignTimeRemaining = ${remaining}`);
  const minuteVisible = run("campaignHudClock().visible");
  run(`campaignTimeRemaining = ${remaining - 30}`);
  assert.notEqual(run("campaignHudClock().visible"), minuteVisible);

  const finalTenSeconds = Math.round(9 * 59.73);
  run(`campaignTimeRemaining = ${finalTenSeconds}`);
  const finalVisible = run("campaignHudClock().visible");
  run(`campaignTimeRemaining = ${finalTenSeconds - 15}`);
  assert.notEqual(run("campaignHudClock().visible"), finalVisible);
});

test("el HUD limita vida y monedas a la capacidad de sus campos", () => {
  const run = setup();
  run(`
    players[0].hp = 123;
    players[0].coins = 1234567;
    calls.length = 0;
    drawHud(ctx);
  `);
  assert.equal(run("calls.filter(c => c.kind === 'text').slice(0, 2).map(c => c.text).join(',')"), "heart99/5,coin999999");
});

test("el indicador de vida muestra la vida actual y el máximo junto al corazón", () => {
  const run = setup();
  run("players[0].hp = 1; players[0].maxHp = 3; drawHud(ctx)");
  assert.equal(run("calls.find(c => c.kind === 'text' && c.text.startsWith('heart')).text"), "heart1/3");
});
