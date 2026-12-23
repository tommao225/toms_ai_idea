// 数据事实源交叉校验：几何、引用与关键预算。用法：node scripts/check-data.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (name) => JSON.parse(readFileSync(join(root, 'data', name), 'utf8'));
const layout = load('layout.json');
const palette = load('palette.json');
const weapons = load('weapons.json');
const enemies = load('enemies.json');
const economy = load('economy.json');
const waves = load('waves.json');

const errors = [];
const must = (cond, msg) => { if (!cond) errors.push(msg); };

const { width, height } = layout.logicalSize;
const pile = layout.corpsePile;
const pileCells = (pile.maxColumns * (pile.maxColumns + 1)) / 2;
must(pile.maxColumns === 40 && pile.maxHeightCells === 40, '尸山应为 40 列 × 40 层');

must(width === 17280 && height === 9720, '逻辑分辨率应为 17280×9720');
must(layout.display.integerScaleOnly === false && layout.display.scaleMode === 'nearest', '像素缩放应为最近邻等比（非整数倍）');
must(layout.display.renderMode === 'viewport-direct' && layout.display.fullFrameBuffer === false, '超分辨率画布应只按视口直接绘制，不建全幅缓冲');
must(layout.groundY - layout.wall.height === layout.wall.topY, '墙顶 y 应等于地面 y 减墙高');
must(layout.wall.outerFaceX - layout.wall.x === layout.wall.width, '墙宽与内外面坐标不一致');
must(layout.wall.width === 2700 && layout.wall.height === 7200, '墙应厚 2700、高 7200');
must(layout.wall.platformLevels === 4, '可放置武器的平台应为 4 层');
must(pile.angleDegrees === 45, '尸山默认角应为 45°');
must(pile.maxHeightCells * pile.cellHeight === layout.wall.height, '尸山最大高度应等于墙高');
must(pile.maxColumns * pile.cellWidth === layout.wall.height, '45° 尸山最大底边应等于墙高');
must(pile.maxZombies === pileCells && pileCells === 820, `尸山格数应为 ${pileCells}`);
must(pile.cellWidth === 180 && pile.cellHeight === 180 && pile.residueHeight === 108, '尸山格应为 180×180、残骸带高 108');
must(layout.zombie.width === 180 && layout.zombie.height === 324, '站立僵尸应为 180×324');
must(layout.weaponSprite.width === 864 && layout.weaponSprite.height === 648, '持续武器精灵应为 864×648');
must(layout.heavySprite.width === 1152 && layout.heavySprite.height === 864, '重武器精灵应为 1152×864');
must(layout.bossSprite.width === 648 && layout.bossSprite.height === 936, '首领精灵上限应为 648×936');
const slotByTier = Object.fromEntries(layout.slots.map((s) => [s.tier, s]));
const slotTotal = layout.slots.reduce((n, s) => n + s.count, 0);
must(slotByTier.normal && slotByTier.normal.count === 12, '武器位应为 12 个');
must(slotByTier.special && slotByTier.special.count === 3, '重器位应为 3 个（可同时存在 3 把绝境武器）');
must(layout.shelter.width >= 3000 && layout.wall.x > layout.shelter.x + layout.shelter.width, '庇护所宽度应足够并排 3 个重器位且不与墙重叠');
must(slotByTier.normal.mount === 'wallDecks' && slotByTier.special.mount === 'shelterRoof', '武器在墙内甲板，重器在庇护所屋顶');
must(slotTotal === 15, `槽位总数应为 15（12 武器位 + 3 重器位），实际 ${slotTotal}`);
const rg = layout.ranges;
must(rg.shape === 'circle' && rg.mortarShape === 'ring', '武器射程应为完整圆形，迫击炮为完整环形');
must(rg.normal === 6840 && rg.mortarMin === 2340, '武器射程应为 6840、迫击炮内径 2340');
must(rg.special === 'fullscreen' && rg.specialShape === 'fullscreen', '重器（绝境武器）的射程（可攻击范围）应为全屏');
must(rg.mortarMin < rg.normal, '迫击炮最小射程应小于武器射程');
must(layout.breach.zombieCount === 8 && layout.breach.holdSeconds === 5, '失守阈值应为 8 只 / 5 秒');
must(layout.breach.overflowBandPx === 720 && layout.breach.overflowPerSecond === 1.5, '越墙带与溢出速度参数缺失');

