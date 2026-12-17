"use strict";
/* Objetos interactivos: pinchos, cofres, cristales, puertas y lucky blocks. */

// ------------------------------------------------------------ Declaraciones Globales
let spikes = [];
let luckyBoxes = [];
const BARRIER_FIRST = 19, BARRIER_LAST = 24; // ids de las barreras destruibles

// Variables globales blindadas para evitar ReferenceErrors en otros scripts
window.barrierHp = window.barrierHp || new Map();
window.barrierHit = window.barrierHit || new Map();
const barrierHp = window.barrierHp;
const barrierHit = window.barrierHit;

const tileOffY = new Map();
const tileOffX = new Map();
function setTileOff(idx, dy, dx = 0) {
  if (dy) tileOffY.set(idx, dy); else tileOffY.delete(idx);
  if (dx) tileOffX.set(idx, dx); else tileOffX.delete(idx);
}

const DOOR_LIFT_CENTER = 1, DOOR_LIFT_END = 2;
const DOOR_OPEN_IDS = [72, 71, 70];
let coinChests = [];
let crystals = [];
let doors = [];
let exitDoorsOpened = false;
let buttons = [];
let lowerWalls = [];
let wallShake = 0;

// Constantes de Muros y Botones
const WALL_STAGES = [
  { top: [74, 75], bottom: [106, 107] },
  { top: [76, 77], bottom: [108, 109] },
  { top: [78, 79], bottom: [110, 111] },
];
const WALL_STAGE_FRAMES = 24; // 0,4 s a ~60 actualizaciones por segundo
const WALL_SHAKE_FRAMES = 6;
const BTN_TILES = { top: 82, bottom: 114, topOff: 83, bottomOff: 115 };

function applyWallStage(w, g) {
  for (const c of w.cells) {
    if (g >= WALL_STAGES.length) { setItemTile(c.idx, -1); continue; }
    const S = WALL_STAGES[g];
    setItemTile(c.idx, (c.row ? S.bottom : S.top)[c.kind], itemsAttrs[c.idx]);
  }
}

function findMapRewards(items, width, height) {
  const groups = { crystal: [], chest: [], lucky: [] };
  const at = (i) => items[i];
  const usedChest = new Set();
  
  for (let ty = 0; ty < height - 1; ty++) {
    for (let tx = 0; tx < width - 1; tx++) {
      const i = ty * width + tx;
      const t = at(i);
      
      if (t === 27 && at(i + 1) === 28 && at(i + width) === 59 && at(i + width + 1) === 60) {
        groups.lucky.push([i, i + 1, i + width, i + width + 1]);
      } else if (!usedChest.has(i) && t === 29 && at(i + 1) === 29 && at(i + width) === 61 && at(i + width + 1) === 61) {
        usedChest.add(i);
        usedChest.add(i + 1);
        groups.chest.push([i, i + 1, i + width, i + width + 1]);
      } else if (t === 30 && ty + 2 < height && at(i + 1) === 31 && at(i + width) === 62 && at(i + width + 1) === 63 &&
                 at(i + width * 2) === 94 && at(i + width * 2 + 1) === 95) {
        groups.crystal.push([i, i + 1, i + width, i + width + 1, i + width * 2, i + width * 2 + 1]);
      }
    }
  }
  return groups;
}

