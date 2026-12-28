export const PROTO_URL = 'https://raw.githubusercontent.com/carpetsage/egg/main/protobuf/ei.proto';
export const RESEARCHES_URL = 'https://raw.githubusercontent.com/carpetsage/egg/main/lib/researches.json';

export const CLIENT_INFO = {
  eiUserId: '',
  clientVersion: 73,
  version: '1.35.8',
  build: '111346',
  platform: 'IOS'
};

export const EGG_ORDER = [
  'EDIBLE', 'SUPERFOOD', 'MEDICAL', 'ROCKET_FUEL', 'SUPER_MATERIAL',
  'FUSION', 'QUANTUM', 'IMMORTALITY', 'TACHYON', 'GRAVITON',
  'DILITHIUM', 'PRODIGY', 'TERRAFORM', 'ANTIMATTER', 'DARK_MATTER',
  'AI', 'NEBULA', 'UNIVERSE', 'ENLIGHTENMENT'
];

export const EGG_NAMES = {
  EDIBLE: 'Edible',
  SUPERFOOD: 'Superfood',
  MEDICAL: 'Medical',
  ROCKET_FUEL: 'Rocket Fuel',
  SUPER_MATERIAL: 'Super Material',
  FUSION: 'Fusion',
  QUANTUM: 'Quantum',
  IMMORTALITY: 'CRISPR (Immortality)',
  TACHYON: 'Tachyon',
  GRAVITON: 'Graviton',
  DILITHIUM: 'Dilithium',
  PRODIGY: 'Prodigy',
  TERRAFORM: 'Terraform',
  ANTIMATTER: 'Antimatter',
  DARK_MATTER: 'Dark Matter',
  AI: 'AI',
  NEBULA: 'Nebula',
  UNIVERSE: 'Universe',
  ENLIGHTENMENT: 'Enlightenment',
  CURIOSITY: 'Curiosity (Virtue)',
  INTEGRITY: 'Integrity (Virtue)',
  KINDNESS: 'Kindness (Virtue)',
  RESILIENCE: 'Resilience (Virtue)',
  HUMILITY: 'Humility (Virtue)'
};

export const EGG_BASE_VAL = {
  EDIBLE: 0.25, SUPERFOOD: 1.25, MEDICAL: 6.25, ROCKET_FUEL: 30, SUPER_MATERIAL: 150,
  FUSION: 700, QUANTUM: 3000, IMMORTALITY: 12500, TACHYON: 50000, GRAVITON: 175000,
  DILITHIUM: 525000, PRODIGY: 1500000, TERRAFORM: 10000000, ANTIMATTER: 1000000000,
  DARK_MATTER: 100000000000, AI: 1000000000000, NEBULA: 15000000000000,
  UNIVERSE: 100000000000000, ENLIGHTENMENT: 1e-7
};

export const EGG_FV_COEFF = {
  EDIBLE: 2, SUPERFOOD: 3, MEDICAL: 4, ROCKET_FUEL: 5, SUPER_MATERIAL: 6,
  FUSION: 7, QUANTUM: 8, IMMORTALITY: 9, TACHYON: 10, GRAVITON: 11,
  DILITHIUM: 12, PRODIGY: 13, TERRAFORM: 14, ANTIMATTER: 15, DARK_MATTER: 16,
  AI: 17, NEBULA: 18, UNIVERSE: 19, ENLIGHTENMENT: 6
};

export const EGG_DISCOVER_FV = [
  0, 1e7, 8.4e8, 3.8e10, 2.7e13, 8e15, 3.6e18, 1.5e22, 2.7e25, 1.5e29,
  7.6e32, 2.5e36, 3.2e39, 2e43, 1.9e47, 5.1e51, 3.2e55, 6.4e58, 5.7e64
];

export const EGG_UPGRADE_FV = [
  0, 6.8e7, 5.3e9, 2.4e11, 1.7e14, 5e16, 2.3e19, 9.4e22, 1.7e26, 9.8e29,
  4.8e33, 1.6e37, 2e40, 1.3e44, 1.2e48, 3.2e52, 2e56, 4e60, 3.6e65
];