const weaponIds = weapons.weapons.map((w) => w.id);
const modIds = weapons.mods.map((m) => m.id);
const heavyIds = ['missile', 'metalstorm', 'lasercannon'];
must(new Set(weaponIds).size === 9 && weaponIds.length === 9, '应有 9 种武器');
must(weaponIds.filter((id) => weapons.weapons.find((w) => w.id === id).layer === 'sustain').length === 6, '持续武器应为 6 种');
must(weaponIds.filter((id) => weapons.weapons.find((w) => w.id === id).layer === 'heavy').length === 3, '重武器应为 3 种');
for (const id of heavyIds) must(weaponIds.includes(id), `缺少绝境武器 ${id}`);
must(new Set(modIds).size === modIds.length && modIds.length === 33, '改装/毁灭协议应为 33 条且不重复');
for (const w of weapons.weapons) {
  must(Array.isArray(w.mods) && w.mods.length === 3, `${w.name} 应有 3 条改装`);
  for (const id of w.mods) {
    const mod = weapons.mods.find((m) => m.id === id);
    must(Boolean(mod) && mod.for === w.id, `${w.name} 的改装 ${id} 缺失或归属错误`);
  }
}
must(weapons.clear.mods.length === 6, '毁灭向毁灭协议应为 6 条');
for (const id of weapons.clear.mods) {
  const mod = weapons.mods.find((m) => m.id === id);
  must(Boolean(mod) && mod.for === 'clear', `毁灭插件 ${id} 缺失或归属错误`);
}
const clr = weapons.clear;
must(clr.chargeSource === 'weaponKills', '毁灭应由武器击杀充能');
must(clr.killsPerCharge === 1200 && clr.maxCharges === 2 && clr.startingCharges === 0, '毁灭应为每 1200 击杀 +1 次、最多存 2 次、开局 0 次（至少 1000 击杀才给 1 次）');
must(!('gainPerPileCell' in clr) && !('gainPerKill' in clr) && !('gainPerSecond' in clr) && !('gaugeMax' in clr), '毁灭不应再由尸山堆积、击杀或时间自动蓄压');
must(weapons.targeting.sustain === 'auto' && weapons.targeting.heavy === 'manual', '持续武器自动、重武器手动');

const enemyIds = enemies.types.map((e) => e.id);
must(new Set(enemyIds).size === 10 && enemyIds.length === 10, '应有 10 种敌人');
must(enemies.types.filter((e) => e.tier === 'boss').length === 3, '应有 3 个首领');
const eById = Object.fromEntries(enemies.types.map((e) => [e.id, e]));
must(eById.runner.speed === 486 && eById.sprinter.speed === 864, '疾行者应为 486、狂奔者应为 864 像素/秒');
must(eById.stout.sprite.width > eById.walker.sprite.width && eById.stout.hp > eById.walker.hp, '悍尸应比行尸更大更厚');
must(eById.brute.sprite.width === 360 && eById.brute.speed < eById.walker.speed && eById.brute.hp > eById.stout.hp, '壮尸应明显更大更慢更厚');
must(eById.brute.clearDamage < 1 && eById.butcher.clearDamage < 1, '壮尸与屠夫应减免毁灭伤害');
for (const e of enemies.types) {
  must(typeof e.clearDamage === 'number' && e.clearDamage > 0 && e.clearDamage <= 1, `${e.name} 的 clearDamage 非法`);
  must(e.sprite && e.sprite.width >= 180 && e.sprite.height >= 324, `${e.name} 的精灵尺寸应不小于 180×324`);
  must(typeof e.clearDamage === 'number' && e.clearDamage > 0 && e.clearDamage <= 1, `${e.name} 的 clearDamage 非法`);
  must(typeof e.scrap === 'number' && e.scrap > 0, `${e.name} 的废料掉落非法`);
  must(typeof e.speed === 'number' && e.speed > 0, `${e.name} 的速度非法`);
}
must(enemies.types.find((e) => e.id === 'climber').climbSpeed === 324, '攀墙速度应为 324 像素/秒');
must(enemies.types.find((e) => e.id === 'spitter').stopDistancePx === 4320, '喷吐者停步距离应为 4320 像素');