// Las posiciones de la capa Items son candidatas: al cargar se eligen al azar solo algunas.
function cullItems() {
  const groups = findMapRewards(itemsLayer, MAP_W, MAP_H);
  const keep = {
    crystal: isCrystalLevel(level) &&
      !(typeof storyModeActive === "function" && storyModeActive()) ? CFG.crystalCount : 0,
    chest: groups.chest.length > 2
      ? Math.min(groups.chest.length, 1 + rnd(2) + (isCrystalLevel(level) ? 1 : 0))
      : groups.chest.length,
    lucky: groups.lucky.length
  };
  for (const kind of Object.keys(groups)) {
    const list = groups[kind];
    for (let i = list.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    for (const cells of list.slice(Math.max(0, keep[kind]))) for (const c of cells) setItemTile(c, -1);
  }
  const coins = [];
  for (let i = 0; i < itemsLayer.length; i++) if (itemsLayer[i] === PICKUP.coin) coins.push(i);
  const coinCount = Math.max(1, coins.length - (level - 1));
  for (const idx of shuffle(coins).slice(coinCount)) setItemTile(idx, -1);
}

function initInteractives() {
  cullItems();
  wallShake = 0;
  spikes = [];
  doors = [];
  exitDoorsOpened = false;
  buttons = [];
  lowerWalls = [];
  luckyBoxes = [];
  coinChests = [];
  crystals = [];
  tileOffY.clear();
  tileOffX.clear();

  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const idx = ty * MAP_W + tx;
      const t = itemsLayer[idx];
      const ft = fondoLayer[idx];

      // Pinchos (14, 15, 16) en cualquier capa
      const itemSpike = t === 14 || t === 15 || t === 16;
      const floorSpike = ft === 14 || ft === 15 || ft === 16;
      if (itemSpike || floorSpike) {
        const st = (t === 16 || ft === 16) ? 1 : (t === 15 || ft === 15) ? 2 : 0;
        spikes.push({ tx, ty, t: 0, state: st, itemSpike, floorSpike });
      }
      // Lucky block
      if (t === 27 && tx + 1 < MAP_W && ty + 1 < MAP_H) {
        luckyBoxes.push({ tx, ty, hp: 3, alive: true });
      }
      // Cofre de monedas (permite adyacentes validando que no sea el lado derecho de otro)
      else if (
        t === 29 && tx + 1 < MAP_W && ty + 1 < MAP_H &&
        itemsLayer[idx + 1] === 29 &&
        itemsLayer[idx + MAP_W] === 61 &&
        itemsLayer[idx + MAP_W + 1] === 61 &&
        !coinChests.some((c) => c.ty === ty && c.tx + 1 === tx)
      ) {
        coinChests.push({ tx, ty, pushTime: 0, opened: false });
      }
      // Cristal
      else if (
        t === 30 && tx + 1 < MAP_W && ty + 2 < MAP_H &&
        itemsLayer[idx + 1] === 31 &&
        itemsLayer[idx + MAP_W] === 62 && itemsLayer[idx + MAP_W + 1] === 63 &&
        itemsLayer[idx + MAP_W * 2] === 94 && itemsLayer[idx + MAP_W * 2 + 1] === 95
      ) {
        crystals.push({ tx, ty, pushTime: 0, mined: false });
      }
      // Puerta vertical
      else if (
        (t === 70 || t === 72) && ty + 3 < MAP_H &&
        (itemsLayer[idx + MAP_W] === 69 || itemsLayer[idx + MAP_W] === 71) &&
        itemsLayer[idx + MAP_W * 2] === 68
      ) {
        const openTiles = [idx, idx + MAP_W, idx + MAP_W * 2];
        const width = 3;
        const baseAttr = itemsAttrs[idx] & ~0x20;
        const cells = [];
        const tiles = [];
        const attrs = [];
        for (let row = 0; row < 2; row++) {
          for (let col = 0; col < width; col++) {
            const last = col === width - 1;
            cells.push((ty + 2 + row) * MAP_W + tx + col);
            tiles.push(col === 0 || last ? (row ? 96 : 64) : (row ? 97 : 65));
            attrs.push(last ? baseAttr | 0x20 : baseAttr);
          }
        }
        doors.push({
          tx, ty: ty + 2, shifted: true, width, pushTime: 0, open: true,
          openTopY: ty, openTiles, openAttrs: openTiles.map((cell) => itemsAttrs[cell]),
          openIds: openTiles.map((cell) => itemsLayer[cell]), cells, tiles, attrs,
        });
      }
      // Boton de suelo
      else if (
        t === BTN_TILES.top && !(itemsAttrs[idx] & 0x20) && tx + 1 < MAP_W && ty + 1 < MAP_H &&
        itemsLayer[idx + 1] === BTN_TILES.top && (itemsAttrs[idx + 1] & 0x20) &&
        itemsLayer[idx + MAP_W] === BTN_TILES.bottom && itemsLayer[idx + MAP_W + 1] === BTN_TILES.bottom
      ) {
        buttons.push({ tx, ty, done: false, look: false });
      }
      // Muro bajable
      else if ((t === WALL_STAGES[0].top[0] || t === WALL_STAGES[1].top[0]) && !(itemsAttrs[idx] & 0x20) && ty + 1 < MAP_H) {
        const g = t === WALL_STAGES[0].top[0] ? 0 : 1, S = WALL_STAGES[g];
        if (itemsLayer[idx + MAP_W] === S.bottom[0]) {
          let width = 1;
          for (let col = 1; tx + col < MAP_W; col++) {
            const top = idx + col, bottom = top + MAP_W;
            // Los CSV nuevos pueden traer el espejo en otra columna. La forma
            // de la puerta se identifica por sus tiles, no por el atributo flip.
            if (S.top.includes(itemsLayer[top]) && S.bottom.includes(itemsLayer[bottom])) {
              width = col + 1;
              continue;
            }
            if (!S.top.includes(itemsLayer[top]) || !S.bottom.includes(itemsLayer[bottom])) break;
          }
          if (width >= 2) {
            const cells = [];
            for (let row = 0; row < 2; row++) {
              for (let c = 0; c < width; c++) cells.push({ idx: idx + row * MAP_W + c, row, kind: (c === 0 || c === width - 1) ? 0 : 1 });
            }
            lowerWalls.push({ tx, ty, width, cells, shown: g, timer: 0 });
          }
        }
      }
      // Puerta horizontal
      else if (t === 64 && ty + 1 < MAP_H && itemsLayer[idx + MAP_W] === 96 && !(itemsAttrs[idx] & 0x20) && !(itemsAttrs[idx + MAP_W] & 0x20)) {
        let width = 1;
        while (tx + width < MAP_W) {
          const top = idx + width, bottom = top + MAP_W;
          if (itemsLayer[top] === 64 && itemsLayer[bottom] === 96 && (itemsAttrs[top] & 0x20) && (itemsAttrs[bottom] & 0x20)) {
            if (width >= 2) {
              const cells = [];
              for (let row = 0; row < 2; row++) {
                for (let col = 0; col <= width; col++) cells.push(idx + row * MAP_W + col);
              }
              doors.push({
                tx, ty, width: width + 1, pushTime: 0, open: false,
                tiles: cells.map((cell) => itemsLayer[cell]), attrs: cells.map((cell) => itemsAttrs[cell]),
                cells, openTopY: ty - 2,
                openTiles: [(ty - 2) * MAP_W + tx, (ty - 1) * MAP_W + tx, ty * MAP_W + tx],
                openAttrs: [0, 0, 0], openIds: DOOR_OPEN_IDS,
              });
            }
            break;
          }
          if (itemsLayer[top] !== 65 || itemsLayer[bottom] !== 97) break;
          width++;
        }
      }
    }
  }
  const useSpikes = level >= 4 && (level < 10 || rnd(2) === 1);
  const useWalls = level >= 7 && (level < 10 || rnd(2) === 1) && (lowerWalls.length === 0 || buttons.length > 0);
  // Las puertas de salida de historia usan la misma geometria que un muro
  // bajable, pero deben existir tambien en los niveles 1-3.
  const exitWalls = lowerWalls.filter(wallNearExit);
  if (!useSpikes) {
    for (const s of spikes) {
      const idx = s.ty * MAP_W + s.tx;
      if (s.itemSpike) setItemTile(idx, -1);
      if (s.floorSpike) setFloorTile(idx, 49);
    }
    spikes = [];
  }
  if (!useWalls) {
    for (const w of lowerWalls) {
      if (exitWalls.includes(w)) continue;
      for (const cell of w.cells) setItemTile(cell.idx, -1);
    }
    for (const b of buttons) for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++)
      setItemTile((b.ty + y) * MAP_W + b.tx + x, -1);
    lowerWalls = exitWalls;
    buttons = [];
  }
}

