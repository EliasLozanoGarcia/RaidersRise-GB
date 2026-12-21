"use strict";
/* Bucle principal: update(), inicializacion y game loop. */

window.pauseSel = 0;
const EXIT_FAILSAFE_FRAMES = 600; // diez segundos a ~60 FPS sin enemigos visibles

function update() {
  if (screen === "cinematic") { updateCinematic(); return; }
  if (screen !== "game") { updateMenu(); return; }
  if (typeof mapTransition !== "undefined" && mapTransition) {
    if (++mapTransition.age >= mapTransition.duration) mapTransition = null;
    return;
  }
  if (shop) { updateShop(); return; }

  const prAll = input.pressed[0] | input.pressed[1];
  if (!gameOver && (prAll & BTN.START)) {
    paused = !paused;
    window.pauseSel = 0;
    return;
  }
  if (paused) {
    if (prAll & BTN.UP) window.pauseSel = (window.pauseSel + 3) % 4;
    if (prAll & BTN.DOWN) window.pauseSel = (window.pauseSel + 1) % 4;
    if (prAll & (BTN.A | BTN.START)) {
      if (window.pauseSel === 0) {
        paused = false; // Continuar
      } else if (window.pauseSel === 1) {
        openShop("pause");
      } else if (window.pauseSel === 2) {
        paused = false;
        resetGame(false, true); // Reiniciar el nivel sin consolidar compras de este intento
        players[1].active = multiplayer &&
          (typeof DEBUG_DISABLE_PLAYER_2 === "undefined" || !DEBUG_DISABLE_PLAYER_2);
      } else if (window.pauseSel === 3) {
        paused = false;
        resetGame();
        openSelect(); // Salir al menú
      }
    }
    return;
  }

  // `vis` solo se activa durante el render cuando el sprite ha pasado el
  // culling y realmente se ha reservado para dibujarse en pantalla.
  const visibleEnemy = enemies.some((enemy) => enemy.hp > 0 && enemy.vis === true);
  const noVisibleFrames = globalThis.noVisibleEnemyFrames || 0;
  globalThis.noVisibleEnemyFrames = visibleEnemy ? 0 : Math.min(EXIT_FAILSAFE_FRAMES, noVisibleFrames + 1);
  if (typeof storyModeActive === "function" && storyModeActive() &&
      globalThis.noVisibleEnemyFrames >= EXIT_FAILSAFE_FRAMES && typeof openExitDoors === "function") {
    openExitDoors();
  }

  // Cheat de desarrollo: K elimina los enemigos activos durante la partida.
  if (!gameOver && (prAll & BTN.CHEAT_K)) {
    for (const enemy of enemies) if (enemy.hp > 0) damageEnemy(enemy, enemy.hp);
    return;
  }

  if (gameOver) {
    if (prAll & (BTN.UP | BTN.DOWN)) goSel ^= 1;
    if (prAll & (BTN.START | BTN.A)) {
      if (goSel === 0) openSelect();
      else screen = "splash";
    }
    return;
  }

  stats.time++;
  const storyActive = typeof storyModeActive === "function" && storyModeActive();
  if (storyActive && typeof campaignTimeRemaining !== "undefined" && campaignTimeRemaining > 0) {
    campaignTimeRemaining--;
    if (campaignTimeRemaining === 0) {
      campaignTimeExpired = true;
      gameOver = true;
      goSel = 0;
      return;
    }
  }
  const live = players.filter(p => p.active && p.hp > 0);
  const end = levelLogic && levelLogic.end;

  // Llegada a la zona END: todos los jugadores vivos dentro.
  const missionComplete = !storyActive ||
    (typeof storyObjectiveComplete === "function" && storyObjectiveComplete());
  if (storyActive && missionComplete && typeof openExitDoors === "function") openExitDoors();
  if (missionComplete &&
      end && live.length && live.every((p) => {
    const cx = (p.x >> 8) + 8, cy = (p.y >> 8) + 8;
    return cx >= end[0] && cx < end[0] + end[2] && cy >= end[1] && cy < end[1] + end[3];
  })) {
    if (typeof storyModeActive === "function" && storyModeActive() &&
        typeof storyObjectiveComplete === "function" && !storyObjectiveComplete()) return;
    sfx("open");
    if (typeof storyModeActive === "function" && storyModeActive()) {
      const completedLevel = level;
      const completedDefinition = storyLevelDefinition(completedLevel);
      commitStoryLevel();
      const campaignComplete = storyCampaignComplete();
      if (!campaignComplete) {
        const savedResources = players.map((p) => ({
          coins: p.coins, crystals: p.crystals, keys: p.keys, grenades: p.grenades,
          tpCharges: p.tpCharges, ultCharges: p.ultCharges, ultCooldown: p.ultCooldown, active: p.active,
        }));
        level++;
        resetGame(true);
        players.forEach((p, i) => Object.assign(p, savedResources[i] || {}));
        if (typeof captureLevelStartResources === "function") captureLevelStartResources();
      }
      const nextDefinition = campaignComplete ? null : storyLevelDefinition(level);
      const cinematicIds = [
        completedDefinition && completedDefinition.outro,
        nextDefinition && nextDefinition.intro,
      ].filter(Boolean);
      const continueCampaign = (cinematicIndex = 0) => {
        if (typeof startCinematic === "function" && cinematicIndex < cinematicIds.length) {
          startCinematic(cinematicIds[cinematicIndex], () => continueCampaign(cinematicIndex + 1));
        } else if (campaignComplete) {
          gameOver = true;
          goSel = 0;
        }
      };
      if (completedLevel >= 4) openShop("story-win", continueCampaign);
      else continueCampaign();
    } else openShop("win");
    return;
  }

  if (multiplayer && (typeof DEBUG_DISABLE_PLAYER_2 === "undefined" || !DEBUG_DISABLE_PLAYER_2) &&
      !players[1].active && input.held[1]) {
    const firstPlayer = players[0];
    const [joinX, joinY] = findFree(
      (firstPlayer.x >> 8) + 12,
      firstPlayer.y >> 8,
      PBOX,
      (x, y) => players.some((player) =>
        player.active &&
        player.hp > 0 &&
        overlap(x, y, PBOX, player.x >> 8, player.y >> 8, PBOX)
      )
    );
    players[1].x = joinX << 8;
    players[1].y = joinY << 8;
    players[1].active = true;
  }

  teleportEffects = teleportEffects.filter((effect) => {
    effect.age++;
    return effect.age < CFG.teleportEffectFrames;
  });
  enemyDeathEffects = enemyDeathEffects.filter((effect) => {
    effect.age++;
    return effect.age < CFG.enemyDeathFrames;
  });
  updateSpecialExplosions();
  for (const [idx, timer] of blasts) {
    if (timer <= 1) blasts.delete(idx);
    else blasts.set(idx, timer - 1);
  }

  for (const p of players) if (p.active && p.hp > 0 && p.shield > 0) p.shield--;
  updateInteractives();
  updateCoins();
  for (const p of players) updatePlayer(p);

  if (multiplayer && typeof activeLevel !== "undefined" && activeLevel && activeLevel.city) {
    const trigger = players.filter((p) => p.active && p.hp > 0)
      .map(cityTransitionForPlayer).find(Boolean);
    if (trigger && switchCityMap(trigger.to)) return;
  }

  updateCamera(live);

  updateBullets();

  updateEnemies();
  for (const e of enemies) {
    if (e.hit > 0) e.hit--;
    for (const p of live) {
      if (p.hp > 0 && !p.tp && !p.dash && p.inv === 0 && p.shield === 0 && overlap(p.x >> 8, p.y >> 8, PBOX, e.x >> 8, e.y >> 8, e.box)) {
        p.hp--;
        sfx("hurt");
        p.inv = invulnFrames(p);
        p.hit = CFG.hurtFlash;
      }
    }
  }

  if (!players.some((p) => p.active && p.hp > 0)) {
    gameOver = true;
    goSel = 0;
    return;
  }
  updateSpawnPoints();
}

