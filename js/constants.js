export const PROTO_URL = 'https://raw.githubusercontent.com/carpetsage/egg/main/protobuf/ei.proto';
export const RESEARCHES_URL = 'https://raw.githubusercontent.com/carpetsage/egg/main/lib/researches.json';

export const CLIENT_INFO = {
  eiUserId: '',
  // NOTE: version string bumped toward the current 1.38.x game release, but the
  // matching clientVersion integer / build for 1.38.x could not be determined
  // confidently from the code, so clientVersion/build are left unchanged.
  // Verify against a real 1.38.x backup before trusting these values.
  clientVersion: 73,
  version: '1.38.0',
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
  250, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000,
  500000, 1000000, 2000000, 5000000, 10000000, 25000000, 50000000, 100000000, 600000000
];

// V2.127: Bit-exact 19x4 habitat base prices computed directly from official Egg, Inc. habs.csv (home & virtue)
export const HAB_BASE_PRICES = [
  [11.2668, 29.1243, 56.3653, 96.5705], // 0 Coop
  [466.669, 803.897, 1257.27, 1862.8], // 1 Shack
  [12267.1, 23532.7, 40899.2, 66811.5], // 2 Super Shack
  [340831, 733775, 1.41885e+06, 2.55121e+06], // 3 Short House
  [2.144e+07, 6.81302e+07, 1.78166e+08, 4.08981e+08], // 4 The Standard
  [2.32089e+09, 5.95807e+09, 1.33478e+10, 2.7195e+10], // 5 Long House
  [1.48268e+11, 3.92332e+11, 9.00473e+11, 1.86667e+12], // 6 Double Decker
  [1.77935e+13, 6.60897e+13, 1.94148e+14, 4.85869e+14], // 7 Warehouse
  [3.24036e+15, 8.75296e+15, 2.03967e+16, 4.28946e+16], // 8 Center
  [2.50213e+17, 6.76641e+17, 1.57781e+18, 3.31927e+18], // 9 Bunker
  [3.25673e+19, 1.22013e+20, 3.60275e+20, 9.04175e+20], // 10 Eggkea
  [6.04576e+21, 1.63222e+22, 3.79972e+22, 7.98022e+22], // 11 Hab 1000
  [4.63301e+23, 1.24935e+24, 2.90526e+24, 6.09521e+24], // 12 Hangar
  [5.9264e+25, 2.20221e+26, 6.39287e+26, 1.57665e+27], // 13 Tower
  [1.24677e+28, 3.78693e+28, 9.59659e+28, 2.14604e+29], // 14 Hab 10,000
  [2.92995e+30, 1.28533e+31, 4.19336e+31, 1.12893e+32], // 15 Eggtopia
  [2.80113e+33, 1.56199e+34, 5.92415e+34, 1.75352e+35], // 16 Monolith
  [8.57218e+36, 5.86822e+37, 2.38756e+38, 7.18323e+38], // 17 Planet Portal
  [3.21637e+41, 3.58951e+42, 1.94228e+43, 7.12362e+43] // 18 Chicken Universe
];

export const HAB_BASE_PRICES_VIRTUE = [
  [59.1791, 124.216, 195.112, 271.866], // 0 Coop
  [917.412, 1212, 1529.73, 1870.61], // 1 Shack
  [7666.25, 10501.3, 13739.1, 17451.1], // 2 Super Shack
  [46274.6, 67414.8, 93775.6, 126141], // 3 Short House
  [420446, 793423, 1.37022e+06, 2.22519e+06], // 4 The Standard
  [6.33733e+06, 1.14327e+07, 1.92559e+07, 3.07639e+07], // 5 Long House
  [9.821e+07, 1.90664e+08, 3.41075e+08, 5.7288e+08], // 6 Double Decker
  [2.96859e+09, 7.75038e+09, 1.72586e+10, 3.43396e+10], // 7 Warehouse
  [1.47501e+11, 3.08995e+11, 5.86217e+11, 1.03247e+12], // 8 Center
  [4.08886e+12, 8.64068e+12, 1.64995e+13, 2.92012e+13], // 9 Bunker
  [1.72448e+14, 4.73363e+14, 1.0903e+15, 2.22027e+15], // 10 Eggkea
  [9.91019e+15, 2.10101e+16, 4.02048e+16, 7.12101e+16], // 11 Hab 1000
  [2.84719e+17, 6.02995e+17, 1.15268e+18, 2.03987e+18], // 12 Hangar
  [1.20099e+19, 3.28536e+19, 7.54034e+19, 1.53035e+20], // 13 Tower
  [7.94834e+20, 1.8716e+21, 3.86637e+21, 7.25866e+21], // 14 Hab 10,000
  [5.66042e+22, 1.75231e+23, 4.33965e+23, 9.26748e+23], // 15 Eggtopia
  [1.09286e+25, 4.05061e+25, 1.12594e+26, 2.60641e+26], // 16 Monolith
  [5.69377e+27, 2.74267e+28, 8.88364e+28, 2.27268e+29], // 17 Planet Portal
  [5.25132e+31, 3.89346e+32, 1.57939e+33, 4.63913e+33] // 18 Chicken Universe
];

