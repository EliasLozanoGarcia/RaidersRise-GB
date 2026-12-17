"use strict";
/* Niveles hechos a mano, posicion inicial y resetGame. */

// ------------------------------------------------------------ Niveles hechos a mano
let allLevels = [], levelLogic = null, activeLevel = null;

function useLayout(l) {
  activeLevel = l;
  MAP_W = l.w; MAP_H = l.h; // cada nivel puede tener su propio tamano (ej. 20x16)
  levelLogic = l.logic || null;
  fondoLayer = l.fondo.slice();
  fondoAttrs = l.fondoAttrs.slice();
  for (let i = 0; i < fondoLayer.length; i++) {
    if (fondoLayer[i] < 0) { fondoLayer[i] = 49; fondoAttrs[i] = 0; }
  }
  initialItemsLayer = l.items.slice();
  initialItemsAttrs = l.itemsAttrs.slice();
}

let layouts = [];
function buildLayouts() {
  layouts = shuffle(allLevels.slice());
}

// Posicion inicial de cada jugador: dentro del rectangulo "Start" del nivel, o fija si no lo tiene.
function startPos(i) {
  const s = levelLogic && levelLogic.start;
  if (!s) return [(MAP_W * 4) - 16 + i * 16, (MAP_H * 4) - 8]; // sin 'Start': centro del mapa
  return [Math.min(s[0] + i * 16, s[0] + s[2] - 16), s[1] + ((s[3] - 16) >> 1)];
}

function pickLevel(forcedMapKey) {
  if (forcedMapKey) {
    const forcedMap = allLevels.find((candidate) => candidate.mapKey === forcedMapKey);
    if (!forcedMap) throw new Error(`No se encontró el mapa ${forcedMapKey}.`);
    useLayout(forcedMap);
    return;
  }
  if (typeof storyModeActive === "function" && storyModeActive()) {
    let definition = storyLevelDefinition(level);
    let storyMap = definition && allLevels.find((candidate) => candidate.mapKey === definition.map);
    // Recupera partidas antiguas que apuntan a una campaña cuyos mapas ya no
    // están instalados, en lugar de abortar el arranque con un mapa inexistente.
    if (!storyMap && typeof campaignProgress !== "undefined" && campaignProgress.character !== 0 &&
        typeof beginCampaign === "function") {
      beginCampaign(0);
      definition = storyLevelDefinition(level);
      storyMap = definition && allLevels.find((candidate) => candidate.mapKey === definition.map);
    }
    if (!storyMap) {
      throw new Error(`No se encontró el mapa de historia ${definition ? definition.map : `(nivel ${level})`}.`);
    }
    useLayout(storyMap);
    return;
  }
  const candidates = layouts.filter((l) => {
    if (Boolean(l.city) !== (typeof multiplayer !== "undefined" && Boolean(multiplayer))) return false;
    const rewards = findMapRewards(l.items, l.w, l.h);
    return !isCrystalLevel(level) || rewards.crystal.length > 0;
  });
  if (!candidates.length) throw new Error(`No hay mapas compatibles con el botín del nivel ${level}.`);
  const preferred = layouts[(level - 1) % layouts.length];
  useLayout(candidates.includes(preferred) ? preferred : candidates[rnd(candidates.length)]);
}

function resetGame(keepUpgrades, retryLevel = false, forcedMapKey = null) {
  const retryResources = retryLevel && typeof levelStartResources !== "undefined"
    ? levelStartResources : null;
  if (!keepUpgrades) {
    if (retryLevel && typeof storyModeActive === "function" && storyModeActive()) {
      upg = { ...levelStartUpg };
    } else {
      upg = {};
      level = forcedMapKey ? (Number(forcedMapKey.match(/-(\d+)$/)?.[1]) || 1) : 1;
      buildLayouts();
    }
  }
  pickLevel(forcedMapKey);
  assets.tilesetImage = activeLevel && activeLevel.city ? assets.cityTileset : assets.biomeTilesets[biomeIndex(level)];
  scanTilesetTransparency();
  hitImages.tileset = makeHitImage(assets.tilesetImage);
  hitImages.luckyTileset = makeLuckyHitImage(assets.tilesetImage);
  hitImages.transparentTileset = makeHitImage(transparentTilesetImage);
  shop = null;
  itemsLayer = initialItemsLayer.slice();
  barrierHp.clear();
  barrierHit.clear();
  tileOffY.clear();
  itemsAttrs = initialItemsAttrs.slice();
  for (let i = 0; i < MAP_W * MAP_H; i++) syncMapCell(i);
  players = [newPlayer(0, ...startPos(0)), newPlayer(1, ...startPos(1))];
  if (retryResources) players.forEach((p, i) => {
    const saved = retryResources[i];
    if (!saved) return;
    p.coins = saved.coins;
    p.crystals = saved.crystals;
    p.keys = saved.keys;
    p.grenades = saved.grenades;
    p.tpCharges = saved.tpCharges;
    p.ultCharges = saved.ultCharges;
    p.ultCooldown = saved.ultCooldown;
  });
  enemies = [];
  globalThis.noVisibleEnemyFrames = 0;
  bullets = [];
  teleportEffects = [];
  specialExplosions = [];
  enemyDeathEffects = [];
  blasts.clear();
  wave = 0;
  gameOver = false;
  if (!keepUpgrades) stats = { kills: 0, time: 0, shots: 0 };
  goSel = 0;
  paused = false;
  cam.x = Math.max(0, Math.min(MAP_W * 8 - 160, (players[0].x >> 8) + 8 - 80));
  cam.y = Math.max(0, Math.min(MAP_H * 8 - VIEW_H, (players[0].y >> 8) + 12 - (VIEW_H >> 1)));
  initInteractives();
  resetComposites();
  for (const p of players) unstickPlayer(p, true); // Start mal colocado (fuera del mapa/camara o sobre un muro)
  initSpawnPoints();
  if (typeof levelStartUpg !== "undefined") levelStartUpg = { ...upg };
  if (!retryLevel && typeof captureLevelStartResources === "function") captureLevelStartResources();
}