function updateCamera(live) {
  if (wallShake > 0) return;
  if (live.length) {
    let mx = 0, my = 0;
    for (const p of live) { mx += (p.x >> 8) + 8; my += (p.y >> 8) + 12; }
    if (live.length > 1) { mx >>= 1; my >>= 1; }
    const tx = Math.max(0, Math.min(MAP_W * 8 - 160, mx - 80));
    const ty = Math.max(0, Math.min(MAP_H * 8 - VIEW_H, my - (VIEW_H >> 1)));
    const dxc = tx - cam.x, dyc = ty - cam.y;
    cam.x += dxc < 0 ? -((-dxc) >> 2) : dxc >> 2;
    cam.y += dyc < 0 ? -((-dyc) >> 2) : dyc >> 2;
  }
}

// Proyectiles: movimiento, impacto en enemigos, paredes y objetos.
function updateBullets() {
  for (const b of bullets) {
    // Una bala siempre debe tener una vida finita, incluso en mapas sin
    // colisiones. Evita que un proyectil mal formado bloquee el bucle del juego.
    if (!Number.isFinite(b.life) || (!b.linger && !Number.isFinite(b.vx + b.vy))) {
      b.dead = true;
      continue;
    }
    if (b.linger !== undefined) {
      if (--b.linger <= 0) b.dead = true;
      continue;
    }
    b.life -= Math.max(Math.abs(b.vx), Math.abs(b.vy));
    if (b.life <= 0) {
      b.dead = true;
      continue;
    }

    const startX = b.x, startY = b.y;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) / 256));
    const beamHits = b.beam ? new Set() : null;
    for (let step = 0; step <= steps; step++) {
      b.x = startX + Math.trunc(b.vx * step / steps);
      b.y = startY + Math.trunc(b.vy * step / steps);
      const bx = b.x >> 8, by = b.y >> 8;
      const gy = by + (b.beam ? 0 : CFG.bulletGroundOffset);
      if (bulletBlocked(b, bx, gy)) {
        const hits = b.beam ? 3 : 1;
        for (let k = 0; k < hits; k++) checkBulletHitItems(bx, gy);
        b.linger = CFG.bulletLinger;
        break;
      }
      hitBulletBarrier(b, bx, gy);
      if (step === 0) continue;

      const pad = b.beam ? 4 : CFG.bulletHitPad;
      let hitBox = { x: -pad, y: -pad, w: 2 * pad + (b.beam ? 0 : 1), h: 2 * pad + (b.beam ? 0 : 1) };
      if (b.direct && b.bulletFrame === 0) hitBox = { x: -1, y: -4, w: 3, h: 8 };
      else if (b.direct && b.bulletFrame === 1) hitBox = { x: -4, y: -4, w: 8, h: 8 };
      else if (b.direct && b.bulletFrame === 2) hitBox = { x: -4, y: -1, w: 8, h: 3 };
      for (const e of enemies) {
        const targetBox = b.direct
          ? { x: 0, y: -enemySpriteOffset(e), w: e.size, h: e.size }
          : e.box;
        if (e.hp <= 0 || !attackReachesBox(bx, gy, e.x >> 8, e.y >> 8, targetBox, b.beam ? 0 : CFG.bulletGroundOffset)) continue;
        const overlapHit = overlap(bx, by, hitBox, e.x >> 8, e.y >> 8, targetBox);
        if (b.beam) {
          if (overlapHit && !beamHits.has(e)) {
            beamHits.add(e);
            damageEnemy(e, 99);
          }
        } else if (b.direct && overlapHit) {
          damageEnemy(e, 1 + upgradeAmount("dmg", b.owner));
          b.dead = true;
          break;
        } else if (!b.direct) {
          const dx = (e.x >> 8) + 4 - bx, dy = (e.y >> 8) + 4 - by;
          if (dx * dx + dy * dy <= CFG.fuseRadius * CFG.fuseRadius || overlapHit) {
            explode(bx, by, b.owner);
            sfx("explosion");
            b.dead = true;
            break;
          }
        }
      }
      if (b.dead) break;
    }
  }
  bullets = bullets.filter(b => !b.dead);
  enemies = enemies.filter(e => e.hp > 0);
}

