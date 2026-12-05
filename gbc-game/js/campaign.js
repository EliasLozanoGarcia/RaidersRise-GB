"use strict";
/* Campanas de Single Player y progreso persistente. */

const CAMPAIGN_SAVE_KEY = "raidersCampaignProgress";

// Durante el prototipo se reutilizan los mapas Level0 existentes. La tabla es
// deliberadamente declarativa para poder sustituirlos por mapas Kathy-01, etc.
const CAMPAIGNS = [
  { character: 0, name: "KATHY", levels: [
    { id: "kathy-01", map: "Level0-1", intro: "kathy-01-intro", objective: { type: "clear-and-exit" } },
    { id: "kathy-02", map: "Level0-2", intro: "kathy-02-intro", objective: { type: "clear-and-exit" } },
    { id: "kathy-03", map: "Level0-3", outro: "kathy-03-outro", objective: { type: "clear-and-exit" } },
  ] },
  { character: 1, name: "KURT", unlockAfter: 0, levels: [
    { id: "kurt-01", map: "Level1-1", objective: { type: "clear-and-exit" } },
    { id: "kurt-02", map: "Level1-2", objective: { type: "clear-and-exit" } },
    { id: "kurt-03", map: "Level1-3", objective: { type: "clear-and-exit" } },
  ] },
];

let campaignProgress = { unlocked: [0], completed: {}, level: 1, character: 0, upgrades: {} };

function storyModeActive() {
  return typeof multiplayer === "undefined" || !multiplayer;
}

function currentCampaign() {
  return CAMPAIGNS.find((campaign) => campaign.character === campaignProgress.character) || CAMPAIGNS[0];
}

function storyLevelDefinition(n = level) {
  return currentCampaign().levels[n - 1] || null;
}

function storyObjective() {
  return (storyLevelDefinition() || {}).objective || { type: "clear-and-exit" };
}

function readCampaignProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(CAMPAIGN_SAVE_KEY) || "null");
    if (saved && Array.isArray(saved.unlocked) && saved.completed && saved.character !== undefined)
      campaignProgress = { ...campaignProgress, ...saved };
  } catch (error) { /* partida ausente o corrupta: se empieza de cero */ }
  return campaignProgress;
}

function saveCampaignProgress() {
  try { localStorage.setItem(CAMPAIGN_SAVE_KEY, JSON.stringify(campaignProgress)); } catch (error) { /* sin almacenamiento */ }
}

function resetCampaignProgress() {
  campaignProgress = { unlocked: [0], completed: {}, level: 1, character: 0, upgrades: {} };
  if (typeof upg !== "undefined") upg = {};
  saveCampaignProgress();
}

function beginCampaign(character = 0, fresh = false) {
  if (fresh) resetCampaignProgress();
  readCampaignProgress();
  if (!campaignProgress.unlocked.includes(character)) return false;
  campaignProgress.character = character;
  campaignProgress.level = 1;
  if (typeof level !== "undefined") level = 1;
  saveCampaignProgress();
  return true;
}

function commitStoryLevel() {
  const campaign = currentCampaign();
  const key = `${campaign.character}:${level}`;
  campaignProgress.completed[key] = true;
  campaignProgress.level = Math.min(level + 1, campaign.levels.length);
  if (level >= campaign.levels.length) {
    const next = CAMPAIGNS.find((candidate) => candidate.unlockAfter === campaign.character);
    if (next && !campaignProgress.unlocked.includes(next.character)) campaignProgress.unlocked.push(next.character);
  }
  if (typeof upg !== "undefined") campaignProgress.upgrades = { ...upg };
  saveCampaignProgress();
}

function storyCampaignComplete() {
  return level >= currentCampaign().levels.length;
}

readCampaignProgress();