// Abre una puerta usando el mismo estado final que la apertura manual.
function openDoor(d) {
  if (!d || d.open) return false;
  d.open = true;
  d.locked = true;
  d.pushTime = 0;
  d.closeTime = 0;
  if (d.cells) {
    d.cells.forEach((cell) => { setTileOff(cell, 0, 0); setItemTile(cell, -1); });
  }
  const openDoorTiles = d.openIds || [70, 69, 68];
  (d.openTiles || []).forEach((cell, i) => setItemTile(cell, openDoorTiles[i], d.openAttrs[i] || 0));
  return true;
}

function doorNearExit(d) {
  const end = levelLogic && levelLogic.end;
  if (!end) return false;
  return [...(d.cells || []), ...(d.openTiles || [])].some((cell) => {
    const x = (cell % MAP_W) * 8, y = ((cell / MAP_W) | 0) * 8;
    return x + 8 > end[0] - 16 && x < end[0] + end[2] + 16 &&
      y + 8 > end[1] - 16 && y < end[1] + end[3] + 16;
  });
}

function wallNearExit(w) {
  const end = levelLogic && levelLogic.end;
  if (!end) return false;
  return (w.cells || []).some((cell) => {
    const x = (cell.idx % MAP_W) * 8, y = ((cell.idx / MAP_W) | 0) * 8;
    return x + 8 > end[0] - 16 && x < end[0] + end[2] + 16 &&
      y + 8 > end[1] - 16 && y < end[1] + end[3] + 16;
  });
}

