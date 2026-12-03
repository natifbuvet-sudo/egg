// Static game data, moved verbatim from index118.html (step 1 of split).
// Loaded as a classic script before the main script.
var W={egg_value:1.15,egg_laying_rate:1,'egg_laying_rate,egg_value':1.1,running_chicken_bonus:.75,shipping_capacity:.5,
 hab_capacity:.65,internal_hatchery_rate:.8,fleet_size:.002,hatchery_capacity:.002,hatchery_refill_rate:.002};
var VIRT={CURIOSITY:1,INTEGRITY:1,HUMILITY:1,RESILIENCE:1,KINDNESS:1};
var VIRT_KEYS=['CURIOSITY','INTEGRITY','KINDNESS','RESILIENCE','HUMILITY'];
var VIRT_FACILITY={
 CURIOSITY:'מחקר רגיל (Common Research) בלבד',
 INTEGRITY:'לולים (Habitats) בלבד',
 KINDNESS:'רכבי משלוח (Shipping Vehicles) בלבד',
 RESILIENCE:'ממגורות (Silos / זמן אופליין) בלבד',
 HUMILITY:'ספינות וארטיפקטים (מתוך Path of Virtue) בלבד'
};
var EGG_ORDER=['EDIBLE','SUPERFOOD','MEDICAL','ROCKET_FUEL','SUPER_MATERIAL','FUSION','QUANTUM','IMMORTALITY','TACHYON','GRAVITON','DILITHIUM','PRODIGY','TERRAFORM','ANTIMATTER','DARK_MATTER','AI','NEBULA','UNIVERSE','ENLIGHTENMENT'];
var EGG_HE={EDIBLE:'Edible',SUPERFOOD:'Superfood',MEDICAL:'Medical',ROCKET_FUEL:'Rocket Fuel',SUPER_MATERIAL:'Super Material',FUSION:'Fusion',QUANTUM:'Quantum',IMMORTALITY:'CRISPR (Immortality)',TACHYON:'Tachyon',GRAVITON:'Graviton',DILITHIUM:'Dilithium',PRODIGY:'Prodigy',TERRAFORM:'Terraform',ANTIMATTER:'Antimatter',DARK_MATTER:'Dark Matter',AI:'AI',NEBULA:'Nebula',UNIVERSE:'Universe',ENLIGHTENMENT:'Enlightenment'};
var EGG_BASE_VAL={EDIBLE:0.25,SUPERFOOD:1.25,MEDICAL:6.25,ROCKET_FUEL:30,SUPER_MATERIAL:150,FUSION:700,QUANTUM:3000,IMMORTALITY:12500,TACHYON:50000,GRAVITON:175000,DILITHIUM:525000,PRODIGY:1500000,TERRAFORM:10000000,ANTIMATTER:1000000000,DARK_MATTER:100000000000,AI:1000000000000,NEBULA:15000000000000,UNIVERSE:100000000000000,ENLIGHTENMENT:1e-7};
var EGG_FV_COEFF={EDIBLE:2,SUPERFOOD:3,MEDICAL:4,ROCKET_FUEL:5,SUPER_MATERIAL:6,FUSION:7,QUANTUM:8,IMMORTALITY:9,TACHYON:10,GRAVITON:11,DILITHIUM:12,PRODIGY:13,TERRAFORM:14,ANTIMATTER:15,DARK_MATTER:16,AI:17,NEBULA:18,UNIVERSE:19,ENLIGHTENMENT:6};

var EGG_DISCOVER_FV=[
 0,1e7,8.4e8,3.8e10,2.7e13,8e15,3.6e18,1.5e22,2.7e25,1.5e29,7.6e32,2.5e36,3.2e39,2e43,1.9e47,5.1e51,3.2e55,6.4e58,5.7e64
];
var EGG_UPGRADE_FV=[
 0,6.8e7,5.3e9,2.4e11,1.7e14,5e16,2.3e19,9.4e22,1.7e26,9.8e29,4.8e33,1.6e37,2e40,1.3e44,1.2e48,3.2e52,2e56,4e60,3.6e65
];

