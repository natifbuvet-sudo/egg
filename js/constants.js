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

// V2.126.1: Full 12x17 Home Farm vehicle base price table fitted to Egg, Inc. Wiki PriceCurve formula (copy #1..#17)
export const VEHICLE_COPY_PRICES = [
  [0, 22.42, 40.42, 65.77, 100.9, 148.5, 211.4, 294.4, 400.9, 537.8, 710.1, 926.9, 1195.0, 1527.0, 1929.0, 2422.0, 3009.0],
  [544.54, 1060.0, 1919.0, 3289.0, 5393.0, 8525.0, 13060.0, 19510.0, 28440.0, 40540.0, 56760.0, 78230.0, 106000.0, 141900.0, 187300.0, 244700.0, 316000.0],
  [52870, 232200.0, 773000.0, 2128000.0, 5097000.0, 11010000.0, 21840000.0, 40570000.0, 71370000.0, 119900000.0, 193700000.0, 302600000.0, 459100000.0, 679700000.0, 983700000.0, 1394000000.0, 1940000000.0],
  [14962367, 28590000.0, 51410000.0, 88050000.0, 144600000.0, 229300000.0, 352600000.0, 527600000.0, 770400000.0, 1101000000.0, 1546000000.0, 2133000000.0, 2895000000.0, 3882000000.0, 5129000000.0, 6709000000.0, 8670000000.0],
  [4359000000.0, 39890000000.0, 205500000000.0, 754500000000.0, 2219000000000.0, 5573000000000.0, 12430000000000.0, 25370000000000.0, 48070000000000.0, 85860000000000.0, 146100000000000.0, 238400000000000.0, 375500000000000.0, 573600000000000.0, 853600000000000.0, 1240000000000000.0, 1764000000000000.0],
  [58163000000000.0, 498900000000000.0, 2465000000000000.0, 8813000000000000.0, 2.536e+16, 6.271e+16, 1.382e+17, 2.787e+17, 5.236e+17, 9.29e+17, 1.57e+18, 2.548e+18, 3.993e+18, 6.069e+18, 8.984e+18, 1.3e+19, 1.844e+19],
  [5.93971e+17, 4.767e+18, 2.263e+19, 7.871e+19, 2.22e+20, 5.4e+20, 1.174e+21, 2.343e+21, 4.358e+21, 7.666e+21, 1.286e+22, 2.074e+22, 3.23e+22, 4.885e+22, 7.202e+22, 1.038e+23, 1.465e+23],
  [5.083e+21, 3.978e+22, 1.859e+23, 6.389e+23, 1.79e+24, 4.328e+24, 9.372e+24, 1.866e+25, 3.466e+25, 6.083e+25, 1.02e+26, 1.642e+26, 2.558e+26, 3.869e+26, 5.705e+26, 8.216e+26, 1.159e+27],
  [3.3473e+25, 2.382e+26, 1.056e+27, 3.511e+27, 9.608e+27, 2.284e+28, 4.884e+28, 9.619e+28, 1.773e+29, 3.092e+29, 5.15e+29, 8.257e+29, 1.281e+30, 1.93e+30, 2.834e+30, 4.069e+30, 5.729e+30],
  [1.617e+30, 2.673e+31, 1.795e+32, 7.553e+32, 2.388e+33, 6.239e+33, 1.42e+34, 2.917e+34, 5.517e+34, 9.792e+34, 1.648e+35, 2.655e+35, 4.117e+35, 6.185e+35, 9.034e+35, 1.288e+36, 1.799e+36],
  [5.575e+33, 1.152e+34, 2.193e+34, 3.91e+34, 6.611e+34, 1.069e+35, 1.664e+35, 2.507e+35, 3.674e+35, 5.254e+35, 7.357e+35, 1.01e+36, 1.363e+36, 1.812e+36, 2.374e+36, 3.071e+36, 3.932e+36],
  [2.1125e+37, 3.278e+38, 2.034e+39, 7.991e+39, 2.388e+40, 5.942e+40, 1.297e+41, 2.565e+41, 4.705e+41, 8.112e+41, 1.33e+42, 2.094e+42, 3.181e+42, 4.689e+42, 6.736e+42, 9.458e+42, 1.301e+43]
];

export function getVehicleCopyBasePrice(tier, owned = 0) {
  const row = VEHICLE_COPY_PRICES[tier];
  if (!row) return Infinity;
  const i = Math.max(0, Math.min(row.length - 1, Math.floor(owned)));
  return row[i];
}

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