function openExitDoors() {
  if (exitDoorsOpened) return;
  const candidates = doors.filter(doorNearExit);
  const exitWalls = lowerWalls.filter(wallNearExit);
  if (!candidates.length && !exitWalls.length) return;
  candidates.forEach(openDoor);
  for (const wall of exitWalls) {
    if (wall.shown < WALL_STAGES.length) wall.autoOpen = true;
  }
  exitDoorsOpened = true;
  if (candidates.length) sfx("open");
}

function playerPushing(p, box, upOnly = false, mark = true) {
  if (!p.active || p.hp <= 0 || p.tp) return false;
  const held = input.held[p.id];
  const dx = ((held & BTN.RIGHT) ? 1 : 0) - ((held & BTN.LEFT) ? 1 : 0);
  const dy = ((held & BTN.DOWN) ? 1 : 0) - ((held & BTN.UP) ? 1 : 0);
  if (!dx && !dy) return false;
  if (upOnly && !(dy < 0 && !dx)) return false;

  const interactionBox = { x: box.x - 6, y: box.y - 6, w: box.w + 12, h: box.h + 12 };
  if (!overlap(p.x >> 8, p.y >> 8, PBOX, 0, 0, interactionBox)) return false;

  const playerCenterX = (p.x >> 8) + 8;
  const playerCenterY = (p.y >> 8) + 13;
  const targetX = box.x + box.w / 2;
  const targetY = box.y + box.h / 2;
  if (dx * (targetX - playerCenterX) + dy * (targetY - playerCenterY) <= 0) return false;
  if (!mark) return true;
  p.pushing = true;
  p.pushFacing = DIR_INDEX[(dy + 1) * 3 + (dx + 1)];
  p.pushStatic = false;
  if (upOnly) p.pushAnim = "up";
  else if (dx) p.pushAnim = dx > 0 ? "right" : "left";
  else if (dy < 0) p.pushAnim = "up";
  return true;
}

function moveWithDoor(p, doorCells) {
  const dir = DIRS[p.pushFacing];
  if (!boxBlocked((p.x >> 8) + dir[0], (p.y >> 8) + dir[1], PBOX, false, true, new Set(doorCells))) {
    p.x += dir[0] * 256;
    p.y += dir[1] * 256;
  }
}

