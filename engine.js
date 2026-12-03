// engine.js — pure multiplier lookups (step 2a). Loaded after data.js, before the main script.
// Depends on: CLARITY_STONE_VAL (data.js) for calcItemGussetMult only.
function getGussetMult(level,rarity){
 if(level==='GREATER'){if(rarity==='EPIC'||rarity==='LEGENDARY')return 1.25;if(rarity==='RARE')return 1.22;return 1.20;}
 if(level==='NORMAL'){if(rarity==='RARE')return 1.16;return 1.15;}
 if(level==='LESSER'){if(rarity==='EPIC')return 1.12;return 1.10;}
 return 1.05;
}
function calcItemGussetMult(sp,stones,isEnl){
 if(!sp||sp.name!=='ORNATE_GUSSET')return 1;
 var eff=1;
 if(isEnl){eff=0;(stones||[]).forEach(function(st){if(st&&st.name==='CLARITY_STONE')eff+=(CLARITY_STONE_VAL[st.level||'INFERIOR']||0)});}
 return 1+(getGussetMult(sp.level||'INFERIOR',sp.rarity||'COMMON')-1)*eff;
}
function getMetronomeMult(level,rarity){
 if(level==='GREATER'){if(rarity==='LEGENDARY')return 1.35;if(rarity==='EPIC')return 1.30;if(rarity==='RARE')return 1.27;return 1.25;}
 if(level==='NORMAL'){if(rarity==='EPIC')return 1.20;if(rarity==='RARE')return 1.17;return 1.15;}
 if(level==='LESSER'){if(rarity==='RARE')return 1.12;return 1.10;}
 return 1.05;
}
function getCompassMult(level,rarity){
 if(level==='GREATER'){if(rarity==='LEGENDARY')return 1.50;if(rarity==='EPIC')return 1.40;if(rarity==='RARE')return 1.35;return 1.30;}
 if(level==='NORMAL'){if(rarity==='RARE')return 1.22;return 1.20;}
 return ({INFERIOR:1.05,LESSER:1.10})[level]||1;
}
function getNecklaceMult(level,rarity){
 if(level==='GREATER'){if(rarity==='LEGENDARY')return 3.0;if(rarity==='EPIC')return 2.5;if(rarity==='RARE')return 2.25;return 2.0;}
 if(level==='NORMAL'){if(rarity==='EPIC')return 1.75;if(rarity==='RARE')return 1.60;return 1.50;}
 if(level==='LESSER'){if(rarity==='RARE')return 1.35;return 1.25;}
 return 1.10;
}
function getAnkhMult(level,rarity){
 if(level==='GREATER'){if(rarity==='LEGENDARY')return 2.5;if(rarity==='RARE')return 2.25;return 2.0;}
 if(level==='NORMAL'){if(rarity==='LEGENDARY'||rarity==='EPIC')return 2.0;if(rarity==='RARE')return 1.75;return 1.50;}
 if(level==='LESSER'){if(rarity==='RARE')return 1.28;return 1.25;}
 return 1.10;
}
function getFeatherMult(level,rarity){
 if(level==='GREATER'){if(rarity==='LEGENDARY')return 15.0;if(rarity==='RARE')return 12.0;return 10.0;}
 if(level==='NORMAL'){if(rarity==='RARE')return 6.0;return 5.0;}
 return ({INFERIOR:1.25,LESSER:2.0})[level]||1;
}
function getTotemMult(level,rarity){
 if(level==='GREATER'){if(rarity==='LEGENDARY')return 200;if(rarity==='EPIC')return 150;if(rarity==='RARE')return 100;return 50;}
 if(level==='NORMAL'){if(rarity==='RARE')return 40;return 20;}
 if(level==='LESSER'){if(rarity==='RARE')return 8;return 4;}
 return 2;
}
function getBookBonus(level,rarity){
 if(level==='GREATER'){if(rarity==='LEGENDARY')return 1.2;if(rarity==='EPIC')return 1.1;return 1.0;}
 if(level==='NORMAL'){if(rarity==='EPIC')return 0.80;return 0.75;}
 return ({INFERIOR:0.25,LESSER:0.50})[level]||0;
}
function getChaliceMult(level,rarity){
 if(level==='GREATER'){if(rarity==='LEGENDARY')return 1.40;if(rarity==='EPIC')return 1.35;return 1.30;}
 if(level==='NORMAL'){if(rarity==='EPIC')return 1.25;if(rarity==='RARE')return 1.23;return 1.20;}
 if(level==='LESSER'){if(rarity==='EPIC')return 1.15;return 1.10;}
 return 1.05;
}
function getEnlightenmentMult(level,rarity){
 if(level==='GREATER'){if(rarity==='LEGENDARY')return 250;if(rarity==='EPIC')return 150;return 100;}
 if(level==='NORMAL'){if(rarity==='RARE')return 15;return 10;}
 if(level==='LESSER'){if(rarity==='RARE')return 2.2;return 2.0;}
 return 1.5;
}
function getVialAdd(level,rarity){
 if(level==='GREATER'){if(rarity==='LEGENDARY'||rarity==='EPIC')return 500;if(rarity==='RARE')return 300;return 200;}
 if(level==='NORMAL'){if(rarity==='EPIC')return 150;return 100;}
 if(level==='LESSER'){if(rarity==='RARE')return 60;return 50;}
 return 10;
}
function getPuzzleCubeMult(level,rarity){
 if(level==='GREATER'){if(rarity==='LEGENDARY')return 0.40;if(rarity==='EPIC')return 0.45;if(rarity==='RARE')return 0.47;return 0.50;}
 if(level==='NORMAL'){if(rarity==='RARE')return 0.78;return 0.80;}
 if(level==='LESSER'){if(rarity==='EPIC')return 0.85;return 0.90;}
 return 0.95;
}
function getMercurysLensMult(level,rarity){
 if(level==='GREATER'){if(rarity==='LEGENDARY')return 3.00;if(rarity==='EPIC')return 2.50;if(rarity==='RARE')return 2.25;return 2.00;}
 if(level==='NORMAL'){if(rarity==='RARE')return 1.55;return 1.50;}
 if(level==='LESSER'){if(rarity==='RARE')return 1.22;return 1.20;}
 return 1.10;
}

// getMonocleMult (moved from analyzeArtifacts, step 2b). Pure lookup, no closure.
function getMonocleMult(l,r){if(l==='GREATER')return r==='LEGENDARY'?1.30:r==='EPIC'?1.25:1.20;if(l==='NORMAL')return r==='EPIC'?1.18:1.15;if(l==='LESSER')return r==='RARE'?1.12:1.10;return 1.05;}
