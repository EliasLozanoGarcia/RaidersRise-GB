"use strict";
/* Renderizado: imagenes golpeadas, texto, HUD, tienda, game over y render(). */

const hitImages = {};
const HIT_RAMP = [0x0f380f, 0x2a4e19, 0x55742a, 0x7a953a];
function makeHitImage(img) {
  const cv = document.createElement("canvas");
  cv.width = img.width;
  cv.height = img.height;
  const c = cv.getContext("2d");
  c.drawImage(img, 0, 0);
  const data = c.getImageData(0, 0, cv.width, cv.height);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const k = HIT_RAMP.indexOf((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
    if (k < 0) continue;
    const n = HIT_RAMP[Math.min(k + 1, HIT_RAMP.length - 1)];
    px[i] = n >> 16; px[i + 1] = (n >> 8) & 255; px[i + 2] = n & 255;
  }
  c.putImageData(data, 0, 0);
  return cv;
}

function makeEnemyHitImages(images) {
  const sheets = Object.entries(images).map(([key, img]) => {
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    return { key, canvas, ctx, data: ctx.getImageData(0, 0, canvas.width, canvas.height) };
  });
  const colors = new Set();
  for (const { data } of sheets) {
    const px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3]) colors.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
    }
  }
  const lighter = lighterPalette(colors, "enemigos");
  const result = {};
  for (const { key, canvas, ctx, data } of sheets) {
    const px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      if (!px[i + 3]) continue;
      const color = lighter.get((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
      px[i] = color >> 16; px[i + 1] = (color >> 8) & 255; px[i + 2] = color & 255;
    }
    ctx.putImageData(data, 0, 0);
    result[key] = canvas;
  }
  return result;
}

function lighterPalette(colors, name) {
  const brightness = (color) => 299 * (color >> 16) + 587 * ((color >> 8) & 255) + 114 * (color & 255);
  const palette = [...colors].sort((a, b) => brightness(a) - brightness(b));
  if (palette.length !== 4) throw new Error(`La paleta de ${name} debe tener 4 colores; tiene ${palette.length}`);
  return new Map(palette.map((color, i) => [color, palette[Math.min(i + 1, palette.length - 1)]]));
}

