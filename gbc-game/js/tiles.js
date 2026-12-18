"use strict";
/* Capas del mapa, monedas y colisiones por tile. */

// ------------------------------------------------------------ Tablas de Colisiones
// Nuevas colisiones de medio tile (T: Arriba, R: Derecha, D: Abajo, L: Izquierda)
const COL_TOTAL_T = new Set([20, 22, 24, 36]);
const COL_TOTAL_R = new Set([]); // Añade aquí los IDs de mitad derecha total si tienes
const COL_TOTAL_D = new Set([64, 65, 76, 77]);
const COL_TOTAL_L = new Set([70, 71]);

const COL_MEDIA_T = new Set([]); // Añade aquí los IDs de mitad arriba media
const COL_MEDIA_R = new Set([]); // Añade aquí los IDs de mitad derecha media
const COL_MEDIA_D = new Set([30, 31, 126, 127]);
const COL_MEDIA_L = new Set([]); // Añade aquí los IDs de mitad izquierda media

const COL_TOTAL = new Set([
  0, 1, 2, 3, 4, 5, 6, 7, 27, 28, 29, 32, 33, 34, 35, 36, 37,
  38, 39, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 94, 95, 96,
  84, 85, 86, 97, 98, 99, 100, 101, 102, 103, 116, 117, 118,
  74, 75, 76, 77, 106, 107, 108, 109 // muros bajables (fases 0 y 1)
]);

const COL_MEDIA = new Set([
  8, 9, 10, 11, 12, 13, 19, 21, 23, 30, 31, 40, 41, 42, 43, 44, 45, 58, 73, 104, 105, 126, 127,
  110, 111 // muro bajable, ultima fase: bloquea el paso pero no a los enemigos voladores
]);

let itemsLayer = [];
let fondoLayer = [];
let itemsAttrs = [];
let fondoAttrs = [];
let initialItemsLayer = [];
let initialItemsAttrs = [];

function syncMapCell(idx) {
  const itemTile = itemsLayer[idx];
  // La moneda del suelo es un tile opaco del mapa (Tiled 154, interno 153).
  const hasItem = itemTile >= 0 && (itemTile === PICKUP.coin || !LUCKY_DROPS.includes(itemTile));
  const tileId = hasItem ? itemTile : fondoLayer[idx];
  if (gbc && gbc.mapTile) {
    gbc.mapTile[0][idx] = tileId >= 0 ? tileId : 0;
    gbc.mapAttr[0][idx] = hasItem ? itemsAttrs[idx] : fondoAttrs[idx];
    const tx = idx % MAP_W, ty = (idx / MAP_W) | 0;
    const mi = ty * 32 + tx;
    if (mi < 1024) {
      gbc.mapTile[0][mi] = tileId >= 0 ? tileId : 0;
      gbc.mapAttr[0][mi] = hasItem ? itemsAttrs[idx] : fondoAttrs[idx];
    }
  }
}

function setItemTile(idx, gid, attr = 0) {
  itemsLayer[idx] = gid;
  itemsAttrs[idx] = attr;
  coinAnim.delete(idx);
  syncMapCell(idx);
}

function setFloorTile(idx, gid, attr = 0) {
  fondoLayer[idx] = gid;
  fondoAttrs[idx] = attr;
  syncMapCell(idx);
}

const PICKUP = { heart: 152, coin: 153, mana: 154, clock: 155, teleport: 151, shield: 160, key: 161, grenade: 162 };
const LUCKY_DROPS = Object.values(PICKUP);
const coinChanceTenths = () => Math.max(1, 11 - level);
const COIN_TILE = PICKUP.coin, FALL_FRAMES = 6;
const ALERT_CHEST = 93, ALERT_CRYSTAL = [126, 127];
const cityMapActive = () => typeof activeLevel !== "undefined" && activeLevel && activeLevel.city;
const coinAnim = new Map();