function openCoinChest(chest, player) {
  chest.opened = true;
  player.coins += Math.max(1, 6 - level);
  sfx("coin");

  const chestCells = [];
  for (let oy = 0; oy < 2; oy++) {
    for (let ox = 0; ox < 2; ox++) {
      const idx = (chest.ty + oy) * MAP_W + chest.tx + ox;
      chestCells.push(idx);
      setItemTile(idx, -1);
    }
  }

  const coinCells = chestCells.slice();

  let extraCoins = 0;
  for (let radius = 1; radius <= 2 && extraCoins < 8; radius++) {
    // oy empieza en 0 para que nunca salgan arriba del cofre
    for (let oy = 0; oy <= 1 + radius && extraCoins < 8; oy++) {
      for (let ox = -radius; ox <= 1 + radius && extraCoins < 8; ox++) {
        if (ox >= 0 && ox <= 1 && oy >= 0 && oy <= 1) continue;

        const tx = chest.tx + ox;
        const ty = chest.ty + oy;
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
        const idx = ty * MAP_W + tx;
        if (itemsLayer[idx] !== -1 || getCellCollision(tx, ty) !== 0) continue;

        coinCells.push(idx);
        extraCoins++;
      }
    }
  }
  spawnCoins(coinCells.slice(0, Math.max(1, 13 - level)));
}

function updateSpikeTile(spike, idx, tile) {
  if (spike.itemSpike) setItemTile(idx, tile, itemsAttrs[idx]);
  if (spike.floorSpike) setFloorTile(idx, tile, fondoAttrs[idx]);
}

