"use strict";
/* Objetivos de los niveles de historia. */

function allStoryEnemiesCleared() {
  if (enemies.some((enemy) => enemy.hp > 0)) return false;
  return spawnPoints.every((point) => point.pending === 0 && point.wave >= point.limit);
}

function storyObjectiveComplete() {
  if (!storyModeActive()) return true;
  const objective = storyObjective();
  if (objective.type === "clear-and-exit" || objective.type === "clear") return allStoryEnemiesCleared();
  return false;
}

function storyObjectiveLabel() {
  const objective = storyObjective();
  if (objective.type === "clear-and-exit" || objective.type === "clear") return "ELIMINA A TODOS";
  return "OBJETIVO";
}
