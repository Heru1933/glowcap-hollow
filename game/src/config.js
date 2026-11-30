// Glowcap Hollow — tuning numbers and palette in one place.
// Every gameplay value the simulation and the renderer share lives here,
// so a balance change never needs a hunt through the other modules.

export const CFG = {
  worldW: 1280,
  worldH: 720,
  // Phase lengths in seconds. A full cycle is day -> dusk -> night -> dawn.
  dayLen: 90,
  duskLen: 20,
  nightLen: 60,
  // Player.
  playerSpeed: 175,
  playerRadius: 14,
  playerHp: 100,
  hungerMax: 100,
  // Hunger drains from full to empty in about four minutes of play.
  hungerDrainPerSec: 100 / 240,
  hungerStarveDps: 2,
  gatherRange: 52,
  gatherTime: 0.45,
  attackRange: 64,
  attackArc: 1.9,
  attackCooldown: 0.38,
  spearBaseDamage: 18,
  // Wraiths.
  wraithHp: 30,
  wraithSpeed: 56,
  wraithSpeedPerDay: 6,
  wraithDamage: 8,
  wraithAttackCooldown: 0.9,
  wraithTouchRadius: 26,
  matriarchHp: 170,
  matriarchSpeed: 40,
  matriarchDamage: 16,
  wraithsBaseCount: 3,
  wraithsPerNight: 2,
  // Light and fire.
  campfireRadius: 150,
  campfireFuelRadius: 40,
  campfireDps: 14,
  torchRadius: 115,
  playerLanternRadius: 70,
  // Eating.
  rawGlowcapHunger: 22,
  cookedGlowcapHunger: 60,
  // Scoring.
  scorePerDay: 100,
  scorePerKill: 10,
  // World dressing.
  treeCount: 14,
  rockCount: 8,
  glowcapCount: 11,
  shrubCount: 10,
  fireflyCount: 26,
};

// Crafting recipes, in the order the 1-4 keys select them.
export const RECIPES = [
  {
    id: 'campfire',
    key: '1',
    name: 'Campfire',
    cost: { wood: 5, stone: 3 },
    desc: 'Warm light that burns wraiths',
  },
  {
    id: 'torch',
    key: '2',
    name: 'Torch',
    cost: { wood: 2, fiber: 1 },
    desc: 'Carry light with you',
  },
  {
    id: 'palisade',
    key: '3',
    name: 'Palisade',
    cost: { wood: 4 },
    desc: 'Wooden wall, blocks wraiths',
  },
  {
    id: 'spear',
    key: '4',
    name: 'Spear',
    cost: { wood: 3, stone: 2 },
    desc: 'Stronger attacks',
  },
];

export const PALETTE = {
  ground: '#0d2b2a',
  groundLight: '#143c37',
  groundDark: '#08201f',
  shadowPurple: '#2a1b3d',
  canopy: '#1d5c46',
  canopyDark: '#144434',
  trunk: '#5a3d28',
  rock: '#6b7280',
  rockDark: '#4b5563',
  shrub: '#3f7d4e',
  glowcap: '#37f2d6',
  glowcapDark: '#14b8a6',
  fire: '#ff9a3c',
  fireCore: '#ffd166',
  ember: '#ff6b1a',
  wraith: '#b678f0',
  wraithDark: '#7c3aed',
  wraithEye: '#ff5d8f',
  matriarch: '#d946ef',
  player: '#f4e3c1',
  playerCloak: '#3b82f6',
  hudBg: 'rgba(6, 20, 19, 0.72)',
  hudText: '#e8f5e9',
  hudAccent: '#37f2d6',
  danger: '#ff5d5d',
  duskSky: '#f59e0b',
  nightSky: '#0b1026',
};