var SHIP_ORDER=['CHICKEN_ONE','CHICKEN_NINE','CHICKEN_HEAVY','BCR','QUINTILLION_CHICKEN','CORVETTE','GALENGG','DEFIHENT','VOYEGGER','HENERPRISE','ATREGGIES'];
var SHIP_META={
 CHICKEN_ONE:{name:'Chicken One',reqPrevLaunches:0,reqSE:1,fundCost:7.2e9,fuels:{SHORT:{ROCKET_FUEL:1e5},STANDARD:{ROCKET_FUEL:1e6},EXTENDED:{ROCKET_FUEL:5e6}}},
 CHICKEN_NINE:{name:'Chicken Nine',reqPrevLaunches:4,reqSE:25000,fundCost:1.3e14,fuels:{SHORT:{ROCKET_FUEL:2e6},STANDARD:{ROCKET_FUEL:1e7},EXTENDED:{ROCKET_FUEL:2.5e7}}},
 CHICKEN_HEAVY:{name:'Chicken Heavy',reqPrevLaunches:6,reqSE:25000,fundCost:2.1e18,fuels:{SHORT:{ROCKET_FUEL:2e7},STANDARD:{ROCKET_FUEL:5e7},EXTENDED:{ROCKET_FUEL:1e8}}},
 BCR:{name:'BCR',reqPrevLaunches:12,reqSE:250000,fundCost:3.2e22,
  fuels:{SHORT:{ROCKET_FUEL:2.5e8,FUSION:5e7},STANDARD:{ROCKET_FUEL:4e8,FUSION:7.5e7},EXTENDED:{SUPERFOOD:5e6,ROCKET_FUEL:3e8,FUSION:1e8}}},
 QUINTILLION_CHICKEN:{name:'Quintillion Chicken',reqPrevLaunches:15,reqSE:2.5e6,fundCost:3.9e24,fuels:{SHORT:{FUSION:5e9,GRAVITON:1e9},STANDARD:{FUSION:1e10,GRAVITON:2e9},EXTENDED:{FUSION:2e10,GRAVITON:5e9}}},
 CORVETTE:{name:'Cornish-Hen Corvette',reqPrevLaunches:18,reqSE:5e7,fundCost:3.6e26,fuels:{SHORT:{FUSION:1.5e10,GRAVITON:2e9},STANDARD:{FUSION:3e10,GRAVITON:5e9},EXTENDED:{FUSION:5e10,GRAVITON:1e10}}},
 GALENGG:{name:'Galeggtica',reqPrevLaunches:21,reqSE:1e9,fundCost:3.2e28,fuels:{SHORT:{FUSION:5e10,GRAVITON:1e10},STANDARD:{FUSION:1e11,GRAVITON:2.5e10},EXTENDED:{FUSION:2.5e11,GRAVITON:5e10}}},
 DEFIHENT:{name:'Defihent',reqPrevLaunches:24,reqSE:2.5e10,fundCost:2.4e30,fuels:{SHORT:{DILITHIUM:1e10,FUSION:5e10,GRAVITON:5e10},STANDARD:{DILITHIUM:2.5e10,FUSION:1e11,GRAVITON:1e11},EXTENDED:{DILITHIUM:5e10,FUSION:2.5e11,GRAVITON:2.5e11}}},
 VOYEGGER:{name:'Voyegger',reqPrevLaunches:27,reqSE:5e11,fundCost:1.5e32,fuels:{SHORT:{DILITHIUM:5e10,FUSION:1e11,GRAVITON:1e11},STANDARD:{DILITHIUM:1e11,FUSION:2.5e11,GRAVITON:2.5e11},EXTENDED:{DILITHIUM:2.5e11,FUSION:5e11,GRAVITON:5e11}}},
 HENERPRISE:{name:'Henerprise',reqPrevLaunches:30,reqSE:1e13,fundCost:8.6e33,fuels:{SHORT:{DILITHIUM:2e11,ANTIMATTER:2e11,DARK_MATTER:2e11},STANDARD:{DILITHIUM:5e11,ANTIMATTER:5e11,DARK_MATTER:5e11},EXTENDED:{DILITHIUM:1e12,ANTIMATTER:1e12,DARK_MATTER:1e12}}},
 ATREGGIES:{name:'Atreggies Henliner',reqPrevLaunches:40,reqSE:1e14,fundCost:4.2e35,fuels:{
 SHORT:{TACHYON:4e11,DILITHIUM:1.2e12,ANTIMATTER:1.2e12,DARK_MATTER:1.2e12},
 STANDARD:{TACHYON:1e12,DILITHIUM:3e12,ANTIMATTER:3e12,DARK_MATTER:3e12},
 EXTENDED:{TACHYON:2e12,DILITHIUM:6e12,ANTIMATTER:6e12,DARK_MATTER:6e12}}}
};
var TANK_CAPACITIES=[2e9,2e11,1e13,1e14,2e14,3e14,4e14,5e14];
function getTankStorage(b,isVirt){
 var art=(b&&b.artifacts)||{},adb=(b&&b.artifactsDb)||{},virt=(b&&b.virtue)||{},vafx=virt.afx||{};
 var srcs=isVirt?[{k:'virtue.afx',o:vafx},{k:'virtue',o:virt},{k:'artifacts',o:art},{k:'artifactsDb',o:adb}]:[{k:'artifacts',o:art},{k:'artifactsDb',o:adb}];
 var fuels=[],src='none',lvl=0,lims=[],fuelOn=false,hasFuelOn=false,lastShip=null;
 for(var i=0;i<srcs.length;i++){
  var s=srcs[i].o;
  if(Array.isArray(s.tankFuels)&&s.tankFuels.some(function(v){return Number(v)>0;})){fuels=s.tankFuels;src=srcs[i].k;break;}
 }
 for(var j=0;j<srcs.length;j++){
  var o=srcs[j].o;
  if(!fuels.length&&Array.isArray(o.tankFuels)&&o.tankFuels.length){fuels=o.tankFuels;if(src==='none')src=srcs[j].k;}
  if(!lvl&&Number(o.tankLevel)>0){lvl=Number(o.tankLevel)||0;if(src==='none')src=srcs[j].k;}
  if(!lims.length&&Array.isArray(o.tankLimits)&&o.tankLimits.length)lims=o.tankLimits;
  if(!hasFuelOn&&typeof o.fuelingEnabled==='boolean'){fuelOn=o.fuelingEnabled;hasFuelOn=true;}
  if(!lastShip&&o.lastFueledShip)lastShip=o.lastFueledShip;
 }
 return {tankFuels:fuels,tankLevel:lvl,tankLimits:lims,fuelingEnabled:fuelOn,lastFueledShip:lastShip,source:src};
}

