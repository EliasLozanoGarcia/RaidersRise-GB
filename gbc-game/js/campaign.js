"use strict";
/* Campanas de Single Player y progreso persistente. */

const CAMPAIGN_SAVE_KEY = "raidersCampaignProgress";
const CAMPAIGN_TIME_LIMIT_FRAMES = Math.round((9 * 60 + 59) * 59.73);
const CAMPAIGN_TIME_BONUS_FRAMES = Math.floor(30 * 59.73);

// La campaña de Kathy usa los catorce mapas Level0 preparados en Tiled.
const CAMPAIGNS = [
  { character: 0, name: "KATHY", levels: [
    { id: "kathy-01", map: "Level0-1", intro: "kathy-01-intro", objective: { type: "clear-and-exit" } },
    { id: "kathy-02", map: "Level0-2", intro: "kathy-02-intro", objective: { type: "clear-and-exit" } },
    { id: "kathy-03", map: "Level0-3", outro: "kathy-03-outro", objective: { type: "clear-and-exit" } },
    { id: "kathy-04", map: "Level0-4", intro: "kathy-04-intro", objective: { type: "clear-and-exit" } },
    { id: "kathy-05", map: "Level0-5", intro: "kathy-05-intro", objective: { type: "clear-and-exit" } },
    { id: "kathy-06", map: "Level0-6", objective: { type: "clear-and-exit" } },
    { id: "kathy-07", map: "Level0-7", objective: { type: "clear-and-exit" } },
    { id: "kathy-08", map: "Level0-8", objective: { type: "clear-and-exit" } },
    { id: "kathy-09", map: "Level0-9", objective: { type: "clear-and-exit" } },
    { id: "kathy-10", map: "Level0-10", objective: { type: "clear-and-exit" } },
    { id: "kathy-11", map: "Level0-11", objective: { type: "clear-and-exit" } },
    { id: "kathy-12", map: "Level0-12", objective: { type: "clear-and-exit" } },
    { id: "kathy-13", map: "Level0-13", objective: { type: "clear-and-exit" } },
    { id: "kathy-14", map: "Level0-14", intro: "kathy-14-intro", objective: { type: "clear-and-exit" } },
  ] },
  { character: 1, name: "KURT", unlockAfter: 0, levels: [
    { id: "kurt-01", map: "Level1-1", objective: { type: "clear-and-exit" } },
    { id: "kurt-02", map: "Level1-2", objective: { type: "clear-and-exit" } },
    { id: "kurt-03", map: "Level1-3", objective: { type: "clear-and-exit" } },
  ] },
];

let campaignProgress = { unlocked: [0], completed: {}, level: 1, character: 0, upgrades: {} };
let campaignTimeRemaining = CAMPAIGN_TIME_LIMIT_FRAMES;
let campaignTimeExpired = false;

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
  campaignTimeRemaining = CAMPAIGN_TIME_LIMIT_FRAMES;
  campaignTimeExpired = false;
  if (typeof upg !== "undefined") upg = {};
  saveCampaignProgress();
}

function beginCampaign(character = 0, fresh = false) {
  if (fresh) resetCampaignProgress();
  readCampaignProgress();
  if (!campaignProgress.unlocked.includes(character)) return false;
  campaignProgress.character = character;
  campaignProgress.level = 1;
  campaignTimeRemaining = CAMPAIGN_TIME_LIMIT_FRAMES;
  campaignTimeExpired = false;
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