const weaponById = Object.fromEntries(weapons.weapons.map((w) => [w.id, w]));
// 每把武器都必须显式声明杀伤形状：单体 / 范围 / 穿透
const killSpec = {
  mg: ['single', 'point'],
  shotgun: ['area', 'cone'],
  ciws: ['single', 'point'],
  flamer: ['area', 'cone'],
  mortar: ['area', 'circle'],
  laser: ['pierce', 'line'],
  missile: ['area', 'circle'],
  metalstorm: ['area', 'band'],
  lasercannon: ['pierce', 'line'],
};
for (const w of weapons.weapons) {
  const spec = killSpec[w.id];
  must(Boolean(spec), `${w.name} 缺少杀伤形状定义`);
  must(w.kill && w.kill.type === spec[0], `${w.name} 的杀伤类型应为 ${spec[0]}`);
  if (w.kill && w.kill.shape) must(w.kill.shape === spec[1], `${w.name} 的杀伤形状应为 ${spec[1]}`);
  must(!('killRadius' in w), `${w.name} 不应再用 killRadius 描述杀伤范围`);
  if (w.kill && w.kill.type === 'area' && w.kill.shape === 'circle') {
    must(typeof w.kill.radius === 'number' && w.kill.radius > 0, `${w.name} 的范围攻击必须给出有限半径`);
    must(w.kill.radius * 1 < rg.normal, `${w.name} 的杀伤半径应远小于全屏（局部爆炸）`);
  }
}
for (const id of heavyIds) {
  const w = weaponById[id];
  must(w.kill && w.kill.type !== 'single', `绝境武器 ${w.name} 应为范围或穿透攻击`);
  must(w.layer === 'heavy', `${w.name} 应为绝境武器`);
}
must(weaponById.missile.salvo === 6, '导弹应为六联装（齐射 6 枚）');
must(weaponById.metalstorm.burstSeconds === 4 && weaponById.lasercannon.duration === 3, '金属风暴持续 4 秒、激光炮持续 3 秒');
must(
  weaponById.metalstorm.burstRounds * weaponById.metalstorm.damage >= 4500,
  '金属风暴单次触发的总伤害（弹数 × 单发伤害）应与其他绝境武器同量级',
);
must(weaponById.missile.kill.radius <= 3000, '导弹单枚杀伤半径不应接近全屏');
for (const id of economy.startingLoadout) must(id in weaponById, `初始武器 ${id} 不存在`);
for (const id of economy.basePool.weapons) {
  must(id in weaponById, `基础池武器 ${id} 不存在`);
  must(weaponById[id].layer === 'sustain', `基础池武器 ${id} 应为持续武器`);
}
must(economy.basePool.weapons.length === 6, '基础池应覆盖全部 6 种持续武器');
const blueprints = economy.meta.weaponBlueprints;
must(blueprints.length === 3 && blueprints.map((x) => x.id).join(',') === heavyIds.join(','), '局外重器蓝图应恰好是三件绝境武器且按导弹/金属风暴/激光炮排列');
must(blueprints.every((x, i) => x.order === i + 1 && (i === 0 || x.cost > blueprints[i - 1].cost)), '重器蓝图解锁顺序与价格应递增');
const metaWeapons = blueprints.map((x) => x.id);
for (const id of metaWeapons) {
  must(id in weaponById, `局外重器蓝图 ${id} 不存在`);
  must(!economy.basePool.weapons.includes(id), `局外重器蓝图 ${id} 不应同时在基础池`);
}
const unlocked = [...economy.basePool.weapons, ...metaWeapons];
must(new Set(unlocked).size === 9, '基础池加局外重器蓝图应刚好覆盖 9 种武器');
const clearMods = new Set(weapons.clear.mods);
for (const x of economy.meta.systemMods) {
  must(clearMods.has(x.id), `局外毁灭协议 ${x.id} 不在毁灭向毁灭协议里`);
  must(!economy.basePool.systemMods.includes(x.id), `毁灭协议 ${x.id} 不应默认解锁`);
}
must(economy.upgrade.costs.length === 2 && economy.upgrade.costs[0] === 30 && economy.upgrade.costs[1] === 70, '升级费用应为 2 级（30 / 70）');
must(economy.shop.chargeGainPct === 25, '商店充能比例应为 25%');
must(economy.draft.heavyEntryWave === 3 && economy.draft.maxHeavyOwned === 3, '重武器入场波次与持有上限应为第 3 波后、最多 3 把');
must(economy.draft.structure && economy.draft.structure.join(',') === 'weapon,mod,supply', '三选一结构应为 武器位/改装位/补给位');