function makeLuckyHitImage(img) {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = data.data, colors = new Set();
  for (const id of [27, 28, 59, 60]) {
    const tx = (id % 32) * 8, ty = (id >> 5) * 8;
    for (let y = ty; y < ty + 8; y++) for (let x = tx; x < tx + 8; x++) {
      const i = (y * canvas.width + x) * 4;
      if (pixels[i + 3]) colors.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
    }
  }
  const lighter = lighterPalette(colors, "lucky blocks");
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue;
    const color = lighter.get((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
    if (color === undefined) continue;
    pixels[i] = color >> 16; pixels[i + 1] = (color >> 8) & 255; pixels[i + 2] = color & 255;
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

// ------------------------------------------------------------ Paletas y utilidades GBC (RGB555)
const hasGBC = () => typeof gbc !== "undefined" && gbc;
const hasGBCPPU = () => typeof gbc !== "undefined" && gbc && gbc.renderFrame && gbc.vram;

const toRGB555 = (r, g, b) => ((r >> 3) & 31) | (((g >> 3) & 31) << 5) | (((b >> 3) & 31) << 10);
const RGB_G0 = toRGB555(122, 149, 58); // #7a953a - tono mas claro
const RGB_G1 = toRGB555(85, 116, 42);  // #55742a - tono medio claro
const RGB_G2 = toRGB555(42, 78, 25);   // #2a4e19 - tono medio oscuro
const RGB_G3 = toRGB555(16, 56, 16);   // #0f380f cuantizado al RGB555 mas cercano
const RGB_WHITE = 0x7fff;
let hudIconRgbPalette = [[15, 56, 15], [36, 77, 29], [85, 116, 42], [122, 149, 58]];

function setupGBCPalettes() {
  if (!hasGBC() || !gbc.setBgPalette) return;
  // Paletas de fondo (0-7): 4 colores RGB555
  const greens = [0x7a953a, 0x55742a, 0x2a4e19, 0x0f380f];
  gbc.setBgPalette(0, [RGB_G0, RGB_G1, RGB_G2, RGB_G3], greens); // 0: Fondo normal
  gbc.setBgPalette(1, [RGB_G0, RGB_G0, RGB_G1, RGB_G2], [0x7a953a, 0x7a953a, 0x55742a, 0x2a4e19]); // 1: Fondo golpeado / flash
  gbc.setBgPalette(2, [RGB_G3, RGB_G2, RGB_G1, RGB_G0], [0x0f380f, 0x2a4e19, 0x55742a, 0x7a953a]); // 2: Fondo HUD / bordes
  gbc.setBgPalette(3, [RGB_G3, RGB_G0, RGB_G1, RGB_WHITE], [0x0f380f, 0x7a953a, 0x55742a, 0xffffff]); // 3: HUD digitos / iconos
  gbc.setBgPalette(4, [RGB_G0, RGB_G1, RGB_G2, RGB_WHITE], [0x7a953a, 0x55742a, 0x2a4e19, 0xffffff]); // 4: Especial / explosiones
  gbc.setBgPalette(5, hudIconRgbPalette.map(([r, g, b]) => toRGB555(r, g, b)), hudIconRgbPalette.map((rgb) => {
    const [r, g, b] = rgb;
    return (r << 16) | (g << 8) | b;
  }));
  gbc.setBgPalette(6, [RGB_G0, RGB_G1, RGB_G2, RGB_G3], greens);
  gbc.setBgPalette(7, [RGB_G0, RGB_G1, RGB_G2, RGB_G3], greens);

  // Paletas de sprites (0-7): color 0 es transparente
  gbc.setObjPalette(0, [0, RGB_G0, RGB_G1, RGB_G3], [null, 0x7a953a, 0x55742a, 0x0f380f]); // 0: Jugador 1 / pickups
  gbc.setObjPalette(1, [0, RGB_G0, RGB_G1, RGB_G2], [null, 0x7a953a, 0x55742a, 0x2a4e19]); // 1: Jugador flash golpe
  gbc.setObjPalette(2, [0, RGB_WHITE, RGB_G3, RGB_G1], [null, 0xffffff, 0x0f380f, 0x55742a]); // 2: Balas / haz
  gbc.setObjPalette(3, [0, RGB_G0, RGB_G1, RGB_G3], [null, 0x7a953a, 0x55742a, 0x0f380f]); // 3: Jugador 2
  gbc.setObjPalette(4, [0, RGB_G0, RGB_G1, RGB_G3], [null, 0x7a953a, 0x55742a, 0x0f380f]); // 4: Enemigos normal
  gbc.setObjPalette(5, [0, RGB_G0, RGB_G1, RGB_G2], [null, 0x7a953a, 0x55742a, 0x2a4e19]); // 5: Enemigos flash golpe
  gbc.setObjPalette(6, [0, RGB_G0, RGB_WHITE, RGB_G3], [null, 0x7a953a, 0xffffff, 0x0f380f]); // 6: Muerte VFX / recarga
  gbc.setObjPalette(7, [0, RGB_G0, RGB_G1, RGB_G2], [null, 0x7a953a, 0x55742a, 0x2a4e19]); // 7: Teletransporte
}

// ------------------------------------------------------------ Conversion de graficos a 2bpp VRAM (16 bytes por tile 8x8)
const GBC_GRAPHICS_PALETTE = [[122, 149, 58], [85, 116, 42], [42, 78, 25], [15, 56, 15]];
const GBC_SPRITE_PALETTE = [[122, 149, 58], [85, 116, 42], [42, 78, 25], [15, 56, 15]];
const GBC_SPRITE_INDEX = [1, 2, 2, 3];
const GBC_HIT_SPRITE_INDEX = [1, 1, 2, 3];

function convert8x8To2bpp(pixels, width, sx, sy, mode = false) {
  const bytes = new Uint8Array(16);
  for (let y = 0; y < 8; y++) {
    let lo = 0, hi = 0;
    for (let x = 0; x < 8; x++) {
      const idx = ((sy + y) * width + (sx + x)) * 4;
      const r = pixels[idx], g = pixels[idx + 1], b = pixels[idx + 2], a = pixels[idx + 3];
      let ci;
      if (a < 64) {
        ci = 0;
      } else if (mode === true || mode === "hitSprite") {
        let nearest = 0, distance = Infinity;
        for (let i = 0; i < GBC_SPRITE_PALETTE.length; i++) {
          const color = GBC_SPRITE_PALETTE[i];
          const dr = r - color[0], dg = g - color[1], db = b - color[2];
          const next = dr * dr + dg * dg + db * db;
          if (next < distance) { distance = next; nearest = i; }
        }
        ci = (mode === "hitSprite" ? GBC_HIT_SPRITE_INDEX : GBC_SPRITE_INDEX)[nearest];
      } else {
        let nearest = 0, distance = Infinity;
        for (let i = 0; i < GBC_GRAPHICS_PALETTE.length; i++) {
          const color = GBC_GRAPHICS_PALETTE[i];
          const dr = r - color[0], dg = g - color[1], db = b - color[2];
          const next = dr * dr + dg * dg + db * db;
          if (next < distance) { distance = next; nearest = i; }
        }
        ci = mode === "text" ? 1 : mode === "textSecondary" ? 2 :
          mode === "iconText" ? 3 : mode === "textPalette" ? Math.min(3, nearest + 1) : nearest;
      }
      lo |= (ci & 1) << (7 - x);
      hi |= ((ci >> 1) & 1) << (7 - x);
    }
    bytes[y * 2] = lo;
    bytes[y * 2 + 1] = hi;
  }
  return bytes;
}

function convertHudIconTo2bpp(pixels, width, sx, sy) {
  const bytes = new Uint8Array(16);
  for (let y = 0; y < 8; y++) {
    let lo = 0, hi = 0;
    for (let x = 0; x < 8; x++) {
      const idx = ((sy + y) * width + (sx + x)) * 4;
      const color = [pixels[idx], pixels[idx + 1], pixels[idx + 2]];
      let colorIndex = 0, distance = Infinity;
      if (pixels[idx + 3] >= 64) {
        for (let i = 0; i < hudIconRgbPalette.length; i++) {
          const rgb = hudIconRgbPalette[i];
          const dr = color[0] - rgb[0], dg = color[1] - rgb[1], db = color[2] - rgb[2];
          const next = dr * dr + dg * dg + db * db;
          if (next < distance) { distance = next; colorIndex = i; }
        }
      }
      lo |= (colorIndex & 1) << (7 - x);
      hi |= ((colorIndex >> 1) & 1) << (7 - x);
    }
    bytes[y * 2] = lo;
    bytes[y * 2 + 1] = hi;
  }
  return bytes;
}

const imagePixelCache = new WeakMap();
function getImagePixels(img, useCache = true) {
  if (!img) return null;
  if (img.pixels && img.width && img.height) return { pixels: img.pixels, width: img.width, height: img.height };
  if (useCache && imagePixelCache.has(img)) return imagePixelCache.get(img);
  try {
    const cv = document.createElement("canvas");
    cv.width = img.width || 8;
    cv.height = img.height || 8;
    const ctx = cv.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, cv.width, cv.height);
    const res = { pixels: data.data, width: cv.width, height: cv.height };
    if (useCache) imagePixelCache.set(img, res);
    return res;
  } catch (e) {
    return null;
  }
}

let currentLoadedTileset = null;
function ensureTilesetLoaded() {
  if (!hasGBC() || !gbc.vram) return;
  const inShop = typeof shop !== "undefined" && !!shop;
  const ts = assets && (inShop ? assets.shopTileset : assets.tilesetImage);
  if (inShop && !ts) throw new Error("No se pudo cargar assets/tileset_shop.png");
  if (ts && ts !== currentLoadedTileset) {
    loadTilesetToVram(ts, 0, 0);
    if (inShop) loadShopTilesetIcons(ts);
    loadPickupTilesToVram();
    if (!inShop) loadUrbanDirectTilesToVram();
    currentLoadedTileset = ts;
    updateTextBufferVram();
  }
}

const PICKUP_SPRITE_FIRST = 140;
const PICKUP_SPRITE_TILES = new Map(
  LUCKY_DROPS.filter((id) => id !== PICKUP.coin).map((id, index) => [id, PICKUP_SPRITE_FIRST + index])
);
function loadPickupTilesToVram() {
  if (!hasGBC() || !gbc.vram || !assets || !assets.pickupTileset) return;
  const pObj = getImagePixels(assets.pickupTileset);
  if (!pObj) return;
  for (const [id, tileId] of PICKUP_SPRITE_TILES) {
    // Los pickups se dibujan como sprites: el indice 0 es transparente y los
    // tres tonos visibles deben ocupar los indices 1, 2 y 3.
    const bytes = convert8x8To2bpp(pObj.pixels, pObj.width, (id % 32) * 8, (id >> 5) * 8, true);
    gbc.vram[1].set(bytes, tileId * 16);
  }
}

function loadTilesetToVram(img, bank = 0, startId = 0) {
  if (!hasGBC() || !gbc.vram || !img) return;
  const pObj = getImagePixels(img);
  if (!pObj) return;
  const cols = pObj.width >> 3, rows = pObj.height >> 3;
  const count = cols * rows;
  const vram = gbc.vram[bank];
  for (let i = 0; i < count && (startId + i) < 256; i++) {
    const sx = (i % cols) * 8, sy = Math.floor(i / cols) * 8;
    const bytes = convert8x8To2bpp(pObj.pixels, pObj.width, sx, sy, bank === 1);
    vram.set(bytes, (startId + i) * 16);
  }
}

const TEXT_VRAM_FIRST = 160;
// Current maps stop at tile 198; reserve this range for Urban-only visuals.
const URBAN_DIRECT_TILE_FIRST = 199;
const URBAN_DIRECT_TILE_IDS = [
  88, 89, 90, 91, 92, 93, 121, 122, 123, 124, 126, 127, 156, 157, 158, 159
];
const URBAN_ALERT_TILE_IDS = new Set([93, 126, 127]);
const URBAN_DIRECT_TILE_MAP = new Map(
  URBAN_DIRECT_TILE_IDS.map((id, index) => [id, URBAN_DIRECT_TILE_FIRST + index])
);

function loadUrbanDirectTilesToVram() {
  if (!hasGBC() || !gbc.vram || !assets || !assets.biomeTilesets || !assets.biomeTilesets[0]) return;
  const urban = getImagePixels(assets.biomeTilesets[0]);
  if (!urban) return;
  for (const [id, vramId] of URBAN_DIRECT_TILE_MAP) {
    const bytes = convert8x8To2bpp(urban.pixels, urban.width, (id % 32) * 8, (id >> 5) * 8);
    gbc.vram[0].set(bytes, vramId * 16);
  }
}

const urbanDirectTileId = (id) => URBAN_DIRECT_TILE_MAP.get(id) ?? id;

function updateTextBufferVram() {
  if (!hasGBC() || !gbc.vram || !assets.textBuffer) return;
  const pObj = getImagePixels(assets.textBuffer, false);
  if (!pObj) return;
  for (let i = 0; i < TEXT_TILES; i++) {
    const bytes = convert8x8To2bpp(pObj.pixels, pObj.width, i * 8, 0, "text");
    gbc.vram[1].set(bytes, TEXT_IDS[i] * 16);
  }
}

const spriteTileCache = new WeakMap();
function getOrCreateSpriteTile(img, sx, sy, hit = false) {
  if (!img) return null;
  let tiles = spriteTileCache.get(img);
  if (!tiles) {
    tiles = new Map();
    spriteTileCache.set(img, tiles);
  }
  const key = `${sx},${sy},${hit}`;
  if (tiles.has(key)) return tiles.get(key);
  const pObj = getImagePixels(img);
  if (!pObj) return null;
  const bytes = convert8x8To2bpp(pObj.pixels, pObj.width, sx, sy, hit ? "hitSprite" : true);
  tiles.set(key, bytes);
  return bytes;
}

let fixedSpritesInitialized = false;
const SMALL_SHOT_TILE_FIRST = 12, BIG_SHOT_TILE_FIRST = 157;
function initFixedSpritesVram() {
  if (!hasGBC() || !gbc.vram || fixedSpritesInitialized) return;
  fixedSpritesInitialized = true;

  // Tile 10: bala pequena (punto centrado)
  const dot = new Uint8Array(16);
  for (let y = 2; y <= 5; y++) {
    dot[y * 2] = 0x3c;
    dot[y * 2 + 1] = 0x3c;
  }
  gbc.vram[1].set(dot, 10 * 16);

  // Tile 11: bala haz
  const beam = new Uint8Array(16);
  beam.fill(0xff);
  for (let y = 2; y <= 5; y++) beam[y * 2] = 0xc3;
  gbc.vram[1].set(beam, 11 * 16);

  // Tile 15: tajo espada
  const slash = new Uint8Array(16);
  slash.fill(0xff);
  gbc.vram[1].set(slash, 15 * 16);

  // Tile 8: recarga
  if (assets && assets.reloadImage) {
    const rObj = getImagePixels(assets.reloadImage);
    if (rObj) gbc.vram[1].set(convert8x8To2bpp(rObj.pixels, 8, 0, 0, true), 8 * 16);
  }

  // Tile 9: muerte enemigo
  if (assets && assets.enemyDeathImage) {
    const dObj = getImagePixels(assets.enemyDeathImage);
    if (dObj) gbc.vram[1].set(convert8x8To2bpp(dObj.pixels, 8, 0, 0, true), 9 * 16);
  }

  for (const [shotImg, firstTile] of [
    [assets.shotSmallImage, SMALL_SHOT_TILE_FIRST],
    [assets.shotBigImage, BIG_SHOT_TILE_FIRST]
  ]) {
    if (!shotImg) continue;
    const sObj = getImagePixels(shotImg);
    if (sObj) {
      const frames = sObj.width >= 12 ? 3 : 1;
      const fw = (sObj.width / frames) | 0;
      for (let f = 0; f < 3; f++) {
        gbc.vram[1].set(convert8x8To2bpp(sObj.pixels, sObj.width, (frames === 1 ? 0 : f) * fw, 0, true), (firstTile + f) * 16);
      }
    }
  }

  // Tiles 16..47: teletransporte animado (8 fotogramas x 4 tiles de 8x8)
  if (assets && assets.teleportImage) {
    const tpObj = getImagePixels(assets.teleportImage);
    if (tpObj) {
      for (let f = 0; f < 8; f++) {
        const sx = f * 16;
        const tl = convert8x8To2bpp(tpObj.pixels, tpObj.width, sx, 0, true);
        const tr = convert8x8To2bpp(tpObj.pixels, tpObj.width, sx + 8, 0, true);
        const bl = convert8x8To2bpp(tpObj.pixels, tpObj.width, sx, 8, true);
        const br = convert8x8To2bpp(tpObj.pixels, tpObj.width, sx + 8, 8, true);
        const base = 16 + f * 4;
        gbc.vram[1].set(tl, base * 16);
        gbc.vram[1].set(tr, (base + 1) * 16);
        gbc.vram[1].set(bl, (base + 2) * 16);
        gbc.vram[1].set(br, (base + 3) * 16);
      }
    }
  }
}

function drawMapTile(ctx, tx, ty, tileId, attr, hit = false, dy = 0, dx = 0, hitImage = null, normalImage = null) {
  if (tileId < 0) return;
  if (hasGBCPPU() && gbc.mapTile) {
    const mi = ty * 32 + tx;
    if (mi >= 0 && mi < 1024) {
      gbc.mapTile[0][mi] = tileId;
      const flags = attr || 0;
      gbc.mapAttr[0][mi] = (flags & ~7) | (hit ? 1 : (flags & 7));
    }
    return;
  }
  const screenX = tx * 8 - cam.x + dx;
  const screenY = ty * 8 - cam.y + dy;
  const sourceX = (tileId % 32) * 8;
  const sourceY = (tileId >> 5) * 8;
  const flags = attr || 0;
  ctx.save();
  ctx.translate(screenX + 4, screenY + 4);
  if (flags & 0x20) ctx.scale(-1, 1);
  if (flags & 0x40) ctx.scale(1, -1);
  const image = hit ? hitImage || hitImages.tileset || normalImage || assets.tilesetImage : normalImage || assets.tilesetImage;
  ctx.drawImage(image, sourceX, sourceY, 8, 8, -4, -4, 8, 8);
  ctx.restore();
}

function drawSpecialTile(ctx, cell, id, attr, hit = false, hitImage = null, floorImage = assets.tilesetImage) {
  if (hasGBCPPU() && gbc.mapTile) {
    drawMapTile(ctx, cell.tx, cell.ty, id, attr, hit, 0, 0, null, floorImage);
    return;
  }
  const parts = specialFreeParts(cell.tx, cell.ty);
  if (!parts.length) return;
  const x = cell.tx * 8 - cam.x, y = cell.ty * 8 - cam.y;
  ctx.save();
  if (parts.length < 4) {
    ctx.beginPath();
    for (const part of parts) ctx.rect(x + part.x, y + part.y, 4, 4);
    ctx.clip();
  }
  if (cell.id === 88 && id !== 88) {
    ctx.beginPath();
    const flipX = (cell.attr & 0x20) !== 0, flipY = (cell.attr & 0x40) !== 0;
    const point = (px, py) => [x + (flipX ? 8 - px : px), y + (flipY ? 8 - py : py)];
    const a = point(0, 8), b = point(8, 0), c = point(8, 8);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(c[0], c[1]);
    ctx.closePath();
    ctx.clip();
  }
  drawMapTile(ctx, cell.tx, cell.ty, id, attr, hit, 0, 0, hitImage, floorImage);
  ctx.restore();
}

// ------------------------------------------------------------ HUD (3 tiles de alto, parte inferior)
// Numeracion indicada en Tiled: moneda 186, corazon 185, mana 187, cristal 188.
// El codigo usa ids internos desplazados una posicion.
const HUD_GLYPHS = { heart: 184, coin: 185, mana: 186, crystal: 187 };
const GLYPH_COIN = HUD_GLYPHS.coin, GLYPH_DIGIT0 = 127; // digitos: 128-136 = 1-9, 137 = 0
const HUD_DARK_TILE_ID = 156;

const HUD_FONT_GLYPHS = {
  ...Object.fromEntries(Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", (letter, source) =>
    [letter, { source, width: 6, advance: 7 }])),
  "0": { source: 52, width: 6, advance: 7 },
  "1": { source: 53, width: 6, advance: 7 },
  "2": { source: 54, width: 6, advance: 7 },
  "3": { source: 55, width: 6, advance: 7 },
  "4": { source: 56, width: 6, advance: 7 },
  "5": { source: 57, width: 6, advance: 7 },
  "6": { source: 58, width: 6, advance: 7 },
  "7": { source: 59, width: 6, advance: 7 },
  "8": { source: 60, width: 6, advance: 7 },
  "9": { source: 61, width: 6, advance: 7 },
  ":": { source: 62, width: 6, advance: 2 },
  "/": { source: 65, width: 6, advance: 5 },
  "+": { source: 69, width: 6, advance: 7 },
  LV: { source: 68, width: 6, advance: 7 },
  "Ñ": { source: 64, width: 6, advance: 7 },
  space: { source: 0, width: 0, advance: 4 },
  heart: { source: 66, width: 8, advance: 8 },
  coin: { source: 67, width: 8, advance: 8 },
};
const HUD_ABILITY_ART = {
  power: {
    inactive: [
      "0000000000000000", "0111111111111000", "1111111111111100", "1111111101111100",
      "1111110011111100", "1111000111111100", "1100000000111100", "1111000000000100",
      "1111111000011100", "1111111000111100", "1111110011111100", "1111100111111100",
      "1111011111111100", "1111111111111100", "0111111111111000", "0000000000000000",
    ],
  },
  move: {
    inactive: [
      "0000000000000000", "0111111111111000", "1111111111111100", "1111111101111100",
      "1111111100111100", "1111111110011100", "1111111110001100", "1100000000000100",
      "1110010000000100", "1111111110001100", "1111111110011100", "1111111100111100",
      "1111111101111100", "1111111111111100", "0111111111111000", "0000000000000000",
    ],
  },
};
const HUD_HOURGLASS_TILES = 149;
const HUD_DECOR_VRAM_IDS = [
  ...Array.from({ length: 24 }, (_, i) => 96 + i),
  121, 122, 125, 128, 131, 132,
];
const HUD_ABILITY_VRAM_TILES = {
  power: [134, 135, 136, 137],
  move: [138, 139, 147, 148],
};
const HUD_ABILITY_BOTTOM_VRAM_TILES = new Set([
  HUD_ABILITY_VRAM_TILES.power[2], HUD_ABILITY_VRAM_TILES.power[3],
  HUD_ABILITY_VRAM_TILES.move[2], HUD_ABILITY_VRAM_TILES.move[3],
]);
const HUD_EXTRA_DECOR_VRAM_IDS = [190, 191];
const HUD_KEEP_DECOR_MAP_CELLS = new Set([32 + 6, 32 + 12, 32 + 13]);
const HUD_IMAGE_BY_TILE = new Map();
let hudFontBuffer = null, hudFontBufferCtx = null, hudFontSlotCursor = 0;
let hudAbilityImageTiles = {};
let hudHourglassImages = [];
let hudAbilityImageBytes = new WeakMap();
const HUD_ICON_IMAGE_SET = new WeakSet();

// Texto: los glifos se componen en tiles libres del banco 1.
const FONT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,ñ";
const EXTRA_FONT_CHARS = "/©";
const EXTRA_GLYPHS = [
  ["0000010", "0000100", "0000100", "0001000", "0010000", "0010000", "0100000"],
  ["0111110", "1000001", "1011101", "1010001", "1011101", "1000001", "0111110"],
];
const TEXT_BASE_TILES = 32 - HUD_EXTRA_DECOR_VRAM_IDS.length;
const SHOP_BACKGROUND_TILE = 0;
const SHOP_CARD_TILE = 1;
const SHOP_SELECTED_CARD_TILE = 67;
const SHOP_UI_TILES = { dpad: 160, a: 169, b: 175 };
const SHOP_UI_TILE_DIMS = { dpad: [3, 3], a: [2, 3], b: [2, 3] };
const SHOP_BUTTON_TILE_IDS = Array.from({ length: 21 }, (_, i) => 160 + i);
const TEXT_IDS = [
  ...Array.from({ length: TEXT_BASE_TILES }, (_, i) => TEXT_VRAM_FIRST + i),
  ...Array.from({ length: 64 }, (_, i) => 192 + i),
];
const TEXT_TILES = TEXT_IDS.length;
const SPACE_W = 3;
const TEXT_SLOT = new Map(TEXT_IDS.map((id, i) => [id, i]));
const fontGlyphs = {};
let tileBufCtx = null, lastText = null;
let textFrameCache = new Map(), textSlotCursor = 0;

function initText() {
  // Buffer de texto: solo la fila de texto del tileset; el tileset original no se toca (los mapas se dibujan desde la imagen).
  const cv = document.createElement("canvas");
  cv.width = TEXT_TILES * 8;
  cv.height = 8;
  tileBufCtx = cv.getContext("2d");
  assets.textBuffer = cv;

  const f = document.createElement("canvas");
  f.width = assets.fontImage.width;
  f.height = assets.fontImage.height + 8;
  const fc = f.getContext("2d");
  fc.drawImage(assets.fontImage, 0, 0);
  fc.fillStyle = "#fff";
  EXTRA_GLYPHS.forEach((glyph, i) => glyph.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === "1") fc.fillRect(i * 8 + x, assets.fontImage.height + y, 1, 1);
  }));
  const data = fc.getImageData(0, 0, f.width, f.height).data;
  fc.globalCompositeOperation = "source-in";
  fc.fillStyle = "#7a953a";
  fc.fillRect(0, 0, f.width, f.height);
  assets.fontTinted = f;
  const allFontChars = FONT_CHARS + EXTRA_FONT_CHARS;
  for (let n = 0; n < allFontChars.length; n++) {
    const extraIndex = n - FONT_CHARS.length;
    const cx = n < FONT_CHARS.length ? (n % 8) * 8 : extraIndex * 8;
    const cy = n < FONT_CHARS.length ? (n >> 3) * 8 : assets.fontImage.height;
    let x0 = 8, x1 = -1;
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) {
      if (data[((cy + y) * f.width + cx + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    }
    fontGlyphs[allFontChars[n]] = x1 < 0 ? { sx: cx, sy: cy, w: 0 } : { sx: cx + x0, sy: cy, w: x1 - x0 + 1 };
  }
}

const textNorm = (str) => String(str).normalize("NFD").replace(/n\u0303/gi, "ñ").replace(/[\u0300-\u036f]/g, "");
function textWidth(str) {
  let w = 0;
  for (const ch of textNorm(str)) w += fontGlyphs[ch] ? fontGlyphs[ch].w + 1 : SPACE_W + 1;
  return Math.max(0, w - 1);
}

function drawText(ctx, str, x, y) {
  const s = textNorm(str);
  const w = textWidth(s);
  if (!w || !tileBufCtx) return;

  // En el PPU cada texto necesita conservar sus propios tiles. Antes todos
  // apuntaban a TEXT_IDS[0..n], por lo que la ultima cadena dibujada sustituia
  // visualmente todas las anteriores del menu de pausa.
  if (screen === "game" && hasGBCPPU()) {
    let base = textFrameCache.get(s);
    const tiles = Math.min(TEXT_TILES, Math.ceil(w / 8));
    if (base === undefined && textSlotCursor + tiles <= TEXT_TILES) {
      base = textSlotCursor;
      textSlotCursor += tiles;
      textFrameCache.set(s, base);
      tileBufCtx.clearRect(0, 0, TEXT_TILES * 8, 8);
      let pen = 0;
      for (const ch of s) {
        const g = fontGlyphs[ch];
        if (g && g.w) tileBufCtx.drawImage(assets.fontTinted, g.sx, g.sy, g.w, 8, pen, 0, g.w, 8);
        pen += g ? g.w + 1 : SPACE_W + 1;
        if (pen >= TEXT_TILES * 8) break;
      }
      for (let i = 0; i < tiles; i++) {
        const id = TEXT_IDS[base + i];
        TEXT_SLOT.set(id, base + i);
        gbc.vram[1].set(convert8x8To2bpp(tileBufCtx.getImageData(i * 8, 0, 8, 8).data, 8, 0, 0, "text"), id * 16);
      }
    }
    if (base !== undefined) {
      for (let i = 0; i < tiles; i++) drawGlyph(ctx, TEXT_IDS[base + i], x + i * 8, y);
    }
    return;
  }

  if (s !== lastText) {
    tileBufCtx.clearRect(0, 0, TEXT_TILES * 8, 8);
    let pen = 0;
    for (const ch of s) {
      const g = fontGlyphs[ch];
      if (g && g.w) tileBufCtx.drawImage(assets.fontTinted, g.sx, g.sy, g.w, 8, pen, 0, g.w, 8);
      pen += g ? g.w + 1 : SPACE_W + 1;
      if (pen >= TEXT_TILES * 8) break;
    }
    lastText = s;
    updateTextBufferVram();
  }
  const tiles = Math.min(TEXT_TILES, Math.ceil(w / 8));
  for (let i = 0; i < tiles; i++)
    ctx.drawImage(assets.textBuffer, i * 8, 0, 8, 8, x + i * 8, y, 8, 8);
}
const drawTextCentered = (ctx, str, y, cx = GBC_W >> 1) => drawText(ctx, str, cx - (textWidth(str) >> 1), y);

function wrapText(str, maxW) {
  const lines = [];
  let line = "";
  for (const word of str.split(" ")) {
    const t = line ? line + " " + word : word;
    if (line && textWidth(t) > maxW) { lines.push(line); line = word; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

function loadShopTilesetIcons(img) {
  const pObj = getImagePixels(img);
  if (!pObj || pObj.width < 256 || pObj.height < 64)
    throw new Error("No se pudieron leer los iconos de assets/tileset_shop.png");
  for (const tileId of SHOP_BUTTON_TILE_IDS) {
    const bytes = convertHudIconTo2bpp(pObj.pixels, pObj.width, (tileId % 32) * 8, (tileId >> 5) * 8);
    gbc.vram[0].set(bytes, tileId * 16);
  }
}

function drawShopUiTile(ctx, tileId, x, y, palette) {
  if (screen === "game" && hasGBCPPU() && gbc.mapTile) {
    const col = x >> 3, row = y >> 3;
    if (row < 0 || row >= (GBC_H >> 3) || col < 0 || col >= (GBC_W >> 3)) return;
    const mapIndex = row * 32 + col;
    gbc.mapTile[1][mapIndex] = tileId;
    gbc.mapAttr[1][mapIndex] = palette;
    return;
  }
  const img = assets && assets.shopTileset;
  if (!img) throw new Error("No se pudo cargar assets/tileset_shop.png");
  ctx.drawImage(img, (tileId % 32) * 8, (tileId >> 5) * 8, 8, 8, x, y, 8, 8);
}

function shopUpgradeNameLines(name) {
  return wrapText(textNorm(name).toUpperCase(), 44);
}

function drawShopTextBackground(buffer, x, y, tileCount) {
  const col = x >> 3, row = y >> 3;
  for (let tileX = 0; tileX < tileCount; tileX++) {
    const tileId = gbc.mapTile[1][row * 32 + col + tileX];
    buffer.drawImage(assets.shopTileset,
      (tileId % 32) * 8, (tileId >> 5) * 8, 8, 8, tileX * 8, 0, 8, 8);
  }
}

function finishShopText(ctx, x, y, tileCount, brightColor) {
  const width = tileCount * 8;
  if (brightColor) {
    hudFontBufferCtx.globalCompositeOperation = "source-in";
    hudFontBufferCtx.fillStyle = brightColor;
    hudFontBufferCtx.fillRect(0, 0, width, 8);
    hudFontBufferCtx.globalCompositeOperation = "source-over";
  }
  if (screen === "game" && hasGBCPPU() && gbc.mapTile) {
    drawShopTextBackground(tileBufCtx, x, y, tileCount);
    tileBufCtx.drawImage(hudFontBuffer, 0, 0, width, 8, 0, 0, width, 8);
    const pixels = tileBufCtx.getImageData(0, 0, width, 8).data;
    const col = x >> 3, row = y >> 3;
    for (let tileX = 0; tileX < tileCount; tileX++) {
      const tileId = TEXT_IDS[hudFontSlotCursor++];
      const mapIndex = row * 32 + col + tileX;
      gbc.vram[1].set(convert8x8To2bpp(pixels, width, tileX * 8, 0), tileId * 16);
      gbc.mapTile[1][mapIndex] = tileId;
      gbc.mapAttr[1][mapIndex] = 0x08;
    }
    return;
  }
  ctx.drawImage(hudFontBuffer, 0, 0, width, 8, x, y, width, 8);
}

function drawShopFont6Tokens(ctx, tokens, x, y, color) {
  const width = tokens.reduce((sum, token) => sum + HUD_FONT_GLYPHS[token].advance, 0);
  if (!width) return;
  const offsetX = screen === "game" && hasGBCPPU() && gbc.mapTile ? x & 7 : 0;
  const tileCount = Math.ceil((offsetX + width) / 8);
  if (screen === "game" && hudFontSlotCursor + tileCount > TEXT_TILES)
    throw new Error("El texto de la tienda excede los tiles reservados");
  if (!hudFontBufferCtx || !assets.font6Image)
    throw new Error("No se inicializo la fuente font_6x6 para la tienda");
  hudFontBufferCtx.clearRect(0, 0, tileCount * 8, 8);
  let pen = offsetX;
  for (const token of tokens) {
    const glyph = HUD_FONT_GLYPHS[token];
    if (glyph.width) {
      const sx = (glyph.source % 8) * 8, sy = (glyph.source >> 3) * 8;
      hudFontBufferCtx.drawImage(assets.font6Image, sx, sy, glyph.width, 8, pen, 0, glyph.width, 8);
    }
    pen += glyph.advance;
  }
  finishShopText(ctx, x, y, tileCount, color);
}

function drawShopFont8(ctx, text, x, y, color = "#7a953a") {
  const source = textNorm(text);
  const width = textWidth(source);
  if (!width) return;
  if (!assets.fontTinted) throw new Error("No se inicializo la fuente font_8x8 para la tienda");

  const offsetX = screen === "game" && hasGBCPPU() && gbc.mapTile ? x & 7 : 0;
  const tileCount = Math.ceil((offsetX + width) / 8);
  if (screen === "game" && hudFontSlotCursor + tileCount > TEXT_TILES)
    throw new Error("El texto de la tienda excede los tiles reservados");
  if (!hudFontBufferCtx)
    throw new Error("No se inicializo el buffer de texto de la tienda");
  hudFontBufferCtx.clearRect(0, 0, tileCount * 8, 8);
  let pen = offsetX;
  for (const character of source) {
    const glyph = fontGlyphs[character];
    if (glyph && glyph.w) hudFontBufferCtx.drawImage(assets.fontTinted,
      glyph.sx, glyph.sy, glyph.w, 8, pen, 0, glyph.w, 8);
    pen += glyph ? glyph.w + 1 : SPACE_W + 1;
  }
  finishShopText(ctx, x, y, tileCount, color);
}

function drawShopButtonIcon(ctx, button, x, y) {
  const base = SHOP_UI_TILES[button];
  const dims = SHOP_UI_TILE_DIMS[button];
  if (base === undefined || !dims) throw new Error(`Boton no disponible en la tienda: ${button}`);
  const [cols, rows] = dims;
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++)
    drawShopUiTile(ctx, base + row * cols + col, x + col * 8, y + row * 8, 5);
}

function drawShopCard(ctx, upgrade, x, selected) {
  if (!Number.isFinite(Number(upgrade.value)))
    throw new Error(`La mejora ${upgrade.key} no tiene un valor de incremento`);
  const firstTile = selected ? SHOP_SELECTED_CARD_TILE : SHOP_CARD_TILE;
  for (let row = 0; row < 11; row++) for (let col = 0; col < 6; col++)
    drawShopUiTile(ctx, firstTile + row * 6 + col, x + col * 8, 24 + row * 8, 0);

  shopUpgradeNameLines(upgrade.name).forEach((line, lineIndex) => {
    const width = textWidth(line);
    drawShopFont8(ctx, line, x + ((48 - width) >> 1), 32 + lineIndex * 8,
      selected ? "#0f380f" : "#2a4e19");
  });

  const valueText = String(upgrade.value);
  const valueTokens = hudFontTokens(valueText.startsWith("+") ? valueText : `+${valueText}`);
  const valueWidth = valueTokens.reduce((sum, token) => sum + HUD_FONT_GLYPHS[token].advance, 0);
  drawShopFont6Tokens(ctx, valueTokens, x + ((48 - valueWidth) >> 1), 64, "#0f380f");

  const levelText = `${lv(upgrade.key)}/${upgrade.max}`;
  const levelWidth = textWidth(levelText);
  drawShopFont8(ctx, levelText, x + ((48 - levelWidth) >> 1), 56,
    selected ? "#0f380f" : "#2a4e19");

  const costTokens = hudFontTokens(String(upgCost(upgrade)));
  const costWidth = costTokens.reduce((sum, token) => sum + HUD_FONT_GLYPHS[token].advance, 0);
  const priceWidth = costWidth + HUD_FONT_GLYPHS.coin.advance;
  const priceX = x + ((48 - priceWidth) >> 1);
  drawShopFont6Tokens(ctx, costTokens, priceX, 96, "#7a953a");
  drawShopFont6Tokens(ctx, ["coin"], priceX + costWidth, 96);
}

function drawButtonGuide(ctx, entries, y = 128) {
  const positions = { dpad: [0, 26], a: [64, 82], b: [112, 130] };
  for (const { button, label } of entries) {
    const position = positions[button];
    if (!position) throw new Error(`Boton no disponible en la guia: ${button}`);
    drawShopButtonIcon(ctx, button, position[0], y - 8);
    drawShopFont8(ctx, label, position[1], y);
  }
}

function drawTextCentered6(ctx, text, y) {
  const tokens = hudFontTokens(text);
  const width = tokens.reduce((sum, token) => sum + HUD_FONT_GLYPHS[token].advance, 0);
  drawShopFont6Tokens(ctx, tokens, (GBC_W - width) >> 1, y, "#55742a");
}

function drawShop(ctx) {
  hudFontSlotCursor = 0;
  ensureTilesetLoaded();
  if (!hasGBCPPU()) {
    ctx.fillStyle = "#0f380f";
    ctx.fillRect(0, 0, GBC_W, GBC_H);
  } else {
    gbc.mapTile[1].fill(SHOP_BACKGROUND_TILE);
    gbc.mapAttr[1].fill(0);
  }
  drawTextCentered6(ctx, "UPGRADES", 8);
  drawShopFont6Tokens(ctx, ["coin"], 8, 8);
  drawShopFont6Tokens(ctx, hudFontTokens(String(totalCoins())), 17, 8, "#7a953a");
  const startCol = shop.offers.length === 1 ? 7 : shop.offers.length === 2 ? 4 : 1;
  shop.offers.forEach((upgrade, i) => {
    drawShopCard(ctx, upgrade, (startCol + i * 6) * 8, i === shop.sel);
  });
  drawButtonGuide(ctx, [
    { button: "dpad", label: "SELECT" },
    { button: "a", label: "BUY" },
    { button: "b", label: "EXIT" },
  ]);
}

function drawGameOver(ctx) {
  ctx.fillStyle = "rgba(15,56,15,0.85)";
  ctx.fillRect(0, 0, GBC_W, VIEW_H);
  const center = (str, y) => drawTextCentered(ctx, str, y);
  center("GAME OVER", 8);
  const secs = Math.floor(stats.time / 59.73);
  const mm = String(Math.floor(secs / 60)).padStart(2, "0"), ss = String(secs % 60).padStart(2, "0");
  const rows = [
    ["NIVELES", level - 1],
    ["BAJAS", stats.kills],
    ["DISPAROS", stats.shots],
    ["TIEMPO", mm + "M " + ss + "S"],
  ];
  let y = 28;
  for (const [label, value] of rows) {
    drawText(ctx, label, 24, y);
    const v = String(value);
    drawText(ctx, v, 136 - textWidth(v), y);
    y += 10;
  }
  players.forEach((p, i) => {
    if (!p.active) return;
    drawGlyph(ctx, GLYPH_COIN, 24 + i * 56, y + 2);
    drawText(ctx, String(p.coins), 32 + i * 56, y + 2);
    drawGlyph(ctx, HUD_GLYPHS.crystal, 56 + i * 56 - (i ? 8 : 0), y + 2);
    drawText(ctx, String(p.crystals), 64 + i * 56 - (i ? 8 : 0), y + 2);
  });
  ["NUEVA PARTIDA", "MENU PRINCIPAL"].forEach((label, i) => {
    const lx = (GBC_W - textWidth(label)) >> 1;
    const ly = 88 + i * 12;
    drawText(ctx, label, lx, ly);
    if (i === goSel) {
      ctx.fillStyle = "#7a953a";
      ctx.fillRect(lx - 8, ly + 3, 4, 2);
    }
  });
}

function drawGlyph(ctx, id, x, y) {
  if (screen === "game" && hasGBCPPU() && gbc.mapTile) {
    const isHud = y >= VIEW_H;
    const isOverlay = gameOver || shop || paused;
    const map = (isHud || isOverlay) ? 1 : 0;
    const r = isHud ? (y - VIEW_H) >> 3 : y >> 3;
    const c = x >> 3;
    if (r >= 0 && r < 32 && c >= 0 && c < 32) {
      const mi = r * 32 + c;
      gbc.mapTile[map][mi] = isHud && !TEXT_SLOT.has(id) ? hudTileId(id) : id;
      gbc.mapAttr[map][mi] = TEXT_SLOT.has(id) ? 0x0b : isHud ? 0x08 : 3;
    }
    return;
  }
  if (TEXT_SLOT.has(id)) ctx.drawImage(assets.textBuffer, TEXT_SLOT.get(id) * 8, 0, 8, 8, x, y, 8, 8);
  else {
    const pickup = id === PICKUP.heart || id === PICKUP.coin || id === PICKUP.mana ||
      id === PICKUP.clock || id === PICKUP.teleport;
    ctx.drawImage(pickup ? assets.pickupTileset : assets.tilesetImage,
      (id % 32) * 8, ((id / 32) | 0) * 8, 8, 8, x, y, 8, 8);
  }
}

let hudTop;
const HUD_VRAM_FIRST = 96;
const HUD_TILE_IDS = [80, 81, 103, 104, 105, 119, 120,
  ...Array.from({ length: 26 }, (_, i) => 125 + i),
  HUD_GLYPHS.heart, HUD_GLYPHS.coin, HUD_GLYPHS.mana, HUD_GLYPHS.crystal];
const HUD_TILES = new Map(HUD_TILE_IDS.map((id, i) => [id, HUD_VRAM_FIRST + i]));
const HUD_IMAGE_TILES = new Map();

function hudTileId(id) {
  const legacy = { 152: HUD_GLYPHS.heart, 153: HUD_GLYPHS.coin, 154: HUD_GLYPHS.mana, 155: HUD_GLYPHS.crystal };
  const tile = HUD_TILES.get(legacy[id] ?? id);
  if (tile === undefined) throw new Error(`Tile ${id} no reservado para el HUD`);
  return tile;
}

function initHud() {
  const atlas = assets.biomeTilesets[0];
  hudTop = document.createElement("canvas");
  hudTop.width = hudTop.height = 8;
  const topCtx = hudTop.getContext("2d");
  for (let x = 0; x < 8; x++)
    topCtx.drawImage(atlas, (142 % 32) * 8 + 7, (142 >> 5) * 8, 1, 8, x, 0, 1, 8);

  HUD_IMAGE_TILES.clear();
  HUD_IMAGE_BY_TILE.clear();
  hudAbilityImageTiles = {};
  hudHourglassImages = [];
  hudAbilityImageBytes = new WeakMap();
  const hudSheet = getImagePixels(assets.hudTilesImage);
  if (!hudSheet || hudSheet.width < 96 || hudSheet.height < 48)
    throw new Error("No se pudo leer assets/Tiles_HUD.PNG");
  hudIconRgbPalette = readHudIconPalette(hudSheet);
  hudFontBuffer = document.createElement("canvas");
  hudFontBuffer.width = TEXT_TILES * 8;
  hudFontBuffer.height = 16;
  hudFontBufferCtx = hudFontBuffer.getContext("2d");

  const firstImage = HUD_VRAM_FIRST + HUD_TILE_IDS.length;
  registerHudImage(hudTop, firstImage);
  for (let row = 0; row < 3; row++) for (let col = 0; col < 10; col++) {
    const tileIndex = row * 10 + col;
    const image = makeHudSheetTile(hudSheet, (col + 2) * 8, 24 + row * 8);
    registerHudImage(image, HUD_DECOR_VRAM_IDS[tileIndex]);
  }
  for (let col = 0; col < HUD_EXTRA_DECOR_VRAM_IDS.length; col++) {
    const image = makeHudSheetTile(hudSheet, col * 8, 24);
    registerHudImage(image, HUD_EXTRA_DECOR_VRAM_IDS[col]);
  }
  for (const [ability, variants] of Object.entries(HUD_ABILITY_ART)) {
    hudAbilityImageTiles[ability] = {};
    for (const [state, rows] of Object.entries(variants)) {
      hudAbilityImageTiles[ability][state] = Array.from({ length: 4 }, (_, part) =>
        makeHudArtTile(rows, (part % 2) * 8, (part >> 1) * 8));
    }
    const sourceX = ability === "power" ? 64 : 80;
    hudAbilityImageTiles[ability].ready = Array.from({ length: 4 }, (_, part) =>
      makeHudSheetTile(hudSheet, sourceX + (part % 2) * 8, (part >> 1) * 8));
    for (const state of ["inactive", "ready"]) {
      for (const image of hudAbilityImageTiles[ability][state]) {
        HUD_ICON_IMAGE_SET.add(image);
        hudAbilityImageBytes.set(image, convertHudIconTo2bpp(image.pixels, 8, 0, 0));
      }
    }
  }
  for (let state = 0; state < 7; state++) {
    const image = makeHudSheetTile(hudSheet, state * 8, 0);
    hudHourglassImages.push(image);
    HUD_ICON_IMAGE_SET.add(image);
    registerHudImage(image, HUD_HOURGLASS_TILES + state);
  }

  if (!getImagePixels(assets.font6Image)) throw new Error("No se pudo leer assets/font_6x6.png");

  if (hasGBC() && gbc.vram) {
    const atlasPixels = getImagePixels(atlas);
    if (!atlasPixels) throw new Error("No se pudieron leer los tiles del HUD");
    for (const [id, tid] of HUD_TILES) {
      const bytes = convert8x8To2bpp(atlasPixels.pixels, atlasPixels.width, (id % 32) * 8, (id >> 5) * 8, false);
      gbc.vram[1].set(bytes, tid * 16);
    }
    for (const [cv, tid] of HUD_IMAGE_TILES) {
      const pObj = getImagePixels(cv);
      if (!pObj) throw new Error("No se pudo leer una imagen del HUD");
      const tile = HUD_ICON_IMAGE_SET.has(cv)
        ? convertHudIconTo2bpp(pObj.pixels, 8, 0, 0)
        : convert8x8To2bpp(pObj.pixels, 8, 0, 0, false);
      gbc.vram[1].set(tile, tid * 16);
    }
    gbc.vram[1].set(new Uint8Array(16).fill(0xff), HUD_DARK_TILE_ID * 16);
  }
}

function registerHudImage(image, tileId) {
  HUD_IMAGE_TILES.set(image, tileId);
  HUD_IMAGE_BY_TILE.set(tileId, image);
}

function makeHudArtTile(rows, startX, startY) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 8;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(8, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const color = hudIconRgbPalette[Number(rows[startY + y][startX + x])];
    const i = (y * 8 + x) * 4;
    image.data[i] = color[0];
    image.data[i + 1] = color[1];
    image.data[i + 2] = color[2];
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  canvas.pixels = image.data;
  return canvas;
}

function readHudIconPalette(source) {
  const colors = new Map();
  for (let y = 0; y < 16; y++) for (let x = 64; x < 96; x++) {
    const i = (y * source.width + x) * 4;
    if (source.pixels[i + 3] < 64) continue;
    const rgb = [source.pixels[i], source.pixels[i + 1], source.pixels[i + 2]];
    colors.set(rgb.join(","), rgb);
  }
  const palette = [...colors.values()].sort((a, b) =>
    (a[0] * 299 + a[1] * 587 + a[2] * 114) - (b[0] * 299 + b[1] * 587 + b[2] * 114));
  if (palette.length !== 4) throw new Error(`Los iconos activos del HUD deben usar 4 colores; tienen ${palette.length}`);
  return palette;
}

function makeHudSheetTile(source, sx, sy) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 8;
  const ctx = canvas.getContext("2d");
  const tile = ctx.createImageData(8, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const from = ((sy + y) * source.width + sx + x) * 4;
    const to = (y * 8 + x) * 4;
    tile.data.set(source.pixels.subarray(from, from + 4), to);
  }
  ctx.putImageData(tile, 0, 0);
  canvas.pixels = tile.data;
  return canvas;
}

function hudFontTokens(text) {
  const source = textNorm(text).toUpperCase();
  const tokens = [];
  for (let i = 0; i < source.length;) {
    const token = source.startsWith("LV", i) ? "LV" : source[i] === " " ? "space" : source[i];
    if (!HUD_FONT_GLYPHS[token]) throw new Error(`Glifo no disponible en el HUD: ${token}`);
    tokens.push(token);
    i += token === "LV" ? 2 : 1;
  }
  return tokens;
}

function drawHudFontTokens(ctx, tokens, x, y, colorMode = "textPalette", compact = false) {
  const advance = (token) => HUD_FONT_GLYPHS[token].advance -
    (compact && HUD_FONT_GLYPHS[token].width > 0 ? 1 : 0);
  const width = tokens.reduce((sum, token) => sum + advance(token), 0);
  if (!hasGBCPPU() || !gbc.mapTile || !hudFontBufferCtx) {
    if (colorMode === "textSecondary" || colorMode === "textDim") {
      hudFontBufferCtx.clearRect(0, 0, width, 8);
      let pen = 0;
      for (const token of tokens) {
        const glyph = HUD_FONT_GLYPHS[token], sx = (glyph.source % 8) * 8, sy = (glyph.source >> 3) * 8;
        if (glyph.width) hudFontBufferCtx.drawImage(assets.font6Image, sx, sy, glyph.width, 8, pen, 0, glyph.width, 8);
        pen += advance(token);
      }
      const previousComposite = hudFontBufferCtx.globalCompositeOperation;
      hudFontBufferCtx.globalCompositeOperation = "source-in";
      hudFontBufferCtx.fillStyle = colorMode === "textDim" ? "rgb(42, 78, 25)" : "rgb(85, 116, 42)";
      hudFontBufferCtx.fillRect(0, 0, width, 8);
      hudFontBufferCtx.globalCompositeOperation = previousComposite || "source-over";
      ctx.drawImage(hudFontBuffer, 0, 0, width, 8, x, y, width, 8);
    } else {
      let pen = 0;
      for (const token of tokens) {
        const glyph = HUD_FONT_GLYPHS[token], sx = (glyph.source % 8) * 8, sy = (glyph.source >> 3) * 8;
        if (glyph.width) ctx.drawImage(assets.font6Image, sx, sy, glyph.width, 8, x + pen, y, glyph.width, 8);
        pen += advance(token);
      }
    }
    return;
  }
  const offsetX = x & 7, offsetY = y & 7;
  const tileCountX = Math.ceil((offsetX + width) / 8);
  const tileCountY = Math.ceil((offsetY + 8) / 8);
  const tileCount = tileCountX * tileCountY;
  const fullScreenOverlay = !!(
    (typeof gameOver !== "undefined" && gameOver) ||
    (typeof paused !== "undefined" && paused) ||
    (typeof shop !== "undefined" && shop)
  );
  const slotLimit = fullScreenOverlay ? TEXT_TILES : TEXT_BASE_TILES;
  if (hudFontSlotCursor + tileCount > slotLimit) throw new Error("El texto de pantalla excede los tiles reservados");
  hudFontBufferCtx.clearRect(0, 0, tileCountX * 8, tileCountY * 8);
  let pen = offsetX;
  for (const token of tokens) {
    const glyph = HUD_FONT_GLYPHS[token], sx = (glyph.source % 8) * 8, sy = (glyph.source >> 3) * 8;
    if (glyph.width) hudFontBufferCtx.drawImage(assets.font6Image, sx, sy, glyph.width, 8, pen, offsetY, glyph.width, 8);
    pen += advance(token);
  }
  const pixels = hudFontBufferCtx.getImageData(0, 0, tileCountX * 8, tileCountY * 8).data;
  const col = x >> 3, row = (fullScreenOverlay ? y : y - VIEW_H) >> 3;
  const maxRows = fullScreenOverlay ? GBC_H >> 3 : HUD_H >> 3;
  for (let tileY = 0; tileY < tileCountY; tileY++) for (let tileX = 0; tileX < tileCountX; tileX++) {
    const mapRow = row + tileY, mapCol = col + tileX;
    const mapIndex = mapRow * 32 + mapCol;
    if (mapRow < 0 || mapRow >= maxRows || mapCol < 0 || mapCol >= 20) continue;

    const existingTile = gbc.mapTile[1][mapIndex];
    if (!fullScreenOverlay && offsetY > 0 && tileY === 0 && HUD_ABILITY_BOTTOM_VRAM_TILES.has(existingTile)) {
      const tileBytes = gbc.vram[1].slice(existingTile * 16, existingTile * 16 + 16);
      const textBytes = convert8x8To2bpp(pixels, tileCountX * 8, tileX * 8, tileY * 8, "iconText");
      for (let glyphX = 0; glyphX < 8; glyphX++) {
        const pixelIndex = (tileY * 8 + 7) * tileCountX * 8 + tileX * 8 + glyphX;
        if (pixels[pixelIndex * 4 + 3] < 64) continue;
        const mask = 1 << (7 - glyphX);
        tileBytes[14] = (tileBytes[14] & ~mask) | (textBytes[14] & mask);
        tileBytes[15] = (tileBytes[15] & ~mask) | (textBytes[15] & mask);
      }
      gbc.vram[1].set(tileBytes, existingTile * 16);
      continue;
    }

    const tileId = TEXT_IDS[hudFontSlotCursor++];
    const conversionMode = colorMode === "textDim" ? "textPalette" : colorMode;
    gbc.vram[1].set(convert8x8To2bpp(pixels, tileCountX * 8, tileX * 8, tileY * 8, conversionMode), tileId * 16);
    gbc.mapTile[1][mapIndex] = tileId;
    gbc.mapAttr[1][mapIndex] = (colorMode === "textDim" ? 0x08 : 0x0b);
  }
}

function drawHudFontText(ctx, text, x, y, colorMode = "textPalette", compact = false) {
  drawHudFontTokens(ctx, hudFontTokens(text), x, y, colorMode, compact);
}

function drawHudFontField(ctx, text, x, y, maxCharacters, colorMode = "textPalette") {
  const tokens = hudFontTokens(text);
  if (tokens.length > maxCharacters) throw new Error("El valor excede el ancho de su campo del HUD");
  const fieldEnd = x + maxCharacters * 7;
  for (let tileX = (x >> 3) * 8; tileX < fieldEnd; tileX += 8)
    drawHudDarkTile(ctx, tileX, y);
  drawHudFontText(ctx, text, x, y, colorMode);
}

function drawHudFontIconField(ctx, icon, text, x, y, maxCharacters) {
  const valueTokens = hudFontTokens(text);
  if (valueTokens.length > maxCharacters) throw new Error("El valor excede el ancho de su campo del HUD");
  const fieldX = x + HUD_FONT_GLYPHS[icon].advance;
  const fieldEnd = fieldX + maxCharacters * 7;
  for (let tileX = (fieldX >> 3) * 8; tileX < fieldEnd; tileX += 8)
    drawHudDarkTile(ctx, tileX, y);
  drawHudFontTokens(ctx, [icon, ...valueTokens], x, y);
}

function drawHudFontLabeledField(ctx, label, text, x, y, maxCharacters) {
  const labelWidth = hudFontTokens(label).reduce((width, token) => width + HUD_FONT_GLYPHS[token].advance, 0);
  const fieldX = x + labelWidth;
  const fieldEnd = fieldX + maxCharacters * 7;
  if (hudFontTokens(text).length > maxCharacters) throw new Error("El valor excede el ancho de su campo del HUD");
  for (let tileX = (fieldX >> 3) * 8; tileX < fieldEnd; tileX += 8)
    drawHudDarkTile(ctx, tileX, y);
  drawHudFontText(ctx, label + text, x, y, "textSecondary");
}

function drawHudDarkTile(ctx, x, y) {
  const col = x >> 3, row = (y - VIEW_H) >> 3;
  if (row >= 0 && row < 3 && col >= 0 && col < 20 &&
      HUD_KEEP_DECOR_MAP_CELLS.has(row * 32 + col)) return;
  if (screen === "game" && hasGBCPPU() && gbc.mapTile) {
    if (row >= 0 && row < 3 && col >= 0 && col < 20) {
      const mapIndex = row * 32 + col;
      if (HUD_ABILITY_BOTTOM_VRAM_TILES.has(gbc.mapTile[1][mapIndex])) return;
      gbc.mapTile[1][mapIndex] = HUD_DARK_TILE_ID;
      gbc.mapAttr[1][mapIndex] = 0x08;
    }
    return;
  }
  const [r, g, b] = hudIconRgbPalette[0];
  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  ctx.fillRect(x, y, 8, 8);
}

function drawHudFontGlyph(ctx, name, x, y) {
  const token = name === "heart" ? "heart" : name === "coin" ? "coin" : name;
  if (!HUD_FONT_GLYPHS[token]) throw new Error(`Icono de HUD no disponible: ${name}`);
  drawHudFontTokens(ctx, [token], x, y);
}

function drawHudAbilityIcon(ctx, ability, ready, x, y) {
  const states = hudAbilityImageTiles[ability];
  if (!states) throw new Error(`Habilidad de HUD no disponible: ${ability}`);
  const images = states[ready ? "ready" : "inactive"];
  const tileIds = HUD_ABILITY_VRAM_TILES[ability];
  for (let part = 0; part < 4; part++) {
    const image = images[part], px = x + (part % 2) * 8, py = y + (part >> 1) * 8;
    if (screen === "game" && hasGBCPPU() && gbc.mapTile) {
      const tileId = tileIds[part], mapIndex = ((py - VIEW_H) >> 3) * 32 + (px >> 3);
      gbc.vram[1].set(hudAbilityImageBytes.get(image), tileId * 16);
      gbc.mapTile[1][mapIndex] = tileId;
      gbc.mapAttr[1][mapIndex] = 0x0d;
    } else {
      ctx.drawImage(image, 0, 0, 8, 8, px, py, 8, 8);
    }
  }
}

function campaignHudClock() {
  if (typeof storyModeActive !== "function" || !storyModeActive() ||
      typeof campaignTimeRemaining !== "number" || typeof CAMPAIGN_TIME_LIMIT_FRAMES !== "number") return null;
  const total = CAMPAIGN_TIME_LIMIT_FRAMES;
  const remaining = Math.max(0, campaignTimeRemaining);
  const elapsed = Math.max(0, total - remaining);
  const seconds = Math.ceil(remaining / 59.73);
  const minutes = Math.floor(seconds / 60);
  const text = `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
  const state = Math.min(6, Math.floor(elapsed * 7 / total));
  const blinkRate = remaining <= 10 * 59.73 ? 2 : remaining <= 60 * 59.73 ? 1 : 0;
  const visible = !blinkRate || (Math.floor(elapsed / (59.73 / (blinkRate * 2))) & 1) === 0;
  return { text, state, visible };
}

function drawHudImage(ctx, image, sx, sy, x, y, attr = 0) {
  if (screen === "game" && hasGBCPPU() && gbc.mapTile) {
    const tileId = HUD_IMAGE_TILES.get(image);
    if (tileId === undefined) throw new Error("Imagen del HUD no reservada en VRAM");
    const palette = HUD_ICON_IMAGE_SET.has(image) ? 0x05 : 0;
    const c = x >> 3, r = (y - VIEW_H) >> 3;
    if (r >= 0 && r < 3 && c >= 0 && c < 20) {
      const mi = r * 32 + c;
      gbc.mapTile[1][mi] = tileId;
      gbc.mapAttr[1][mi] = attr | palette | 0x08;
    }
    return;
  }
  if (!attr) { ctx.drawImage(image, sx, sy, 8, 8, x, y, 8, 8); return; }
  ctx.save();
  ctx.translate(x + 4, y + 4);
  ctx.scale(attr & 0x20 ? -1 : 1, attr & 0x40 ? -1 : 1);
  ctx.drawImage(image, sx, sy, 8, 8, -4, -4, 8, 8);
  ctx.restore();
}

function drawHudTile(ctx, id, x, y, attr = 0) {
  if (hasGBCPPU() && gbc.mapTile) {
    const c = x >> 3, r = (y - VIEW_H) >> 3;
    if (r >= 0 && r < 3 && c >= 0 && c < 20) {
      const mi = r * 32 + c;
      gbc.mapTile[1][mi] = hudTileId(id);
      gbc.mapAttr[1][mi] = attr | 0x08;
    }
    return;
  }
  drawHudImage(ctx, assets.biomeTilesets[0], (id % 32) * 8, (id >> 5) * 8, x, y, attr);
}

function drawHudNumber(ctx, value, x, y, width) {
  const text = String(value);
  const scale = Math.min(1, width / (text.length * 8));
  if (hasGBCPPU() && gbc.mapTile) {
    const cStart = (x + width - text.length * 8 * scale) >> 3;
    const r = (y - VIEW_H) >> 3;
    for (let i = 0; i < text.length; i++) {
      const d = Number(text[i]);
      const tileId = GLYPH_DIGIT0 + (d === 0 ? 10 : d);
      const mi = r * 32 + (cStart + i);
      if (mi >= 0 && mi < 1024) {
        gbc.mapTile[1][mi] = hudTileId(tileId);
        gbc.mapAttr[1][mi] = 0x08;
      }
    }
    return;
  }
  ctx.save();
  ctx.translate(x + width - text.length * 8 * scale, y);
  ctx.scale(scale, 1);
  for (let i = 0; i < text.length; i++) {
    const d = Number(text[i]);
    drawHudTile(ctx, GLYPH_DIGIT0 + (d === 0 ? 10 : d), i * 8, 0);
  }
  ctx.restore();
}

function drawHud(ctx) {
  const top = VIEW_H;
  if (!hasGBCPPU()) {
    ctx.fillStyle = "#0f380f";
    ctx.fillRect(0, top, GBC_W, HUD_H);
  }
  for (let x = 1; x < 19; x++) {
    drawHudImage(ctx, hudTop, 0, 0, x * 8, top);
    drawHudTile(ctx, 146, x * 8, top + 8);
    drawHudTile(ctx, 149, x * 8, top + 16);
  }
  drawHudTile(ctx, 142, 0, top);
  drawHudTile(ctx, 142, 152, top, 0x20);
  drawHudTile(ctx, 145, 0, top + 8);
  drawHudTile(ctx, 145, 152, top + 8, 0x20);
  drawHudTile(ctx, 148, 0, top + 16);
  drawHudTile(ctx, 148, 152, top + 16, 0x20);
  for (let row = 0; row < 3; row++) for (let col = 0; col < 10; col++) {
    const tileId = HUD_DECOR_VRAM_IDS[row * 10 + col];
    const image = HUD_IMAGE_BY_TILE.get(tileId);
    if (!image) throw new Error("Falta un tile decorativo del HUD");
    drawHudImage(ctx, image, 0, 0, 48 + col * 8, top + row * 8);
  }
  for (let col = 0; col < HUD_EXTRA_DECOR_VRAM_IDS.length; col++) {
    const image = HUD_IMAGE_BY_TILE.get(HUD_EXTRA_DECOR_VRAM_IDS[col]);
    if (!image) throw new Error("Falta un tile decorativo del HUD");
    drawHudImage(ctx, image, 0, 0, 32 + col * 8, top);
  }
  const active = players.filter((p) => p.active);
  if (!active.length) return;
  if (hasGBCPPU()) {
    textFrameCache.clear();
    textSlotCursor = 0;
  }
  hudFontSlotCursor = 0;
  const p = active[Math.floor(frame / 180) % active.length];
  const hp = Math.min(99, Math.max(0, Math.floor(p.hp)));
  const hpMax = Math.min(99, Math.max(1, Math.floor(maxHp(p))));
  const coins = Math.min(999999, Math.max(0, Math.floor(p.coins)));
  const campaign = typeof storyModeActive === "function" && storyModeActive() &&
    typeof currentCampaign === "function" ? currentCampaign() : null;
  const levelMax = campaign ? campaign.levels.length : 16;
  const currentLevel = Math.min(levelMax, Math.max(1, typeof level === "number" ? level : 1));

  drawHudFontIconField(ctx, "heart", `${hp}/${hpMax}`, 4, top, 5);
  drawHudFontIconField(ctx, "coin", String(coins), 4, top + 8, 6);
  drawHudFontLabeledField(ctx, "LV", `${currentLevel}/${levelMax}`, 4, top + 16, 5);

  const clock = campaignHudClock();
  if (clock) {
    if (clock.visible) {
      drawHudImage(ctx, hudHourglassImages[clock.state], 0, 0, 64, top + 8, 0x05);
      drawHudFontField(ctx, clock.text, 73, top + 8, 5);
    }
    drawHudImage(ctx, HUD_IMAGE_BY_TILE.get(HUD_DECOR_VRAM_IDS[11]), 0, 0, 104, top + 8, 0x20);
  }

  const ultCharges = Math.max(0, Math.min(9, Math.floor(Number.isFinite(p.ultCharges) ? p.ultCharges : 0)));
  const ultCooldown = Math.max(0, Number.isFinite(p.ultCooldown) ? p.ultCooldown : 0);
  const powerReady = ultCharges > 0;
  const powerText = ultCharges > 1 ? `X${ultCharges}` :
    powerReady ? "X1" : String(Math.min(99, Math.ceil(ultCooldown / 59.73)));
  const cooldown = Number.isFinite(p.tpCooldown) ? Math.max(0, p.tpCooldown) : 0;
  const moveCharges = Number.isFinite(p.tpCharges) ? Math.max(0, Math.min(9, Math.floor(p.tpCharges))) : 0;
  const moveReady = cooldown === 0 || moveCharges > 0;
  const moveText = moveCharges > 1 ? `X${moveCharges}` :
    moveReady ? "X1" : String(Math.min(99, Math.ceil(cooldown / 60)));
  drawHudAbilityIcon(ctx, "power", powerReady, 128, top);
  drawHudAbilityIcon(ctx, "move", moveReady, 144, top);
  drawHudFontField(ctx, powerText, 128, top + 15, 2);
  drawHudFontField(ctx, moveText, 144, top + 15, 2);
}

function enemySpriteY(e) {
  return (e.y >> 8) - cam.y - enemySpriteOffset(e);
}

const enemyFrameBottoms = new Map();

function initEnemyFrameBottoms() {
  enemyFrameBottoms.clear();
  for (const type of Object.values(CFG.enemyTypes)) {
    const img = assets[type.sprite];
    if (!img) throw new Error(`Falta la imagen del enemigo ${type.sprite}`);
    const cv = document.createElement("canvas");
    cv.width = img.width;
    cv.height = img.height;
    const ctx = cv.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const size = type.size, bottoms = new Map();
    for (let sy = 0; sy + size <= cv.height; sy += size) {
      for (let sx = 0; sx + size <= cv.width; sx += size) {
        let bottom = -1;
        for (let y = size - 1; y >= 0 && bottom < 0; y--) {
          for (let x = 0; x < size; x++) {
            if (pixels[((sy + y) * cv.width + sx + x) * 4 + 3] !== 0) { bottom = y; break; }
          }
        }
        bottoms.set(`${sx},${sy}`, bottom);
      }
    }
    enemyFrameBottoms.set(`${type.sprite}:${size}`, bottoms);
  }
}

function enemySpriteFrame(e) {
  const frameIndex = e.moving ? ((e.animT / CFG.enemyAnimFrames) | 0) & 1 : 0;
  const sx = e.sheet === "flap" ? (((frame >> 1) + (e.id || 0)) & 1) * 8 : e.dir * e.size;
  const sy = e.sheet === "flap" ? 0 : frameIndex * e.size;
  const bottoms = enemyFrameBottoms.get(`${e.sprite}:${e.size}`);
  const bottom = bottoms && bottoms.get(`${sx},${sy}`);
  if (bottom === undefined) throw new Error(`Fotograma enemigo no valido: ${e.sprite} (${sx}, ${sy})`);
  return { sx, sy, bottom };
}

// ------------------------------------------------------------ Renderizado
function render() {
  const ctx = hasGBC() ? gbc.ctx : null;
  if (screen !== "game") {
    if (ctx) {
      ctx.clearRect(0, 0, GBC_W, GBC_H);
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, GBC_W, GBC_H);
      const draw = { splash: drawSplash, raiders: drawRoster, sheet: drawSheet, settings: drawSettings, about: drawAbout,
        cinematic: drawCinematic }[screen] || drawSelect;
      draw(ctx);
    }
    const infoEl = document.getElementById("info");
    if (infoEl) {
      infoEl.textContent = tr({ splash: "hintSplash", raiders: "hintRaiders", sheet: "hintSheet", settings: "hintSettings", about: "hintAbout" }[screen] || (multiplayer ? "hintSelectMulti" : "hintSelectSingle"));
    }
    return;
  }

  if (hasGBCPPU()) {
    renderGBC();
    debugExitOverlay(gbc.ctx);
    drawCityTransition(gbc.ctx);
    return;
  }

  renderFallback(ctx);
  debugExitOverlay(ctx);
  drawCityTransition(ctx);
}

function debugExitOverlay(ctx) {
  const infoEl = document.getElementById("debug-info");
  if (!window.DEBUG_OVERLAY || screen !== "game") {
    if (infoEl) infoEl.hidden = true;
    return;
  }

  const end = levelLogic && levelLogic.end;
  ctx.save();
  ctx.fillStyle = "#f00";
  for (const p of players) {
    if (!p.active || p.hp <= 0) continue;
    const cx = (p.x >> 8) + 8 - cam.x, cy = (p.y >> 8) + 8 - cam.y;
    ctx.fillRect(cx, cy, 1, 1);
  }
  if (end) {
    ctx.strokeStyle = "#f00";
    ctx.lineWidth = 1;
    ctx.strokeRect(end[0] - cam.x, end[1] - cam.y, end[2], end[3]);
  }
  ctx.restore();

  if (!infoEl) return;
  const endText = end ? `END x=${end[0]} y=${end[1]} w=${end[2]} h=${end[3]}` : "END ausente";
  const playerText = players.filter((p) => p.active).map((p) => {
    const x = p.x >> 8, y = p.y >> 8, cx = x + 8, cy = y + 8;
    const inside = end && cx >= end[0] && cx < end[0] + end[2] && cy >= end[1] && cy < end[1] + end[3];
    return `J${p.id + 1} pos=${x},${y} centro=${cx},${cy} dentroEND=${inside ? "SI" : "NO"}`;
  });
  const spawnText = spawnPoints.length
    ? spawnPoints.map((p) => `${p.type || "?"}: oleada ${p.wave}/${p.limit} pendientes=${p.pending}`).join(" | ")
    : "sin spawners";
  infoEl.hidden = false;
  infoEl.textContent = `${endText}\n${playerText.join("\n")}\n${spawnText}\nobjetivo=${typeof storyObjectiveComplete === "function" ? (storyObjectiveComplete() ? "COMPLETO" : "PENDIENTE") : "n/d"}`;
}

function drawCityTransition(ctx) {
  if (typeof mapTransition === "undefined" || !mapTransition) return;
  const progress = Math.min(1, mapTransition.age / mapTransition.duration);
  // Guardamos el frame del mapa nuevo y desplazamos ambas escenas en sentidos
  // opuestos. Asi la transicion es un scroll visible, no un simple fundido o
  // un salto entre camaras.
  if (!mapTransition.frameSnapshot) {
    mapTransition.frameSnapshot = document.createElement("canvas");
    mapTransition.frameSnapshot.width = GBC_W;
    mapTransition.frameSnapshot.height = GBC_H;
    mapTransition.frameSnapshot.getContext("2d").drawImage(ctx.canvas, 0, 0);
  }
  const oldX = -mapTransition.dx * Math.round(progress * GBC_W);
  const oldY = -mapTransition.dy * Math.round(progress * VIEW_H);
  const newX = mapTransition.dx * Math.round((1 - progress) * GBC_W);
  const newY = mapTransition.dy * Math.round((1 - progress) * VIEW_H);
  ctx.save();
  ctx.clearRect(0, 0, GBC_W, VIEW_H);
  ctx.drawImage(mapTransition.snapshot, oldX, oldY);
  ctx.drawImage(mapTransition.frameSnapshot, newX, newY);
  ctx.restore();
}

function renderGBC() {
  textFrameCache = new Map();
  textSlotCursor = 0;
  TEXT_SLOT.clear();
  setupGBCPalettes();
  ensureTilesetLoaded();
  initFixedSpritesVram();

  const shakeX = wallShake > 0 ? (wallShake & 1 ? -1 : 1) : 0;
  gbc.scx = (cam.x - shakeX) & 255;
  gbc.scy = cam.y & 255;

  gbc.clearOam();
  let oamIdx = 0;

  const hitCells = new Set();
  for (const b of luckyBoxes) {
    if (!b.alive || !(b.hit > 0)) continue;
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) hitCells.add((b.ty + r) * MAP_W + b.tx + c);
  }
  const flashed = (idx) => hitCells.has(idx) || barrierHit.has(idx) || blasts.has(idx);

  // 1. Capa de fondo y items en gbc.mapTile[0] / gbc.mapAttr[0]
  const specialCellMap = new Map();
  for (const p of players) {
    if (!p.active || p.hp <= 0 || !p.sp) continue;
    const aiming = p.sp.state === "aim";
    if (!aiming && (p.sp.state !== "active" || p.sp.instant)) continue;
    const explosionId = 156 + Math.floor(p.sp.t / CFG.specialExplosionFrameTicks) % 4;
    for (const cell of specialMarkerCells(p.sp)) {
      specialCellMap.set(cell.ty * MAP_W + cell.tx, { id: aiming ? cell.id : explosionId, attr: aiming ? cell.attr : 0 });
    }
  }
  for (const effect of specialExplosions) {
    const id = 156 + Math.floor(effect.age / CFG.specialExplosionFrameTicks);
    for (const cell of effect.cells) {
      if (specialFloor(cell.tx, cell.ty)) {
        specialCellMap.set(cell.ty * MAP_W + cell.tx, { id, attr: 0 });
      }
    }
  }

  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const idx = ty * MAP_W + tx;
      const mi = ty * 32 + tx;
      const isFlashed = flashed(idx);
      const spec = specialCellMap.get(idx);

      let tid, attr;
      if (spec) {
        tid = urbanDirectTileId(spec.id);
        attr = spec.attr || 0;
      } else if (itemsLayer[idx] >= 0 && !coinWaiting(idx) &&
        (itemsLayer[idx] === PICKUP.coin || !LUCKY_DROPS.includes(itemsLayer[idx]))) {
        tid = URBAN_ALERT_TILE_IDS.has(itemsLayer[idx]) ? urbanDirectTileId(itemsLayer[idx]) : itemsLayer[idx];
        attr = itemsAttrs[idx] || 0;
      } else {
        tid = fondoLayer[idx];
        attr = fondoAttrs[idx] || 0;
      }

      const pal = isFlashed ? 1 : (attr & 7);
      gbc.mapTile[0][mi] = tid >= 0 ? tid : 0;
      gbc.mapAttr[0][mi] = (attr & ~7) | pal;
    }
  }

  // 2. Teleport effects (under player)
  for (const effect of teleportEffects) {
    if (effect.overPlayer) continue;
    const spriteFrame = Math.min(7, effect.age >> 1);
    const tx = effect.x - cam.x + shakeX;
    const ty = effect.y - cam.y;
    const base = 16 + spriteFrame * 4;
    if (oamIdx <= 36) {
      gbc.setSprite(oamIdx++, tx, ty, base + 0, 0x08 | 7);
      gbc.setSprite(oamIdx++, tx + 8, ty, base + 1, 0x08 | 7);
      gbc.setSprite(oamIdx++, tx, ty + 8, base + 2, 0x08 | 7);
      gbc.setSprite(oamIdx++, tx + 8, ty + 8, base + 3, 0x08 | 7);
    }
  }

  // 3. Players
  for (const p of players) {
    if (!p.active || p.hp <= 0) continue;
    if (p.inv > 0 && !(p.hit > 0) && ((frame >> 2) & 1)) continue;
    if (p.reloadT > 0 && ((frame >> 3) & 1)) continue;
    const px = (p.x >> 8) - cam.x + shakeX;
    const py = (p.y >> 8) - cam.y;
    if (p.tp && p.tp.step === 1) continue;
    const spriteColumn = p.pushAnim ? 8 : p.facing;
    const sheet = assets[p.ch.img];
    const baseTile = p.id === 0 ? 0 : 4;
    if (sheet) {
      const tl = getOrCreateSpriteTile(sheet, spriteColumn * 16, p.row * 16, p.hit > 0);
      const tr = getOrCreateSpriteTile(sheet, spriteColumn * 16 + 8, p.row * 16, p.hit > 0);
      const bl = getOrCreateSpriteTile(sheet, spriteColumn * 16, p.row * 16 + 8, p.hit > 0);
      const br = getOrCreateSpriteTile(sheet, spriteColumn * 16 + 8, p.row * 16 + 8, p.hit > 0);
      if (tl) gbc.vram[1].set(tl, baseTile * 16);
      if (tr) gbc.vram[1].set(tr, (baseTile + 1) * 16);
      if (bl) gbc.vram[1].set(bl, (baseTile + 2) * 16);
      if (br) gbc.vram[1].set(br, (baseTile + 3) * 16);
    }
    let attr = 0x08;
    if (p.hit > 0) attr |= 1;
    else attr |= (p.id === 0 ? 0 : 3);

    if (p.pushAnim === "left") {
      attr |= 0x20;
      if (oamIdx <= 36) {
        gbc.setSprite(oamIdx++, px + 8, py, baseTile + 0, attr);
        gbc.setSprite(oamIdx++, px, py, baseTile + 1, attr);
        gbc.setSprite(oamIdx++, px + 8, py + 8, baseTile + 2, attr);
        gbc.setSprite(oamIdx++, px, py + 8, baseTile + 3, attr);
      }
    } else {
      if (oamIdx <= 36) {
        gbc.setSprite(oamIdx++, px, py, baseTile + 0, attr);
        gbc.setSprite(oamIdx++, px + 8, py, baseTile + 1, attr);
        gbc.setSprite(oamIdx++, px, py + 8, baseTile + 2, attr);
        gbc.setSprite(oamIdx++, px + 8, py + 8, baseTile + 3, attr);
      }
    }
  }

  // 4. Teleport effects (over player)
  for (const effect of teleportEffects) {
    if (!effect.overPlayer) continue;
    const spriteFrame = Math.min(7, effect.age >> 1);
    const tx = effect.x - cam.x + shakeX;
    const ty = effect.y - cam.y;
    const base = 16 + spriteFrame * 4;
    if (oamIdx <= 36) {
      gbc.setSprite(oamIdx++, tx, ty, base + 0, 0x08 | 7);
      gbc.setSprite(oamIdx++, tx + 8, ty, base + 1, 0x08 | 7);
      gbc.setSprite(oamIdx++, tx, ty + 8, base + 2, 0x08 | 7);
      gbc.setSprite(oamIdx++, tx + 8, ty + 8, base + 3, 0x08 | 7);
    }
  }

  // 5. Slash
  for (const p of players) {
    if (!p.active || !(p.slash > 0) || !p.slashRect) continue;
    const r = p.slashRect;
    const sx = r.x - cam.x + shakeX;
    const sy = r.y - cam.y;
    if (oamIdx < 40) gbc.setSprite(oamIdx++, sx, sy, 15, 0x08 | 2);
  }

  // 6. Bullets
  for (const b of bullets) {
    const bx = (b.x >> 8) - cam.x + shakeX;
    const by = (b.y >> 8) - cam.y;
    if (oamIdx >= 40) break;
    if (b.beam) {
      gbc.setSprite(oamIdx++, bx - 4, by - 4, 11, 0x08 | 2);
    } else if (b.img && assets[b.img]) {
      const fIdx = (b.bulletFrame ?? 2);
      const big = b.img === "shotBigImage";
      const attr = 0x08 | (big ? 0 : 2) | (b.mirror ? 0x20 : 0);
      gbc.setSprite(oamIdx++, bx - 4, by - 4, (big ? BIG_SHOT_TILE_FIRST : SMALL_SHOT_TILE_FIRST) + fIdx, attr);
    } else {
      gbc.setSprite(oamIdx++, bx - 4, by - 4, 10, 0x08 | 2);
    }
  }

  // 7. Objetos recogibles
  for (let ty = Math.max(0, (cam.y >> 3) - 1); ty <= Math.min(MAP_H - 1, ((cam.y + VIEW_H) >> 3) + 1); ty++) {
    for (let tx = Math.max(0, (cam.x >> 3) - 1); tx <= Math.min(MAP_W - 1, ((cam.x + GBC_W) >> 3) + 1); tx++) {
      const idx = ty * MAP_W + tx;
      const spriteTile = PICKUP_SPRITE_TILES.get(itemsLayer[idx]);
      if (spriteTile === undefined || coinWaiting(idx) || oamIdx >= 40) continue;
      const coin = coinAnim.get(idx);
      const px = tx * 8 - cam.x + shakeX;
      const py = ty * 8 - cam.y - (coin && coin.fall ? 1 : 0);
      gbc.setSprite(oamIdx++, px, py, spriteTile, 0x08 | (itemsAttrs[idx] & 0x60));
    }
  }

  // 8. Enemies (culling + sorting)
  if (selFrame !== frame) {
    selFrame = frame;
    const live = players.filter((p) => p.active && p.hp > 0);
    const cand = [];
    for (const e of enemies) {
      const px = (e.x >> 8) - cam.x + shakeX, py = enemySpriteY(e);
      e.vis = false;
      if (px + e.size <= 0 || px >= GBC_W || py + e.size <= 0 || py >= VIEW_H) { e.hid = 0; continue; }
      let d = Infinity;
      for (const p of live) d = Math.min(d, ((p.x >> 8) - (e.x >> 8)) ** 2 + ((p.y >> 8) - (e.y >> 8)) ** 2);
      e.dist = d;
      cand.push(e);
    }
    const rank = (e) => (e.hid >= 2 ? 0 : e.hid === 1 ? 1 : 2);
    cand.sort((a, b) => rank(a) - rank(b) || a.dist - b.dist);
    // El límite de 10 sprites por línea cuenta también jugadores, balas,
    // pickups y efectos que ya se han escrito en OAM. Antes el culling de
    // enemigos empezaba cada frame con lineCount=0 y aceptaba enemigos que
    // luego hacían superar el límite real del PPU.
    const lineCount = new Map();
    const addLineUsage = (top, height, amount) => {
      const first = Math.max(0, top), last = Math.min(VIEW_H, top + height);
      for (let ly = first; ly < last; ly++) lineCount.set(ly, (lineCount.get(ly) || 0) + amount);
    };
    for (let i = 0; i < oamIdx; i++) addLineUsage(gbc.oam[i * 4] - 16, 8, 1);
    let spriteCount = oamIdx;
    for (const e of cand) {
      const py = enemySpriteY(e);
      const cells = e.size >> 3;
      let ok = spriteCount + cells * cells <= CFG.maxSprites;
      for (let ly = Math.max(0, py); ly < Math.min(VIEW_H, py + e.size) && ok; ly++)
        ok = (lineCount.get(ly) || 0) + cells <= CFG.maxSpritesPerLine;
      if (ok) {
        spriteCount += cells * cells;
        addLineUsage(py, e.size, cells);
        e.vis = true;
        e.hid = 0;
      } else {
        e.hid = (e.hid || 0) + 1;
      }
    }
  }
  const visibleEnemies = [];
  for (const e of enemies) {
    if (!e.vis) continue;
    const sprite = enemySpriteFrame(e);
    if (sprite.bottom < 0) continue;
    visibleEnemies.push({ e, sprite, y: enemySpriteY(e) });
  }
  visibleEnemies.sort((a, b) => a.y + a.sprite.bottom - b.y - b.sprite.bottom);

  let enemyTileCursor = 48;
  const enemyTileLimit = HUD_VRAM_FIRST;
  for (const { e, sprite, y } of visibleEnemies) {
    const ex = (e.x >> 8) - cam.x + shakeX;
    const ey = y;
    const img = assets[e.sprite];
    const attr = 0x08 | (e.hit > 0 ? 5 : 4);
    if (e.size === 8) {
      if (oamIdx < 40 && enemyTileCursor < enemyTileLimit) {
        const tid = enemyTileCursor++;
        const bytes = getOrCreateSpriteTile(img, sprite.sx, sprite.sy, e.hit > 0);
        if (!bytes) continue;
        gbc.vram[1].set(bytes, tid * 16);
        gbc.setSprite(oamIdx++, ex, ey, tid, attr);
      }
    } else if (e.size === 16) {
      if (oamIdx <= 36 && enemyTileCursor <= enemyTileLimit - 4) {
        const tid = enemyTileCursor;
        enemyTileCursor += 4;
        const tl = getOrCreateSpriteTile(img, sprite.sx, sprite.sy, e.hit > 0);
        const tr = getOrCreateSpriteTile(img, sprite.sx + 8, sprite.sy, e.hit > 0);
        const bl = getOrCreateSpriteTile(img, sprite.sx, sprite.sy + 8, e.hit > 0);
        const br = getOrCreateSpriteTile(img, sprite.sx + 8, sprite.sy + 8, e.hit > 0);
        if (!tl || !tr || !bl || !br) continue;
        gbc.vram[1].set(tl, tid * 16);
        gbc.vram[1].set(tr, (tid + 1) * 16);
        gbc.vram[1].set(bl, (tid + 2) * 16);
        gbc.vram[1].set(br, (tid + 3) * 16);
        gbc.setSprite(oamIdx++, ex, ey, tid + 0, attr);
        gbc.setSprite(oamIdx++, ex + 8, ey, tid + 1, attr);
        gbc.setSprite(oamIdx++, ex, ey + 8, tid + 2, attr);
        gbc.setSprite(oamIdx++, ex + 8, ey + 8, tid + 3, attr);
      }
    }
  }

  // 8. Enemy death effects
  for (const effect of enemyDeathEffects) {
    const offset = (effect.size - 8) >> 1;
    const dx = (effect.x >> 8) - cam.x + shakeX + offset;
    const dy = enemySpriteY(effect) + offset;
    if (oamIdx < 40) gbc.setSprite(oamIdx++, dx, dy, 9, 0x08 | 6);
  }

  // 9. Reload icon
  if ((frame >> 3) & 1) {
    for (const p of players) {
      if (p.active && p.hp > 0 && p.reloadT > 0) {
        const rx = (p.x >> 8) - cam.x + shakeX + 4;
        const ry = (p.y >> 8) - cam.y + 4;
        if (oamIdx < 40) gbc.setSprite(oamIdx++, rx, ry, 8, 0x08);
      }
    }
  }

  // 10. Window Layer (HUD / Overlays)
  if (gameOver) {
    gbc.lcdc.winOn = true;
    gbc.wx = 7;
    gbc.wy = 0;
    gbc.mapTile[1].fill(49);
    gbc.mapAttr[1].fill(2);
    drawGameOver(gbc.ctx);
  } else if (shop) {
    gbc.lcdc.winOn = true;
    gbc.wx = 7;
    gbc.wy = 0;
    gbc.mapTile[1].fill(49);
    gbc.mapAttr[1].fill(2);
    drawShop(gbc.ctx);
  } else if (paused) {
    gbc.lcdc.winOn = true;
    gbc.wx = 7;
    gbc.wy = 0;
    gbc.mapTile[1].fill(49);
    gbc.mapAttr[1].fill(2);
    drawTextCentered(gbc.ctx, "PAUSA", 28);
    ["CONTINUAR", "UPGRADES", "REINICIAR", "SALIR"].forEach((label, i) => {
      const lx = (GBC_W - textWidth(label)) >> 1;
      const ly = 54 + i * 14;
      drawText(gbc.ctx, label, lx, ly);
      if (i === (window.pauseSel || 0)) {
        drawGlyph(gbc.ctx, GLYPH_COIN, lx - 10, ly);
      }
    });
  } else {
    gbc.lcdc.winOn = true;
    gbc.wx = 7;
    gbc.wy = VIEW_H;
    drawHud(gbc.ctx);
  }

  // 11. Ejecutar el mini-PPU de Game Boy Color
  if (shop) gbc.clearOam();
  gbc.renderFrame();

  const status = players.map((p) => p.active ? `J${p.id + 1} HP ${p.hp} $ ${p.coins}` : `J${p.id + 1} -`).join("   ");
  const infoEl = document.getElementById("info");
  if (infoEl) {
    infoEl.textContent = gameOver ? "GAME OVER - Arriba/Abajo elegir, Enter o disparo confirmar" :
      `${paused ? "PAUSA · " : ""}${status}   Oleada ${wave}   Enemigos ${enemies.length}`;
  }
}

function renderFallback(ctx) {
  ctx.clearRect(0, 0, GBC_W, GBC_H);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, GBC_W, GBC_H);

  const shakeX = wallShake > 0 ? (wallShake & 1 ? -1 : 1) : 0;
  const firstTileX = Math.max(0, (cam.x - shakeX) >> 3);
  const lastTileX = Math.min(MAP_W - 1, (cam.x + GBC_W - 1 - shakeX) >> 3);
  const firstTileY = Math.max(0, cam.y >> 3);
  const lastTileY = Math.min(MAP_H - 1, (cam.y + VIEW_H - 1) >> 3);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, GBC_W, VIEW_H);
  ctx.clip();
  ctx.translate(shakeX, 0);

  const hitCells = new Set();
  for (const b of luckyBoxes) {
    if (!b.alive || !(b.hit > 0)) continue;
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) hitCells.add((b.ty + r) * MAP_W + b.tx + c);
  }
  const flashed = (idx) => hitCells.has(idx) || barrierHit.has(idx) || blasts.has(idx);

  // 1. Capa de fondo (fondoLayer)
  for (let ty = firstTileY; ty <= lastTileY; ty++) {
    for (let tx = firstTileX; tx <= lastTileX; tx++) {
      const idx = ty * MAP_W + tx;
      drawMapTile(ctx, tx, ty, fondoLayer[idx], fondoAttrs[idx], blasts.has(idx));
    }
  }

  // 2. Capa de items (itemsLayer) con soporte para offset vertical (tileOffY) y horizontal (tileOffX)
  for (let ty = firstTileY; ty <= lastTileY; ty++) {
    for (let tx = firstTileX; tx <= lastTileX; tx++) {
      const idx = ty * MAP_W + tx;
      if (itemsLayer[idx] < 0 || coinWaiting(idx) ||
          (LUCKY_DROPS.includes(itemsLayer[idx]) && itemsLayer[idx] !== PICKUP.coin)) continue;
      const hasOffX = tileOffX.has(idx);
      const urbanTile = URBAN_ALERT_TILE_IDS.has(itemsLayer[idx]);
      drawMapTile(ctx, tx, ty, itemsLayer[idx], itemsAttrs[idx], flashed(idx), tileOffY.get(idx) || 0,
        hasOffX ? tileOffX.get(idx) : 0, hitCells.has(idx) ? hitImages.luckyTileset : null,
        urbanTile ? assets.biomeTilesets[0] : null);
    }
  }

  for (const p of players) {
    if (!p.active || p.hp <= 0 || !p.sp) continue;
    const aiming = p.sp.state === "aim";
    if (!aiming && (p.sp.state !== "active" || p.sp.instant)) continue;
    const explosionId = 156 + Math.floor(p.sp.t / CFG.specialExplosionFrameTicks) % 4;
    for (const cell of specialMarkerCells(p.sp)) {
      if (cell.tx >= firstTileX && cell.tx <= lastTileX && cell.ty >= firstTileY && cell.ty <= lastTileY)
        drawSpecialTile(ctx, cell, aiming ? cell.id : explosionId, aiming ? cell.attr : 0,
          flashed(cell.ty * MAP_W + cell.tx), hitCells.has(cell.ty * MAP_W + cell.tx) ? hitImages.luckyTileset : null,
          aiming ? assets.tilesetImage : assets.biomeTilesets[0]);
    }
  }
  for (const effect of specialExplosions) {
    const id = 156 + Math.floor(effect.age / CFG.specialExplosionFrameTicks);
    for (const cell of effect.cells) {
      if (cell.tx >= firstTileX && cell.tx <= lastTileX && cell.ty >= firstTileY && cell.ty <= lastTileY && specialFloor(cell.tx, cell.ty))
        drawSpecialTile(ctx, cell, id, 0, flashed(cell.ty * MAP_W + cell.tx),
          hitCells.has(cell.ty * MAP_W + cell.tx) ? hitImages.luckyTileset : null, assets.biomeTilesets[0]);
    }
  }

  for (let ty = firstTileY; ty <= lastTileY; ty++) {
    for (let tx = firstTileX; tx <= lastTileX; tx++) {
      const idx = ty * MAP_W + tx, id = itemsLayer[idx];
      if (id === PICKUP.coin || !LUCKY_DROPS.includes(id) || coinWaiting(idx)) continue;
      const coin = coinAnim.get(idx);
      const dy = (tileOffY.get(idx) || 0) - (coin && coin.fall ? 1 : 0);
      drawMapTile(ctx, tx, ty, id, itemsAttrs[idx], false, dy, tileOffX.get(idx) || 0,
        null, assets.pickupTileset);
    }
  }

  for (const effect of teleportEffects) {
    if (effect.overPlayer) continue;
    const spriteFrame = Math.min(7, effect.age >> 1);
    ctx.drawImage(
      assets.playerImage,
      spriteFrame * 16, 5 * 16, 16, 16,
      effect.x - cam.x, effect.y - cam.y, 16, 16
    );
  }

  for (const p of players) {
    if (!p.active || p.hp <= 0) continue;
    if (p.inv > 0 && !(p.hit > 0) && ((frame >> 2) & 1)) continue;
    if (p.reloadT > 0 && ((frame >> 3) & 1)) continue;
    const px = (p.x >> 8) - cam.x;
    const py = (p.y >> 8) - cam.y;
    if (p.tp && p.tp.step === 1) continue;
    if (p.tp) ctx.globalAlpha = 0.55;
    const spriteColumn = p.pushAnim ? 8 : p.facing;
    const sheet = p.hit > 0 ? hitImages[p.ch.img] || assets[p.ch.img] : assets[p.ch.img];
    if (p.pushAnim === "left") {
      ctx.save();
      ctx.translate(px + 16, py);
      ctx.scale(-1, 1);
      ctx.drawImage(sheet, spriteColumn * 16, p.row * 16, 16, 16, 0, 0, 16, 16);
      ctx.restore();
    } else {
      ctx.drawImage(sheet, spriteColumn * 16, p.row * 16, 16, 16, px, py, 16, 16);
    }
    if (p.tp) ctx.globalAlpha = 1;
  }

  for (const effect of teleportEffects) {
    if (!effect.overPlayer) continue;
    const spriteFrame = Math.min(7, effect.age >> 1);
    ctx.drawImage(
      assets.playerImage,
      spriteFrame * 16, 5 * 16, 16, 16,
      effect.x - cam.x, effect.y - cam.y, 16, 16
    );
  }

  for (const p of players) {
    if (!p.active || !(p.slash > 0) || !p.slashRect) continue;
    const r = p.slashRect;
    ctx.save();
    ctx.beginPath();
    for (let y = r.y + 2; y < r.y + r.h - 2; y++) for (let x = r.x + 2; x < r.x + r.w - 2; x++) {
      if (attackPathClear(p.slashOrigin.x, p.slashOrigin.y, x, y)) ctx.rect(x - cam.x, y - cam.y, 1, 1);
    }
    ctx.clip();
    ctx.fillStyle = "#fff";
    ctx.fillRect(r.x - cam.x + 2, r.y - cam.y + 2, r.w - 4, r.h - 4);
    ctx.fillStyle = "#7a953a";
    ctx.fillRect(r.x - cam.x + 5, r.y - cam.y + 5, r.w - 10, r.h - 10);
    ctx.restore();
  }

  for (const b of bullets) {
    ctx.fillStyle = "#fff";
    if (b.beam) {
      ctx.fillRect((b.x >> 8) - cam.x - 4, (b.y >> 8) - cam.y - 4, 8, 8);
      ctx.fillStyle = "#0f380f";
      ctx.fillRect((b.x >> 8) - cam.x - 2, (b.y >> 8) - cam.y - 2, 4, 4);
      continue;
    }
    const shot = b.img && assets[b.img];
    if (shot) { // sprite del disparo con 3 frames (0: vert, 1: 45º, 2: horiz) y mirror
      const frames = shot.width >= 12 ? 3 : 1;
      const fw = (shot.width / frames) | 0;
      const fh = shot.height;
      const fIdx = frames === 3 ? (b.bulletFrame ?? 2) : 0;
      const sx = fIdx * fw;
      const dx = (b.x >> 8) - cam.x - (fw >> 1);
      const dy = (b.y >> 8) - cam.y - (fh >> 1);
      if (b.mirror) {
        ctx.save();
        ctx.translate(dx + fw, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(shot, sx, 0, fw, fh, 0, 0, fw, fh);
        ctx.restore();
      } else {
        ctx.drawImage(shot, sx, 0, fw, fh, dx, dy, fw, fh);
      }
      continue;
    }
    if (b.direct) { ctx.fillRect((b.x >> 8) - cam.x - 1, (b.y >> 8) - cam.y - 1, 2, 2); continue; }
    ctx.fillRect((b.x >> 8) - cam.x - 2, (b.y >> 8) - cam.y - 2, 4, 4);
  }

  if (selFrame !== frame) {
    selFrame = frame;
    const live = players.filter((p) => p.active && p.hp > 0);
    const cand = [];
    for (const e of enemies) {
      const px = (e.x >> 8) - cam.x + shakeX, py = enemySpriteY(e);
      e.vis = false;
      if (px + e.size <= 0 || px >= GBC_W || py + e.size <= 0 || py >= VIEW_H) { e.hid = 0; continue; }
      let d = Infinity;
      for (const p of live) d = Math.min(d, ((p.x >> 8) - (e.x >> 8)) ** 2 + ((p.y >> 8) - (e.y >> 8)) ** 2);
      e.dist = d;
      cand.push(e);
    }
    const rank = (e) => (e.hid >= 2 ? 0 : e.hid === 1 ? 1 : 2);
    cand.sort((a, b) => rank(a) - rank(b) || a.dist - b.dist);
    const lineCount = new Map();
    let spriteCount = 0;
    for (const e of cand) {
      const py = enemySpriteY(e);
      const cells = e.size >> 3;
      let ok = spriteCount + cells * cells <= CFG.maxSprites;
      for (let r = 0; r < cells && ok; r++) ok = (lineCount.get((py >> 3) + r) || 0) + cells <= CFG.maxSpritesPerLine;
      if (ok) {
        spriteCount += cells * cells;
        for (let r = 0; r < cells; r++) lineCount.set((py >> 3) + r, (lineCount.get((py >> 3) + r) || 0) + cells);
        e.vis = true;
        e.hid = 0;
      } else {
        e.hid = (e.hid || 0) + 1;
      }
    }
  }
  const visibleEnemies = [];
  for (const e of enemies) {
    if (!e.vis) continue;
    const sprite = enemySpriteFrame(e);
    if (sprite.bottom < 0) continue;
    visibleEnemies.push({ e, sprite, y: enemySpriteY(e) });
  }
  visibleEnemies.sort((a, b) => a.y + a.sprite.bottom - b.y - b.sprite.bottom);
  for (const { e, sprite, y } of visibleEnemies) {
    const img = assets[e.sprite];
    ctx.drawImage(e.hit > 0 ? hitImages[e.sprite] || img : img, sprite.sx, sprite.sy, e.size, e.size,
      (e.x >> 8) - cam.x, y, e.size, e.size);
  }
  for (const effect of enemyDeathEffects) {
    const offset = (effect.size - 8) >> 1;
    ctx.drawImage(assets.enemyDeathImage, (effect.x >> 8) - cam.x + offset, enemySpriteY(effect) + offset);
  }
  if ((frame >> 3) & 1) {
    for (const p of players) {
      if (p.active && p.hp > 0 && p.reloadT > 0)
        ctx.drawImage(assets.reloadImage, (p.x >> 8) - cam.x + 4, (p.y >> 8) - cam.y + 4);
    }
  }
  ctx.restore();
  drawHud(ctx);
  if (gameOver) drawGameOver(ctx);
  if (shop) drawShop(ctx);
  if (paused && !gameOver && !shop) {
    ctx.fillStyle = "rgba(15,56,15,0.85)";
    ctx.fillRect(0, 0, GBC_W, VIEW_H);
    drawTextCentered(ctx, "PAUSA", 28);
    ["CONTINUAR", "UPGRADES", "REINICIAR", "SALIR"].forEach((label, i) => {
      const lx = (GBC_W - textWidth(label)) >> 1;
      const ly = 54 + i * 14;
      drawText(ctx, label, lx, ly);
      if (i === (window.pauseSel || 0)) {
        ctx.fillStyle = "#7a953a";
        ctx.fillRect(lx - 8, ly + 3, 4, 2);
      }
    });
  }

  const status = players.map((p) => p.active ? `J${p.id + 1} HP ${p.hp} $ ${p.coins}` : `J${p.id + 1} -`).join("   ");
  document.getElementById("info").textContent = gameOver ? "GAME OVER - Arriba/Abajo elegir, Enter o disparo confirmar" :
    `${paused ? "PAUSA · " : ""}${status}   Oleada ${wave}   Enemigos ${enemies.length}`;
}