var HAB_BASE=[250,500,1000,2000,5000,10000,20000,50000,100000,250000,500000,1000000,2000000,5000000,10000000,25000000,50000000,100000000,600000000];
var HAB_COST=[0,50,150,450,1500,6000,25000,120000,600000,4e6,3e7,2.5e8,2.2e9,2e10,2e11,3e12,5e13,1.2e15,3e16];
var VEH_BASE=[5000,15000,50000,100000,250000,500000,1000000,5000000,15000000,30000000,50000000,50000000];
var VEH_NAMES=['Trike','Transit Van','Pickup','10 Foot','24 Foot','Semi','Double Semi','Future Semi','Mega Semi','Hover Semi','Quantum Transporter','Hyperloop Train'];
var VEH_NAME=VEH_NAMES;
var VEH_C1=[0,544.54,52870,1.496e7,4.359e9,5.8163e13,5.93971e17,5.083e21,3.3473e25,1.617e30,5.575e33,2.1125e37];
var VEH_B5=[50,1250,1.5e5,5e7,2.5e10,5e14,1e19,1.5e23,2e27,1.5e32,1e36,5e39];
var TRAIN_CAR_COST=[0,1.959e36,1.5203e37,6.6135e37,2.06794e38,5.20e38,1.15e39,2.25e39,4.05e39,6.80e39];
var TIER_MAP={INFERIOR:'T1',LESSER:'T2',NORMAL:'T3',GREATER:'T4'};
var TIER_RANK={INFERIOR:1,LESSER:2,NORMAL:3,GREATER:4};
var RARITY_MAP={RARE:'R',EPIC:'E',LEGENDARY:'L'};
var RARITY_RANK={COMMON:0,RARE:1,EPIC:2,LEGENDARY:3};