// 稀有度分级、掉落概率与保底：所有可掉落物都要有 tier，概率按幕给出，保底有阈值
const rarity = economy.rarity;
{
  must(Boolean(rarity) && Array.isArray(rarity.tiers) && rarity.tiers.length === 3, '稀有度应为 3 档（蓝/紫/橙）');
  const tierIds = ['blue', 'purple', 'orange'];
  must(rarity.tiers.map((t) => t.id).join(',') === tierIds.join(','), '稀有度顺序应为 blue,purple,orange');
  const palAt = (path, root) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), root);
  for (const t of rarity.tiers) {
    must(Boolean(t.name) && Boolean(t.frame) && Boolean(t.palette), `稀有度 ${t.id} 缺名称/边框/色板引用`);
    must(Array.isArray(palAt(t.palette, palette)), `稀有度 ${t.id} 的色板 ${t.palette} 不存在`);
  }
  must(new Set(rarity.tiers.map((t) => t.frame)).size === 3, '三档稀有度的边框形状应各不相同');
  for (const w of weapons.weapons) must(tierIds.includes(w.tier), `武器 ${w.id} 缺少合法稀有度 tier`);
  for (const m of weapons.mods) must(tierIds.includes(m.tier), `改装 ${m.id} 缺少合法稀有度 tier`);
  for (const id of heavyIds) must(weaponById[id].tier === 'orange', `绝境武器 ${id} 应为橙`);
  for (const id of economy.basePool.weapons) must(weaponById[id].tier === 'blue', `基础池武器 ${id} 应为蓝`);
  const byTier = (arr) => arr.reduce((n, x) => { n[x.tier] = (n[x.tier] || 0) + 1; return n; }, {});
  const modTierCount = byTier(weapons.mods);
  must(tierIds.every((t) => modTierCount[t] > 0), '蓝/紫/橙三档改装都必须有物品');
  const weaponTierCount = byTier(weapons.weapons);
  must(weaponTierCount.blue === 6 && weaponTierCount.orange === 3, '武器应为 6 蓝 + 3 橙');
  const modRows = rarity.modSlot.byAct;
  must(modRows.length === 3 && modRows.every((r, i) => r.act === i + 1), '改装位权重应按 1–3 幕给出');
  for (const r of modRows) {
    must(r.blue + r.purple + r.orange === 100, `第 ${r.act} 幕改装位权重合计应为 100`);
    must(tierIds.every((t) => typeof r[t] === 'number' && r[t] > 0), `第 ${r.act} 幕每档概率都应大于 0`);
  }
  must(modRows[0].blue > modRows[2].blue && modRows[0].orange < modRows[2].orange, '幕数越后蓝越少、橙越多');
  const heavyOwned = rarity.weaponSlot.heavyByOwned;
  must(Array.isArray(heavyOwned) && heavyOwned.length === economy.draft.maxHeavyOwned + 1, '武器位应按已拥有 0–3 把绝境武器给出橙概率');
  must(heavyOwned.every((r, i) => r.owned === i && typeof r.orangePct === 'number' && r.orangePct >= 0 && r.orangePct <= 100), '绝境武器拥有数档位或概率非法');
  const [hp0, hp1, hp2, hp3] = heavyOwned.map((r) => r.orangePct);
  must(hp0 === 100, '第一把绝境武器应基本必出（拥有 0 把时 100%）');
  must(hp1 >= 50 && hp1 <= 80 && hp2 >= 1 && hp2 <= 20 && hp2 < hp1, '第二把概率较高、第三把概率较小');
  must(hp3 === 0, '拥有 3 把后不应再出绝境武器');
  const bossW = rarity.bossLoot.weights;
  must(bossW.purple + bossW.orange === 100 && !('blue' in bossW), '首领战利品只出紫与橙且合计 100');
  must(Array.isArray(rarity.bossLoot.waves) && rarity.bossLoot.waves.join(',') === '4,8', '首领战利品只应在第 4、8 波（第 12 波后直接结算）');
  must(rarity.bossLoot.supplyPack.tier === 'blue' && Boolean(rarity.bossLoot.guarantee), '首领战利品补给包或保底说明缺失');
  const gb = rarity.globalBuffs;
  must(gb.tier === 'orange' && gb.inNormalPool === false && gb.maxPerRun === 1, '全局 buff 应为橙、不入普通池、每局最多 1 张');
  must(gb.chancePct > 0 && gb.chancePct <= 15 && gb.secondChancePct > gb.chancePct && gb.secondChancePct <= 30, '全局 buff 掉落概率应低且有递增保底');
  must(Array.isArray(gb.items) && gb.items.every((x) => x.tier === gb.tier), '全局 buff 条目都应标为橙');
  must(rarity.pity.orange.afterNonOrangeOffers >= 3 && rarity.pity.purple.afterAllBlueDrafts >= 1, '橙/紫保底阈值缺失');
  must(rarity.pity.noDuplicate === true, '保底应声明同一组不出重复');
  const sp = economy.shop.priceByTier;
  for (const slot of ['weapon', 'mod', 'charge']) must(sp[slot] && typeof sp[slot].blue === 'number', `商店缺少 ${slot} 蓝档价格`);
  must(sp.weapon.blue === 90 && sp.mod.blue === 50 && sp.charge.blue === 40, '蓝档商店价格应保持 90/50/40');
  must(sp.mod.purple > sp.mod.blue && sp.mod.orange > sp.mod.purple && sp.weapon.orange > sp.weapon.blue, '商店价格应随稀有度递增');
  for (const [slot, map] of Object.entries(sp)) for (const t of Object.keys(map)) must(tierIds.includes(t), `商店 ${slot} 引用了未知稀有度 ${t}`);
}

