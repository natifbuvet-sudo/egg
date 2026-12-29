import { calcBestVehicleOption } from '../js/farmMath.js';
import { estimateOfflinePopulationGain } from '../js/farmMath.js';
import { recommendActiveContract } from '../js/contracts.js';
import assert from 'node:assert/strict';
import { isLiveCoopContract } from '../js/api.js';
import { SHARED_SOUL_P, sharedGussetVal, isGussetUseful, getActiveBoostsWithLiveRemaining, calcFarmPhysics } from '../js/farmMath.js';
import { analyzeArtifacts } from '../js/artifacts.js';
import { getBoostTokenCost, analyzeContracts } from '../js/contracts.js';
import { buildOptimalNextSteps } from '../js/optimizer.js';
import { onRequestOptions } from '../functions/proxy.js';
import { normalizeEid } from '../js/api.js';
import { planCommonResearch, planInfrastructure, planEpicAndGE, getMinNextResearchWait, hasFastResearch } from '../js/research.js';
import { getNextContractRelease } from '../js/contracts.js';
import { calcVirtueShiftSECost } from '../js/optimizer.js';
import { renderTabHome, renderTabContracts, renderTabShipsArt, renderTabEconomy } from '../js/ui.js';

let passed = 0;
function test(name, fn) {
  return Promise.resolve().then(fn).then(() => {
    passed++;
    console.log(`PASS: ${name}`);
  });
}

// 1. Co-op live filter (prevents false "לא עודכן: סטטוס קו-אופ")
await test('isLiveCoopContract filters finished/finalized/cancelled co-ops', () => {
  assert.equal(isLiveCoopContract({ accepted: true, cancelled: false, coopContributionFinalized: false, coopSimulationEndTime: 0, coopIdentifier: 'c1' }), true);
  assert.equal(isLiveCoopContract({ accepted: true, cancelled: false, coopContributionFinalized: false, coopSimulationEndTime: 1700000000, coopIdentifier: 'c1' }), false);
  assert.equal(isLiveCoopContract({ accepted: true, cancelled: false, coopContributionFinalized: true, coopSimulationEndTime: 0, coopIdentifier: 'c1' }), false);
  assert.equal(isLiveCoopContract({ accepted: true, cancelled: true, coopContributionFinalized: false, coopSimulationEndTime: 0, coopIdentifier: 'c1' }), false);
  assert.equal(isLiveCoopContract({ accepted: true, cancelled: false, coopContributionFinalized: false, coopSimulationEndTime: 0, coopIdentifier: '' }), false);
});

// 2. Shared artifact/stone tables (single source of truth)
await test('SHARED_SOUL_P and sharedGussetVal match Egg, Inc. Wiki', () => {
  assert.deepEqual(SHARED_SOUL_P, { INFERIOR: 5, LESSER: 10, NORMAL: 25 });
  assert.equal(sharedGussetVal('GREATER', 'COMMON'), 1.20);
  assert.equal(sharedGussetVal('GREATER', 'RARE'), 1.21);
  assert.equal(sharedGussetVal('GREATER', 'EPIC'), 1.22);
  assert.equal(sharedGussetVal('GREATER', 'LEGENDARY'), 1.25);
});

// 3. Boost token costs
await test('getBoostTokenCost matches Wiki token costs', () => {
  assert.equal(getBoostTokenCost('boost_beacon_blue'), 1);
  assert.equal(getBoostTokenCost('boost_beacon_blue_big'), 3);
  assert.equal(getBoostTokenCost('boost_blue_big'), 3);
  assert.equal(getBoostTokenCost('boost_beacon_purple_big'), 3);
  assert.equal(getBoostTokenCost('boost_beacon_purple'), 4);
  assert.equal(getBoostTokenCost('boost_beacon_orange'), 8);
});

// 4. Proxy CORS preflight
await test('proxy onRequestOptions returns 204', async () => {
  const res = await onRequestOptions();
  assert.equal(res.status, 204);
});

// 5. Drone realism (no 100% Elite catch-rate bias)
await test('droneCashRealisticBasePerSec is strictly lower than 100% Elite droneCashBasePerSec', () => {
  const plan = buildOptimalNextSteps({
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [],
    periodicals: { events: {}, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {},
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 60,
      game: { soulEggsD: 194092865, eggsOfProphecy: 8, permitLevel: 0, boosts: [] },
      farms: [{
        eggType: 'TERRAFORM', cashEarned: 2.32e38, cashSpent: 0, numChickens: 9603235,
        habs: [15, 15, 15, 15], vehicles: [10], trainLength: [0], silosOwned: 2,
        commonResearch: [], activeBoosts: []
      }],
      artifactsDb: { inventoryItems: [], activeArtifactSets: [{ slots: [] }], fuelTankLevels: [0,0,0,0,0,0,2000000001] },
      contracts: { contracts: [] }
    }
  });
  assert.ok(plan.homePhys.droneCashRealisticBasePerSec < plan.homePhys.droneCashBasePerSec);
});

// 6a. Two-way ROI math: stronger Necklace beats weaker Brooch even when drones dominate
await test('Active ROI: stronger Necklace beats weaker Brooch (Farm Value scales drones too)', () => {
  const art = analyzeArtifacts({
    game: { soulEggsD: 194092865, eggsOfProphecy: 8, permitLevel: 0 },
    farms: [{ eggType: 'TERRAFORM', habs: [15,15,15,15], vehicles: [10], commonResearch: [] }],
    artifactsDb: {
      inventoryItems: [
        { itemId: 1, quantity: 1, artifact: { spec: { name: 'DEMETERS_NECKLACE', level: 'LESSER', rarity: 'RARE' }, stones: [] } },
        { itemId: 2, quantity: 1, artifact: { spec: { name: 'AURELIAN_BROOCH', level: 'INFERIOR', rarity: 'COMMON' }, stones: [] } },
        { itemId: 3, quantity: 1, artifact: { spec: { name: 'NEODYMIUM_MEDALLION', level: 'INFERIOR', rarity: 'COMMON' }, stones: [] } }
      ],
      activeArtifactSets: [{ slots: [] }]
    }
  });
  const alloc = art.allocateGlobalSets({
    homeMode: 'active',
    homeCtx: { baseMaxRCB: 70, eggBasePerSec: 1e36, droneBasePerSec: 5e36 },
    contracts: []
  });
  assert.ok(alloc.homeSet[0].rawName === 'DEMETERS_NECKLACE');
});

// 6b. Two-way ROI math: stronger Brooch CAN beat weaker Necklace when drones dominate (nothing hardcoded!)
await test('Active ROI: stronger Brooch beats weaker Necklace when drones dominate', () => {
  const art = analyzeArtifacts({
    game: { soulEggsD: 194092865, eggsOfProphecy: 8, permitLevel: 0 },
    farms: [{ eggType: 'TERRAFORM', habs: [15,15,15,15], vehicles: [10], commonResearch: [] }],
    artifactsDb: {
      inventoryItems: [
        { itemId: 1, quantity: 1, artifact: { spec: { name: 'DEMETERS_NECKLACE', level: 'INFERIOR', rarity: 'COMMON' }, stones: [] } },
        { itemId: 2, quantity: 1, artifact: { spec: { name: 'AURELIAN_BROOCH', level: 'GREATER', rarity: 'COMMON' }, stones: [] } },
        { itemId: 3, quantity: 1, artifact: { spec: { name: 'NEODYMIUM_MEDALLION', level: 'GREATER', rarity: 'COMMON' }, stones: [] } }
      ],
      activeArtifactSets: [{ slots: [] }]
    }
  });
  const alloc = art.allocateGlobalSets({
    homeMode: 'active',
    homeCtx: { baseMaxRCB: 70, eggBasePerSec: 1e35, droneBasePerSec: 1e37 },
    contracts: []
  });
  assert.ok(alloc.homeSet.map(x => x.rawName).includes('AURELIAN_BROOCH'));
  assert.equal(alloc.homeSet[0].rawName, 'AURELIAN_BROOCH');
});

// 7. Offline set (setLunarIhr) retains pure earnings artifacts (earnMultBase preserved)
await test('Offline set (setLunarIhr) keeps pure earnings DEMETERS_NECKLACE', () => {
  const art = analyzeArtifacts({
    game: { soulEggsD: 1e12, eggsOfProphecy: 20, permitLevel: 1 },
    artifactsDb: {
      inventoryItems: [
        { itemId: 1, quantity: 1, artifact: { spec: { name: 'THE_CHALICE', level: 'GREATER', rarity: 'COMMON' }, stones: [] } },
        { itemId: 2, quantity: 1, artifact: { spec: { name: 'DEMETERS_NECKLACE', level: 'GREATER', rarity: 'COMMON' }, stones: [] } },
        { itemId: 3, quantity: 1, artifact: { spec: { name: 'LUNAR_TOTEM', level: 'GREATER', rarity: 'COMMON' }, stones: [] } }
      ],
      activeArtifactSets: [{ slots: [] }]
    }
  });
  assert.ok(art.setLunarIhr.map(x => x.rawName).includes('DEMETERS_NECKLACE'));
});

// 8. Empty hab sentinel 19 in contracts
await test('analyzeContracts handles empty hab sentinel 19 safely', () => {
  const fakeState = {
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [],
    periodicals: { events: {}, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {},
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 60,
      game: { soulEggsD: 1e9, eggsOfProphecy: 10, permitLevel: 0, boosts: [] },
      farms: [{ eggType: 'TERRAFORM', cashEarned: 1e30, cashSpent: 0, numChickens: 1e6, habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }],
      artifactsDb: { inventoryItems: [], activeArtifactSets: [{ slots: [] }] },
      contracts: {
        contracts: [{
          accepted: true, cancelled: false, coopContributionFinalized: false, coopIdentifier: 'test-coop',
          contract: { identifier: 'test-c', egg: 'FUSION', goals: [{ targetAmount: 1e12 }] },
          farm: { eggType: 'FUSION', cashEarned: 1e10, cashSpent: 0, numChickens: 1000, habs: [0, 19, 19, 19], vehicles: [0], trainLength: [0], silosOwned: 1, commonResearch: [], activeBoosts: [] }
        }]
      }
    }
  };
  const plan = buildOptimalNextSteps(fakeState);
  const art = analyzeArtifacts(fakeState.backup);
  const cRes = analyzeContracts(fakeState, art, { tierById: {} }, plan.homePhys);
  assert.equal(cRes.activeList.length, 1);
});

// 9. EoT scaling (1.01^EoT on normal farms)
await test('EoT scales both EB and IHR by 1.01^EoT on normal farms', () => {
  const mkBackup = (eot) => ({
    game: { soulEggsD: 1e9, eggsOfProphecy: 10, permitLevel: 0 },
    virtue: { eovEarned: eot > 0 ? [eot] : [] },
    farms: [{ eggType: 'TERRAFORM', cashEarned: 1e30, cashSpent: 0, numChickens: 1e6, habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [{ id: 'internal_hatchery1', level: 10 }], activeBoosts: [] }],
    artifactsDb: { inventoryItems: [], activeArtifactSets: [{ slots: [] }] }
  });
  const fakeRes = [{ id: 'internal_hatchery1', name: 'Internal Hatcheries', type: 'common', categories: 'internal_hatchery_rate', per_level: 2 }];
  const p0 = calcFarmPhysics(mkBackup(0), mkBackup(0).farms[0], 0, fakeRes);
  const p50 = calcFarmPhysics(mkBackup(50), mkBackup(50).farms[0], 0, fakeRes);
  const expected = Math.pow(1.01, 50);
  assert.ok(Math.abs(p50.ebPercent / p0.ebPercent - expected) < 1e-6);
  assert.ok(Math.abs(p50.ihrOnlinePerMin / p0.ihrOnlinePerMin - expected) < 1e-6);
});