var ART_INFO={
 PUZZLE_CUBE:{name:'Puzzle Cube',role:'research',desc:'מוזיל מחקר'},
 DEMETERS_NECKLACE:{name:'Demeters Necklace',role:'earnings',desc:'ערך ביצה'},
 TUNGSTEN_ANKH:{name:'Tungsten Ankh',role:'earnings',desc:'ערך ביצה'},
 VIAL_MARTIAN_DUST:{name:'Vial of Martian Dust',role:'running',desc:'תרנגולות רצות'},
 LUNAR_TOTEM:{name:'Lunar Totem',role:'away',desc:'הכנסות אופליין'},
 AURELIAN_BROOCH:{name:'Aurelian Brooch',role:'drones',desc:'פרסי רחפנים'},
 NEODYMIUM_MEDALLION:{name:'Neodymium Medallion',role:'drones',desc:'תדירות רחפנים'},
 BEAK_OF_MIDAS:{name:'Beak of Midas',role:'drones',desc:'סיכוי GE מרחפנים'},
 ORNATE_GUSSET:{name:'Ornate Gusset',role:'hab',desc:'קיבולת לולים'},
 THE_CHALICE:{name:'The Chalice',role:'ihr',desc:'דגירה פנימית'},
 PHOENIX_FEATHER:{name:'Phoenix Feather',role:'prestige',desc:'איסוף Soul Eggs'},
 BOOK_OF_BASAN:{name:'Book of Basan',role:'prestige',desc:'חיזוק Prophecy Eggs'},
 QUANTUM_METRONOME:{name:'Quantum Metronome',role:'contract',desc:'קצב הטלה'},
 INTERSTELLAR_COMPASS:{name:'Interstellar Compass',role:'contract',desc:'קיבולת משלוחים'},
 TACHYON_DEFLECTOR:{name:'Tachyon Deflector',role:'contract',desc:'הטלה לקו-אופ'},
 SHIP_IN_A_BOTTLE:{name:'Ship in a Bottle',role:'contract',desc:'הכנסות לקו-אופ'},
 DILITHIUM_MONOCLE:{name:'Dilithium Monocle',role:'boost',desc:'חיזוק בוסטים'},
 MERCURYS_LENS:{name:'Mercurys Lens',role:'farmval',desc:'שווי חווה'},
 CARVED_RAINSTICK:{name:'Carved Rainstick',role:'cash',desc:'מזומן ברחפנים'},
 TITANIUM_ACTUATOR:{name:'Titanium Actuator',role:'hold',desc:'קצב כפתור'},
 LIGHT_OF_EGGENDIL:{name:'Light of Eggendil',role:'enlightenment',desc:'ביצת Enlightenment'}
};