// ------------------------------------------------------------ Inicializacion
const HIT_SPRITES = ["playerImage", "kurtImage", "skreekImage"];
const ENEMY_HIT_SPRITES = ["enemyImage", "bigSlugImage", "beeImage"];

async function start() {
  await loadUpgradeCsv();
  assets = await DMGLoader.init();
  if (typeof registerCinematics === "function") registerCinematics(assets.cinematicScenes, assets.cinematicImages);
  allLevels = assets.levels;
  window.dispatchEvent(new Event("levels-ready"));
  initPickupTiles();
  initHud();
  initText();
  initAboutQr();
  initEnemyFrameBottoms();
  for (const key of HIT_SPRITES) hitImages[key] = makeHitImage(assets[key]);
  Object.assign(hitImages, makeEnemyHitImages(Object.fromEntries(ENEMY_HIT_SPRITES.map((key) => [key, assets[key]]))));
  gbc.ctx.imageSmoothingEnabled = false;
  resetGame(); // carga el primer nivel (useLayout) y deja todo listo

  const STEP = 1000 / 59.73;
  let last = performance.now(), acc = 0;

  function loop(now) {
    acc += Math.min(now - last, 100);
    last = now;
    while (acc >= STEP) {
      acc -= STEP;
      input.poll();
      update();
      if (!paused) frame++;
    }
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

start().catch((error) => {
  console.error("No se pudo iniciar el juego:", error);
  document.getElementById("info").textContent = `Error al iniciar: ${error.message}`;
});