function updateInteractives() {
  if (wallShake > 0) wallShake--;
  for (const p of players) { p.pushing = false; p.pushAnim = null; p.pushStatic = false; p.pushDoorCells = null; }

  for (const b of luckyBoxes) if (b.hit > 0) b.hit--;
  for (const [k, v] of barrierHit) { if (v <= 1) barrierHit.delete(k); else barrierHit.set(k, v - 1); }

  // A) PINCHOS
  for (const s of spikes) {
    s.t++;
    const idx = s.ty * MAP_W + s.tx;
    if (s.state === 0 && s.t >= 180) {
      s.state = 1;
      s.t = 0;
      updateSpikeTile(s, idx, 16);
    } else if (s.state === 1) {
      const sBox = { x: s.tx * 8, y: s.ty * 8, w: 8, h: 8 };
      for (const p of players) {
        if (p.active && p.hp > 0 && !p.tp && !p.dash && p.inv === 0 && p.shield === 0 &&
            overlap(p.x >> 8, p.y >> 8, PBOX, 0, 0, sBox)) {
          p.hp--;
          sfx("hurt");
          p.inv = invulnFrames();
          p.hit = CFG.hurtFlash;
        }
      }
      for (const e of enemies) {
        if (e.hp > 0 && overlap(e.x >> 8, e.y >> 8, e.box, 0, 0, sBox)) {
          damageEnemy(e, 1);
        }
      }
      if (s.t >= 60) {
        s.state = 2;
        s.t = 0;
        updateSpikeTile(s, idx, 15);
      }
    } else if (s.state === 2 && s.t >= 18) {
      s.state = 0;
      s.t = 0;
      updateSpikeTile(s, idx, 14);
    }
  }

  // B) COFRE DE MONEDAS EMPUJABLE
  const chestPushers = new Map();
  for (const p of players) {
    let nearest = null, nearestDistance = Infinity;
    for (const c of coinChests) {
      if (c.opened) continue;
      const box = { x: c.tx * 8, y: c.ty * 8, w: 16, h: 16 };
      if (!playerPushing(p, box, true, false)) continue;
      const dx = box.x + 8 - ((p.x >> 8) + 8);
      const dy = box.y + 8 - ((p.y >> 8) + 13);
      const distance = dx * dx + dy * dy;
      if (distance < nearestDistance) { nearest = c; nearestDistance = distance; }
    }
    if (nearest && !chestPushers.has(nearest)) chestPushers.set(nearest, p);
  }
  for (const c of coinChests) {
    if (c.opened) continue;
    const cBox = { x: c.tx * 8, y: c.ty * 8, w: 16, h: 16 };
    const pusher = chestPushers.get(c);
    if (pusher) {
      playerPushing(pusher, cBox, true);
      pusher.pushStatic = true;
    }
    const topCells = [c.ty * MAP_W + c.tx, c.ty * MAP_W + c.tx + 1];
    if (pusher) {
      if (!c.saved) {
        c.saved = topCells.map((i) => [itemsLayer[i], itemsAttrs[i]]);
        topCells.forEach((i, k) => setItemTile(i, ALERT_CHEST, k === 0 ? 0x20 : 0));
      }
      c.pushTime++;
      if (c.pushTime >= 90) openCoinChest(c, pusher);
    } else {
      if (c.saved) {
        topCells.forEach((i, k) => setItemTile(i, c.saved[k][0], c.saved[k][1]));
        c.saved = null;
      }
      c.pushTime = 0;
    }
  }

  // B2) CRISTALES
  for (const c of crystals) {
    if (c.mined) continue;
    const box = { x: c.tx * 8, y: c.ty * 8, w: 16, h: 24 };
    const pusher = players.find((p) => playerPushing(p, box, true));
    const topCells = [c.ty * MAP_W + c.tx, c.ty * MAP_W + c.tx + 1];
    if (pusher) {
      pusher.pushStatic = true;
      if (!c.saved) {
        c.saved = topCells.map((i) => [itemsLayer[i], itemsAttrs[i]]);
        topCells.forEach((i, k) => setItemTile(i, ALERT_CRYSTAL[k], c.saved[k][1]));
      }
      c.pushTime++;
      if (c.pushTime >= 270) {
        c.mined = true;
        pusher.crystals++;
        sfx("open");
        for (let oy = 0; oy < 3; oy++) {
          for (let ox = 0; ox < 2; ox++) setItemTile((c.ty + oy) * MAP_W + c.tx + ox, -1);
        }
      }
    } else {
      if (c.saved) {
        topCells.forEach((i, k) => setItemTile(i, c.saved[k][0], c.saved[k][1]));
        c.saved = null;
      }
      c.pushTime = 0;
    }
  }

  updateButtonsAndWalls();

  // C) PUERTAS EMPUJABLES
  for (const d of doors) {
    if (d.open) {
      const verticalBox = { x: d.tx * 8, y: d.openTopY * 8, w: 8, h: 24 };
      const pusher = players.find((p) => {
        const held = input.held[p.id];
        return (held & BTN.RIGHT) && !(held & (BTN.LEFT | BTN.UP | BTN.DOWN)) &&
          (p.x >> 8) + PBOX.x + PBOX.w <= verticalBox.x + 1 &&
          playerPushing(p, verticalBox);
      });
      const pushing = !!pusher;
      if (!pushing) { d.locked = false; d.closeTime = 0; }
      const active = pushing && !d.locked;
      if (active && d.cells) {
        d.closeTime = (d.closeTime || 0) + 1;
        if (d.closeTime === 24) moveWithDoor(pusher, d.openTiles);
      }
      const animating = active && (d.closeTime || 0) >= 24;
      if (animating) pusher.pushDoorCells = new Set(d.openTiles);
      const openDoorTiles = d.openIds || [70, 69, 68];
      d.openTiles.forEach((cell, i) => {
        setItemTile(cell, openDoorTiles[i], d.openAttrs[i]);
        // Aplicar offset horizontal (dx) a la derecha
        const dx = animating ? (i === 0 ? DOOR_LIFT_END : i === 1 ? DOOR_LIFT_CENTER : 0) : 0;
        setTileOff(cell, 0, dx);
      });
      if (active && d.cells) {
        const blocked = players.some((p) => p.active && p.hp > 0 &&
          overlap(p.x >> 8, p.y >> 8, PBOX, d.tx * 8, d.ty * 8, { x: 0, y: 0, w: d.width * 8, h: 16 }));
        if (d.closeTime >= 90 && !blocked) {
          d.open = false;
          d.locked = true;
          d.pushTime = 0;
          d.closeTime = 0;
          d.openTiles.forEach((cell) => { setItemTile(cell, -1); setTileOff(cell, 0, 0); });
          d.skip = d.cells.map((cell) => d.shifted && getCellCollision(cell % MAP_W, (cell / MAP_W) | 0) !== 0);
          d.cells.forEach((cell, i) => { if (!d.skip[i]) setItemTile(cell, d.tiles[i], d.attrs[i]); });
        }
      }
      continue;
    }
    
    const hBox = { x: d.tx * 8, y: d.ty * 8, w: d.width * 8, h: 16 };
    const pusherH = players.find((p) => playerPushing(p, hBox));
    const pushingH = !!pusherH;
    if (!pushingH) d.locked = false;
    
    if (pushingH && !d.locked) {
      d.pushTime++;
      if (d.pushTime === 24) moveWithDoor(pusherH, d.cells);
      if (d.pushTime >= 24) pusherH.pushDoorCells = new Set(d.cells);
      if (d.pushTime >= 24) for (let col = 1; col < d.width; col++) {
        const top = d.ty * MAP_W + d.tx + col;
        const bottom = top + MAP_W;
        const dy = -(col === d.width - 1 ? DOOR_LIFT_END : DOOR_LIFT_CENTER);
        if (!(d.skip && d.skip[col])) setTileOff(top, dy, 0);
        if (!(d.skip && d.skip[d.width + col])) setTileOff(bottom, dy, 0);
      }

      if (d.pushTime >= 90) {
        d.open = true;
        d.locked = true;
        d.cells.forEach((cell, i) => { setTileOff(cell, 0, 0); if (!(d.skip && d.skip[i])) setItemTile(cell, -1); });
        const openDoorTiles = d.openIds || [70, 69, 68];
        d.openTiles.forEach((cell, i) => setItemTile(cell, openDoorTiles[i], d.openAttrs[i]));
      }
    } else if (d.pushTime > 0) {
      d.pushTime = 0;
      d.cells.forEach((cell, i) => { setTileOff(cell, 0, 0); if (!(d.skip && d.skip[i])) setItemTile(cell, d.tiles[i], d.attrs[i]); });
    }
  }
}