function cityTransitionForPlayer(p) {
  if (!activeLevel || !activeLevel.city || !levelLogic || mapTransition) return null;
  const px = (p.x >> 8), py = (p.y >> 8);
  return (levelLogic.transitions || []).find((transition) => {
    const r = transition.rect;
    return px + PBOX.x < r[0] + r[2] && px + PBOX.x + PBOX.w > r[0] &&
      py + PBOX.y < r[1] + r[3] && py + PBOX.y + PBOX.h > r[1];
  }) || null;
}

function switchCityMap(targetName) {
  const target = allLevels.find((l) => l.city && l.logic && targetName === `Level-City-${l.logic.cityChunk}`);
  if (!target || !activeLevel) return false;
  const fromOrigin = activeLevel.logic.origin || [0, 0];
  const toOrigin = target.logic.origin || [0, 0];
  const dx = Math.sign(toOrigin[0] - fromOrigin[0]), dy = Math.sign(toOrigin[1] - fromOrigin[1]);
  const oldCamX = cam.x, oldCamY = cam.y;
  const globalPositions = players.map((p) => [
    (p.x >> 8) + fromOrigin[0] * 8 + dx * 12,
    (p.y >> 8) + fromOrigin[1] * 8 + dy * 12,
  ]);
  const canvas = gbc && gbc.canvas;
  const snapshot = document.createElement("canvas");
  snapshot.width = GBC_W; snapshot.height = GBC_H;
  if (canvas) snapshot.getContext("2d").drawImage(canvas, 0, 0);

  useLayout(target);
  assets.tilesetImage = assets.cityTileset;
  scanTilesetTransparency();
  hitImages.tileset = makeHitImage(assets.tilesetImage);
  hitImages.luckyTileset = makeLuckyHitImage(assets.tilesetImage);
  itemsLayer = initialItemsLayer.slice();
  itemsAttrs = initialItemsAttrs.slice();
  barrierHp.clear(); barrierHit.clear(); tileOffY.clear();
  for (let i = 0; i < MAP_W * MAP_H; i++) syncMapCell(i);
  players.forEach((p, i) => {
    p.x = (globalPositions[i][0] - toOrigin[0] * 8) << 8;
    p.y = (globalPositions[i][1] - toOrigin[1] * 8) << 8;
    unstickPlayer(p, true);
  });
  enemies = []; globalThis.noVisibleEnemyFrames = 0; bullets = []; teleportEffects = []; specialExplosions = []; enemyDeathEffects = [];
  blasts.clear();
  initInteractives();
  resetComposites();
  initSpawnPoints();
  cam.x = Math.max(0, Math.min(MAP_W * 8 - 160, (players[0].x >> 8) - 72));
  cam.y = Math.max(0, Math.min(MAP_H * 8 - VIEW_H, (players[0].y >> 8) - (VIEW_H >> 1)));
  // El nuevo mapa ya se dibuja en su posicion final. El mapa anterior se
  // coloca en la misma referencia mundial para que el solape conserve los
  // mismos tiles durante la animacion y luego sale en la direccion del viaje.
  const sharedOffsetX = oldCamX - cam.x - (toOrigin[0] - fromOrigin[0]) * 8;
  const sharedOffsetY = oldCamY - cam.y - (toOrigin[1] - fromOrigin[1]) * 8;
  mapTransition = {
    snapshot, age: 0, duration: 18, dx, dy,
    offsetX: sharedOffsetX, offsetY: sharedOffsetY,
    exitX: -dx * GBC_W, exitY: -dy * VIEW_H,
    frameSnapshot: null,
  };
  return true;
}