// 封存毁灭：唯一可带出局外的消耗品，必须极难获取、不可购买、库存 1、带入不增上限
const sealed = economy.carryItems && economy.carryItems.sealedClear;
{
  must(Boolean(sealed), '缺少唯一可带出的毁灭道具：封存毁灭');
  must(sealed.id === 'sealed_clear' && Boolean(sealed.name) && sealed.tier === 'orange' && sealed.unique === true, '封存毁灭应为橙档孤品');
  must(sealed.scope === 'meta' && sealed.consumable === true && sealed.inNormalPool === false, '封存毁灭应为局外消耗品且不进普通掉落池');
  must(sealed.shopBuyable === false && sealed.crystalBuyable === false, '封存毁灭不可在商店或局外用血晶购买');
  must(sealed.inventoryCap === 1, '封存毁灭库存上限应为 1');
  const acq = sealed.acquire;
  must(acq.channel === 'victorySettlement' && acq.atWave === 12 && acq.requireVictory === true, '封存毁灭只能在第 12 波通关结算发放');
  must(acq.requireClearsUsed === 0 && acq.requireChargesFull === true, '封存毁灭要求整局 0 次毁灭且充能满档');
  must(acq.requireContractLevelMin >= 5, '封存毁灭要求围城契约 ≥5 级');
  must(acq.forbidCarriedInRun === true && acq.maxPerSettlement === 1, '携带局不得产出封存毁灭且每次最多 1 张');
  const use = sealed.use;
  must(use.startingCharges === 1 && use.capIncrease === 0 && use.capStillMaxCharges === true, '封存毁灭带入只给 1 次开局毁灭且不提高上限');
  must(use.cannotEarnNextSealThisRun === true, '携带封存毁灭的局不得再产出封存毁灭');
  for (const b of economy.meta.buffs) must(b.stat !== 'startingCharges' && !('startingCharges' in b), `${b.name} 不应直接给毁灭次数`);
  for (const x of [...economy.meta.buffs, ...economy.meta.perks, ...economy.meta.systemMods]) must(x.id !== sealed.id, '封存毁灭不应计入局外 24 项商品');
}