function setButtonLook(b, pressed) {
  if (b.look === pressed) return;
  b.look = pressed;
  const r0 = b.ty * MAP_W + b.tx, top = pressed ? BTN_TILES.topOff : BTN_TILES.top, bot = pressed ? BTN_TILES.bottomOff : BTN_TILES.bottom;
  setItemTile(r0, top, itemsAttrs[r0]);
  setItemTile(r0 + 1, top, itemsAttrs[r0 + 1]);
  setItemTile(r0 + MAP_W, bot, itemsAttrs[r0 + MAP_W]);
  setItemTile(r0 + MAP_W + 1, bot, itemsAttrs[r0 + MAP_W + 1]);
}

function updateButtonsAndWalls() {
  let held = false;
  for (const b of buttons) {
    const bBox = { x: b.tx * 8, y: b.ty * 8, w: 16, h: 16 };
    const on = !b.done && players.some((p) => p.active && p.hp > 0 && !p.tp && overlap(p.x >> 8, p.y >> 8, PBOX, 0, 0, bBox));
    if (on) held = true;
    setButtonLook(b, b.done || on);
  }
  const autoOpening = lowerWalls.some((w) => w.autoOpen && w.shown < WALL_STAGES.length);
  if (!held && !autoOpening) return;
  for (const w of lowerWalls) {
    if (w.shown >= WALL_STAGES.length) continue;
    if (!held && !w.autoOpen) continue;
    if (w.timer > 0 && --w.timer > 0) continue;
    if (!w.started) { w.started = true; sfx("open"); }
    w.shown++;
    applyWallStage(w, w.shown);
    wallShake = WALL_SHAKE_FRAMES;
    // Las puertas de salida se abren al completar el objetivo; no deben
    // dejar al jugador esperando las pausas de los muros accionados por boton.
    w.timer = w.autoOpen ? 1 : WALL_STAGE_FRAMES;
    if (w.shown >= WALL_STAGES.length) w.autoOpen = false;
  }
  if (lowerWalls.every((w) => w.shown >= WALL_STAGES.length)) {
    for (const b of buttons) { b.done = true; setButtonLook(b, true); }
  }
}

