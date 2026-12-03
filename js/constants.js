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

export const VIRTUE_KEYS = ['CURIOSITY', 'INTEGRITY', 'KINDNESS', 'RESILIENCE', 'HUMILITY'];

export const TANK_CAPACITIES = [2e9, 2e11, 1e13, 1e14, 2e14, 3e14, 4e14, 5e14];

export const HAB_NAMES = [
  'Coop', 'Shack', 'Super Shack', 'Short House', 'The Standard',
  'Long House', 'Double Decker', 'Warehouse', 'Center', 'Bunker',
  'Eggkea', 'HAB 1000', 'Hangar', 'Tower', 'HAB 10,000',
  'Eggtopia', 'Monolith', 'Planet Portal', 'Chicken Universe'
];

export const VEHICLE_NAMES = [
  'Trike', 'Transit Van', 'Pickup', '10 Foot', '24 Foot',
  'Semi', 'Double Semi', 'Future Semi', 'Mega Semi',
  'Hover Semi', 'Quantum Transporter', 'Hyperloop Train'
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
