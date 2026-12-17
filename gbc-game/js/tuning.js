"use strict";
/* Panel de ajuste en tiempo real (sliders sobre CFG). */

// Panel de ajuste en tiempo real: un slider por cada numero de CFG (y de CFG.enemyTypes).
(function buildTuningPanel() {
  const panel = document.getElementById("tuning");
  if (!panel) return;
  const debugToggle = document.getElementById("debug-overlay");
  if (debugToggle) {
    window.DEBUG_OVERLAY = false;
    debugToggle.addEventListener("change", () => { window.DEBUG_OVERLAY = debugToggle.checked; });
  }
  const makeCollapsible = (group, title) => {
    const legend = group.querySelector("legend");
    legend.textContent = `▼ ${title}`;
    legend.setAttribute("role", "button");
    legend.setAttribute("tabindex", "0");
    const toggle = () => {
      const collapsed = group.classList.toggle("tuning-collapsed");
      legend.textContent = `${collapsed ? "▶" : "▼"} ${title}`;
      legend.setAttribute("aria-expanded", String(!collapsed));
    };
    legend.addEventListener("click", toggle);
    legend.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    });
    legend.setAttribute("aria-expanded", "true");
  };
  const addSlider = (group, obj, key, label, fixedMax) => {
    const def = obj[key];
    const frac = !Number.isInteger(def);
    const max = fixedMax || (def === 0 ? 10 : Math.abs(def) * 4);
    const row = document.createElement("label");
    const name = document.createElement("span");
    name.textContent = label;
    const input = document.createElement("input");
    input.type = "range";
    input.min = 0;
    input.max = frac ? Math.ceil(max * 100) / 100 : Math.ceil(max);
    input.step = frac ? (Math.abs(def) < 1 ? 0.01 : 0.05) : 1;
    input.value = def;
    const val = document.createElement("b");
    val.textContent = def;
    input.addEventListener("input", () => { obj[key] = Number(input.value); val.textContent = input.value; });
    input.addEventListener("change", () => input.blur());
    row.append(name, input, val);
    group.appendChild(row);
  };
  const addGroup = (title, obj, prefix) => {
    const group = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = title;
    group.appendChild(legend);
    makeCollapsible(group, title);
    for (const key of Object.keys(obj)) {
      if (typeof obj[key] === "number" && !(obj === CFG && key.startsWith("wave") && key !== "wavePause")) addSlider(group, obj, key, prefix + key);
    }
    panel.appendChild(group);
  };
  const waves = document.createElement("fieldset");
  const wl = document.createElement("legend");
  wl.textContent = "Enemigos por oleada (repartidos entre puntos normales)";
  waves.appendChild(wl);
  makeCollapsible(waves, "Enemigos por oleada (repartidos entre puntos normales)");
  const WAVE_KEYS = { waveBase: "enemigos oleada 1", wavePerWave: "extra por oleada", waveMax: "maximo por oleada" };
  for (const k of Object.keys(WAVE_KEYS)) addSlider(waves, CFG, k, WAVE_KEYS[k], 300);
  panel.appendChild(waves);
  addGroup("Juego", CFG, "");
  for (const t of Object.keys(CFG.enemyTypes)) addGroup("Enemigo: " + t, CFG.enemyTypes[t], "");

  const levels = document.createElement("fieldset");
  levels.className = "level-cheats";
  const levelsLegend = document.createElement("legend");
  levelsLegend.textContent = "Cheats - saltar a nivel";
  levels.appendChild(levelsLegend);
  makeCollapsible(levels, "Cheats - saltar a nivel");
  const levelList = document.createElement("div");
  levelList.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;";
  levels.appendChild(levelList);

  const populateLevels = () => {
    levelList.replaceChildren();
    if (typeof allLevels === "undefined") return;
    for (const levelData of allLevels) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = levelData.mapKey;
      button.style.cssText = "cursor:pointer;";
      button.addEventListener("click", () => {
        if (typeof resetGame !== "function") return;
        resetGame(false, false, levelData.mapKey);
        if (typeof sfx === "function") sfx("open");
      });
      levelList.appendChild(button);
    }
  };
  window.addEventListener("levels-ready", populateLevels);
  panel.appendChild(levels);
  populateLevels();
})();