function makeColorKeyedPickup(source, tile, keyTile) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 8;
  const ctx = canvas.getContext("2d");
  const sx = (tile % 32) * 8, sy = (tile >> 5) * 8;
  ctx.drawImage(source, sx, sy, 8, 8, 0, 0, 8, 8);
  const image = ctx.getImageData(0, 0, 8, 8);

  const keyCanvas = document.createElement("canvas");
  keyCanvas.width = keyCanvas.height = 1;
  const keyCtx = keyCanvas.getContext("2d");
  keyCtx.drawImage(source, (keyTile % 32) * 8, (keyTile >> 5) * 8, 1, 1, 0, 0, 1, 1);
  const key = keyCtx.getImageData(0, 0, 1, 1).data;
  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i] === key[0] && image.data[i + 1] === key[1] && image.data[i + 2] === key[2])
      image.data[i + 3] = 0;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function initPickupTiles() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const urban = assets.biomeTilesets[0];
  for (const [id, tile] of [
    [PICKUP.heart, 152], [PICKUP.coin, 153]
  ]) {
    const pickup = makeColorKeyedPickup(urban, tile, 49);
    ctx.drawImage(pickup, (id % 32) * 8, (id >> 5) * 8);
  }

  for (const [id, tile] of [[PICKUP.mana, 154], [PICKUP.clock, 155], [PICKUP.teleport, 151]]) {
    const pickup = makeColorKeyedPickup(urban, tile, 49);
    ctx.drawImage(pickup, (id % 32) * 8, (id >> 5) * 8);
  }

  for (const [id, source, tile] of [
    [PICKUP.shield, urban, 150], [PICKUP.key, urban, 151], [PICKUP.grenade, urban, 152]
  ]) {
    ctx.drawImage(source, (tile % 32) * 8, (tile >> 5) * 8, 8, 8,
      (id % 32) * 8, (id >> 5) * 8, 8, 8);
  }
  assets.pickupTileset = canvas;
}

// Cada moneda cae en su celda o, al azar, un tile a izquierda/derecha y/o uno mas abajo (si esta libre),
// y se voltea al azar (espejo) para que no queden todas iguales.
function pickCoinCell(idx) {
  const tx0 = idx % MAP_W, ty0 = (idx / MAP_W) | 0;
  // Solo permite desplazamientos a los lados (dx: -1, 0, 1) y hacia abajo (dy: 0, 1), nunca arriba (dy < 0)
  const dirs = shuffle([[-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1], [0, 0]]);
  for (const [ox, oy] of dirs) {
    const tx = tx0 + ox, ty = ty0 + oy;
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
    const t = ty * MAP_W + tx;
    if (itemsLayer[t] === -1 && getCellCollision(tx, ty) === 0) return t;
  }
  return -1;
}

// Una moneda cae: primero el tile con la moneda 1 px arriba (0,1 s) y despues en su sitio.
// Con mas de 2 monedas a la vez se sueltan en grupos de 1-3 separados por 1-2 frames.
function spawnCoins(cells) {
  // En la ciudad todas las monedas aparecen a la vez.
  if (cityMapActive()) {
    for (const cell of cells) {
      const idx = pickCoinCell(cell);
      if (idx < 0) continue;
      itemsLayer[idx] = COIN_TILE;
      itemsAttrs[idx] = rnd(2) ? 0x20 : 0;
      coinAnim.set(idx, { delay: 0, fall: false, t: 0 });
      syncMapCell(idx);
    }
    return;
  }
  let delay = 0;
  for (let i = 0; i < cells.length;) {
    const n = cells.length > 2 ? 1 + rnd(3) : cells.length;
    for (let k = 0; k < n && i < cells.length; k++, i++) {
      const idx = pickCoinCell(cells[i]);
      if (idx < 0) continue;
      itemsLayer[idx] = COIN_TILE;
      itemsAttrs[idx] = rnd(2) ? 0x20 : 0;
      // La moneda se dibuja después como sprite sobre el mapa.
      coinAnim.set(idx, { delay, fall: false, t: 0 });
      syncMapCell(idx);
    }
    delay += 1 + rnd(2);
  }
}

function updateCoins() {
  for (const [idx, a] of coinAnim) {
    if (a.delay > 0) { a.delay--; if (a.delay > 0) continue; }
    if (!a.fall) {
      a.fall = true;
      syncMapCell(idx);
    } else if (++a.t >= FALL_FRAMES) {
      coinAnim.delete(idx);
    }
  }
}
const coinWaiting = (idx) => { const a = coinAnim.get(idx); return a !== undefined && !a.fall; };