const buffIds = economy.meta.buffs.map((b) => b.id);
must(economy.meta.buffs.length === 4, '守城根基应为 4 条');
must(economy.meta.contracts.maxLevel === 5, '围城契约最高应为 5 级');
must(economy.carryItems.sealedClear.acquire.requireContractLevelMin <= economy.meta.contracts.maxLevel, '封存毁灭契约门槛不得超过围城契约最高级');
for (const b of economy.meta.buffs) {
  must(b.levels.length === 3 && b.costs.length === 3, `${b.name} 应为 3 级、每级有价格`);
  must(b.levels.every((v, i) => i === 0 || v > b.levels[i - 1]), `${b.name} 的等级数值应递增`);
  must(b.costs.every((v, i) => i === 0 || v > b.costs[i - 1]), `${b.name} 的价格应递增`);
}
must(economy.meta.perks.length === 3, '局外暗牌项应为 3 项');
const perkIds = economy.meta.perks.map((p) => p.id);
for (const id of ['reroll_first_free', 'shop_discount_10', 'emergency_seal']) must(perkIds.includes(id), `缺少暗牌项 ${id}`);
for (const key of ['reroll_first_free', 'shop_discount_10']) {
  must(economy.draft.reroll.firstFreePerk === 'reroll_first_free' && economy.draft.reroll.discountPerk === 'shop_discount_10', '重抽引用的暗牌项不一致');
}
must(buffIds.includes(economy.crystal.gainBuff), '血晶结算引用的增益不存在');
must(!('damage' in economy.meta) && !('weaponLevels' in economy.meta), '局外不应出售伤害或武器等级');

const allWaves = waves.acts.flatMap((a) => a.waves);
must(waves.acts.length === 3 && allWaves.length === 12, '应为 3 幕 × 4 波');
let totalSpawn = 0;
let totalSeconds = 0;
let bossKills = 0;
allWaves.forEach((w, i) => {
  must(w.wave === i + 1, `波次编号应连续：第 ${i + 1} 个为 ${w.wave}`);
  const keys = Object.keys(w.mix);
  const sum = keys.reduce((n, k) => n + w.mix[k], 0);
  must(sum === w.spawnCount, `第 ${w.wave} 波 mix 合计 ${sum} 不等于 spawnCount ${w.spawnCount}`);
  for (const k of keys) must(enemyIds.includes(k), `第 ${w.wave} 波引用了未知敌人 ${k}`);
  const hasBoss = keys.some((k) => enemies.types.find((e) => e.id === k).tier === 'boss');
  must(hasBoss === (w.wave % 4 === 0), `第 ${w.wave} 波首领出现不符合每幕末波`);
  bossKills += keys.filter((k) => enemies.types.find((e) => e.id === k).tier === 'boss').reduce((n, k) => n + w.mix[k], 0);
  totalSpawn += w.spawnCount;
  totalSeconds += w.durationSec;
});