export const VIRTUE_KEYS = ['CURIOSITY', 'INTEGRITY', 'KINDNESS', 'RESILIENCE', 'HUMILITY'];

export const TANK_CAPACITIES = [2e9, 2e11, 1e13, 1e14, 2e14, 3e14, 4e14, 5e14];

export const HAB_NAMES = [
  'Coop', 'Shack', 'Super Shack', 'Short House', 'The Standard',
  'Long House', 'Double Decker', 'Warehouse', 'Center', 'Bunker',
  'Eggkea', 'HAB 1000', 'Hangar', 'Tower', 'HAB 10,000',
  'Eggtopia', 'Monolith', 'Planet Portal', 'Chicken Universe'
];

export const HAB_BASE = [
  250, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 250000,
  500000, 1000000, 2000000, 5000000, 10000000, 25000000, 50000000, 100000000, 600000000
];

// Exact Egg, Inc. Wiki base prices (copies 1..4) before Cheaper Contractors / events / colleggtibles
export const HAB_BASE_PRICES = [
  [11.27, 29.12, 56.37, 96.57],                  // 0 Coop
  [466.67, 803.90, 1257.27, 1862.80],            // 1 Shack
  [12267, 23533, 40899, 66812],                  // 2 Super Shack
  [340831, 733775, 1418851, 2551206],            // 3 Short House
  [21440014, 68130184, 178.166e6, 408.981e6],    // 4 The Standard
  [2.321e9, 5.958e9, 13.348e9, 27.195e9],        // 5 Long House
  [148.268e9, 392.332e9, 900.473e9, 1.867e12],   // 6 Double Decker
  [17.794e12, 66.090e12, 194.148e12, 485.869e12],// 7 Warehouse
  [3.240e15, 8.753e15, 20.397e15, 42.895e15],    // 8 Center
  [250.213e15, 676.641e15, 1.578e18, 3.319e18],  // 9 Bunker
  [32.567e18, 122.013e18, 360.275e18, 904.175e18],// 10 Eggkea
  [6.046e21, 16.322e21, 37.997e21, 79.802e21],   // 11 HAB 1000
  [463.301e21, 1.249e24, 2.905e24, 6.095e24],    // 12 Hangar
  [59.264e24, 220.221e24, 639.287e24, 1.577e27], // 13 Tower
  [12.468e27, 37.869e27, 95.966e27, 214.604e27], // 14 HAB 10,000
  [2.930e30, 12.853e30, 41.934e30, 112.893e30],  // 15 Eggtopia
  [2.801e33, 15.620e33, 59.242e33, 175.352e33],  // 16 Monolith
  [8.572e36, 58.682e36, 238.756e36, 718.323e36], // 17 Planet Portal
  [321.637e39, 3.590e42, 19.423e42, 71.236e42]   // 18 Chicken Universe
];

export const VEHICLE_NAMES = [
  'Trike', 'Transit Van', 'Pickup', '10 Foot', '24 Foot',
  'Semi', 'Double Semi', 'Future Semi', 'Mega Semi',
  'Hover Semi', 'Quantum Transporter', 'Hyperloop Train'
];

export const VEH_BASE = [
  5000, 15000, 50000, 100000, 250000, 500000,
  1000000, 5000000, 15000000, 30000000, 50000000, 50000000
];

// Exact Egg, Inc. Wiki 1st-copy base prices before Bust Unions / events / colleggtibles
export const VEHICLE_BASE_PRICES = [
  0, 544.54, 52870, 14962367, 4.359e9, 58.163e12,
  593.971e15, 5.083e21, 33.473e24, 1.617e30, 5.575e33, 21.125e36
];

export const SHIP_NAMES = {
  CHICKEN_ONE: 'Chicken One',
  CHICKEN_NINE: 'Chicken Nine',
  CHICKEN_HEAVY: 'Chicken Heavy',
  BCR: 'BCR',
  QUINTILLION_CHICKEN: 'Quintillion Chicken',
  CORVETTE: 'Cornish-Hen Corvette',
  GALENGG: 'Galeggtica',
  DEFIHENT: 'Defihent',
  VOYEGGER: 'Voyegger',
  HENERPRISE: 'Henerprise',
  ATREGGIES: 'Atreggies Henliner'
};