var T4_CRAFT_RECIPES=[
 {target:'PHOENIX_FEATHER',name:'T4 Phoenix Feather',desc:'האיסוף החזק ביותר ל-Soul Eggs',reqs:[{name:'PHOENIX_FEATHER',level:'NORMAL',qty:12,label:'T3 Feather'},{name:'BOOK_OF_BASAN',level:'NORMAL',qty:1,label:'T3 Book of Basan'}]},
 {target:'ORNATE_GUSSET',name:'T4 Ornate Gusset',desc:'הכרחי ל-10B ב-Enlightenment ולחוזים',reqs:[{name:'ORNATE_GUSSET',level:'NORMAL',qty:8,label:'T3 Gusset'},{name:'GOLD_METEORITE',level:'NORMAL',qty:3,label:'T3 Gold Meteorite'}]},
 {target:'QUANTUM_METRONOME',name:'T4 Quantum Metronome',desc:'הגברת קצב הטלה לחוזים',reqs:[{name:'QUANTUM_METRONOME',level:'NORMAL',qty:9,label:'T3 Metronome'},{name:'TAU_CETI_GEODE',level:'NORMAL',qty:4,label:'T3 Tau Ceti Geode'}]},
 {target:'INTERSTELLAR_COMPASS',name:'T4 Interstellar Compass',desc:'הגברת קיבולת משלוחים לחוזים',reqs:[{name:'INTERSTELLAR_COMPASS',level:'NORMAL',qty:10,label:'T3 Compass'},{name:'TAU_CETI_GEODE',level:'NORMAL',qty:4,label:'T3 Tau Ceti Geode'}]},
 {target:'DILITHIUM_MONOCLE',name:'T4 Dilithium Monocle',desc:'חיזוק עוצמת בוסטים (Feed / Soul / Tachyon)',reqs:[{name:'DILITHIUM_MONOCLE',level:'NORMAL',qty:10,label:'T3 Monocle'},{name:'MERCURYS_LENS',level:'GREATER',qty:2,label:'T4 Mercury\'s Lens'}]},
 {target:'LUNAR_TOTEM',name:'T4 Lunar Totem',desc:'קריטי ל-Multi-Lunarstige ולהכנסות אופליין',reqs:[{name:'LUNAR_TOTEM',level:'NORMAL',qty:6,label:'T3 Lunar Totem'},{name:'SOLAR_TITANIUM',level:'LESSER',qty:1,label:'T2 Solar Titanium'}]},
 {target:'THE_CHALICE',name:'T4 The Chalice',desc:'האצת דגירה פנימית בחוזים וב-Enlightenment',reqs:[{name:'THE_CHALICE',level:'NORMAL',qty:8,label:'T3 Chalice'},{name:'BEAK_OF_MIDAS',level:'GREATER',qty:2,label:'T4 Beak of Midas'}]},
 {target:'LIGHT_OF_EGGENDIL',name:'T4 Light of Eggendil',desc:'מכפיל ×100 ב-Enlightenment ונדרש ל-T4 Book',reqs:[{name:'LIGHT_OF_EGGENDIL',level:'NORMAL',qty:10,label:'T3 Light of Eggendil'},{name:'PHOENIX_FEATHER',level:'GREATER',qty:4,label:'T4 Feather'}]},
 {target:'BOOK_OF_BASAN',name:'T4 Book of Basan',desc:'מכפיל Prophecy Eggs ל-Prestige',reqs:[{name:'BOOK_OF_BASAN',level:'NORMAL',qty:12,label:'T3 Book of Basan'},{name:'LIGHT_OF_EGGENDIL',level:'GREATER',qty:1,label:'T4 Light of Eggendil'}]},
 {target:'TACHYON_DEFLECTOR',name:'T4 Tachyon Deflector',desc:'בונוס הטלה קבוצתי וניקוד Teamwork',reqs:[{name:'TACHYON_DEFLECTOR',level:'NORMAL',qty:12,label:'T3 Deflector'},{name:'SHIP_IN_A_BOTTLE',level:'GREATER',qty:4,label:'T4 Ship in a Bottle'}]}
];