// 波次驱动与三幕规则：每幕规则齐全、每波有考点、首领时点与残兵并入窗口
must(waves.bossAtPct > 0 && waves.bossAtPct < 1, '首领入场时点比例应在 0–1 之间');
must(waves.residualCarrySec > 0, '波末残兵并入窗口应为正数');
for (const a of waves.acts) {
  const r = a.rule;
  must(Boolean(r) && typeof r.name === 'string' && typeof r.note === 'string' && r.note.length > 0, `第 ${a.act} 幕缺少规则说明`);
  must(['none', 'acid_rain', 'hive'].includes(r.id), `第 ${a.act} 幕规则 id 非法`);
  must(r.burnDpsMult > 0 && r.spitterIntervalMult > 0 && r.breachHoldSec > 0 && r.maxCharges >= 2, `第 ${a.act} 幕规则数值非法`);
  for (const w of a.waves) must(typeof w.note === 'string' && w.note.length > 0, `第 ${w.wave} 波缺少考点说明`);
}
const r1 = waves.acts[0].rule;
const r2 = waves.acts[1].rule;
const r3 = waves.acts[2].rule;
must(r1.id === 'none' && r1.burnDpsMult === 1 && r1.spitterIntervalMult === 1 && r1.breachHoldSec === 5 && r1.maxCharges === 2, '第一幕应为标准规则');
must(r2.id === 'acid_rain' && r2.burnDpsMult === 1.5 && r2.spitterIntervalMult === 0.8, '第二幕酸雨应使燃烧 ×1.5、喷吐者停用间隔 ×0.8');
must(r3.id === 'hive' && r3.breachHoldSec === 4 && r3.maxCharges === 3, '第三幕母巢应使失守判定 4 秒、毁灭上限 3');

const paletteKeys = ['background', 'zombie', 'structure', 'weapon', 'gunmetal', 'brass', 'rarity', 'items', 'blood', 'ui', 'flash', 'bloodFx'];
for (const k of paletteKeys) must(k in palette, `色板缺少 ${k}`);
for (const k of ['blue', 'purple', 'orange']) must(Array.isArray(palette.rarity[k]) && palette.rarity[k].length >= 2, `稀有度色板缺少 ${k}`);
for (const k of ['dark', 'mid', 'bright', 'mist']) must(palette.blood[k], `血色缺少 ${k}`);
for (const k of ['gauge', 'gaugeDim', 'gaugeTrack']) must(palette.ui[k], `HUD 血量条缺少 ${k}`);
must(palette.items.medkit[0] === '#f2eee4' && palette.items.medkit[1] === '#c8323f', '血包应为白底红十字');
must(Array.isArray(palette.items.shield) && palette.items.shield.length >= 2, '盾牌应为自然语义配色');
must(palette.bloodFx.particleCap === 2400, '血液粒子上限应为 2400');
must(palette.bloodFx.mistPerKill === 2 && palette.bloodFx.sprayPerKill === 1, '每只血粒系数应保持 2 / 1');
must(palette.bloodFx.particlePx && palette.bloodFx.particlePx.mist[0] === 18 && palette.bloodFx.particlePx.spray[1] === 54 && palette.bloodFx.particlePx.stain[1] === 72, '血粒像素尺寸应为 18–36 / 18–54 / 18–72');
const walkColors = (node, path) => {
  if (path === 'items') return;
  if (typeof node === 'string') {
    const m = /^#([0-9a-f]{6})$/i.exec(node);
    if (!m) return;
    const r = parseInt(m[1].slice(0, 2), 16);
    const g = parseInt(m[1].slice(2, 4), 16);
    const b = parseInt(m[1].slice(4, 6), 16);
    must(b <= Math.max(r, g), `色板 ${path} 的蓝色为主通道：${node}`);
  } else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) walkColors(v, path ? `${path}.${k}` : k);
  }
};
walkColors(palette, '');