export function normColleggId(raw) {
  return String(raw || '').toLowerCase().trim().replace(/[\s_]+/g, '-');
}

export const COLLEGG_FALLBACK = {
  'carbon-fiber': { name: 'Carbon Fiber', dim: 'SHIPPING_CAPACITY', tiers: [1.01, 1.02, 1.03, 1.05], value: 500 },
  'chocolate': { name: 'Chocolate', dim: 'AWAY_EARNINGS', tiers: [1.25, 1.50, 2.00, 3.00] },
  'easter': { name: 'Easter', dim: 'INTERNAL_HATCHERY_RATE', tiers: [1.01, 1.02, 1.03, 1.05] },
  'firework': { name: 'Firework', dim: 'EARNINGS', tiers: [1.01, 1.02, 1.03, 1.05] },
  'lithium': { name: 'Lithium', dim: 'VEHICLE_COST', tiers: [0.98, 0.96, 0.93, 0.90] },
  'pumpkin': { name: 'Pumpkin', dim: 'SHIPPING_CAPACITY', tiers: [1.01, 1.02, 1.03, 1.05] },
  'silicon': { name: 'Silicon', dim: 'EGG_LAYING_RATE', tiers: [1.01, 1.02, 1.03, 1.05] },
  'waterballoon': { name: 'Waterballoon', dim: 'RESEARCH_COST', tiers: [0.99, 0.98, 0.97, 0.95] },
  'wood': { name: 'Wood', dim: 'AWAY_EARNINGS', tiers: [1.10, 1.25, 1.50, 2.00] },
  'flame-retardant': { name: 'Flame Retardant', dim: 'HAB_COST', tiers: [0.99, 0.95, 0.88, 0.75] },
  'pegg': { name: 'P.E.G.G.', dim: 'HAB_CAPACITY', tiers: [1.01, 1.02, 1.03, 1.05] },
  'ice': { name: 'Ice', dim: 'RESEARCH_COST', tiers: [0.99, 0.98, 0.965, 0.95] },
  'gatoregg': { name: 'Gatoregg', dim: 'EGG_LAYING_RATE', tiers: [1.01, 1.02, 1.03, 1.05] },
  'copper': { name: 'Copper', dim: 'HAB_COST', tiers: [0.95, 0.90, 0.85, 0.80] },
  'burrito': { name: 'Burrito', dim: 'INTERNAL_HATCHERY_RATE', tiers: [1.01, 1.02, 1.03, 1.05] }
};

export const TIER_MAP = { INFERIOR: 'T1', LESSER: 'T2', NORMAL: 'T3', GREATER: 'T4' };
export const STONE_TIER_MAP = { INFERIOR: 'T2', LESSER: 'T3', NORMAL: 'T4' };
export const RARITY_MAP = { COMMON: '', RARE: 'R', EPIC: 'E', LEGENDARY: 'L' };

export const SUFFIXES = [
  '', 'K', 'M', 'B', 'T', 'q', 'Q', 's', 'S', 'o', 'N', 'd', 'U', 'D',
  'Td', 'qd', 'Qd', 'sd', 'Sd', 'Od', 'Nd', 'V', 'uV', 'dV', 'tV', 'qV',
  'QV', 'sV', 'SV', 'OV', 'NV', 'Tg'
];

export function fmt(n) {
  n = Number(n) || 0;
  if (!isFinite(n)) return '∞';
  if (n < 0) n = 0;
  let i = 0;
  while (n >= 1000 && i < SUFFIXES.length - 1) {
    n /= 1000;
    i++;
  }
  return (i ? n.toFixed(2) : Math.round(n)) + SUFFIXES[i];
}

export function fmtWait(mins) {
  if (!isFinite(mins) || mins <= 0) return 'מיידי';
  if (mins < 1) return 'פחות מדקה';
  if (mins < 60) return `${Math.round(mins)} דק׳`;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h >= 48) return `${Math.round(h / 24)} ימים`;
  return `${h} ש׳${m > 0 ? ` ו-${m} ד׳` : ''}`;
}