var STONE_INFO={
 DILITHIUM_STONE:{name:'Dilithium',role:'boost_dur',desc:'משך בוסטים'},
 TACHYON_STONE:{name:'Tachyon',role:'laying',desc:'קצב הטלה'},
 QUANTUM_STONE:{name:'Quantum',role:'shipping',desc:'קיבולת משלוחים'},
 CLARITY_STONE:{name:'Clarity',role:'enlightenment',desc:'הפעלה ב-Enlightenment'},
 PROPHECY_STONE:{name:'Prophecy',role:'prestige',desc:'חיזוק PE'},
 SOUL_STONE:{name:'Soul',role:'prestige',desc:'חיזוק SE'},
 LIFE_STONE:{name:'Life',role:'ihr',desc:'דגירה פנימית'},
 TERRA_STONE:{name:'Terra',role:'running',desc:'תרנגולות רצות'},
 SHELL_STONE:{name:'Shell',role:'earnings',desc:'ערך ביצה'},
 LUNAR_STONE:{name:'Lunar',role:'away',desc:'הכנסות אופליין'}
};
var STONE_TIER_MAP={INFERIOR:'T2',LESSER:'T3',NORMAL:'T4'};
var TACHYON_STONE_MULT={INFERIOR:1.02,LESSER:1.04,NORMAL:1.05};
var QUANTUM_STONE_MULT={INFERIOR:1.02,LESSER:1.04,NORMAL:1.05};
var DILITHIUM_STONE_MULT={INFERIOR:1.03,LESSER:1.06,NORMAL:1.08};
var CLARITY_STONE_VAL={INFERIOR:0.25,LESSER:0.50,NORMAL:1.00};
var SOUL_STONE_PTS={INFERIOR:2,LESSER:4,NORMAL:5};
var PROPHECY_STONE_PTS={INFERIOR:0.05,LESSER:0.10,NORMAL:0.15};
var LIFE_STONE_MULT={INFERIOR:1.02,LESSER:1.03,NORMAL:1.04};
var SHELL_STONE_MULT={INFERIOR:1.05,LESSER:1.08,NORMAL:1.10};
var TERRA_STONE_ADD={INFERIOR:10,LESSER:50,NORMAL:100};
var LUNAR_STONE_MULT={INFERIOR:1.20,LESSER:1.30,NORMAL:1.40};
var COLLEGG_FALLBACK={
 'carbon-fiber':{name:'Carbon Fiber',dim:'SHIPPING_CAPACITY',tiers:[1.01,1.02,1.03,1.05]},
 'chocolate':{name:'Chocolate',dim:'AWAY_EARNINGS',tiers:[1.25,1.50,2.00,3.00]},
 'easter':{name:'Easter',dim:'INTERNAL_HATCHERY_RATE',tiers:[1.01,1.02,1.03,1.05]},
 'firework':{name:'Firework',dim:'EARNINGS',tiers:[1.01,1.02,1.03,1.05]},
 'lithium':{name:'Lithium',dim:'VEHICLE_COST',tiers:[0.98,0.96,0.93,0.90]},
 'pumpkin':{name:'Pumpkin',dim:'SHIPPING_CAPACITY',tiers:[1.01,1.02,1.03,1.05]},
 'silicon':{name:'Silicon',dim:'EGG_LAYING_RATE',tiers:[1.01,1.02,1.03,1.05]},
 'waterballoon':{name:'Waterballoon',dim:'RESEARCH_COST',tiers:[0.99,0.98,0.97,0.95]},
 'wood':{name:'Wood',dim:'AWAY_EARNINGS',tiers:[1.10,1.25,1.50,2.00]},
 'flame-retardant':{name:'Flame Retardant',dim:'HAB_COST',tiers:[0.99,0.95,0.88,0.75]},
 'pegg':{name:'P.E.G.G.',dim:'HAB_CAPACITY',tiers:[1.01,1.02,1.03,1.05]},
 'ice':{name:'Ice',dim:'RESEARCH_COST',tiers:[0.99,0.98,0.965,0.95]},
 'gatoregg':{name:'Gatoregg',dim:'EGG_LAYING_RATE',tiers:[1.01,1.02,1.03,1.05]},
 'copper':{name:'Copper',dim:'HAB_COST',tiers:[0.95,0.90,0.85,0.80]}
};
var BOOST_CAT={
 jimbos_blue:{name:"Jimbo's Bird Feed (3x 20m)",cat:'feed',power:3},
 jimbos_blue_v2:{name:"Jimbo's Bird Feed (3x 20m)",cat:'feed',power:3},
 jimbos_blue_big:{name:"Jimbo's Bird Feed (10x 15m)",cat:'feed',power:10},
 jimbos_blue_big_v2:{name:"Jimbo's Bird Feed (10x 15m)",cat:'feed',power:10},
 jimbos_purple:{name:"Jimbo's Bird Feed (10x 1h)",cat:'feed',power:12},
 jimbos_purple_v2:{name:"Jimbo's Bird Feed (10x 1h)",cat:'feed',power:12},
 jimbos_purple_big:{name:"Jimbo's Bird Feed (50x 10m)",cat:'feed',power:50},
 jimbos_purple_big_v2:{name:"Jimbo's Bird Feed (50x 10m)",cat:'feed',power:50},
 jimbos_orange:{name:"Jimbo's Bird Feed (50x 2h)",cat:'feed',power:55},
 jimbos_orange_v2:{name:"Jimbo's Bird Feed (50x 2h)",cat:'feed',power:55},
 jimbos_orange_big:{name:"Jimbo's Bird Feed (50x 2h)",cat:'feed',power:55},

 tachyon_prism_blue:{name:"Tachyon Prism (10x 10m)",cat:'tachyon',power:10},
 tachyon_prism_blue_v2:{name:"Tachyon Prism (10x 10m)",cat:'tachyon',power:10},
 tachyon_prism_blue_big:{name:"Large Tachyon Prism (10x 4h)",cat:'tachyon',power:12},
 tachyon_prism_blue_big_v2:{name:"Large Tachyon Prism (10x 4h)",cat:'tachyon',power:12},
 tachyon_prism_purple:{name:"Powerful Tachyon Prism (100x 20m)",cat:'tachyon',power:100},
 tachyon_prism_purple_v2:{name:"Powerful Tachyon Prism (100x 20m)",cat:'tachyon',power:100},
 tachyon_prism_purple_big:{name:"Epic Tachyon Prism (100x 2h)",cat:'tachyon',power:120},
 tachyon_prism_purple_big_v2:{name:"Epic Tachyon Prism (100x 2h)",cat:'tachyon',power:120},
 tachyon_prism_orange:{name:"Legendary Tachyon Prism (1000x 10m)",cat:'tachyon',power:1000},
 tachyon_prism_orange_v2:{name:"Legendary Tachyon Prism (1000x 10m)",cat:'tachyon',power:1000},
 tachyon_prism_orange_big:{name:"Supreme Tachyon Prism (1000x 1h)",cat:'tachyon',power:1200},
 tachyon_prism_orange_big_v2:{name:"Supreme Tachyon Prism (1000x 1h)",cat:'tachyon',power:1200},

 soul_beacon_blue:{name:"Soul Beacon (5x 30m)",cat:'soul',power:5},
 soul_blue:{name:"Soul Beacon (5x 30m)",cat:'soul',power:5},
 soul_beacon_purple:{name:"Epic Soul Beacon (50x 20m)",cat:'soul',power:50},
 soul_purple:{name:"Epic Soul Beacon (50x 20m)",cat:'soul',power:50},
 soul_beacon_orange:{name:"Legendary Soul Beacon (500x 10m)",cat:'soul',power:500},
 soul_orange:{name:"Legendary Soul Beacon (500x 10m)",cat:'soul',power:500},

 boost_beacon_blue:{name:"Boost Beacon (2x 30m)",cat:'beacon',power:2},
 boost_blue:{name:"Boost Beacon (2x 30m)",cat:'beacon',power:2},
 boost_beacon_purple_big:{name:"Large Boost Beacon (5x 1h)",cat:'beacon',power:5},
 boost_purple_big:{name:"Large Boost Beacon (5x 1h)",cat:'beacon',power:5},
 boost_beacon_purple:{name:"Epic Boost Beacon (10x 10m)",cat:'beacon',power:10},
 boost_purple:{name:"Epic Boost Beacon (10x 10m)",cat:'beacon',power:10},
 boost_beacon_orange:{name:"Legendary Boost Beacon (50x 10m)",cat:'beacon',power:50},
 boost_orange:{name:"Legendary Boost Beacon (50x 10m)",cat:'beacon',power:50},

 soul_mirror_blue:{name:"Soul Mirror (100x 10m • Co-op)",cat:'mirror',power:100},
 soul_mirror_purple:{name:"Epic Soul Mirror (500x 30m • Co-op)",cat:'mirror',power:500},
 soul_mirror_orange:{name:"Legendary Soul Mirror (1000x 10m • Co-op)",cat:'mirror',power:1000},

 money_printer:{name:"Money Printer",cat:'cash',power:1},
 quantum_bulb:{name:"Quantum Warming Bulb (10m)",cat:'bulb',power:1},
 dilithium_bulb:{name:"Dilithium Warming Bulb (10m)",cat:'bulb',power:2},
 epic_bulb:{name:"Supreme Warming Bulb",cat:'bulb',power:3}
};