// 10a. Stone slotting ROI gate (positive: strong T3 loose stone promotes to Home)
await test('Stone ROI gate (positive): loose T3 stone promotes slotting to Home actions', () => {
  const plan = buildOptimalNextSteps({
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [],
    periodicals: { events: {}, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {},
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 60,
      game: { soulEggsD: 1e9, eggsOfProphecy: 8, permitLevel: 0, goldenEggsEarned: 50000, goldenEggsSpent: 10000, boosts: [] },
      farms: [{ eggType: 'TERRAFORM', cashEarned: 1e38, cashSpent: 0, numChickens: 9e6, habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }],
      artifactsDb: {
        inventoryItems: [
          { itemId: 1, quantity: 1, artifact: { spec: { name: 'PUZZLE_CUBE', level: 'LESSER', rarity: 'EPIC' }, stones: [] } },
          { itemId: 2, quantity: 1, artifact: { spec: { name: 'LIFE_STONE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } }
        ],
        activeArtifactSets: [{ slots: [{ occupied: true, itemId: 1 }] }]
      },
      contracts: { contracts: [] }
    }
  });
  assert.equal(plan.art.socketWorthNow, true);
  assert.ok(plan.actions.some(a => a.title.includes('שבץ אבנים')));
});

// 10b. Stone slotting ROI gate (negative: weak T2 loose stone + Epic Research needs GE -> do NOT nag on Home)
await test('Stone ROI gate (negative): weak T2 stone while Epic needs GE stays out of Home actions', () => {
  const epicRes = [{ id: 'soul_eggs', name: 'Soul Food', type: 'epic', levels: 140, prices: Array(140).fill(500) }];
  const plan = buildOptimalNextSteps({
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: epicRes,
    periodicals: { events: {}, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {},
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 60,
      game: { soulEggsD: 1e9, eggsOfProphecy: 8, permitLevel: 0, goldenEggsEarned: 2000, goldenEggsSpent: 0, epicResearch: [], boosts: [] },
      farms: [{ eggType: 'TERRAFORM', cashEarned: 1e38, cashSpent: 0, numChickens: 9e6, habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }],
      artifactsDb: {
        inventoryItems: [
          { itemId: 1, quantity: 1, artifact: { spec: { name: 'PUZZLE_CUBE', level: 'LESSER', rarity: 'EPIC' }, stones: [] } },
          { itemId: 2, quantity: 1, artifact: { spec: { name: 'SHELL_STONE', level: 'INFERIOR', rarity: 'COMMON' }, stones: [] } }
        ],
        activeArtifactSets: [{ slots: [{ occupied: true, itemId: 1 }] }]
      },
      contracts: { contracts: [] }
    }
  });
  assert.equal(plan.art.socketWorthNow, false);
  assert.ok(!plan.actions.some(a => a.title.includes('שבץ אבנים')));
});

// 11. 2x Mission Capacity prefers Extended on Henerprise
await test('2x Mission Capacity prefers Extended on Henerprise', () => {
  const plan = buildOptimalNextSteps({
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [],
    periodicals: { events: { missionCapacityMultiplier: 2 }, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {},
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 60,
      game: { soulEggsD: 1e15, eggsOfProphecy: 50, permitLevel: 1, boosts: [] },
      farms: [{ eggType: 'UNIVERSE', cashEarned: 1e50, cashSpent: 0, numChickens: 1e8, habs: [18,18,18,18], vehicles: [11], trainLength: [0], silosOwned: 10, commonResearch: [], activeBoosts: [] }],
      artifactsDb: {
        inventoryItems: [],
        activeArtifactSets: [{ slots: [] }],
        missionArchive: [{ ship: 'HENERPRISE', durationType: 'SHORT', status: 'COMPLETE', level: 1 }],
        fuelTankLevels: Array(20).fill(0)
      },
      contracts: { contracts: [] }
    }
  }, { ship: 'HENERPRISE' });
  assert.ok(String(plan.ships.missionDur || '').includes('Extended'), 'got: ' + plan.ships.missionDur);
});

// 12. Clarity stone scaling on Enlightenment
await test('Enlightenment scales non-Clarity stones by Clarity sum', () => {
  const mkEnl = (stones) => ({
    game: { soulEggsD: 1e12, eggsOfProphecy: 20, permitLevel: 1 },
    farms: [{ eggType: 'ENLIGHTENMENT', cashEarned: 1e30, cashSpent: 0, numChickens: 1e6, habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [{ id: 'internal_hatchery1', level: 10 }], activeBoosts: [] }],
    artifactsDb: {
      inventoryItems: [{ itemId: 1, quantity: 1, artifact: { spec: { name: 'ORNATE_GUSSET', level: 'GREATER', rarity: 'EPIC' }, stones } }],
      activeArtifactSets: [{ slots: [{ occupied: true, itemId: 1 }] }]
    }
  });
  const fakeRes = [{ id: 'internal_hatchery1', name: 'Internal Hatcheries', type: 'common', categories: 'internal_hatchery_rate', per_level: 2 }];
  const noClarity = calcFarmPhysics(mkEnl([{ name: 'LIFE_STONE', level: 'NORMAL' }]), mkEnl([]).farms[0], 0, fakeRes);
  const withT3Clarity = calcFarmPhysics(mkEnl([{ name: 'CLARITY_STONE', level: 'LESSER' }, { name: 'LIFE_STONE', level: 'NORMAL' }]), mkEnl([]).farms[0], 0, fakeRes);
  assert.ok(withT3Clarity.ihrOnlinePerMin > noClarity.ihrOnlinePerMin);
});


// 13. Standard Permit (2 slots) vs Pro Permit (4 slots)
await test('Standard Permit caps artifact recommendations at 2 slots; Pro Permit allows up to 4', () => {
  const mkInv = () => [
    { itemId: 1, quantity: 1, artifact: { spec: { name: 'DEMETERS_NECKLACE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
    { itemId: 2, quantity: 1, artifact: { spec: { name: 'TUNGSTEN_ANKH', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
    { itemId: 3, quantity: 1, artifact: { spec: { name: 'VIAL_MARTIAN_DUST', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
    { itemId: 4, quantity: 1, artifact: { spec: { name: 'AURELIAN_BROOCH', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } }
  ];
  const mkBackup = (permitLevel) => ({
    game: { soulEggsD: 1e9, eggsOfProphecy: 10, permitLevel },
    farms: [{ eggType: 'TERRAFORM', cashEarned: 1e37, cashSpent: 0, numChickens: 1e7, habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }],
    artifactsDb: { inventoryItems: mkInv(), activeArtifactSets: [{ slots: [] }] }
  });
  const stdRes = analyzeArtifacts(mkBackup(0), [], mkBackup(0).farms[0], { activeIncomePerSec: 1e36, eggActivePerSec: 1e36, droneCashRealisticBasePerSec: 1e36, baseMaxRCB: 70, maxRCB: 70, lunarMult: 1, offlineMode: false, isEnl: false });
  const proRes = analyzeArtifacts(mkBackup(1), [], mkBackup(1).farms[0], { activeIncomePerSec: 1e36, eggActivePerSec: 1e36, droneCashRealisticBasePerSec: 1e36, baseMaxRCB: 70, maxRCB: 70, lunarMult: 1, offlineMode: false, isEnl: false });
  assert.ok((stdRes.setPassiveHome?.length || 0) <= 2, 'Standard Permit exceeded 2 slots: ' + stdRes.setPassiveHome?.length);
  assert.ok((proRes.setPassiveHome?.length || 0) <= 4, 'Pro Permit exceeded 4 slots: ' + proRes.setPassiveHome?.length);
  assert.ok((proRes.setPassiveHome?.length || 0) > (stdRes.setPassiveHome?.length || 0), 'Pro Permit should use more slots when 4 good items exist');
});

// 14. Common research discount lowers costs
await test('planCommonResearch applies commonResearchDiscount to item cost', () => {
  const resList = [
    { id: 'c_val_1', name: 'Comfort Nests', type: 'common', tier: 1, categories: 'egg_value', levels: 5, prices: [100, 200, 400, 800, 1600], per_level: 0.25 }
  ];
  const farm = { eggType: 'EDIBLE', commonResearch: [], numChickens: 100 };
  const phys = { cash: 1000, activeIncomePerSec: 10, baseIncomePerSec: 10, idleIncomePerSec: 1, puzzleCubeMult: 1, researchCostMods: 1, habPct: 10, rawShipUtilPct: 10, maxRCB: 10, lunarMult: 1, isEnl: false, offlineMode: false };
  const noDisc = planCommonResearch(resList, farm, {}, phys, { commonResearchDiscount: 0 });
  const disc70 = planCommonResearch(resList, farm, {}, phys, { commonResearchDiscount: 0.7 });
  assert.ok(Math.abs(noDisc.labDiscountMult - 1) < 1e-6, 'Expected base labDiscountMult=1');
  assert.ok(Math.abs(disc70.labDiscountMult - 0.3) < 1e-6, 'Expected 70% discount labDiscountMult=0.3, got ' + disc70.labDiscountMult);
  const lv0 = noDisc.totalLevelsBought || 0;
  const lv1 = disc70.totalLevelsBought || 0;
  assert.ok(lv1 > lv0, `Expected 70% discount to afford more levels (${lv1} vs ${lv0})`);
});

// 15. Epic research discount lowers Epic costs
await test('planEpicAndGE applies epicResearchDiscount to Epic Research costs', () => {
  const resList = [
    { id: 'epic_int_hatcheries', name: 'Epic Int. Hatcheries', type: 'epic', categories: 'internal_hatchery_rate', levels: 20, prices: Array(20).fill(5000), per_level: 0.05 }
  ];
  const backup = { game: { goldenEggsEarned: 10000, goldenEggsSpent: 0, eggsOfProphecy: 1, epicResearch: [] } };
  const phys = { isVirt: false };
  const noDisc = planEpicAndGE(backup, resList, phys, { epicResearchDiscount: 0 });
  const disc35 = planEpicAndGE(backup, resList, phys, { epicResearchDiscount: 0.35 });
  const getCost = (r) => r.topPriority?.[0]?.price ?? r.buyList?.[0]?.price ?? r.saveTarget?.price;
  const c0 = getCost(noDisc);
  const c1 = getCost(disc35);
  assert.ok(c0 > 0 && c1 > 0, 'Expected valid epic research costs');
  assert.ok(c1 < c0 * 0.75, `Expected 35% epic discount (got ${c1} vs ${c0})`);
});

// 16. lunarBeatsActive respects physics.offlineMode
await test('planCommonResearch respects physics.offlineMode for lunarBeatsActive', () => {
  const resList = [
    { id: 'rcb_1', name: 'Fundamental Hatchery', type: 'common', tier: 1, categories: 'running_chicken_bonus', levels: 5, prices: [100, 200, 400, 800, 1600], per_level: 2 },
    { id: 'c_val_1', name: 'Comfort Nests', type: 'common', tier: 1, categories: 'egg_value', levels: 5, prices: [100, 200, 400, 800, 1600], per_level: 0.25 }
  ];
  const farm = { eggType: 'EDIBLE', commonResearch: [], numChickens: 100 };
  const basePhys = { cash: 150, activeIncomePerSec: 10, baseIncomePerSec: 10, idleIncomePerSec: 10, puzzleCubeMult: 1, researchCostMods: 1, habPct: 10, rawShipUtilPct: 10, maxRCB: 50, lunarMult: 200, isEnl: false };
  const on = planCommonResearch(resList, farm, {}, { ...basePhys, offlineMode: true }, {});
  const off = planCommonResearch(resList, farm, {}, { ...basePhys, offlineMode: false }, {});
  assert.equal(on.affordableList?.[0]?.r?.id, 'c_val_1', 'With offlineMode=true, lunarBeatsActive should deprioritize RCB');
  assert.ok(off.affordableList?.length > 0 && typeof off.labDiscountMult === 'number');
});

// 17. Shipping cap bottleneck limits income & marks rawShipUtilPct >= 100
await test('calcFarmPhysics detects shipping bottleneck when fleet cannot keep up', () => {
  const backup = {
    game: { soulEggsD: 1e12, eggsOfProphecy: 20, permitLevel: 1 },
    farms: [{ eggType: 'UNIVERSE', cashEarned: 1e45, cashSpent: 0, habPopulation: [2.5e8, 2.5e8, 2.5e8, 2.5e8], habs: [18,18,18,18], vehicles: [1], trainLength: [0], silosOwned: 5, commonResearch: [], activeBoosts: [] }],
    artifactsDb: { inventoryItems: [], activeArtifactSets: [{ slots: [] }] }
  };
  const phys = calcFarmPhysics(backup, backup.farms[0], 0, []);
  assert.ok(phys.rawShipUtilPct >= 100, 'Expected shipping overflow >= 100%, got ' + phys.rawShipUtilPct);
  assert.ok(Number.isFinite(phys.eggActivePerSec) && phys.eggActivePerSec > 0);
});

// 18. DST-aware getNextContractRelease (March spring-forward & Nov fall-back)
await test('getNextContractRelease returns valid upcoming drop across DST transitions', () => {
  const dates = [
    Date.UTC(2026, 2, 8, 12, 0, 0) / 1000,  // Mar 8 2026 (US spring forward)
    Date.UTC(2026, 10, 1, 12, 0, 0) / 1000, // Nov 1 2026 (US fall back)
    Date.UTC(2026, 6, 15, 12, 0, 0) / 1000  // Mid-summer
  ];
  for (const ts of dates) {
    const r = getNextContractRelease(ts);
    assert.ok(r?.nextDrop && r.nextDrop.secsLeft > 0 && r.nextDrop.secsLeft <= 8 * 86400, 'Invalid secsLeft: ' + r?.nextDrop?.secsLeft);
    assert.ok(typeof r.nextDrop.localTimeStr === 'string' && r.nextDrop.localTimeStr.length > 0);
  }
});

// 19. calcVirtueShiftSECost monotonicity
await test('calcVirtueShiftSECost is strictly increasing with shift count and finite', () => {
  const c0 = calcVirtueShiftSECost(0, 1e18);
  const c1 = calcVirtueShiftSECost(1, 1e18);
  const c5 = calcVirtueShiftSECost(5, 1e18);
  assert.ok(Number.isFinite(c0) && c0 >= 1e11);
  assert.ok(c1 > c0 && c5 > c1, `Expected c0 < c1 < c5, got ${c0}, ${c1}, ${c5}`);
});

// 20. normalizeEid helper
await test('normalizeEid strips mk2! prefix and trims whitespace', () => {
  assert.equal(normalizeEid('  mk2!EI1234567890123456  '), 'EI1234567890123456');
  assert.equal(normalizeEid('EI1234567890123456'), 'EI1234567890123456');
  assert.equal(normalizeEid(''), '');
});

// 21 & 22. Multi-profile NaN/Infinity/undefined sweep + UI render check
await test('No NaN/Infinity or UI NaN/undefined leaks across realistic profiles', () => {
  const findBadNums = (obj, path = 'root', seen = new Set()) => {
    if (obj === null || obj === undefined) return [];
    if (typeof obj === 'number') return (Number.isNaN(obj) || !Number.isFinite(obj)) ? [`${path}=${obj}`] : [];
    if (typeof obj !== 'object') return [];
    if (seen.has(obj)) return [];
    seen.add(obj);
    const bad = [];
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'raw') continue;
      bad.push(...findBadNums(v, `${path}.${k}`, seen));
    }
    return bad;
  };

  const profiles = [
    {
      name: 'early_standard_terraform',
      backup: {
        approxTime: Math.floor(Date.now() / 1000) - 60,
        game: { soulEggsD: 194092865, eggsOfProphecy: 8, permitLevel: 0, goldenEggsEarned: 50000, goldenEggsSpent: 40000, boosts: [] },
        farms: [{ eggType: 'TERRAFORM', cashEarned: 4.87e37, cashSpent: 0, habPopulation: [2.4e6, 2.4e6, 2.4e6, 2.4e6], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }],
        artifactsDb: { inventoryItems: [{ itemId: 1, quantity: 1, artifact: { spec: { name: 'NEODYMIUM_MEDALLION', level: 'LESSER', rarity: 'COMMON' }, stones: [] } }], activeArtifactSets: [{ slots: [{ occupied: true, itemId: 1 }] }], missionArchive: [], fuelTankLevels: Array(20).fill(0) },
        contracts: { contracts: [] }
      }
    },
    {
      name: 'endgame_pro_universe',
      backup: {
        approxTime: Math.floor(Date.now() / 1000) - 60,
        game: { soulEggsD: 1e20, eggsOfProphecy: 220, permitLevel: 1, hyperloopStation: true, goldenEggsEarned: 5e7, goldenEggsSpent: 4e7, boosts: [] },
        farms: [{ eggType: 'UNIVERSE', cashEarned: 1e65, cashSpent: 0, habPopulation: [5e8, 5e8, 5e8, 5e8], habs: [18,18,18,18], vehicles: [11,11,11], trainLength: [10,10,10], silosOwned: 10, commonResearch: [], activeBoosts: [] }],
        artifactsDb: { inventoryItems: [{ itemId: 1, quantity: 1, artifact: { spec: { name: 'DEMETERS_NECKLACE', level: 'GREATER', rarity: 'LEGENDARY' }, stones: [] } }], activeArtifactSets: [{ slots: [{ occupied: true, itemId: 1 }] }], missionArchive: [{ ship: 'HENERPRISE', durationType: 'EXTENDED', status: 'COMPLETE', level: 8 }], fuelTankLevels: Array(20).fill(0) },
        contracts: { contracts: [] }
      }
    },
    {
      name: 'minimal_empty_farm',
      backup: {
        approxTime: Math.floor(Date.now() / 1000) - 10,
        game: { soulEggsD: 0, eggsOfProphecy: 0, permitLevel: 0, boosts: [] },
        farms: [{ eggType: 'EDIBLE', cashEarned: 0, cashSpent: 0, habPopulation: [1, 0, 0, 0], habs: [0,19,19,19], vehicles: [0], trainLength: [0], silosOwned: 1, commonResearch: [], activeBoosts: [] }],
        artifactsDb: { inventoryItems: [], activeArtifactSets: [{ slots: [] }], missionArchive: [], fuelTankLevels: Array(20).fill(0) },
        contracts: { contracts: [] }
      }
    }
  ];

  for (const p of profiles) {
    const state = {
      fetchedAt: Math.floor(Date.now() / 1000),
      researches: [],
      periodicals: { events: {}, serverContracts: [], contractNames: {} },
      archive: [],
      coopStatuses: {},
      backup: p.backup
    };
    const plan = buildOptimalNextSteps(state);
    const bad = findBadNums(plan);
    assert.deepEqual(bad, [], `Profile ${p.name} produced bad numbers: ${bad.slice(0, 5).join(', ')}`);

    for (const [label, fn] of [
      ['home', () => renderTabHome(plan, state)],
      ['contracts', () => renderTabContracts(plan)],
      ['ships', () => renderTabShipsArt(plan)],
      ['econ', () => renderTabEconomy(plan, state)]
    ]) {
      const html = String(fn() || '');
      assert.ok(!/\bNaN\b/.test(html), `Profile ${p.name} tab ${label} rendered NaN`);
      assert.ok(!/\bundefined\b/.test(html), `Profile ${p.name} tab ${label} rendered undefined`);
    }
  }
});


// 24. Early contract keeps RESEARCH + active artifacts while research is affordable or fast
await test('Early contract stays active (no WAIT_POP / offline IHR set) while research is affordable', () => {
  const mkState = (cashEarned, prices) => ({
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [
      { id: 'c_val_1', name: 'Comfort Nests', type: 'common', tier: 1, categories: 'egg_value', levels: 10, prices, per_level: 0.25 }
    ],
    periodicals: { events: {}, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {},
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 30,
      game: {
        soulEggsD: 1e9,
        eggsOfProphecy: 8,
        permitLevel: 0,
        boosts: [{ id: 'jimbos_blue_v2', count: 5 }, { id: 'soul_mirror_blue', count: 5 }]
      },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'early-c1', cashEarned, cashSpent: 0, habPopulation: [50000, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      artifactsDb: {
        inventoryItems: [
          { itemId: 1, quantity: 1, artifact: { spec: { name: 'LUNAR_TOTEM', level: 'GREATER', rarity: 'COMMON' }, stones: [] } },
          { itemId: 2, quantity: 1, artifact: { spec: { name: 'THE_CHALICE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
          { itemId: 3, quantity: 1, artifact: { spec: { name: 'DEMETERS_NECKLACE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
          { itemId: 4, quantity: 1, artifact: { spec: { name: 'PUZZLE_CUBE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } }
        ],
        activeArtifactSets: [{ slots: [] }, { slots: [] }]
      },
      contracts: {
        contracts: [{
          contract: { identifier: 'early-c1', name: 'Early Test', egg: 'FUSION', gradeSpecs: [{ grade: 1, goals: [{ targetAmount: 1e12 }] }] },
          coopIdentifier: 'coop1',
          accepted: true,
          cancelled: false,
          coopContributionFinalized: false,
          coopSimulationEndTime: 0
        }]
      }
    }
  });

  // 24a: Affordable research available -> must stay RESEARCH (not WAIT_POP / ihr)
  const stAff = mkState(1e20, Array(10).fill(1e10));
  const resAff = analyzeContracts(stAff, analyzeArtifacts(stAff.backup, stAff.researches, stAff.backup.farms[0], { activeIncomePerSec: 1e30, eggActivePerSec: 1e30, droneCashRealisticBasePerSec: 1e30, baseMaxRCB: 70, maxRCB: 70, lunarMult: 50, offlineMode: false, isEnl: false }), { eggValue: 1, layRate: 1, shippingCap: 1, habCap: 1, ihr: 1 }, { isVirt: false });
  const cAff = resAff.activeList?.[0];
  assert.ok(cAff, 'Expected active contract');
  assert.equal(cAff.boostPlan?.stage, 'RESEARCH', 'Expected RESEARCH while research is affordable, got ' + cAff.boostPlan?.stage);
  assert.notEqual(cAff.artSet?.stage, 'ihr', 'Should NOT recommend offline ihr (Lunar Totem + Chalice) set while research is affordable');

  // 24b: Completely stalled (no affordable research & astronomically expensive next research) -> WAIT_POP + ihr
  const stStall = mkState(1, Array(10).fill(1e60));
  const resStall = analyzeContracts(stStall, analyzeArtifacts(stStall.backup, stStall.researches, stStall.backup.farms[0], { activeIncomePerSec: 1e30, eggActivePerSec: 1e30, droneCashRealisticBasePerSec: 1e30, baseMaxRCB: 70, maxRCB: 70, lunarMult: 50, offlineMode: false, isEnl: false }), { eggValue: 1, layRate: 1, shippingCap: 1, habCap: 1, ihr: 1 }, { isVirt: false });
  const cStall = resStall.activeList?.[0];
  assert.ok(cStall, 'Expected stalled active contract');
  assert.equal(cStall.boostPlan?.stage, 'WAIT_POP', 'Expected WAIT_POP when truly stalled, got ' + cStall.boostPlan?.stage);
  assert.equal(cStall.artSet?.stage, 'ihr', 'Expected offline ihr set when truly stalled, got ' + cStall.artSet?.stage);
});


// 25. nextList must NOT jump into a locked research tier while current tier lacks unlock levels
await test('planCommonResearch does not recommend locked higher-tier research in nextList', () => {
  const resList = [
    { id: 't1_a', name: 'T1 A', type: 'common', tier: 1, categories: 'egg_value', levels: 35, prices: Array(35).fill(1000), per_level: 0.25 },
    { id: 't2_a', name: 'T2 Locked', type: 'common', tier: 2, categories: 'egg_value', levels: 10, prices: Array(10).fill(500), per_level: 5.0 }
  ];
  const farm = { eggType: 'EDIBLE', commonResearch: [{ id: 't1_a', level: 27 }], habPopulation: [100, 0, 0, 0] };
  const phys = { cash: 100, activeIncomePerSec: 10, baseIncomePerSec: 10, idleIncomePerSec: 1, puzzleCubeMult: 1, researchCostMods: 1, habPct: 10, rawShipUtilPct: 10, maxRCB: 10, lunarMult: 1, isEnl: false, offlineMode: false };
  const plan = planCommonResearch(resList, farm, {}, phys, {});
  assert.ok(plan.nextList.length > 0, 'Expected nextList items');
  assert.ok(plan.nextList.every(x => x.r.tier === 1), 'nextList leaked locked Tier 2 research: ' + plan.nextList.map(x => x.r.id).join(', '));
});

// 26. Contracts with short Tachyon + Soul Mirror stay RESEARCH while research is ~1-2 mins away
await test('Early contract with fast research (1-2 min) stays active even with Tachyon + Mirror', () => {
  const st = {
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [
      { id: 'c_val_1', name: 'Comfort Nests', type: 'common', tier: 1, categories: 'egg_value', levels: 10, prices: Array(10).fill(1e10), per_level: 0.25 }
    ],
    periodicals: { events: {}, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {},
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 30,
      game: { soulEggsD: 1e9, eggsOfProphecy: 8, permitLevel: 0, boosts: [{ id: 'tachyon_prism_blue', count: 5 }, { id: 'soul_mirror_blue', count: 5 }] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'early-c2', cashEarned: 1e20, cashSpent: 0, habPopulation: [50000, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      artifactsDb: {
        inventoryItems: [
          { itemId: 1, quantity: 1, artifact: { spec: { name: 'LUNAR_TOTEM', level: 'GREATER', rarity: 'COMMON' }, stones: [] } },
          { itemId: 2, quantity: 1, artifact: { spec: { name: 'THE_CHALICE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
          { itemId: 3, quantity: 1, artifact: { spec: { name: 'DEMETERS_NECKLACE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
          { itemId: 4, quantity: 1, artifact: { spec: { name: 'PUZZLE_CUBE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } }
        ],
        activeArtifactSets: [{ slots: [] }, { slots: [] }]
      },
      contracts: {
        contracts: [{
          contract: { identifier: 'early-c2', name: 'Early Fast Test', egg: 'FUSION', gradeSpecs: [{ grade: 1, goals: [{ targetAmount: 1e12 }] }] },
          coopIdentifier: 'coop2', accepted: true, cancelled: false, coopContributionFinalized: false, coopSimulationEndTime: 0
        }]
      }
    }
  };
  const res = analyzeContracts(st, analyzeArtifacts(st.backup, st.researches, st.backup.farms[0], { activeIncomePerSec: 1e30, eggActivePerSec: 1e30, droneCashRealisticBasePerSec: 1e30, baseMaxRCB: 70, maxRCB: 70, lunarMult: 50, offlineMode: false, isEnl: false }), { eggValue: 1, layRate: 1, shippingCap: 1, habCap: 1, ihr: 1 }, { isVirt: false });
  const c0 = res.activeList?.[0];
  assert.ok(c0);
  assert.equal(c0.boostPlan?.stage, 'RESEARCH');
  assert.notEqual(c0.artSet?.stage, 'ihr');
});


// 27. setIHR skips ORNATE_GUSSET when habPct < 80%
await test('setIHR skips ORNATE_GUSSET when habs are not near full (<80%)', () => {
  const backup = {
    game: { soulEggsD: 1e9, eggsOfProphecy: 8, permitLevel: 0 },
    farms: [{ eggType: 'TERRAFORM', cashEarned: 1e37, cashSpent: 0, habPopulation: [1e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }],
    artifactsDb: {
      inventoryItems: [
        { itemId: 1, quantity: 1, artifact: { spec: { name: 'THE_CHALICE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
        { itemId: 2, quantity: 1, artifact: { spec: { name: 'ORNATE_GUSSET', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
        { itemId: 3, quantity: 1, artifact: { spec: { name: 'DEMETERS_NECKLACE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } }
      ],
      activeArtifactSets: [{ slots: [] }]
    }
  };
  const lowHab = analyzeArtifacts(backup, [], backup.farms[0], { habPct: 12, activeIncomePerSec: 1e36, eggActivePerSec: 1e36, droneCashRealisticBasePerSec: 1e36, baseMaxRCB: 94, maxRCB: 94, lunarMult: 1, offlineMode: false, isEnl: false });
  assert.ok(!lowHab.setIHR.some(x => x.rawName === 'ORNATE_GUSSET'), 'Should not include ORNATE_GUSSET at 12% habPct');
  const highHab = analyzeArtifacts(backup, [], backup.farms[0], { habPct: 92, activeIncomePerSec: 1e36, eggActivePerSec: 1e36, droneCashRealisticBasePerSec: 1e36, baseMaxRCB: 94, maxRCB: 94, lunarMult: 1, offlineMode: false, isEnl: false });
  assert.ok(highHab.setIHR.some(x => x.rawName === 'ORNATE_GUSSET'), 'Should include ORNATE_GUSSET at 92% habPct');
});


// 28. getContractSetFor skips ORNATE_GUSSET on low-hab prod contracts
await test('getContractSetFor skips ORNATE_GUSSET in prod when habPct < 80%', () => {
  const backup = {
    game: { soulEggsD: 1e9, eggsOfProphecy: 8, permitLevel: 0 },
    farms: [{ eggType: 'TERRAFORM', cashEarned: 1e37, cashSpent: 0, habPopulation: [1e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }],
    artifactsDb: {
      inventoryItems: [
        { itemId: 1, quantity: 1, artifact: { spec: { name: 'THE_CHALICE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
        { itemId: 2, quantity: 1, artifact: { spec: { name: 'ORNATE_GUSSET', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
        { itemId: 3, quantity: 1, artifact: { spec: { name: 'DEMETERS_NECKLACE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } }
      ],
      activeArtifactSets: [{ slots: [] }]
    }
  };
  const art = analyzeArtifacts(backup, [], backup.farms[0], { habPct: 12, activeIncomePerSec: 1e36, eggActivePerSec: 1e36, droneCashRealisticBasePerSec: 1e36, baseMaxRCB: 94, maxRCB: 94, lunarMult: 1, offlineMode: false, isEnl: false });
  const lowProd = art.getContractSetFor('c1', 'prod', 94, { eggBasePerSec: 1e36, droneBasePerSec: 1e36, isEarnBoost: false, habPct: 12 });
  assert.ok(!lowProd.some(x => x.rawName === 'ORNATE_GUSSET'), 'Low-hab prod contract should not pick ORNATE_GUSSET');
  const highProd = art.getContractSetFor('c1', 'prod', 94, { eggBasePerSec: 1e36, droneBasePerSec: 1e36, isEarnBoost: false, habPct: 92 });
  assert.ok(highProd.some(x => x.rawName === 'ORNATE_GUSSET'), 'High-hab prod contract should pick ORNATE_GUSSET');
});


// 29. Per-contract offline (moon/sun) toggle affects only the selected contract
await test('contractOffline toggle forces offline ihr stage per contract independently', () => {
  const st = {
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [
      { id: 'c_val_1', name: 'Comfort Nests', type: 'common', tier: 1, categories: 'egg_value', levels: 10, prices: Array(10).fill(1e10), per_level: 0.25 }
    ],
    periodicals: { events: {}, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {},
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 30,
      game: { soulEggsD: 1e9, eggsOfProphecy: 8, permitLevel: 0, boosts: [{ id: 'jimbos_blue_v2', count: 5 }] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-moon', cashEarned: 1e20, cashSpent: 0, habPopulation: [50000, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-sun', cashEarned: 1e20, cashSpent: 0, habPopulation: [50000, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      artifactsDb: {
        inventoryItems: [
          { itemId: 1, quantity: 1, artifact: { spec: { name: 'LUNAR_TOTEM', level: 'GREATER', rarity: 'COMMON' }, stones: [] } },
          { itemId: 2, quantity: 1, artifact: { spec: { name: 'THE_CHALICE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
          { itemId: 3, quantity: 1, artifact: { spec: { name: 'DEMETERS_NECKLACE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
          { itemId: 4, quantity: 1, artifact: { spec: { name: 'PUZZLE_CUBE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } }
        ],
        activeArtifactSets: [{ slots: [] }, { slots: [] }, { slots: [] }]
      },
      contracts: {
        contracts: [
          { contract: { identifier: 'c-moon', name: 'Moon Test', egg: 'FUSION', gradeSpecs: [{ grade: 1, goals: [{ targetAmount: 1e12 }] }] }, coopIdentifier: 'm1', accepted: true, cancelled: false, coopContributionFinalized: false, coopSimulationEndTime: 0 },
          { contract: { identifier: 'c-sun', name: 'Sun Test', egg: 'FUSION', gradeSpecs: [{ grade: 1, goals: [{ targetAmount: 1e12 }] }] }, coopIdentifier: 's1', accepted: true, cancelled: false, coopContributionFinalized: false, coopSimulationEndTime: 0 }
        ]
      }
    }
  };
  const art = analyzeArtifacts(st.backup, st.researches, st.backup.farms[0], { activeIncomePerSec: 1e30, eggActivePerSec: 1e30, droneCashRealisticBasePerSec: 1e30, baseMaxRCB: 70, maxRCB: 70, lunarMult: 50, offlineMode: false, isEnl: false });
  const res = analyzeContracts(st, art, { eggValue: 1, layRate: 1, shippingCap: 1, habCap: 1, ihr: 1 }, { isVirt: false }, { 'c-moon': true, 'c-sun': false });
  const cm = res.activeList.find(x => x.id === 'c-moon');
  const cs = res.activeList.find(x => x.id === 'c-sun');
  assert.equal(cm.artSet.stage, 'ihr', 'c-moon should switch to offline ihr stage');
  assert.equal(cm.artSet.manualOffline, true);
  assert.notEqual(cs.artSet.stage, 'ihr', 'c-sun should remain active research stage');
  assert.equal(cs.artSet.manualOffline, false);
});


// 30. End-to-end buildOptimalNextSteps passes habPct into allocateGlobalSets (no ORNATE_GUSSET on low-hab prod contract)
await test('buildOptimalNextSteps does not allocate ORNATE_GUSSET to a low-hab contract', () => {
  const plan = buildOptimalNextSteps({
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [],
    periodicals: { events: {}, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {},
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 30,
      game: { soulEggsD: 1e9, eggsOfProphecy: 8, permitLevel: 0, boosts: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-low-hab', cashEarned: 1e20, cashSpent: 0, habPopulation: [50000, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      artifactsDb: {
        inventoryItems: [
          { itemId: 1, quantity: 1, artifact: { spec: { name: 'THE_CHALICE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
          { itemId: 2, quantity: 1, artifact: { spec: { name: 'ORNATE_GUSSET', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
          { itemId: 3, quantity: 1, artifact: { spec: { name: 'DEMETERS_NECKLACE', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } },
          { itemId: 4, quantity: 1, artifact: { spec: { name: 'TUNGSTEN_ANKH', level: 'NORMAL', rarity: 'COMMON' }, stones: [] } }
        ],
        activeArtifactSets: [{ slots: [] }, { slots: [] }]
      },
      contracts: {
        contracts: [
          { contract: { identifier: 'c-low-hab', name: 'Low Hab Prod', egg: 'FUSION', gradeSpecs: [{ grade: 1, goals: [{ targetAmount: 1e12 }] }] }, coopIdentifier: 'lh1', accepted: true, cancelled: false, coopContributionFinalized: false, coopSimulationEndTime: 0 }
        ]
      }
    }
  });
  const c0 = plan.contracts.activeList.find(x => x.id === 'c-low-hab');
  assert.ok(c0, 'Expected c-low-hab contract');
  assert.ok(!c0.artSet.recommended.some(x => x.rawName === 'ORNATE_GUSSET'), 'Should NOT allocate ORNATE_GUSSET when habPct < 80%, got: ' + c0.artSet.recommended.map(x => x.rawName).join(', '));
});


// 31. Shared helper invariants (single source of truth)
await test('isGussetUseful, getMinNextResearchWait, and hasFastResearch behave conservatively', () => {
  assert.equal(isGussetUseful(undefined), false);
  assert.equal(isGussetUseful(15), false);
  assert.equal(isGussetUseful(80), true);
  assert.equal(isGussetUseful(95), true);
  assert.equal(getMinNextResearchWait({ nextList: [{ activeWaitMins: 9 }, { activeWaitMins: 1.5 }] }), 1.5);
  assert.equal(getMinNextResearchWait({ nextList: [] }), Infinity);
  assert.equal(hasFastResearch({ affordableList: [], nextList: [{ activeWaitMins: 9 }, { activeWaitMins: 2 }] }), true);
  assert.equal(hasFastResearch({ affordableList: [], nextList: [{ activeWaitMins: 9 }, { activeWaitMins: 12 }] }), false);
  assert.equal(hasFastResearch({ affordableList: [{ r: { id: 'x' } }], nextList: [] }), true);
});


// 32. getActiveBoostsWithLiveRemaining subtracts elapsed time and drops expired boosts
await test('getActiveBoostsWithLiveRemaining computes live remaining time and drops expired boosts', () => {
  const nowSec = 1800000000;
  const farm = {
    lastStepTime: nowSec - 210, // 3.5 minutes elapsed since snapshot
    activeBoosts: [
      { boostId: 'jimbos_blue_v2', timeRemaining: 360 }, // 6m at snapshot -> 2.5m (150s) left
      { boostId: 'tachyon_prism_blue', timeRemaining: 120 } // 2m at snapshot -> expired (-90s)
    ]
  };
  const live = getActiveBoostsWithLiveRemaining(farm, { approxTime: nowSec - 210 }, nowSec);
  assert.equal(live.length, 1, 'Expired boost should be dropped');
  assert.equal(live[0].id, 'jimbos_blue_v2');
  assert.equal(Math.round(live[0].timeRemaining), 150);
  assert.equal(Math.round(live[0].endMs), (nowSec + 150) * 1000);
});



// 33. No reversed RTL arrows in contracts.js and no hab-upgrade nagging for single reserved high-tier Tachyon Prism
await test('No RTL arrow flip and single reserved big Tachyon does not trigger tinyHabsForBigBoost', async () => {
  const fs = await import('node:fs');
  const cSrc = fs.readFileSync(new URL('../js/contracts.js', import.meta.url), 'utf8');
  assert.ok(!cSrc.includes('←'), 'contracts.js should use clear Hebrew מ-... ל-... instead of ← arrows');

  const plan = buildOptimalNextSteps({
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [],
    periodicals: { events: {}, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {},
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 30,
      game: {
        soulEggsD: 1.94e8,
        eggsOfProphecy: 8,
        permitLevel: 0,
        boosts: [
          { id: 'tachyon_prism_purple_big', count: 1 },
          { id: 'tachyon_prism_orange', count: 1 }
        ],
        epicResearch: [{ id: 'int_hatch_calm', level: 20 }]
      },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e41, cashSpent: 0, habPopulation: [1.4e7, 1.4e7, 1.4e7, 1.4e7], habs: [15,15,15,15], vehicles: [10,10,10], trainLength: [0,0,0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-single-tach', cashEarned: 1e25, cashSpent: 0, habPopulation: [2e6, 2e6, 2e6, 2e6], habs: [1,1,1,1], vehicles: [1,1], trainLength: [0,0], silosOwned: 2, commonResearch: [{ id: 'internal_hatchery1', level: 5 }], activeBoosts: [] }
      ],
      artifactsDb: { inventoryItems: [], activeArtifactSets: [{ slots: [] }, { slots: [] }] },
      contracts: {
        contracts: [
          { contract: { identifier: 'c-single-tach', name: 'Single Tach', seasonId: 'fall_2026', egg: 'FUSION', gradeSpecs: [{ grade: 1, goals: [{ targetAmount: 1e12 }] }] }, coopIdentifier: 'st1', accepted: true, cancelled: false, coopContributionFinalized: false, coopSimulationEndTime: 0 }
        ]
      }
    }
  });
  const c0 = plan.contracts.activeList.find(x => x.id === 'c-single-tach');
  assert.ok(c0, 'Expected c-single-tach contract');
  assert.ok(!(c0.boostPlan.detail || '').includes('והבוסט יבקיע'), 'Should NOT nag to upgrade habs for a single reserved high-tier Tachyon Prism, got: ' + c0.boostPlan.summary + ' | ' + c0.boostPlan.detail);
  assert.ok(!(c0.boostPlan.summary || '').includes('←'), 'Summary must not contain ←');
});



// 34. Multi-contract focus: active earnings boost beats Tachyon-only and normal production
await test('recommendActiveContract picks active earnings boost over Tachyon-only and production', () => {
  const fp = recommendActiveContract([
    { id: 'c1', name: 'Mirror Farm', coop: 'x', hasPE: false, pointsOnly: false, boostPlan: { stage: 'ACTIVE_EARNINGS_BOOST' }, physics: { habPct: 30, rawShipUtilPct: 40 }, researchPlan: { affordableList: [], nextList: [] } },
    { id: 'c2', name: 'Tach Farm', coop: 'y', hasPE: true, pointsOnly: false, boostPlan: { stage: 'ACTIVE_HATCHERY_BOOST' }, physics: { habPct: 30, rawShipUtilPct: 40 }, researchPlan: { affordableList: [], nextList: [] } },
    { id: 'c3', name: 'Prod Farm', coop: 'z', hasPE: false, pointsOnly: true, boostPlan: { stage: 'PRODUCTION' }, physics: { habPct: 90, rawShipUtilPct: 50 }, researchPlan: { affordableList: [], nextList: [] } }
  ], { calmLv: 20 });
  assert.equal(fp.recommendedAction, 'STAY_CONTRACT');
  assert.equal(fp.primaryId, 'c1');
  assert.equal(fp.ranked.find(x => x.id === 'c2').mode, 'OFFLINE');
  assert.equal(fp.ranked.find(x => x.id === 'c3').mode, 'OFFLINE');
});


// 35. Multi-contract focus: all Tachyon / Calm contracts -> LEAVE_ALL_OFFLINE
await test('recommendActiveContract returns LEAVE_ALL_OFFLINE when all contracts benefit from offline Calm', () => {
  const fp = recommendActiveContract([
    { id: 'c1', name: 'Tach 1', coop: 'x', boostPlan: { stage: 'ACTIVE_HATCHERY_BOOST' }, physics: { habPct: 40, shipBottleneck: false, rawShipUtilPct: 50 }, researchPlan: { affordableList: [], nextList: [] } },
    { id: 'c2', name: 'Wait Pop', coop: 'y', boostPlan: { stage: 'WAIT_POP' }, physics: { habPct: 20, shipBottleneck: false, rawShipUtilPct: 20 }, researchPlan: { affordableList: [], nextList: [{ activeWaitMins: 25 }] } }
  ], { calmLv: 20 });
  assert.equal(fp.recommendedAction, 'LEAVE_ALL_OFFLINE');
  assert.equal(fp.primaryId, null);
});


// 36. Multi-contract focus: shipping bottleneck beats affordable research and production
await test('recommendActiveContract prioritizes shipping bottleneck over normal research/production', () => {
  const fp = recommendActiveContract([
    { id: 'c1', name: 'Res Farm', coop: 'x', hasPE: true, boostPlan: { stage: 'RESEARCH' }, physics: { habPct: 30, shipBottleneck: false, rawShipUtilPct: 40 }, researchPlan: { affordableList: [{ r: { id: 'a' } }], nextList: [] } },
    { id: 'c2', name: 'Ship Farm', coop: 'y', hasPE: false, boostPlan: { stage: 'PRODUCTION' }, physics: { habPct: 60, shipBottleneck: true, rawShipUtilPct: 105 }, researchPlan: { affordableList: [], nextList: [] } }
  ]);
  assert.equal(fp.primaryId, 'c2');
  assert.equal(fp.ranked.find(x => x.id === 'c2').mode, 'FIX_NOW');
});


// 37. Multi-contract focus: fast research beats stalled WAIT_POP; PE tie-breaks equal states
await test('recommendActiveContract favors fast research over stalled WAIT_POP and uses PE as tie-breaker', () => {
  const fp = recommendActiveContract([
    { id: 'c1', name: 'Fast Res B', coop: 'x', hasPE: false, pointsOnly: true, boostPlan: { stage: 'RESEARCH' }, physics: { habPct: 20, shipBottleneck: false, rawShipUtilPct: 30 }, researchPlan: { affordableList: [], nextList: [{ activeWaitMins: 2 }] } },
    { id: 'c2', name: 'Fast Res PE', coop: 'y', hasPE: true, pointsOnly: false, seasonId: 'fall_2026', boostPlan: { stage: 'RESEARCH' }, physics: { habPct: 20, shipBottleneck: false, rawShipUtilPct: 30 }, researchPlan: { affordableList: [], nextList: [{ activeWaitMins: 2 }] } },
    { id: 'c3', name: 'Stalled', coop: 'z', hasPE: true, boostPlan: { stage: 'WAIT_POP' }, physics: { habPct: 20, shipBottleneck: false, rawShipUtilPct: 30 }, researchPlan: { affordableList: [], nextList: [{ activeWaitMins: 30 }] } }
  ]);
  assert.equal(fp.primaryId, 'c2');
  assert.equal(fp.ranked.find(x => x.id === 'c3').mode, 'OFFLINE');
});



// 38. Manual offline toggle (🌙/☀️) must NOT override game-state focus recommendation
await test('recommendActiveContract ignores manualOffline so recommendation reflects actual game state', () => {
  const c1 = { id: 'c1', name: 'Urgent Ship', coop: 'x', artSet: { manualOffline: true }, boostPlan: { stage: 'PRODUCTION' }, physics: { habPct: 60, shipBottleneck: true, rawShipUtilPct: 105 }, researchPlan: { affordableList: [], nextList: [] } };
  const c2 = { id: 'c2', name: 'Idle Prod', coop: 'y', artSet: { manualOffline: false }, boostPlan: { stage: 'PRODUCTION' }, physics: { habPct: 90, shipBottleneck: false, rawShipUtilPct: 40 }, researchPlan: { affordableList: [], nextList: [] } };
  const fp = recommendActiveContract([c1, c2]);
  assert.equal(fp.recommendedAction, 'STAY_CONTRACT');
  assert.equal(fp.primaryId, 'c1', 'Manual offline toggle must not hide a shipping bottleneck or shift focus to an idle contract');
  assert.equal(fp.ranked.find(x => x.id === 'c1').mode, 'FIX_NOW');
});



// 39. Auto-sync effectiveOffline with focusPlan (primary = online, others = offline) while keeping manual overrides respected
await test('analyzeContracts auto-sets primary contract online and others offline in auto mode', () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const mkState = (contractOffline) => ({
    fetchedAt: nowSec,
    researches: [],
    periodicals: { events: {}, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {},
    manualOpts: { contractOffline },
    backup: {
      approxTime: nowSec - 30,
      game: { soulEggsD: 1e9, eggsOfProphecy: 8, permitLevel: 0, boosts: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-primary', cashEarned: 1e20, cashSpent: 0, habPopulation: [5e6, 5e6, 0, 0], habs: [10,10,10,10], vehicles: [1], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [{ boostId: 'soul_mirror_blue', timeRemaining: 300 }] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-other', cashEarned: 1e20, cashSpent: 0, habPopulation: [5e7, 5e7, 0, 0], habs: [10,10,10,10], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      artifactsDb: { inventoryItems: [], activeArtifactSets: [{ slots: [] }, { slots: [] }] },
      contracts: {
        contracts: [
          { contract: { identifier: 'c-primary', name: 'Primary', egg: 'FUSION', gradeSpecs: [{ grade: 1, goals: [{ targetAmount: 1e12 }] }] }, coopIdentifier: 'p1', accepted: true, cancelled: false, coopContributionFinalized: false, coopSimulationEndTime: 0 },
          { contract: { identifier: 'c-other', name: 'Other', egg: 'FUSION', gradeSpecs: [{ grade: 1, goals: [{ targetAmount: 1e12 }] }] }, coopIdentifier: 'o1', accepted: true, cancelled: false, coopContributionFinalized: false, coopSimulationEndTime: 0 }
        ]
      }
    }
  });

  const sAuto = mkState({});
  const planAuto = buildOptimalNextSteps(sAuto, { contractOffline: {} });
  const cP = planAuto.contracts.activeList.find(x => x.id === 'c-primary');
  const cO = planAuto.contracts.activeList.find(x => x.id === 'c-other');
  assert.equal(planAuto.contracts.focusPlan.primaryId, 'c-primary');
  assert.equal(cP.artSet.effectiveOffline, false, 'Primary recommended contract must auto-switch to online');
  assert.equal(cO.artSet.effectiveOffline, true, 'Non-primary contract must auto-switch to offline');

  const sMan = mkState({ 'c-primary': true });
  const planMan = buildOptimalNextSteps(sMan, { contractOffline: { 'c-primary': true } });
  const cPM = planMan.contracts.activeList.find(x => x.id === 'c-primary');
  assert.equal(planMan.contracts.focusPlan.primaryId, 'c-primary', 'Manual offline must not change recommendation');
  assert.equal(cPM.artSet.effectiveOffline, true, 'Explicit manual offline must be respected');
});



// 40. estimateOfflinePopulationGain integrates active Tachyon Prism and Boost Beacon intervals accurately
await test('estimateOfflinePopulationGain integrates Tachyon + Boost Beacon intervals', () => {
  // 20 min offline, 1000 IHR/min
  // First 10 min: Tachyon 100x + Beacon 2x -> 200x * 1000 * 10 = 2,000,000
  // Next 10 min: Beacon expires, Tachyon 100x still runs -> 100x * 1000 * 10 = 1,000,000
  const gain = estimateOfflinePopulationGain(1200, 1000, [
    { boostId: 'tachyon_prism_purple', timeRemaining: 1200 },
    { boostId: 'boost_beacon_blue', timeRemaining: 600 }
  ]);
  assert.equal(Math.round(gain), 3000000);

  // Without boosts: 20 min * 1000 = 20,000
  assert.equal(Math.round(estimateOfflinePopulationGain(1200, 1000, [])), 20000);
});


// 41. calcFarmPhysics uses estPopNow for habPct so offline growth updates percentage immediately
await test('calcFarmPhysics derives habPct from estPopNow including offline boost growth', () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const phys = calcFarmPhysics(
    {
      approxTime: nowSec - 600,
      game: { soulEggsD: 1e8, eggsOfProphecy: 5, permitLevel: 0, epicResearch: [] },
      farms: []
    },
    {
      eggType: 'FUSION',
      farmType: 'CONTRACT',
      lastStepTime: nowSec - 600,
      habPopulation: [100000, 0, 0, 0],
      habs: [15, 15, 15, 15],
      vehicles: [10],
      trainLength: [0],
      silosOwned: 2,
      commonResearch: [{ id: 'internal_hatchery1', level: 5 }],
      activeBoosts: [{ boostId: 'tachyon_prism_purple', timeRemaining: 600 }]
    },
    0,
    [{ id: 'internal_hatchery1', name: 'Internal Hatcheries', type: 'common', tier: 1, categories: 'internal_hatchery_rate', levels: 10, prices: Array(10).fill(1e3), per_level: 2 }],
    {},
    {}
  );
  assert.ok(phys.estPopNow > 100000, 'estPopNow should grow during offline Tachyon');
  const expectedPct = Math.min(100, (phys.estPopNow / phys.maxCap) * 100);
  assert.ok(Math.abs(phys.habPct - expectedPct) < 0.001, `habPct (${phys.habPct}) must match estPopNow/maxCap (${expectedPct})`);
});



// 42. calcBestVehicleOption gives exact vehicle name, count, and cost; planInfrastructure displays it
await test('calcBestVehicleOption recommends exact vehicle type/count and planInfrastructure uses it', () => {
  const vp = calcBestVehicleOption(
    { vehicles: [10] },
    { cash: 1e30, vehCostMods: 1, shipCapPerMin: 1e6, layRatePerMin: 2.5e6, unusedVehSlots: 4 },
    { game: { hyperloopStation: false } },
    {}
  );
  assert.ok(vp && vp.type === 'BUY', 'Expected BUY recommendation');
  assert.ok(vp.count >= 1 && vp.count <= 4);
  assert.ok(vp.name && vp.label.includes(vp.name), `Expected vehicle name in label, got: ${vp.label}`);
  const alerts = planInfrastructure({ shipBottleneck: true, rawShipUtilPct: 110, unusedVehSlots: 4, hasHoverVeh: true, vehPlan: vp, emptyHabSlots: 0, cash: 1e30, isVirt: false, minsToFullHabs: 0, maxSiloMins: 120, habPct: 50, estPopNow: 1e6, silosOwned: 2, maxPossibleSilos: 2 });
  assert.ok(alerts[0].detail.includes(vp.name), `Alert should include exact vehicle name: ${alerts[0].detail}`);
});


// 43. planCommonResearch suppresses shipping_capacity research when affordable vehicles give better ROI
await test('planCommonResearch skips shipping_capacity research when affordable vehicles are cheaper per cap', () => {
  const resDef = [
    { id: 'leaf_shipping', name: 'Leafspring Shipping', type: 'common', tier: 1, categories: 'shipping_capacity', levels: 5, prices: [1e10, 2e10, 4e10, 8e10, 16e10], per_level: 0.1 },
    { id: 'egg_val', name: 'Nutritional Supplements', type: 'common', tier: 1, categories: 'egg_value', levels: 5, prices: [1e10, 2e10, 4e10, 8e10, 16e10], per_level: 0.25 }
  ];
  const farm = { commonResearch: [] };
  const basePhys = {
    cash: 1.5e10,
    shipBottleneck: true,
    rawShipUtilPct: 105,
    unusedVehSlots: 3,
    shipCapPerMin: 1e7,
    habPct: 50,
    estPopNow: 1e7,
    offlineMode: false,
    lunarMult: 1,
    maxRCB: 10,
    isEnl: false,
    isContract: true
  };
  // With a very cheap, full-coverage vehPlan -> should prefer egg_value over shipping_capacity
  const planWithVeh = planCommonResearch(resDef, farm, {}, {
    ...basePhys,
    vehPlan: { type: 'BUY', count: 2, totalCost: 1e6, addedCapPerMin: 2e7, costPerCap: 0.05, covered: true, label: 'קנה 2× Quantum Transporter' }
  }, {});
  const boughtIdsWithVeh = planWithVeh.affordableList.map(x => x.r.id);
  assert.ok(boughtIdsWithVeh.includes('egg_val'), 'Should buy egg_val when cheap vehicles cover shipping');
  assert.ok(!boughtIdsWithVeh.includes('leaf_shipping'), 'Should NOT waste cash on shipping research when cheap vehicles cover it');
});



// 44. Soul Mirror ROI gate: skip Soul Mirror when expected cash does not cover >=50% of next research gap
await test('analyzeContracts skips Soul Mirror when expected earnings fall far short of next research cost', () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const st = {
    fetchedAt: nowSec,
    researches: [
      { id: 'res_big', name: 'Neural Linking', type: 'common', tier: 1, categories: 'internal_hatchery_rate', levels: 5, prices: [1e42, 2e42, 4e42, 8e42, 16e42], per_level: 50 }
    ],
    periodicals: { events: {}, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {
      'c-mir-poor:mp1': { memberCount: 2, mySoulPower: 8, maxOtherSoulPower: 9.52 } // ~33x
    },
    backup: {
      approxTime: nowSec - 10,
      game: { soulEggsD: 1e8, eggsOfProphecy: 8, permitLevel: 0, boosts: [{ id: 'soul_mirror_blue', count: 5 }], epicResearch: [{ id: 'int_hatch_calm', level: 20 }] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-mir-poor', cashEarned: 1e20, cashSpent: 0, habPopulation: [1.5e6, 1.5e6, 1.5e6, 1.5e6], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      artifactsDb: { inventoryItems: [], activeArtifactSets: [{ slots: [] }, { slots: [] }] },
      contracts: {
        contracts: [
          { contract: { identifier: 'c-mir-poor', name: 'Poor Mirror', egg: 'FUSION', gradeSpecs: [{ grade: 1, goals: [{ targetAmount: 1e12 }] }] }, coopIdentifier: 'mp1', accepted: true, cancelled: false, coopContributionFinalized: false, coopSimulationEndTime: 0 }
        ]
      }
    }
  };
  const art = analyzeArtifacts(st.backup, st.researches, st.backup.farms[0], { activeIncomePerSec: 1e20, eggActivePerSec: 1e20, droneCashRealisticBasePerSec: 1e20, baseMaxRCB: 50, maxRCB: 50, lunarMult: 1, offlineMode: false, isEnl: false });
  const res = analyzeContracts(st, art, {}, { isVirt: false, ebPercent: 1e10 });
  const c0 = res.activeList.find(x => x.id === 'c-mir-poor');
  assert.ok(c0, 'Expected c-mir-poor contract');
  assert.ok(!c0.boostPlan.combo.some(x => x.cat === 'mirror'), 'Should NOT recommend Soul Mirror when it cannot bridge the gap to next research');
  assert.equal(c0.boostPlan.stage, 'WAIT_POP');
});


// 45. Soul Mirror ROI gate: skip boost when next research is <= 10 minutes away naturally
await test('analyzeContracts skips Soul Mirror when next research is within 10 minutes', () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const st = {
    fetchedAt: nowSec,
    researches: [
      { id: 'res_fast', name: 'Comfort Nests', type: 'common', tier: 1, categories: 'egg_value', levels: 5, prices: [1.0001e20, 1.0002e20, 1.0003e20, 1.0004e20, 1.0005e20], per_level: 0.25 }
    ],
    periodicals: { events: {}, serverContracts: [], contractNames: {} },
    archive: [],
    coopStatuses: {
      'c-mir-fast:mf1': { memberCount: 2, mySoulPower: 8, maxOtherSoulPower: 10 } // 100x
    },
    backup: {
      approxTime: nowSec - 10,
      game: { soulEggsD: 1e8, eggsOfProphecy: 8, permitLevel: 0, boosts: [{ id: 'soul_mirror_blue', count: 5 }] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-mir-fast', cashEarned: 1e20, cashSpent: 0, habPopulation: [1.5e6, 1.5e6, 1.5e6, 1.5e6], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      artifactsDb: { inventoryItems: [], activeArtifactSets: [{ slots: [] }, { slots: [] }] },
      contracts: {
        contracts: [
          { contract: { identifier: 'c-mir-fast', name: 'Fast Mirror', egg: 'FUSION', gradeSpecs: [{ grade: 1, goals: [{ targetAmount: 1e12 }] }] }, coopIdentifier: 'mf1', accepted: true, cancelled: false, coopContributionFinalized: false, coopSimulationEndTime: 0 }
        ]
      }
    }
  };
  const art = analyzeArtifacts(st.backup, st.researches, st.backup.farms[0], { activeIncomePerSec: 1e20, eggActivePerSec: 1e20, droneCashRealisticBasePerSec: 1e20, baseMaxRCB: 50, maxRCB: 50, lunarMult: 1, offlineMode: false, isEnl: false });
  const res = analyzeContracts(st, art, {}, { isVirt: false, ebPercent: 1e10 });
  const c0 = res.activeList.find(x => x.id === 'c-mir-fast');
  assert.ok(!c0.boostPlan.combo.some(x => x.cat === 'mirror'), 'Should NOT waste Soul Mirror when next research is <= 10 min away');
});



// 46. calcFarmPhysics normalizes ms timestamps and ignores activeBoosts when farm.lastStepTime is missing
await test('calcFarmPhysics normalizes ms lastStepTime and does not extrapolate boosts without own lastStepTime', () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const resDef = [{ id: 'internal_hatchery1', name: 'IH', type: 'common', tier: 1, categories: 'internal_hatchery_rate', levels: 10, prices: Array(10).fill(1e3), per_level: 10 }];
  const physNoOwn = calcFarmPhysics(
    { approxTime: nowSec - 600, game: { soulEggsD: 1e8, eggsOfProphecy: 5, permitLevel: 0, epicResearch: [] }, farms: [] },
    { eggType: 'FUSION', farmType: 'CONTRACT', habPopulation: [100000, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [{ id: 'internal_hatchery1', level: 10 }], activeBoosts: [{ boostId: 'tachyon_prism_orange', timeRemaining: 600 }] },
    0, resDef, {}, {}
  );
  const physMs = calcFarmPhysics(
    { approxTime: (nowSec - 600) * 1000, game: { soulEggsD: 1e8, eggsOfProphecy: 5, permitLevel: 0, epicResearch: [] }, farms: [] },
    { eggType: 'FUSION', farmType: 'CONTRACT', lastStepTime: (nowSec - 600) * 1000, habPopulation: [100000, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [{ id: 'internal_hatchery1', level: 10 }], activeBoosts: [{ boostId: 'tachyon_prism_orange', timeRemaining: 600 }] },
    0, resDef, {}, {}
  );
  assert.ok(physNoOwn.offlinePopGain < physMs.offlinePopGain * 0.05, 'Without own lastStepTime, boosts must NOT be extrapolated');
  assert.equal(physMs.rawPop, 100000);
  assert.ok(physMs.awayMins >= 9.5 && physMs.awayMins <= 11.5, `Expected ~10m awayMins, got ${physMs.awayMins}`);
});



// 47. Soul Mirror ROI uses reliable eggActivePerSec (not inflated drone/gift/video activeIncomePerSec)
await test('contracts.js computes Soul Mirror ROI from eggActivePerSec instead of activeIncomePerSec', async () => {
  const fs = await import('node:fs');
  const cSrc = fs.readFileSync(new URL('../js/contracts.js', import.meta.url), 'utf8');
  assert.ok(cSrc.includes('const reliableIncNow = Math.max(0, cPhys.eggActivePerSec || 0);'), 'Expected eggActivePerSec to drive Soul Mirror ROI');
  assert.ok(!cSrc.includes('const activeIncNow = Math.max(0, cPhys.activeIncomePerSec || 0);'), 'Should not use inflated activeIncomePerSec for 10m boost ROI');
});

// 48. Co-op deadline vs ETA uses live rate delta, unsynced eggs, and flags at-risk contracts in focus ranking
await test('liveCoop computes effectiveTotalRate, deadlineSec, onTrack/atRisk and boosts atRisk priority', () => {
  const mkState = (myRate, myAmt, totalRate, totalAmt, secRem, farmEggs, pop) => ({
    researches: [],
    periodicals: { events: {}, serverContracts: [], currentSeason: null },
    archive: [],
    coopStatuses: {
      'c-risk:coop1': {
        totalAmount: totalAmt,
        totalRate,
        myReportedRate: myRate,
        myReportedAmount: myAmt,
        memberCount: 2,
        secondsRemaining: secRem,
        allGoalsAchieved: false
      },
      'c-ok:coop2': {
        totalAmount: 5e14,
        totalRate: 1e11,
        myReportedRate: 5e10,
        myReportedAmount: 2e14,
        memberCount: 2,
        secondsRemaining: 100000,
        allGoalsAchieved: false
      }
    },
    backup: {
      game: { soulEggsD: 1e9, eggsOfProphecy: 10, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-risk', eggsLaid: farmEggs, habPopulation: [pop, 0, 0, 0], habs: [15,15,15,15], vehicles: [10,10,10,10,10], trainLength: [0,0,0,0,0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-ok', eggsLaid: 2e14, habPopulation: [pop, 0, 0, 0], habs: [15,15,15,15], vehicles: [10,10,10,10,10], trainLength: [0,0,0,0,0], silosOwned: 2, commonResearch: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'c-risk', coopIdentifier: 'coop1', grade: 'GRADE_C', contract: { identifier: 'c-risk', name: 'Risky', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e15, rewardType: 'BOOST', rewardAmount: 1 }] }] } },
          { accepted: true, contractIdentifier: 'c-ok', coopIdentifier: 'coop2', grade: 'GRADE_C', contract: { identifier: 'c-ok', name: 'Safe', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e15, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  });

  const st = mkState(1e3, 1e13, 1e4, 2e13, 3600, 1.5e13, 1e7);
  st.backup.contracts.contracts[0].contract.gradeSpecs[0].goals[0].targetAmount = 2.5e13 + 1e10;
  st.coopStatuses['c-risk:coop1'].secondsRemaining = 3600;
  const res = analyzeContracts(st, null, null, {}, {});
  const cRisk = res.activeList.find(c => c.id === 'c-risk');
  const cOk = res.activeList.find(c => c.id === 'c-ok');
  assert.ok(cRisk.liveCoop.myRateDelta > 0, 'Expected live shipping rate delta to raise effectiveTotalRate');
  assert.ok(cRisk.liveCoop.effectiveTotalRate > cRisk.liveCoop.reportedRate, 'effectiveTotalRate should exceed stale reportedRate');
  assert.equal(cRisk.liveCoop.totalAmount, 2.5e13, 'Expected unsynced user eggs (0.5e13) added to coop totalAmount');
  assert.equal(cRisk.liveCoop.paceStatus, 'RECOVERABLE', `Expected RECOVERABLE, got ${cRisk.liveCoop.paceStatus}`);
  assert.equal(cRisk.liveCoop.deadlineSec, 3600);
  assert.equal(cRisk.liveCoop.onTrack, false);
  assert.equal(cRisk.liveCoop.atRisk, true);
  assert.ok(cRisk.liveCoop.behindBySec > 0);
  assert.equal(cOk.liveCoop.onTrack, true);
  assert.equal(cOk.liveCoop.atRisk, false);

  const focus = recommendActiveContract(res.activeList);
  const rRisk = focus.ranked.find(x => x.id === 'c-risk');
  const rOk = focus.ranked.find(x => x.id === 'c-ok');
  assert.ok(rRisk.score > rOk.score, `Expected at-risk contract (${rRisk.score}) to outrank safe contract (${rOk.score})`);
  assert.ok(rRisk.reason.includes('בפיגור') || rRisk.reason.includes('לא ריאלי'), 'Expected delay/achievability explanation in focus reason');
});

// 49. Achievability model: RECOVERABLE vs UNREALISTIC + intermediate reachable PE goal + boost suppression
await test('liveCoop classifies RECOVERABLE vs UNREALISTIC, detects reachable PE goal, and suppresses expensive boosts', () => {
  const st = {
    researches: [],
    periodicals: { events: {}, serverContracts: [], currentSeason: null },
    archive: [],
    coopStatuses: {
      'c-rec:r1': { totalAmount: 1e11, totalRate: 1e6, myReportedRate: 1e6, myReportedAmount: 1e11, memberCount: 2, secondsRemaining: 86400, allGoalsAchieved: false },
      'c-dead:d1': { totalAmount: 1e11, totalRate: 1e7, myReportedRate: 1e7, myReportedAmount: 1e11, memberCount: 2, secondsRemaining: 3600, allGoalsAchieved: false },
      'c-midpe:m1': { totalAmount: 1e11, totalRate: 1e7, myReportedRate: 1e7, myReportedAmount: 1e11, memberCount: 2, secondsRemaining: 3600, allGoalsAchieved: false }
    },
    backup: {
      game: { soulEggsD: 1e9, eggsOfProphecy: 10, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] },
        // Low hab pop (10k out of 315M) -> huge ceiling rate -> RECOVERABLE
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-rec', eggsLaid: 1e11, habPopulation: [1e4, 0, 0, 0], habs: [15,15,15,15], vehicles: [10,10,10,10,10], trainLength: [0,0,0,0,0], silosOwned: 2, commonResearch: [] },
        // Full habs (315M out of 315M), 1h left, huge remaining goal -> UNREALISTIC
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-dead', eggsLaid: 1e11, habPopulation: [3.15e8, 0, 0, 0], habs: [15,15,15,15], vehicles: [10,10,10,10,10], trainLength: [0,0,0,0,0], silosOwned: 2, commonResearch: [] },
        // Full habs, final goal impossible, but goal #2 is PE and reachable right now
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-midpe', eggsLaid: 1e11, habPopulation: [3.15e8, 0, 0, 0], habs: [15,15,15,15], vehicles: [10,10,10,10,10], trainLength: [0,0,0,0,0], silosOwned: 2, commonResearch: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'c-rec', coopIdentifier: 'r1', grade: 'GRADE_C', contract: { identifier: 'c-rec', name: 'Rec', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 3e11, rewardType: 'BOOST', rewardAmount: 1 }] }] } },
          { accepted: true, contractIdentifier: 'c-dead', coopIdentifier: 'd1', grade: 'GRADE_C', contract: { identifier: 'c-dead', name: 'Dead', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e18, rewardType: 'BOOST', rewardAmount: 1 }] }] } },
          { accepted: true, numGoalsAchieved: 0, contractIdentifier: 'c-midpe', coopIdentifier: 'm1', grade: 'GRADE_C', contract: { identifier: 'c-midpe', name: 'MidPE', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1.01e11, rewardType: 'EGGS_OF_PROPHECY', rewardAmount: 1 }, { targetAmount: 1e18, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  };
  const res = analyzeContracts(st, null, null, {}, {});
  const cRec = res.activeList.find(c => c.id === 'c-rec');
  const cDead = res.activeList.find(c => c.id === 'c-dead');
  const cMid = res.activeList.find(c => c.id === 'c-midpe');

  assert.equal(cRec.liveCoop.paceStatus, 'RECOVERABLE', `Expected RECOVERABLE, got ${cRec.liveCoop.paceStatus}`);
  assert.equal(cDead.liveCoop.paceStatus, 'UNREALISTIC', `Expected UNREALISTIC, got ${cDead.liveCoop.paceStatus}`);
  assert.equal(cDead.boostPlan?.suppressExpensive, true, 'Expected expensive boosts suppressed on UNREALISTIC without PE');
  assert.equal(cMid.liveCoop.paceStatus, 'UNREALISTIC');
  assert.ok(cMid.liveCoop.nextReachableGoal?.hasPE, 'Expected intermediate PE goal to be detected as reachable');
  assert.ok(!cMid.boostPlan?.suppressExpensive, 'Should NOT suppress boosts when an intermediate PE goal is reachable');

  const focus = recommendActiveContract(res.activeList);
  const rRec = focus.ranked.find(x => x.id === 'c-rec');
  const rDead = focus.ranked.find(x => x.id === 'c-dead');
  assert.ok(rRec.score > rDead.score, `Expected RECOVERABLE (${rRec.score}) to outrank UNREALISTIC (${rDead.score})`);
});

// 50. V2.109: exact backup unclaimed SE * eventMult, 2x/3x event ending soon, and missed fuel egg detection
await test('optimizer trusts backup unclaimedSoulEggsD * eventMult, honors prestige event countdown, and detects missedFuelEgg', () => {
  const baseState = {
    researches: [],
    periodicals: {
      events: {
        prestigeMultiplier: 2,
        endTimes: { prestige: Date.now() + 35 * 60 * 1000 }
      },
      serverContracts: [],
      customEggs: []
    },
    archive: [],
    coopStatuses: {},
    backup: {
      game: { soulEggsD: 1e8, eggsOfProphecy: 5, permitLevel: 0, epicResearch: [], prestigeCashEarned: 1e65 },
      artifactsDb: { fuelTankLevel: 0, tankFuels: [0,0,0,0,0,0,53e6,0,0,0,0,0,0,0,0,0,0,0,0] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', unclaimedSoulEggsD: 6e6, habPopulation: [1e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] }
      ],
      contracts: { contracts: [] }
    }
  };
  const plan = buildOptimalNextSteps(baseState);
  assert.equal(plan.prestige.seSource, 'backup', 'Should prefer backup unclaimedSoulEggsD over estimate');
  assert.equal(plan.prestige.unclaimedBaseSE, 6e6);
  assert.equal(plan.prestige.unclaimedSE, 1.2e7, 'Should multiply exact backup unclaimedSoulEggsD by 2x event');
  assert.equal(plan.prestige.prestigeEvEndingSoon, true);
  assert.equal(plan.prestige.evEndingReady, true, '12% gain with 35m left on 2x event should trigger evEndingReady');
  assert.equal(plan.prestige.status, 'ready');
  assert.ok(plan.prestige.title.includes('מסתיים בעוד'));

  // Without event ending soon, missed Graviton check still exists in optimizer.js
  const noEvState = JSON.parse(JSON.stringify(baseState));
  noEvState.periodicals.events = { prestigeMultiplier: 1, endTimes: {} };
  noEvState.backup.farms[0].unclaimedSoulEggsD = 1e6;
  const planNoEv = buildOptimalNextSteps(noEvState);
  assert.equal(planNoEv.prestige.unclaimedSE, 1e6);
  assert.equal(planNoEv.prestige.prestigeEvEndingSoon, false);
  // 90m left should NOT trigger premature end-of-event prestige
  const earlyEvState = JSON.parse(JSON.stringify(baseState));
  earlyEvState.periodicals.events.endTimes.prestige = Date.now() + 90 * 60 * 1000;
  const planEarlyEv = buildOptimalNextSteps(earlyEvState);
  assert.equal(planEarlyEv.prestige.prestigeEvEndingSoon, false, '90m left must not trigger 45m end-of-event warning');
});

// 51. V2.109.1: cheap hab upgrade for Farm Value + end-of-prestige-event near-next-egg handling
await test('optimizer recommends cheap hab upgrade for FV push and warns cleanly near next egg at end of 2x event', () => {
  const st = {
    researches: [],
    periodicals: {
      events: {
        prestigeMultiplier: 2,
        endTimes: { prestige: Date.now() + 10 * 60 * 1000 }
      },
      serverContracts: [],
      customEggs: []
    },
    archive: [],
    coopStatuses: {},
    backup: {
      game: { soulEggsD: 1e8, eggsOfProphecy: 5, permitLevel: 0, epicResearch: [] },
      artifactsDb: { inventoryItems: [] },
      farms: [
        { eggType: 'GRAVITON', farmType: 'HOME', cash: 1e40, unclaimedSoulEggsD: 8e6, habPopulation: [1e6, 0, 0, 0], habs: [10, 10, 10, 10], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] }
      ],
      contracts: { contracts: [] }
    }
  };
  const plan = buildOptimalNextSteps(st);
  assert.ok(plan.prestige.evEndingReady, 'Should trigger evEndingReady with 10m left and 16% gain');
  assert.ok(Array.isArray(plan.actions), 'Actions array must exist');
  // Verify no NaN/undefined in titles or details
  for (const a of plan.actions) {
    assert.ok(!String(a.title).includes('undefined') && !String(a.title).includes('NaN'), `Bad action title: ${a.title}`);
  }
});

// 52. V2.109.3: no duplicate fuel warnings on Home; UNREALISTIC contract gets OFFLINE mode and passive nextStep
await test('deduplicates fuel warnings and marks UNREALISTIC contracts without PE as OFFLINE passive', async () => {
  const fs = await import('node:fs');
  const uiSrc = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8');
  const optSrc = fs.readFileSync(new URL('../js/optimizer.js', import.meta.url), 'utf8');
  assert.ok(!uiSrc.includes('עצירת דלק מתוכננת:'), 'Duplicate fuelWarn banner must be removed from ui.js');
  assert.ok(optSrc.includes('!eggProg.stopForFuel && !eggProg.missedFuelEgg'), 'optimizer.js must suppress duplicate prio 21 REFUEL');

  const st = {
    researches: [],
    periodicals: { events: {}, serverContracts: [], currentSeason: null },
    archive: [],
    coopStatuses: {
      'c-dead:d1': { totalAmount: 1e11, totalRate: 1e7, myReportedRate: 1e7, myReportedAmount: 1e11, memberCount: 2, secondsRemaining: 3600, allGoalsAchieved: false }
    },
    backup: {
      game: { soulEggsD: 1e9, eggsOfProphecy: 10, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-dead', eggsLaid: 1e11, habPopulation: [3.15e8, 0, 0, 0], habs: [15,15,15,15], vehicles: [10,10,10,10,10], trainLength: [0,0,0,0,0], silosOwned: 2, commonResearch: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'c-dead', coopIdentifier: 'd1', grade: 'GRADE_C', contract: { identifier: 'c-dead', name: 'Dead', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e18, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  };
  const res = analyzeContracts(st, null, null, {}, {});
  const cDead = res.activeList[0];
  assert.ok(cDead.nextStep.includes('לא ריאלי') && cDead.nextStep.includes('אופליין'), `Expected passive nextStep, got: ${cDead.nextStep}`);
  const focus = recommendActiveContract(res.activeList);
  assert.equal(focus.ranked[0].mode, 'OFFLINE');
  assert.equal(focus.ranked[0].label, 'אופליין (לא ריאלי)');
});

// 53. V2.109.4: fuelingMission fallback detects active pad fueling and holds before upgrading egg
await test('ships.js reads db.fuelingMission fallback and optimizer holds on curEgg instead of upgrading', () => {
  const st = {
    researches: [],
    periodicals: { events: {}, serverContracts: [], customEggs: [] },
    archive: [],
    coopStatuses: {},
    backup: {
      game: { soulEggsD: 1e8, eggsOfProphecy: 5, permitLevel: 0, epicResearch: [] },
      artifactsDb: {
        fuelTankLevel: 0,
        tankFuels: [0,0,0,0,0,5e8,1e9,0,0,0,0,0,0,0,0,0,0,0,0],
        missionInfos: [],
        fuelingMission: {
          ship: 'BCR',
          status: 'FUELING',
          durationType: 'SHORT',
          fuel: [{ egg: 'GRAVITON', amount: 2e7 }]
        }
      },
      farms: [
        { eggType: 'FUSION', farmType: 'HOME', cash: 1e40, habPopulation: [1e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] }
      ],
      contracts: { contracts: [] }
    }
  };
  const plan = buildOptimalNextSteps(st);
  assert.equal(plan.ships.activePadNeedsCurEgg, true, 'Should detect missing FUSION on db.fuelingMission');
  if (plan.eggProg.canUpgradeEgg) {
    assert.ok(plan.eggProg.stopForFuel?.holdForActivePad, 'Should hold on FUSION for active pad fueling');
    assert.ok(!plan.actions.some(a => String(a.title).startsWith('שדרג ביצה ל-')), 'Should not tell user to upgrade egg while pad needs curEgg');
  }
});

// 54. V2.110: final launch before 2x Mission Capacity event ends switches to Extended
await test('ships.js switches to Extended on final launch of 2x Capacity event only when < shortSecs left', () => {
  const mk = (endMs) => ({
    researches: [],
    periodicals: { events: { missionCapacityMultiplier: 2, endTimes: { missionCapacity: endMs } }, serverContracts: [], customEggs: [] },
    archive: [],
    coopStatuses: {},
    backup: {
      game: { soulEggsD: 1e7, eggsOfProphecy: 2, permitLevel: 0, epicResearch: [] },
      artifactsDb: { fuelTankLevel: 0, tankFuels: [0,0,0,0,0,1e9,1e9,0,0,0,0,0,0,0,0,0,0,0,0], missionInfos: [] },
      farms: [{ eggType: 'FUSION', farmType: 'HOME', cash: 1e30, habPopulation: [1e6, 0, 0, 0], habs: [10,10,10,10], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] }],
      contracts: { contracts: [] }
    }
  });
  const planFinal = buildOptimalNextSteps(mk(Date.now() + 10 * 60 * 1000));
  assert.equal(planFinal.ships.isFinal2xCapLaunch, true, '10m left on 2x cap should flag final launch');
  assert.equal(planFinal.ships.durKey, 'EXTENDED', 'Final 2x cap launch should switch to EXTENDED');

  const planEarly = buildOptimalNextSteps(mk(Date.now() + 48 * 3600 * 1000));
  assert.equal(planEarly.ships.isFinal2xCapLaunch, false, '48h left should not flag final launch');
  assert.equal(planEarly.ships.durKey, 'SHORT', 'Early in 2x cap low-tier ship should stay SHORT');
});

// 55. V2.110.1: expired contract marks waitingCoop=true (excluded from active focus); brand-new contract gets EARLY (not UNREALISTIC)
await test('contracts.js marks expired contract as waitingCoop and brand-new contract as EARLY instead of UNREALISTIC', () => {
  const st = {
    researches: [],
    periodicals: { events: {}, serverContracts: [], customEggs: [] },
    archive: [],
    coopStatuses: {
      'c-exp:e1': { totalAmount: 5e12, totalRate: 1e7, myReportedRate: 1e7, myReportedAmount: 5e12, memberCount: 2, secondsRemaining: 0, allGoalsAchieved: false },
      'c-new:n1': { totalAmount: 1e6, totalRate: 1e3, myReportedRate: 1e3, myReportedAmount: 1e6, memberCount: 2, secondsRemaining: 5 * 86400, allGoalsAchieved: false }
    },
    backup: {
      game: { soulEggsD: 1e9, eggsOfProphecy: 10, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-exp', eggsLaid: 5e12, habPopulation: [1e8, 0, 0, 0], habs: [15,15,15,15], vehicles: [10,10,10,10], trainLength: [0,0,0,0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-new', eggsLaid: 1e6, habPopulation: [500, 0, 0, 0], habs: [0, 19, 19, 19], vehicles: [0], trainLength: [0], silosOwned: 1, commonResearch: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'c-exp', coopIdentifier: 'e1', grade: 'GRADE_C', contract: { identifier: 'c-exp', name: 'Expired', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e16, rewardType: 'BOOST', rewardAmount: 1 }] }] } },
          { accepted: true, contractIdentifier: 'c-new', coopIdentifier: 'n1', grade: 'GRADE_C', contract: { identifier: 'c-new', name: 'BrandNew', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e16, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  };
  const res = analyzeContracts(st, null, null, {}, {});
  const cExp = res.activeList.find(c => c.id === 'c-exp');
  const cNew = res.activeList.find(c => c.id === 'c-new');
  assert.equal(cExp.isExpired, true, 'secondsRemaining <= 0 must set isExpired');
  assert.equal(cExp.waitingCoop, true, 'Expired contract must set waitingCoop=true');
  assert.ok(cExp.nextStep.includes('זמן החוזה הסתיים'), `Expected expired message, got: ${cExp.nextStep}`);

  assert.equal(cNew.liveCoop.paceStatus, 'EARLY', `Brand-new contract must be EARLY, got ${cNew.liveCoop.paceStatus}`);
  assert.ok(!cNew.nextStep.includes('לא ריאלי'), 'Brand-new contract must NOT be labeled unrealistic');

  const focus = recommendActiveContract(res.activeList);
  assert.notEqual(focus.primaryId, 'c-exp', 'Expired contract must NOT be chosen as primary focus');
  assert.ok(focus.ranked.some(x => x.id === 'c-new'), 'Brand-new contract should remain in live focus ranking');
  assert.ok(!focus.ranked.some(x => x.id === 'c-exp'), 'Expired waitingCoop contract must be excluded from live focus ranking');
});

// 56. V2.110.2: full starter habs (e.g. 42k maxCap) recommend EXPAND_HABS instead of PRODUCTION
await test('contracts.js recommends hab upgrades (EXPAND_HABS) when non-maxed habs are full', () => {
  const st = {
    researches: [],
    periodicals: { events: {}, serverContracts: [], customEggs: [] },
    archive: [],
    coopStatuses: {
      'ski:s1': { totalAmount: 1e9, totalRate: 1e5, myReportedRate: 1e5, myReportedAmount: 1e9, memberCount: 2, secondsRemaining: 4 * 86400, allGoalsAchieved: false }
    },
    backup: {
      game: { soulEggsD: 3e8, eggsOfProphecy: 9, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', habPopulation: [1e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'ski', cash: 2.2e29, habPopulation: [42000, 0, 0, 0], habs: [4, 4, 4, 4], vehicles: [4, 4], trainLength: [0, 0], silosOwned: 2, commonResearch: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'ski', coopIdentifier: 's1', grade: 'GRADE_C', contract: { identifier: 'ski', name: 'Fast Slopes', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e14, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  };
  const res = analyzeContracts(st, null, null, {}, {});
  const cSki = res.activeList[0];
  assert.equal(cSki.boostPlan.stage, 'EXPAND_HABS', `Expected EXPAND_HABS, got ${cSki.boostPlan.stage}`);
  assert.ok(cSki.boostPlan.summary.includes('שדרג') || cSki.boostPlan.summary.includes('לול'), `Expected hab upgrade text, got: ${cSki.boostPlan.summary}`);
  assert.ok(!cSki.boostPlan.summary.includes('מקסימום תפוקה'), 'Must not say max output when starter habs are full');
});

// 57. V2.110.3: when research is fast/affordable, FILL_HABS must hold off on Tachyon Prism so boost & artifact stages agree
await test('contracts.js keeps boostPlan in RESEARCH (no Tachyon Prism) while research is fast/affordable', () => {
  const st = {
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [
      { id: 'c_val_1', name: 'Comfort Nests', type: 'common', tier: 1, categories: 'egg_value', levels: 10, prices: Array(10).fill(1e10), per_level: 0.25 }
    ],
    periodicals: { events: {}, serverContracts: [], customEggs: [], contractNames: {} },
    archive: [],
    coopStatuses: {
      'fast:f1': { totalAmount: 1e9, totalRate: 1e5, myReportedRate: 1e5, myReportedAmount: 1e9, memberCount: 2, secondsRemaining: 4 * 86400, allGoalsAchieved: false }
    },
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 30,
      game: {
        soulEggsD: 3e8, eggsOfProphecy: 9, permitLevel: 0, epicResearch: [],
        boosts: [{ id: 'tachyon_prism_purple_big', count: 2 }]
      },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'fast', cashEarned: 1e20, cashSpent: 0, habPopulation: [1e5, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'fast', coopIdentifier: 'f1', grade: 'GRADE_C', contract: { identifier: 'fast', name: 'Fast Research Contract', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e14, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  };
  const res = analyzeContracts(st, null, null, {}, {});
  const c = res.activeList[0];
  assert.equal(c.boostPlan.stage, 'RESEARCH', `Expected RESEARCH, got ${c.boostPlan.stage}`);
  assert.equal(c.boostPlan.combo.length, 0, 'Must not recommend Tachyon Prism while research is fast/affordable');
  assert.equal(c.artSet.stage, 'research', `Expected artSet.stage === 'research', got ${c.artSet.stage}`);
});

// 58. V2.110.3: Carbon Fiber COLLEGG normalization, active contract colName/colNeed, and manual customEggId override
await test('colleggtibles normalize carbon_fiber and expose Carbon Fiber on active contracts', () => {
  const st = {
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [],
    periodicals: { events: {}, serverContracts: [], customEggs: [], contractNames: {} },
    archive: [],
    coopStatuses: {},
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 30,
      game: { soulEggsD: 3e8, eggsOfProphecy: 9, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'CUSTOM_EGG', farmType: 'CONTRACT', contractId: 'cf-1', cashEarned: 1e20, cashSpent: 0, habPopulation: [1e6, 0, 0, 0], habs: [10,10,10,10], vehicles: [4], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'cf-1', coopIdentifier: 'x1', grade: 'GRADE_C', contract: { identifier: 'cf-1', name: 'Carbon Run', customEggId: 'carbon_fiber', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e14, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  };
  const col = { tierById: { 'carbon-fiber': 1 }, mults: { eggVal: 1, layRate: 1, shipCap: 1, habCap: 1, ihr: 1, away: 1, researchCost: 1, vehCost: 1, habCost: 1 } };
  const res = analyzeContracts(st, null, col, {}, {});
  const c = res.activeList[0];
  assert.equal(c.customEggId, 'carbon-fiber', `Expected carbon-fiber, got ${c.customEggId}`);
  assert.equal(c.colName, 'Carbon Fiber', `Expected Carbon Fiber, got ${c.colName}`);
  assert.equal(c.colTier, 1, `Expected tier 1 (T2), got ${c.colTier}`);
  assert.equal(c.colNeed, true, 'Expected colNeed true when tier < 3');
  const resMan = analyzeContracts({ ...st, backup: { ...st.backup, contracts: { contracts: [{ accepted: true, contractIdentifier: 'cf-1', coopIdentifier: 'x1', grade: 'GRADE_C', contract: { identifier: 'cf-1', name: 'Manual CF', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e14, rewardType: 'BOOST', rewardAmount: 1 }] }] } }] } } }, null, col, {}, {}, { 'cf-1': 'carbon-fiber' });
  assert.equal(resMan.activeList[0].colName, 'Carbon Fiber', 'Manual customEggId override should resolve Carbon Fiber');
  assert.equal(resMan.activeList[0].isCustomEgg, true, 'CUSTOM_EGG farm should set isCustomEgg true');
});

// 59. V2.111: dynamic multi-hab upgrade recommendations (all 4 when affordable, partial/mixed when budget splits)
await test('describeHabUpgrade recommends exact count across all 4 habs dynamically', () => {
  const mkState = (cashEarned, habs) => ({
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [],
    periodicals: { events: {}, serverContracts: [], customEggs: [], contractNames: {} },
    archive: [],
    coopStatuses: { 'dh:d1': { totalAmount: 1e9, totalRate: 1e5, myReportedRate: 1e5, myReportedAmount: 1e9, memberCount: 2, secondsRemaining: 4 * 86400, allGoalsAchieved: false } },
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 30,
      game: { soulEggsD: 3e8, eggsOfProphecy: 9, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'dh', cashEarned, cashSpent: 0, habPopulation: [42000, 0, 0, 0], habs, vehicles: [4, 4], trainLength: [0, 0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'dh', coopIdentifier: 'd1', grade: 'GRADE_C', contract: { identifier: 'dh', name: 'Dynamic Habs', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e14, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  });
  const resAll = analyzeContracts(mkState(1e50, [4, 4, 4, 4]), null, null, {}, {});
  assert.ok(resAll.activeList[0].boostPlan.summary.includes('4×'), `Expected 4× hab upgrade, got: ${resAll.activeList[0].boostPlan.summary}`);
});

// 60. V2.111: dynamic multi-vehicle upgrade recommendations when shipping is saturated
await test('describeVehUpgrade recommends multiple vehicles dynamically when affordable', () => {
  const st = {
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [],
    periodicals: { events: {}, serverContracts: [], customEggs: [], contractNames: {} },
    archive: [],
    coopStatuses: { 'dv:d1': { totalAmount: 1e9, totalRate: 1e5, myReportedRate: 1e5, myReportedAmount: 1e9, memberCount: 2, secondsRemaining: 4 * 86400, allGoalsAchieved: false } },
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 30,
      game: { soulEggsD: 3e8, eggsOfProphecy: 9, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'dv', cashEarned: 1e30, cashSpent: 0, habPopulation: [1e8, 0, 0, 0], habs: [15,15,15,15], vehicles: [0, 0, 0, 0], trainLength: [0, 0, 0, 0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'dv', coopIdentifier: 'd1', grade: 'GRADE_C', contract: { identifier: 'dv', name: 'Dynamic Vehs', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e10, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  };
  const res = analyzeContracts(st, null, null, {}, {});
  const ns = res.activeList[0].nextStep || '';
  assert.ok(ns.includes('×') || ns.includes('קנה') || ns.includes('שדרג'), `Expected dynamic vehicle recommendation, got: ${ns}`);
});

// 61. V2.111: free 10x Tachyon Prism waits during fast research; when recommended, detail lists Tachyon artifacts
await test('free 10x Tachyon waits during fast research and lists IHR artifacts when active', () => {
  const mkState = (cashEarned, price) => ({
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [
      { id: 'c_val_1', name: 'Comfort Nests', type: 'common', tier: 1, categories: 'egg_value', levels: 10, prices: Array(10).fill(price), per_level: 0.25 }
    ],
    periodicals: { events: {}, serverContracts: [], customEggs: [], contractNames: {} },
    archive: [],
    coopStatuses: {
      't10:x': { totalAmount: 1e9, totalRate: 1e5, myReportedRate: 1e5, myReportedAmount: 1e9, memberCount: 2, secondsRemaining: 4 * 86400, allGoalsAchieved: false }
    },
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 30,
      game: { soulEggsD: 3e8, eggsOfProphecy: 9, permitLevel: 0, epicResearch: [], boosts: [{ id: 'tachyon_prism_blue_v2', count: 1 }] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 't10', cashEarned, cashSpent: 0, habPopulation: [1e5, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 't10', coopIdentifier: 'x', grade: 'GRADE_C', contract: { identifier: 't10', name: 'Fast Slopes', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e10, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  });
  const resFast = analyzeContracts(mkState(1e20, 1e10), null, null, {}, {});
  assert.equal(resFast.activeList[0].boostPlan.combo.length, 0, 'Must hold off on free 10x Tachyon while research is affordable');

  const resSlow = analyzeContracts(mkState(1e10, 1e40), { setIHR: [{ name: 'The Chalice' }] }, null, {}, {});
  const bpSlow = resSlow.activeList[0].boostPlan;
  assert.ok(bpSlow.combo.some(x => x.cat === 'tachyon'), 'Should recommend free 10x Tachyon when research is stalled');
  assert.ok(bpSlow.detail.includes('ארטיפקטים ל-Tachyon') && bpSlow.detail.includes('Chalice'), `Expected Tachyon artifacts in detail, got: ${bpSlow.detail}`);
});

// 62. V2.112: trivial (<1% cash) hab & vehicle upgrades surface on both Home and Contracts without triggering warning alerts
await test('findTrivialInfraAlerts surfaces negligible (<1% cash) hab & vehicle upgrades on Home and Contracts', () => {
  const st = {
    fetchedAt: Math.floor(Date.now() / 1000),
    researches: [],
    periodicals: { events: {}, serverContracts: [], customEggs: [], contractNames: {} },
    archive: [],
    coopStatuses: { 'triv:x': { totalAmount: 1e9, totalRate: 1e5, myReportedRate: 1e5, myReportedAmount: 1e9, memberCount: 2, secondsRemaining: 4 * 86400, allGoalsAchieved: false } },
    backup: {
      approxTime: Math.floor(Date.now() / 1000) - 30,
      game: { soulEggsD: 3e8, eggsOfProphecy: 9, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', cashEarned: 1e35, cashSpent: 0, habPopulation: [1000, 0, 0, 0], habs: [4,4,4,4], vehicles: [2,2], trainLength: [0,0], silosOwned: 2, commonResearch: [], activeBoosts: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'triv', cashEarned: 1e35, cashSpent: 0, habPopulation: [1000, 0, 0, 0], habs: [4,4,4,4], vehicles: [2,2], trainLength: [0,0], silosOwned: 2, commonResearch: [], activeBoosts: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'triv', coopIdentifier: 'x', grade: 'GRADE_C', contract: { identifier: 'triv', name: 'Trivial Test', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e10, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  };
  const plan = buildOptimalNextSteps(st, { collegg: { mults: { eggVal: 1, layRate: 1, shipCap: 1, habCap: 1, ihr: 1, away: 1, researchCost: 1, vehCost: 1, habCost: 1 }, tierById: {}, unlocked: [] } });
  const hTriv = (plan.homeInfra || []).filter(a => a.trivial);
  const cTriv = (plan.contracts.activeList[0].infraAlerts || []).filter(a => a.trivial);
  assert.ok(hTriv.some(a => a.type === 'hab') && hTriv.some(a => a.type === 'veh'), `Expected trivial hab+veh on Home, got: ${JSON.stringify(hTriv)}`);
  assert.ok(hTriv[0].title.includes('שנ׳ הכנסה'), `Expected income-based label, got: ${hTriv[0].title}`);
  assert.ok(cTriv.some(a => a.type === 'hab') && cTriv.some(a => a.type === 'veh'), `Expected trivial hab+veh on Contract, got: ${JSON.stringify(cTriv)}`);
});

console.log(`\nALL ${passed} INVARIANT TESTS PASSED!`);

// 63. V2.115.5: hardened EARLY guard (48h+, <35% elapsed, low habPct / Mirror), team growth ceiling, and consistent UNREALISTIC boost suppression
await test('contracts.js protects early/mirror contracts from UNREALISTIC and clears contradictory boostPlan on UNREALISTIC', () => {
  const st = {
    researches: [],
    periodicals: { events: {}, serverContracts: [], customEggs: [] },
    archive: [],
    coopStatuses: {
      'c-48h:h1': { totalAmount: 1e10, totalRate: 1e5, myReportedRate: 1e5, myReportedAmount: 1e10, memberCount: 4, secondsRemaining: 50 * 3600, allGoalsAchieved: false },
      'c-elap:e1': { totalAmount: 1e10, totalRate: 1e5, myReportedRate: 1e5, myReportedAmount: 1e10, memberCount: 4, secondsRemaining: 40 * 3600, allGoalsAchieved: false },
      'c-hab:a1': { totalAmount: 1e10, totalRate: 1e5, myReportedRate: 1e5, myReportedAmount: 1e10, memberCount: 4, secondsRemaining: 30 * 3600, allGoalsAchieved: false },
      'c-dead2:d2': { totalAmount: 1e11, totalRate: 1e7, myReportedRate: 1e7, myReportedAmount: 1e11, memberCount: 2, secondsRemaining: 3600, allGoalsAchieved: false }
    },
    backup: {
      game: { soulEggsD: 1e9, eggsOfProphecy: 10, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-48h', eggsLaid: 1e10, habPopulation: [2e8, 0, 0, 0], habs: [15,15,15,15], vehicles: [10,10,10,10], trainLength: [0,0,0,0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-elap', eggsLaid: 1e10, habPopulation: [2e8, 0, 0, 0], habs: [15,15,15,15], vehicles: [10,10,10,10], trainLength: [0,0,0,0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-hab', eggsLaid: 1e10, habPopulation: [3e7, 0, 0, 0], habs: [15,15,15,15], vehicles: [10,10,10,10], trainLength: [0,0,0,0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-dead2', eggsLaid: 1e11, habPopulation: [3.15e8, 0, 0, 0], habs: [15,15,15,15], vehicles: [10,10,10,10,10], trainLength: [0,0,0,0,0], silosOwned: 2, commonResearch: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'c-48h', coopIdentifier: 'h1', grade: 'GRADE_C', contract: { identifier: 'c-48h', name: 'Over48h', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e18, rewardType: 'BOOST', rewardAmount: 1 }] }] } },
          { accepted: true, contractIdentifier: 'c-elap', coopIdentifier: 'e1', grade: 'GRADE_C', contract: { identifier: 'c-elap', name: 'EarlyElapsed', lengthSeconds: 60 * 3600, gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e18, rewardType: 'BOOST', rewardAmount: 1 }] }] } },
          { accepted: true, contractIdentifier: 'c-hab', coopIdentifier: 'a1', grade: 'GRADE_C', contract: { identifier: 'c-hab', name: 'LowHab30h', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e18, rewardType: 'BOOST', rewardAmount: 1 }] }] } },
          { accepted: true, contractIdentifier: 'c-dead2', coopIdentifier: 'd2', grade: 'GRADE_C', contract: { identifier: 'c-dead2', name: 'DeadNoContradict', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e18, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  };
  const res = analyzeContracts(st, null, null, {}, {});
  assert.equal(res.activeList.find(c => c.id === 'c-48h').liveCoop.paceStatus, 'EARLY', '50h remaining must be EARLY');
  assert.equal(res.activeList.find(c => c.id === 'c-elap').liveCoop.paceStatus, 'EARLY', 'Less than 35% elapsed must be EARLY');
  assert.equal(res.activeList.find(c => c.id === 'c-hab').liveCoop.paceStatus, 'EARLY', 'habPct < 40% with >24h left must be EARLY');
  const cDead = res.activeList.find(c => c.id === 'c-dead2');
  assert.equal(cDead.liveCoop.paceStatus, 'UNREALISTIC');
  assert.equal(cDead.boostPlan.suppressExpensive, true);
  assert.equal(cDead.boostPlan.combo.length, 0, 'UNREALISTIC must clear recommended boost combo');
  assert.equal(cDead.boostPlan.summary, '', 'UNREALISTIC must clear contradictory boost summary');
});

// 64. V2.115.6: exact analytical IHR trapezoid projection + shipping cap + teammate productionParams
await test('liveCoop computes IHR-based projectedTotal and realistic etaSec matching in-game projection', () => {
  const st = {
    researches: [],
    periodicals: { events: {}, serverContracts: [], customEggs: [] },
    archive: [],
    coopStatuses: {
      'c-proj:p1': {
        totalAmount: 1e12,
        totalRate: 1e6,
        myReportedRate: 5e5,
        myReportedAmount: 5e11,
        memberCount: 2,
        secondsRemaining: 72 * 3600,
        allGoalsAchieved: false,
        teamParams: [
          // Teammate with huge IHR growth room
          { rate: 5e5, pop: 1e6, cap: 1e9, elr: 0.5, ihr: 5000, sr: 1e12, hasPP: true }
        ]
      }
    },
    backup: {
      game: { soulEggsD: 1e9, eggsOfProphecy: 10, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-proj', eggsLaid: 5e11, habPopulation: [1e6, 0, 0, 0], habs: [17,17,17,17], vehicles: [10,10,10,10,10], trainLength: [0,0,0,0,0], silosOwned: 2, commonResearch: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'c-proj', coopIdentifier: 'p1', grade: 'GRADE_C', contract: { identifier: 'c-proj', name: 'ProjTest', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 2e12, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  };
  const res = analyzeContracts(st, null, null, {}, {});
  const lc = res.activeList[0].liveCoop;
  assert.equal(lc.hasTeamParams, true, 'Expected teammate productionParams to be used');
  assert.ok(lc.projectedTotal > lc.totalAmount + lc.effectiveTotalRate * lc.deadlineSec, 'Projected total must exceed flat linear rate projection');
  assert.ok(lc.etaSec < lc.linearEtaSec, 'IHR-aware ETA must be shorter than flat linear ETA');
  assert.equal(lc.onTrack, true, 'Expected projectedTotal >= finalGoal to mark ON_TRACK');
});

// 65. V2.115.10: teammate awaySec fast-forwards un-synced population & eggs laid since last farmInfo.timestamp
await test('liveCoop fast-forwards teammate projection when awaySec > 0', () => {
  const mkState = (awaySec) => ({
    researches: [],
    periodicals: { events: {}, serverContracts: [], customEggs: [] },
    archive: [],
    coopStatuses: {
      'c-away:a1': {
        totalAmount: 1e12,
        totalRate: 1e6,
        myReportedRate: 5e5,
        myReportedAmount: 5e11,
        memberCount: 2,
        secondsRemaining: 72 * 3600,
        allGoalsAchieved: false,
        teamParams: [
          { rate: 5e5, pop: 1e6, cap: 1e9, elr: 0.5, ihr: 500, sr: 1e12, awaySec, hasTs: awaySec > 0, hasPP: true }
        ]
      }
    },
    backup: {
      game: { soulEggsD: 1e9, eggsOfProphecy: 10, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-away', eggsLaid: 5e11, habPopulation: [1e6, 0, 0, 0], habs: [17,17,17,17], vehicles: [10,10,10,10,10], trainLength: [0,0,0,0,0], silosOwned: 2, commonResearch: [] }
      ],
      contracts: {
        contracts: [
          { accepted: true, contractIdentifier: 'c-away', coopIdentifier: 'a1', grade: 'GRADE_C', contract: { identifier: 'c-away', name: 'AwayTest', gradeSpecs: [{ grade: 'GRADE_C', goals: [{ targetAmount: 1e16, rewardType: 'BOOST', rewardAmount: 1 }] }] } }
        ]
      }
    }
  });
  const r0 = analyzeContracts(mkState(0), null, null, {}, {}).activeList[0].liveCoop;
  const r1 = analyzeContracts(mkState(4 * 3600), null, null, {}, {}).activeList[0].liveCoop;
  assert.ok(r1.othersProjEggs > r0.othersProjEggs, `Expected awaySec=4h (${r1.othersProjEggs}) > awaySec=0 (${r0.othersProjEggs})`);
  assert.ok(r1.projectedTotal > r0.projectedTotal);
});

// 66. V2.116: chickenRun availability, 3h cooldown, full-hab exclusion, and waitingCoop suppression
await test('contracts.js computes chickenRun readyCount, nextReadySec, and excludes full-hab mates', () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const st = {
    researches: [],
    periodicals: { events: {}, serverContracts: [], customEggs: [] },
    archive: [],
    coopStatuses: {
      'c-cr:r1': {
        totalAmount: 1e12, totalRate: 1e6, myReportedRate: 5e5, myReportedAmount: 5e11,
        memberCount: 4, secondsRemaining: 72 * 3600, allGoalsAchieved: false,
        chickenRunMates: [
          { userId: 'u-ready', userName: 'Alice', farmPop: 1e7, farmCap: 1e9 },
          { userId: 'u-cool', userName: 'Bob', farmPop: 1e7, farmCap: 1e9 },
          { userId: 'u-full', userName: 'FullGuy', farmPop: 1e9, farmCap: 1e9 }
        ]
      }
    },
    backup: {
      game: { soulEggsD: 1e9, eggsOfProphecy: 10, permitLevel: 0, epicResearch: [] },
      farms: [
        { eggType: 'TERRAFORM', farmType: 'HOME', habPopulation: [1e6, 0, 0, 0], habs: [15,15,15,15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [] },
        { eggType: 'FUSION', farmType: 'CONTRACT', contractId: 'c-cr', eggsLaid: 5e11, habPopulation: [1e6, 0, 0, 0], habs: [17,17,17,17], vehicles: [10,10,10,10,10], trainLength: [0,0,0,0,0], silosOwned: 2, commonResearch: [] }
      ],
      contracts: {
        contracts: [
          {
            accepted: true, contractIdentifier: 'c-cr', coopIdentifier: 'r1', grade: 'GRADE_A',
            coopLastChickenRunTimes: [
              { userId: 'u-ready', timestamp: nowSec - 4 * 3600 },
              { userId: 'u-cool', timestamp: nowSec - 1 * 3600 }
            ],
            contract: { identifier: 'c-cr', name: 'CRTest', gradeSpecs: [{ grade: 'GRADE_A', goals: [{ targetAmount: 1e16, rewardType: 'BOOST', rewardAmount: 1 }] }] }
          }
        ]
      }
    }
  };
  const cr = analyzeContracts(st, null, null, {}, {}).activeList[0].chickenRun;
  assert.ok(cr, 'Expected chickenRun object on active coop contract');
  assert.equal(cr.totalTeammates, 2, 'Full-hab mate must be excluded from eligible teammates');
  assert.equal(cr.readyCount, 1, 'Expected only Alice (4h ago) to be ready');
  assert.deepEqual(cr.readyNames, ['Alice']);
  assert.equal(cr.nextReadySec, 0, 'nextReadySec should be 0 when readyCount > 0');
});