function findDropCell(tx, ty) {
  const free = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H &&
    itemsLayer[y * MAP_W + x] === -1 && getCellCollision(x, y) === 0;
  for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (free(tx + ox, ty + oy)) return (ty + oy) * MAP_W + tx + ox;
  for (let r = 1; r <= 4; r++) {
    let best = -1, bestD = Infinity;
    for (let y = ty - r; y <= ty + 1 + r; y++) {
      for (let x = tx - r; x <= tx + 1 + r; x++) {
        if (Math.max(tx - x, x - (tx + 1), ty - y, y - (ty + 1)) !== r) continue;
        const d = (x - tx - 0.5) ** 2 + (y - ty - 0.5) ** 2;
        if (d < bestD && free(x, y)) { best = y * MAP_W + x; bestD = d; }
      }
    }
    if (best >= 0) return best;
  }
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) if (free(x, y)) return y * MAP_W + x;
  }
  return -1;
}

function hitBulletBarrier(b, bx, by) {
  const tx = bx >> 3, ty = by >> 3;
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return;
  const idx = ty * MAP_W + tx, tile = itemsLayer[idx];
  if (tile < BARRIER_FIRST || tile > BARRIER_LAST || getTileCollision(tile) !== 1) return;
  const partner = (tile & 1) ? idx + MAP_W : idx - MAP_W;
  const key = !(tile & 1) && itemsLayer[partner] === tile - 1 ? partner : idx;
  if (!b.hitBarriers) b.hitBarriers = new Set();
  if (b.hitBarriers.has(key)) return;
  b.hitBarriers.add(key);
  for (let k = 0; k < (b.beam ? 3 : 1); k++) checkBulletHitItems(bx, by);
}

function checkBulletHitItems(bx, by) {
  const tx = bx >> 3, ty = by >> 3;
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
  const idx = ty * MAP_W + tx;
  const t = itemsLayer[idx];

  if (t >= BARRIER_FIRST && t <= BARRIER_LAST) {
    const isTop = (t & 1) === 1;
    const partner = isTop ? idx + MAP_W : idx - MAP_W;
    const hasPartner = itemsLayer[partner] === (isTop ? t + 1 : t - 1);
    const top = isTop ? idx : (hasPartner ? partner : -1);
    const key = top >= 0 ? top : idx;
    const left = (barrierHp.get(key) ?? CFG.barrierHp) - 1;
    const cells = hasPartner ? [idx, partner] : [idx];
    if (left > 0) {
      barrierHp.set(key, left);
      for (const c of cells) barrierHit.set(c, CFG.hurtFlash);
    } else {
      barrierHp.delete(key);
      let destroyed = false;
      for (const c of cells) {
        const id = itemsLayer[c];
        if (id + 2 > BARRIER_LAST) { barrierHit.delete(c); setItemTile(c, -1); destroyed = true; }
        else { setItemTile(c, id + 2, itemsAttrs[c]); barrierHit.set(c, CFG.hurtFlash); }
      }
      const freed = hasPartner ? top : (isTop ? idx : -1);
      if (destroyed && freed >= 0) {
        const above = freed - MAP_W, aboveId = itemsLayer[above];
        if (aboveId >= BARRIER_FIRST && aboveId < BARRIER_LAST && (aboveId & 1) === 1) {
          setItemTile(freed, aboveId + 1, itemsAttrs[above]);
        }
      }
    }
    return true;
  }

  for (const b of luckyBoxes) {
    if (!b.alive) continue;
    if (tx >= b.tx && tx <= b.tx + 1 && ty >= b.ty && ty <= b.ty + 1) {
      b.hp--;
      b.hit = CFG.hurtFlash;
      if (b.hp <= 0) {
        b.alive = false;
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 2; c++) {
            const i = (b.ty + r) * MAP_W + (b.tx + c);
            setItemTile(i, -1);
          }
        }
        const drop = findDropCell(b.tx, b.ty);
        if (drop >= 0) {
          const prizes = LUCKY_DROPS.filter((item) =>
            item !== PICKUP.grenade && item !== PICKUP.shield && item !== PICKUP.key);
          let prize = prizes[rnd(prizes.length)];
          if (prize === PICKUP.coin && rnd(10) >= coinChanceTenths()) {
            const others = prizes.filter((item) => item !== PICKUP.coin && item !== PICKUP.mana);
            prize = others[rnd(others.length)];
          }
          setItemTile(drop, prize);
        }
        else console.warn("No hay una celda libre para el premio del lucky block.", b.tx, b.ty);
      }
      return true;
    }
  }
  return false;
}