var BOOST_TOKEN_COST={
 jimbos_blue:0,jimbos_blue_v2:0,jimbos_blue_4h:1,jimbos_blue_big:1,jimbos_blue_big_v2:1,
 jimbos_purple:1,jimbos_purple_v2:1,jimbos_purple_big:2,jimbos_purple_big_v2:2,
 jimbos_orange:3,jimbos_orange_v2:3,jimbos_orange_big:3,
 tachyon_prism_blue:0,tachyon_prism_blue_v2:0,tachyon_prism_blue_big:0,tachyon_prism_blue_big_v2:0,
 tachyon_prism_purple:2,tachyon_prism_purple_v2:2,tachyon_prism_purple_big:2,tachyon_prism_purple_big_v2:2,
 tachyon_prism_orange:4,tachyon_prism_orange_v2:4,tachyon_prism_orange_big:4,tachyon_prism_orange_big_v2:4,
 boost_beacon_blue:1,boost_blue:1,boost_beacon_purple_big:3,boost_purple_big:3,
 boost_beacon_purple:4,boost_purple:4,boost_beacon_orange:8,boost_orange:8,
 soul_mirror_blue:1,soul_mirror_purple:2,soul_mirror_orange:3
};
var SUF=['','K','M','B','T','q','Q','s','S','o','N','d','U','D','Td','qd','Qd','sd','Sd','Od','Nd','V','uV','dV','tV','qV','QV','sV','SV','OV','NV','Tg'];
var TH=[0,30,80,160,280,400,520,700,900,1100,1320,1560,1840];
var EPIC_SPEC={hold_to_hatch:[15,10,500],epic_hatchery:[20,2,1000],epic_internal_incubators:[20,50,10000],video_doubler_time:[12,100,5000],
 epic_clucking:[20,100,10000],epic_multiplier:[100,50,10000],cheaper_contractors:[10,50,4000],bust_unions:[10,50,4000],
 cheaper_research:[10,100,8000],silo_capacity:[20,5,2000],int_hatch_sharing:[10,100,2500],int_hatch_calm:[20,250,10000],
 accounting_tricks:[20,100,10000],soul_eggs:[140,501,4999],prestige_bonus:[20,2000,20000],drone_rewards:[20,51,1999],
 epic_egg_laying:[20,250,50000],transportation_lobbyist:[30,250,5000],prophecy_bonus:[5,100000,1000000],hold_to_research:[20,5000,20000],
 afx_mission_time:[60,5000,200000],afx_mission_capacity:[10,50000,1000000]};