export function getHabCopyBasePrice(tier, owned = 0, isVirtue = false) {
  const tbl = isVirtue ? HAB_BASE_PRICES_VIRTUE : HAB_BASE_PRICES;
  const row = tbl[tier];
  if (!row) return Infinity;
  const i = Math.max(0, Math.min(3, Math.floor(owned)));
  return row[i];
}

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

// V2.126.2: Bit-exact 12x17 vehicle base prices computed directly from official Egg, Inc. price_curve.csv (home & virtue, copy #1..#17)
export const VEHICLE_COPY_PRICES = [
  [0, 22.4145, 40.3414, 65.5209, 100.401, 147.713, 210.385, 293.382, 400.164, 537.673, 711.146, 929.518, 1199.79, 1534.76, 1941.07, 2439.24, 3033.17],
  [544.539, 1063.79, 1931.94, 3319.42, 5454.67, 8636.3, 13250.4, 19805.3, 28899.2, 41228.4, 57762.2, 79643.8, 107932, 144570, 190825, 249353, 321948],
  [52869.9, 232660, 774343, 2.12881e+06, 5.09325e+06, 1.09892e+07, 2.17847e+07, 4.04502e+07, 7.11256e+07, 1.19425e+08, 1.9281e+08, 3.00964e+08, 4.56288e+08, 6.74833e+08, 9.75766e+08, 1.38108e+09, 1.92011e+09],
  [1.49624e+07, 2.85688e+07, 5.13588e+07, 8.79236e+07, 1.44366e+08, 2.28722e+08, 3.51479e+08, 5.25572e+08, 7.66749e+08, 1.09475e+09, 1.53593e+09, 2.11705e+09, 2.87062e+09, 3.84582e+09, 5.07708e+09, 6.63431e+09, 8.56666e+09],
  [4.35881e+09, 3.95787e+10, 2.02666e+11, 7.41131e+11, 2.17364e+12, 5.44704e+12, 1.21358e+13, 2.47431e+13, 4.68537e+13, 8.36849e+13, 1.42387e+14, 2.32424e+14, 3.66152e+14, 5.59462e+14, 8.32804e+14, 1.21052e+15, 1.7215e+15],
  [5.81631e+13, 4.99267e+14, 2.46943e+15, 8.83716e+15, 2.54583e+16, 6.3012e+16, 1.39023e+17, 2.80624e+17, 5.27727e+17, 9.37324e+17, 1.58613e+18, 2.57643e+18, 4.041e+18, 6.14844e+18, 9.11101e+18, 1.32007e+19, 1.87371e+19],
  [5.93971e+17, 4.78746e+18, 2.28264e+19, 7.97189e+19, 2.2576e+20, 5.51161e+20, 1.20246e+21, 2.40861e+21, 4.49398e+21, 7.93039e+21, 1.33485e+22, 2.15822e+22, 3.37112e+22, 5.1112e+22, 7.55421e+22, 1.09151e+23, 1.54365e+23],
  [5.08301e+21, 4.02794e+22, 1.90034e+23, 6.57867e+23, 1.8529e+24, 4.50038e+24, 9.78015e+24, 1.95309e+25, 3.6308e+25, 6.35418e+25, 1.06013e+26, 1.69917e+26, 2.63224e+26, 3.96114e+26, 5.8106e+26, 8.32792e+26, 1.16944e+27],
  [3.34734e+25, 2.34249e+26, 1.0188e+27, 3.33187e+27, 8.99094e+27, 2.11126e+28, 4.46651e+28, 8.71263e+28, 1.59187e+29, 2.75412e+29, 4.555e+29, 7.25347e+29, 1.11805e+30, 1.67481e+30, 2.44603e+30, 3.49331e+30, 4.89496e+30],
  [1.61699e+30, 2.58417e+31, 1.7319e+32, 7.38432e+32, 2.38193e+33, 6.36814e+33, 1.48126e+34, 3.09944e+34, 5.95468e+34, 1.07064e+35, 1.82188e+35, 2.96027e+35, 4.6259e+35, 6.99102e+35, 1.02636e+36, 1.46941e+36, 2.05893e+36],
  [5.57523e+33, 1.17454e+34, 2.27301e+34, 4.11252e+34, 7.0412e+34, 1.15064e+35, 1.80757e+35, 2.74518e+35, 4.049e+35, 5.82296e+35, 8.19384e+35, 1.12948e+36, 1.5287e+36, 2.03831e+36, 2.67724e+36, 3.46929e+36, 4.44694e+36],
  [2.11246e+37, 3.06009e+38, 1.71962e+39, 6.46759e+39, 1.94411e+40, 4.91284e+40, 1.09128e+41, 2.19662e+41, 4.09963e+41, 7.18744e+41, 1.19767e+42, 1.91393e+42, 2.95101e+42, 4.41243e+42, 6.42573e+42, 9.14293e+42, 1.27371e+43]
];