// 预算示例：一局通关、总击杀约等于出怪总数、单次最大毁灭 500、击杀 4 个首领
const c = economy.crystal.parts;
const winCrystal = Math.floor(12 * c.perWaveCleared + Math.floor(totalSpawn / 100) * c.per100Kills + Math.floor(500 / 100) * c.per100MaxClear + bossKills * c.perBossKill + c.victoryBonus);
const combo = economy.scrap.clearCombo;
let clear500Scrap = 0;
for (let k = 0; k < 500; k++) {
  clear500Scrap += Math.min(combo.maxMultiplier, 1 + Math.floor(k / combo.stepKills) * combo.stepBonus);
}
const buffTotal = economy.meta.buffs.reduce((n, b) => n + b.costs.reduce((a, v) => a + v, 0), 0);
const blueprintTotal = blueprints.reduce((n, x) => n + x.cost, 0);
const modTotal = economy.meta.systemMods.reduce((n, x) => n + x.cost, 0);
const perkTotal = economy.meta.perks.reduce((n, x) => n + x.cost, 0);
const metaTotal = blueprintTotal + modTotal + buffTotal + perkTotal;
const metaItems = blueprints.length + economy.meta.systemMods.length + economy.meta.buffs.length * 3 + economy.meta.perks.length;

if (errors.length) {
  console.error(`数据校验失败（${errors.length} 项）：`);
  for (const e of errors) console.error(`- ${e}`);
  process.exit(1);
}
console.log(`几何：${width}×${height}，墙高 ${layout.wall.height}（占高 ${Math.round((layout.wall.height / height) * 100)}%），尸山 ${pile.angleDegrees}° 最多 ${pile.maxZombies} 格（${pile.cellWidth}×${pile.cellHeight}），槽位 武器位 ${slotByTier.normal.count} / 重器位 ${slotByTier.special.count}`);
console.log(`武器：${weaponIds.length} 种（持续 6 / 绝境武器 3：${blueprints.map((x) => x.name).join(' → ')}），改装/毁灭协议 ${modIds.length} 条，射程 武器完整圆形 ${rg.normal} / 绝境武器射程全屏（导弹六联装 ${weaponById.missile.salvo} 枚、单枚爆炸半径 ${weaponById.missile.kill.radius}）/ 迫击炮完整环形内径 ${rg.mortarMin}`);
console.log(`毁灭：每 ${clr.killsPerCharge} 武器击杀 +${1} 次，最多存 ${clr.maxCharges} 次，开局 ${clr.startingCharges} 次`);
console.log(`敌人：${enemyIds.length} 种（首领 3），12 波共 ${totalSpawn} 只，纯出怪 ${totalSeconds} 秒`);
console.log(`预算：清 500 只废料 ${clear500Scrap.toFixed(0)}（上限倍率 ${combo.maxMultiplier}×）；通关结算示例 ${winCrystal} 血晶；局外 ${metaItems} 项共 ${metaTotal} 血晶（重器蓝图 ${blueprintTotal} / 插件 ${modTotal} / 增益 ${buffTotal} / 暗牌 ${perkTotal}）`);
const tierCount = (arr) => arr.reduce((n, x) => { n[x.tier] = (n[x.tier] || 0) + 1; return n; }, {});
const wTiers = tierCount(weapons.weapons);
const mTiers = tierCount(weapons.mods);
console.log(`稀有度：武器 蓝 ${wTiers.blue} / 橙 ${wTiers.orange}；改装/毁灭协议 蓝 ${mTiers.blue} / 紫 ${mTiers.purple} / 橙 ${mTiers.orange}；三选一改装位按幕权重 橙 ${rarity.modSlot.byAct.map((r) => r.orange + '%').join('/')}；橙保底 ${rarity.pity.orange.afterNonOrangeOffers} 张、紫保底连续 ${rarity.pity.purple.afterAllBlueDrafts} 次全蓝；全局 buff 橙、仅首领战利品 ${rarity.globalBuffs.chancePct}%`);
console.log(`带出道具：${sealed.name}（${sealed.tier} 孤品，库存 ${sealed.inventoryCap}；第 ${sealed.acquire.atWave} 波通关 + 契约 ≥${sealed.acquire.requireContractLevelMin} 级 + 0 次毁灭 + 充能满档 + 未携带，带入 +${sealed.use.startingCharges} 次但不增上限）`);
console.log('数据校验通过');