export const VEHICLE_COPY_PRICES_VIRTUE = [
  [0, 309.306, 513.504, 760.118, 1058.67, 1412.77, 1834.72, 2327.72, 2907.08, 3577.35, 4352.24, 5245.11, 6260.04, 7423.06, 8738.79, 10220.1, 11897.3],
  [3209.74, 3843.02, 4551.51, 5335.22, 6204.38, 7171.43, 8236.38, 9401.48, 10688.3, 12102.1, 13643, 15316.6, 17150.9, 19149.6, 21312.9, 23644.4, 26179.6],
  [11749.7, 15497.5, 20055.1, 25543.1, 32085.2, 39848.3, 48972, 59634.1, 72048.4, 86335.5, 102852, 121642, 143145, 167538, 194978, 226063, 260849],
  [87038.3, 152611, 251872, 396459, 600422, 880391, 1.25591e+06, 1.74906e+06, 2.38503e+06, 3.19309e+06, 4.20877e+06, 5.46485e+06, 7.00165e+06, 8.87234e+06, 1.11129e+07, 1.37932e+07, 1.69567e+07],
  [1.57302e+06, 3.51998e+06, 7.03465e+06, 1.29216e+07, 2.21903e+07, 3.61439e+07, 5.63566e+07, 8.47079e+07, 1.2342e+08, 1.75083e+08, 2.42692e+08, 3.29757e+08, 4.40121e+08, 5.77852e+08, 7.47986e+08, 9.56394e+08, 1.20781e+09],
  [4.31918e+07, 7.7621e+07, 1.31177e+08, 2.10735e+08, 3.24712e+08, 4.83234e+08, 6.98212e+08, 9.83385e+08, 1.35437e+09, 1.82884e+09, 2.42727e+09, 3.17396e+09, 4.09136e+09, 5.20754e+09, 6.55825e+09, 8.16834e+09, 1.00845e+10],
  [9.17289e+08, 2.16157e+09, 4.48456e+09, 8.46271e+09, 1.48538e+10, 2.45925e+10, 3.88615e+10, 5.90526e+10, 8.6818e+10, 1.24086e+11, 1.7308e+11, 2.36352e+11, 3.16887e+11, 4.17834e+11, 5.42613e+11, 6.95517e+11, 8.81116e+11],
  [4.22237e+14, 9.02779e+15, 5.80196e+16, 2.21574e+17, 6.31666e+17, 1.49231e+18, 3.09544e+18, 5.8341e+18, 1.02076e+19, 1.68583e+19, 2.65466e+19, 4.01904e+19, 5.88799e+19, 8.38809e+19, 1.16641e+20, 1.58786e+20, 2.12137e+20],
  [3.52146e+18, 1.24681e+19, 3.3896e+19, 7.75624e+19, 1.57117e+20, 2.90653e+20, 5.01647e+20, 8.18417e+20, 1.27657e+21, 1.9176e+21, 2.79019e+21, 3.9507e+21, 5.46273e+21, 7.38946e+21, 9.80834e+21, 1.28003e+22, 1.64565e+22],
  [1.49982e+21, 6.909e+21, 2.16553e+22, 5.40537e+22, 1.16068e+23, 2.23827e+23, 3.98079e+23, 6.65111e+23, 1.05623e+24, 1.60882e+24, 2.36749e+24, 3.38332e+24, 4.71495e+24, 6.42923e+24, 8.5991e+24, 1.13057e+25, 1.46417e+25],
  [3.45084e+23, 8.34814e+23, 1.75599e+24, 3.33636e+24, 5.86951e+24, 9.71404e+24, 1.53133e+25, 2.31923e+25, 3.39595e+25, 4.83193e+25, 6.7075e+25, 9.11366e+25, 1.21542e+26, 1.59459e+26, 2.06054e+26, 2.62723e+26, 3.3117e+26],
  [9.17682e+26, 9.89912e+27, 4.76903e+28, 1.54575e+29, 3.95673e+29, 8.65787e+29, 1.6935e+30, 3.04532e+30, 5.1333e+30, 8.20944e+30, 1.25794e+31, 1.86056e+31, 2.67028e+31, 3.73474e+31, 5.10848e+31, 6.85323e+31, 9.03439e+31]
];

// Hyperloop Train Cars #2..#10 (index 0 = adding 2nd car when trainLength=1)
export const HYPERLOOP_CAR_PRICES = [1.95907e+36, 1.52026e+37, 6.61345e+37, 2.06794e+38, 5.22482e+38, 1.1381e+39, 2.22745e+39, 4.10941e+39, 7.20928e+39];
export const HYPERLOOP_CAR_PRICES_VIRTUE = [1.13232e+26, 6.86483e+26, 2.51755e+27, 6.95997e+27, 1.60562e+28, 3.2635e+28, 6.04211e+28, 1.042e+29, 1.69709e+29];

export function getVehicleCopyBasePrice(tier, owned = 0, isVirtue = false) {
  const tbl = isVirtue ? VEHICLE_COPY_PRICES_VIRTUE : VEHICLE_COPY_PRICES;
  const row = tbl[tier];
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
