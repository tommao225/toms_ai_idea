// 数据事实源交叉校验：几何、引用与关键预算。用法：node scripts/check-data.mjs
import { existsSync, readFileSync, statSync } from 'node:fs';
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

// 音效：sfx.ts 里声明的每个 mp3 都必须存在于 public/audio，且有 CC0 许可说明
const sfxSrc = readFileSync(join(root, 'src/audio/sfx.ts'), 'utf8');
const sfxFiles = [...new Set([...sfxSrc.matchAll(/'([a-z0-9_]+\.mp3)'/g)].map((m) => m[1]))];
must(sfxFiles.length >= 20, `音效清单应至少包含 20 个 MP3（当前 ${sfxFiles.length}）`);
for (const f of sfxFiles) {
  const fp = join(root, 'public/audio', f);
  must(existsSync(fp) && statSync(fp).size > 500, `音效文件缺失或为空：${f}`);
}
must(existsSync(join(root, 'public/audio/LICENSE.txt')), '音效许可说明 public/audio/LICENSE.txt 缺失');
must((readFileSync(join(root, 'public/audio/LICENSE.txt'), 'utf8') || '').includes('CC0'), '音效许可应声明 CC0');

const { width, height } = layout.logicalSize;
const K = 1920 / width;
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
must(pile.cellWidth === 180 && pile.cellHeight === 180, '尸山格应为 180×180');
must(layout.zombie.width === 216 && layout.zombie.height === 388, '站立僵尸基准精灵应为 216×388（A2 +20%）');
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
must(layout.breach.zombieCount === 10 && layout.breach.holdSeconds === 5, '失守阈值应为 10 只 / 5 秒');
must(layout.breach.overflowBandPx === 720 && layout.breach.overflowPerSecond === 1.5, '越墙带与溢出速度参数缺失');

const weaponIds = weapons.weapons.map((w) => w.id);
const modIds = weapons.mods.map((m) => m.id);
const heavyIds = ['missile', 'metalstorm', 'lasercannon'];
must(new Set(weaponIds).size === 9 && weaponIds.length === 9, '应有 9 种武器');
must(weaponIds.filter((id) => weapons.weapons.find((w) => w.id === id).layer === 'sustain').length === 6, '持续武器应为 6 种');
must(weaponIds.filter((id) => weapons.weapons.find((w) => w.id === id).layer === 'heavy').length === 3, '重武器应为 3 种');
for (const id of heavyIds) must(weaponIds.includes(id), `缺少绝境武器 ${id}`);
must(new Set(modIds).size === modIds.length && modIds.length === 27, '武器改装应为 27 条且不重复');
for (const w of weapons.weapons) {
  must(Array.isArray(w.mods) && w.mods.length === 3, `${w.name} 应有 3 条改装`);
  for (const id of w.mods) {
    const mod = weapons.mods.find((m) => m.id === id);
    must(Boolean(mod) && mod.for === w.id, `${w.name} 的改装 ${id} 缺失或归属错误`);
  }
}
must(!('clear' in weapons), '城墙清算机制已移除，不应再有 clear 配置');
for (const m of weapons.mods) must(m.for !== 'clear', `改装 ${m.id} 不应再绑定到已移除的城墙清算`);
must(weapons.targeting.sustain === 'auto' && weapons.targeting.heavy === 'manual', '持续武器自动、重武器手动');

const enemyIds = enemies.types.map((e) => e.id);
must(new Set(enemyIds).size === 12 && enemyIds.length === 12, '应有 12 种敌人');
must(enemies.types.filter((e) => e.tier === 'boss').length === 5, '应有 5 个首领');
const eById = Object.fromEntries(enemies.types.map((e) => [e.id, e]));
must(eById.runner.speed === 486 && eById.sprinter.speed === 864, '疾行者应为 486、狂奔者应为 864 像素/秒');
must(eById.stout.sprite.width > eById.walker.sprite.width && eById.stout.hp > eById.walker.hp, '悍尸应比行尸更大更厚');
must(eById.brute.sprite.width === 432 && eById.brute.speed < eById.walker.speed && eById.brute.hp > eById.stout.hp, '壮尸应明显更大更慢更厚（+20% 后 432×778）');
for (const id of ['walker', 'runner', 'sprinter', 'climber', 'spitter']) {
  must(eById[id].sprite.width === 216 && eById[id].sprite.height === 388, `${eById[id].name} 应为 216×388（A2 +20%）`);
}
for (const e of enemies.types) {
  must(!('clearDamage' in e), `${e.name} 不应再保留已移除的城墙清算减伤字段`);
  must(e.sprite && e.sprite.width >= 216 && e.sprite.height >= 388, `${e.name} 的精灵尺寸应不小于 216×388`);
  must(typeof e.scrap === 'number' && e.scrap > 0, `${e.name} 的废料掉落非法`);
  must(typeof e.speed === 'number' && e.speed > 0, `${e.name} 的速度非法`);
  if (e.tier === 'boss') must(typeof e.visualScale === 'number' && e.visualScale > 1, `${e.name} 应设置 >1 的 visualScale`);
}
for (const [id, targetH] of Object.entries({ butcher: 130, hive: 150, colossus: 200, pontifex: 180, wellspring: 220 })) {
  const e = eById[id];
  const screenH = Math.round(Math.round(e.sprite.height * K) * e.visualScale);
  must(Math.abs(screenH - targetH) <= 1, `${e.name} 视觉屏高应约为 ${targetH}（当前 ${screenH}）`);
}
for (const id of ['colossus', 'pontifex', 'wellspring']) {
  must(eById[id].approachSpeedMult >= 1.5 && eById[id].approachSpeedMult <= 4, `${eById[id].name} 抵墙入场步速倍率应让技能能在波次内生效`);
}
must(enemies.types.find((e) => e.id === 'climber').climbSpeed === 324, '攀墙速度应为 324 像素/秒');
{
  const pontifex = enemies.types.find((e) => e.id === 'pontifex');
  must(Boolean(pontifex) && pontifex.tier === 'boss', '应存在第四幕首领 尸语枢机');
  must(pontifex.suppressTowersEvery > 0 && pontifex.suppressTowersCount >= 2 && pontifex.suppressTowersFactor > 0 && pontifex.suppressTowersFactor < 1, '尸语枢机的蚀械参数应合法（降射速、不停火）');
  must(pontifex.breachEvery > 0 && pontifex.breachCount > 0, '尸语枢机的催墙参数应合法');
  const wellspring = enemies.types.find((e) => e.id === 'wellspring');
  must(Boolean(wellspring) && wellspring.tier === 'boss', '应存在第五幕首领 血墙本源');
  must(wellspring.summonEvery > 0 && wellspring.summonCount > 0 && wellspring.summonKind === 'sprinter', '血墙本源的唤山参数应合法（召狂奔者）');
  must(wellspring.breachEvery > 0 && wellspring.breachCount > 0 && wellspring.breachKind === 'climber', '血墙本源的压城参数应合法（攀墙者翻入）');
  must(wellspring.suppressHeavyEvery > 0 && wellspring.suppressHeavySec > 0 && wellspring.heavyCdFactor > 0 && wellspring.heavyCdFactor < 1, '血墙本源的蚀重器参数应合法（只降冷却恢复、不锁死发射）');
}
{
  const sp = enemies.types.find((e) => e.id === 'spitter');
  must(sp.stopDistancePx === 4320, '喷吐者停步距离应为 4320 像素');
  must(sp.suppressEvery > 0 && sp.suppressSec > 0 && sp.suppressFactor > 0 && sp.suppressFactor < 1, '喷吐者应改为腐蚀普通武器（射速降低，不停火）的参数');
  must(!('disableEvery' in sp) && !('disableSec' in sp), '喷吐者不应再停用武器（普通武器始终可发射）');
}

const weaponById = Object.fromEntries(weapons.weapons.map((w) => [w.id, w]));
// 普通武器必须各有射程：0.90（顶楼到墙外脚 670/760≈0.88 的下限）到 1.20，六种各不相同
{
  const expect = { mg: 1.1, shotgun: 0.92, ciws: 1, flamer: 0.9, mortar: 1.15, laser: 1.2 };
  for (const [id, f] of Object.entries(expect)) {
    must(weaponById[id].rangeFactor === f, `${weaponById[id].name} 的射程系数应为 ${f}`);
  }
  must(new Set(Object.values(expect)).size === 6, '六种普通武器的射程系数应各不相同');
  for (const [id, f] of Object.entries(expect)) {
    must(f >= 0.9 && f <= 1.2, `${weaponById[id].name} 的射程系数应在 0.90–1.20 内`);
  }
}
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
  const cdExpect = id === 'missile' ? 45 : id === 'lasercannon' ? 60 : 30;
  must(w.cooldown === cdExpect, `${w.name} 的基础冷却（填充时间）应为 ${cdExpect} 秒`);
}
must(weaponById.missile.salvo === 6, '导弹应为六联装（齐射 6 枚）');
must(weaponById.metalstorm.burstSeconds === 4 && weaponById.lasercannon.duration === 3, '金属风暴持续 4 秒、激光炮持续 3 秒');
must(
  weaponById.metalstorm.burstRounds * weaponById.metalstorm.damage >= 6000,
  '金属风暴单次触发的总伤害（弹数 × 单发伤害）应与其他绝境武器同量级',
);
must(weaponById.missile.damage >= 90, '导弹单枚伤害应足够打疼后期移动僵尸与尸山个体');
must(weaponById.metalstorm.damage >= 5, '金属风暴单发伤害应足够打疼后期移动僵尸与尸山个体');
must(weaponById.lasercannon.dps >= 130, '激光炮每秒伤害应足够打疼后期移动僵尸与尸山个体');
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
must(economy.upgrade.costs.length === 2 && economy.upgrade.costs[0] === 50 && economy.upgrade.costs[1] === 100, '升级费用应为 2 级（50 / 100）');
{
  const oc = economy.upgrade.overclock;
  must(Boolean(oc) && oc.cost > 0 && oc.damagePct > 0 && oc.maxStacks >= 3, '满级后应有超频强化（废料消耗出口）');
}
must(economy.draft.heavyEntryWave === 3 && economy.draft.maxHeavyOwned === 3, '重武器入场波次与持有上限应为第 3 波后、最多 3 把');
must(economy.draft.structure === 'random', '三选一应为随机类别（不再固定 武器+改装+补给 的槽位结构）');
{
  const rows = economy.draft.kindWeightsByAct;
  must(Array.isArray(rows) && rows.length === 5 && rows.every((r, i) => r.act === i + 1), '三选一类别权重应按 1–5 幕给出');
  for (const r of rows) {
    must(r.weapon > 0 && r.mod > 0 && r.supply > 0, `第 ${r.act} 幕三选一三类权重都应大于 0`);
    must(r.weapon + r.mod + r.supply === 100, `第 ${r.act} 幕三选一类别权重合计应为 100`);
  }
}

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
  must(modRows.length === 5 && modRows.every((r, i) => r.act === i + 1), '改装位权重应按 1–5 幕给出');
  for (const r of modRows) {
    must(r.blue + r.purple + r.orange === 100, `第 ${r.act} 幕改装位权重合计应为 100`);
    must(tierIds.every((t) => typeof r[t] === 'number' && r[t] > 0), `第 ${r.act} 幕每档概率都应大于 0`);
  }
  must(modRows[0].blue > modRows[4].blue && modRows[0].orange < modRows[4].orange, '幕数越后蓝越少、橙越多');
  const heavyOwned = rarity.weaponSlot.heavyByOwned;
  must(Array.isArray(heavyOwned) && heavyOwned.length === economy.draft.maxHeavyOwned + 1, '武器位应按已拥有 0–3 把绝境武器给出橙概率');
  must(heavyOwned.every((r, i) => r.owned === i && typeof r.orangePct === 'number' && r.orangePct >= 0 && r.orangePct <= 100), '绝境武器拥有数档位或概率非法');
  const [hp0, hp1, hp2, hp3] = heavyOwned.map((r) => r.orangePct);
  must(hp0 === 100, '第一把绝境武器应基本必出（拥有 0 把时 100%）');
  must(hp1 >= 50 && hp1 <= 80 && hp2 >= 1 && hp2 <= 20 && hp2 < hp1, '第二把概率较高、第三把概率较小');
  must(hp3 === 0, '拥有 3 把后不应再出绝境武器');
  const bossW = rarity.bossLoot.weights;
  must(bossW.purple + bossW.orange === 100 && !('blue' in bossW), '首领战利品只出紫与橙且合计 100');
  must(Array.isArray(rarity.bossLoot.waves) && rarity.bossLoot.waves.join(',') === '3,6,9,12', '首领战利品只应在第 3、6、9、12 波（第 15 波后直接结算）');
  must(rarity.bossLoot.supplyPack.tier === 'blue' && Boolean(rarity.bossLoot.guarantee), '首领战利品补给包或保底说明缺失');
  must(rarity.bossLoot.slots.join(',') === 'mod,mod,supplyPack', '首领战利品应为两张改装 + 补给包');
  const gb = rarity.globalBuffs;
  must(gb.tier === 'orange' && gb.inNormalPool === false && gb.maxPerRun === 1, '全局 buff 应为橙、不入普通池、每局最多 1 张');
  must(gb.chancePct > 0 && gb.chancePct <= 15 && gb.secondChancePct > gb.chancePct && gb.secondChancePct <= 30, '全局 buff 掉落概率应低且有递增保底');
  must(gb.fourthChancePct > gb.thirdChancePct && gb.thirdChancePct > gb.secondChancePct, '全局 buff 四幕概率应递增（10/20/30/40）');
  must(Array.isArray(gb.items) && gb.items.every((x) => x.tier === gb.tier), '全局 buff 条目都应标为橙');
  must(rarity.pity.orange.afterNonOrangeOffers >= 3 && rarity.pity.purple.afterAllBlueDrafts >= 1, '橙/紫保底阈值缺失');
  must(rarity.pity.noDuplicate === true, '保底应声明同一组不出重复');
  const sp = economy.shop.priceByTier;
  for (const slot of ['weapon', 'mod']) must(sp[slot] && typeof sp[slot].blue === 'number', `商店缺少 ${slot} 蓝档价格`);
  must(sp.weapon.blue === 90 && sp.mod.blue === 50, '蓝档商店价格应保持 90/50');
  must(sp.mod.purple > sp.mod.blue && sp.mod.orange > sp.mod.purple && sp.weapon.orange > sp.weapon.blue, '商店价格应随稀有度递增');
  must(economy.shop.slots.join(',') === 'weapon,weapon,mod,mod', '商店应为两张武器 + 两张改装（4 格）');
  must(economy.shop.offers === 4, '商店应有 4 个商品位');
  const rf = economy.shop.refresh;
  must(Boolean(rf) && rf.base > 0 && rf.step > 0, '商店刷新应可花废料（首刷 + 递增）');
  for (const [slot, map] of Object.entries(sp)) for (const t of Object.keys(map)) must(tierIds.includes(t), `商店 ${slot} 引用了未知稀有度 ${t}`);
  // 后备强化池：满配后波次奖励 / 首领战利品 / 商店的兜底，必须有至少 3 张可重复拿的卡，且数值合法
  const bo = economy.boosts;
  must(bo && Array.isArray(bo.items) && bo.items.length >= 3, '后备强化池至少需要 3 张卡（保证满配后三选一仍有得选）');
  const unbounded = bo.items.filter((x) => x.id !== 'heavy_cooldown');
  must(unbounded.length >= 3, '后备强化池除有层数上限的卡外，至少还要有 3 张可无限重复的卡');
  for (const b of bo.items) {
    must(typeof b.id === 'string' && typeof b.name === 'string' && typeof b.desc === 'string', '后备强化卡缺少 id/名称/说明');
    must(['purple', 'orange'].includes(b.tier), `后备强化 ${b.name} 的稀有度应为紫或橙`);
  }
  must(bo.damagePctPerStack > 0 && bo.damagePctPerStack <= 20, '军械精研每层增伤应在合理区间');
  must(bo.heavyCdPctPerStack > 0 && bo.heavyCdMaxStacks >= 1 && bo.heavyCdMinMult > 0 && bo.heavyCdMinMult < 1, '极速整备的冷却参数应合法（有下限，不会归零）');
  must(bo.shopPriceByTier && bo.shopPriceByTier.purple > 0 && bo.shopPriceByTier.orange > bo.shopPriceByTier.purple, '后备强化在商店的售价应随稀有度递增');
}

must(!economy.carryItems || Object.keys(economy.carryItems).length === 0, '城墙清算移除后不应再有封存毁灭等带出道具');
must(!('systemMods' in economy.meta) && !('systemMods' in economy.basePool), '城墙清算移除后不应再有毁灭协议配置');

const buffIds = economy.meta.buffs.map((b) => b.id);
must(economy.meta.buffs.length === 3, '守城根基应为 3 条');
must(economy.meta.contracts.maxLevel === 5, '围城契约最高应为 5 级');
for (const b of economy.meta.buffs) {
  must(b.levels.length === 3 && b.costs.length === 3, `${b.name} 应为 3 级、每级有价格`);
  must(b.levels.every((v, i) => i === 0 || v > b.levels[i - 1]), `${b.name} 的等级数值应递增`);
  must(b.costs.every((v, i) => i === 0 || v > b.costs[i - 1]), `${b.name} 的价格应递增`);
  must(b.stat !== 'startingCharges' && !('startingCharges' in b) && b.stat !== 'startingChargeKills', `${b.name} 不应保留城墙清算相关增益`);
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
must(waves.actCount === 5 && waves.wavesPerAct === 3, '波次数据应声明 actCount=5、wavesPerAct=3');
must(waves.acts.length === 5 && waves.acts.every((a) => a.waves.length === waves.wavesPerAct), '每幕波数应与 wavesPerAct 一致');
must(waves.acts.length === 5 && allWaves.length === 15, '应为 5 幕 × 3 波');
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
  must(hasBoss === (w.wave % 3 === 0), `第 ${w.wave} 波首领出现不符合每幕末波`);
  bossKills += keys.filter((k) => enemies.types.find((e) => e.id === k).tier === 'boss').reduce((n, k) => n + w.mix[k], 0);
  totalSpawn += w.spawnCount;
  totalSeconds += w.durationSec;
});

// 波次驱动与五幕规则：每幕规则齐全、每波有考点、首领时点与残兵并入窗口
must(waves.bossAtPct > 0 && waves.bossAtPct < 1, '首领入场时点比例应在 0–1 之间');
must(waves.residualCarrySec > 0, '波末残兵并入窗口应为正数');
must(Array.isArray(waves.hpByAct) && waves.hpByAct.length === 5 && waves.hpByAct.every((v) => v > 0), '每幕血量倍率 hpByAct 应为 5 个正数');
for (let i = 1; i < waves.hpByAct.length; i++) {
  must(waves.hpByAct[i] > waves.hpByAct[i - 1], '每幕血量倍率 hpByAct 应逐幕递增');
}
// 首领实际血量（基础 × DEMO_HP 2.2 × 波次倍率）应逐幕递增，且后三幕控制在合理区间（避免收尾集火拖沓）
{
  const bossByWave = [
    [3, 'butcher'],
    [6, 'hive'],
    [9, 'colossus'],
    [12, 'pontifex'],
    [15, 'wellspring'],
  ];
  const perAct = waves.wavesPerAct || 3;
  const effs = bossByWave.map(([wave, id]) => {
    const def = enemies.types.find((e) => e.id === id);
    const actIdx = Math.min(waves.hpByAct.length - 1, Math.floor((wave - 1) / perAct));
    const within = (wave - 1) % perAct;
    const mult = waves.hpByAct[actIdx] + waves.hpPerWaveInAct * within;
    return def.hp * 2.2 * mult;
  });
  for (let i = 1; i < effs.length; i++) must(effs[i] > effs[i - 1], `首领实际血量应逐幕递增（第 ${i} 个为 ${effs[i].toFixed(0)}）`);
  must(effs[2] <= 6500 && effs[3] <= 7000 && effs[4] <= 9000, `后三幕首领实际血量应受控（当前 ${effs.slice(2).map((v) => Math.round(v)).join('/')}）`);
}
must(typeof waves.hpPerWaveInAct === 'number' && waves.hpPerWaveInAct >= 0, '幕内逐波血量成长 hpPerWaveInAct 应为非负数');
must(typeof waves.countPerWave === 'number' && waves.countPerWave === 0, '15 波基础 spawnCount 已含锯齿曲线，countPerWave 应为 0（防双重成长）');
for (const a of waves.acts) {
  const r = a.rule;
  must(Boolean(r) && typeof r.name === 'string' && typeof r.note === 'string' && r.note.length > 0, `第 ${a.act} 幕缺少规则说明`);
  must(['none', 'acid_rain', 'hive', 'inferno', 'dawn'].includes(r.id), `第 ${a.act} 幕规则 id 非法`);
  must(r.burnDpsMult > 0 && r.spitterIntervalMult > 0 && r.breachHoldSec > 0, `第 ${a.act} 幕规则数值非法`);
  must(!('maxCharges' in r), `第 ${a.act} 幕不应再设置城墙清算上限`);
  for (const w of a.waves) must(typeof w.note === 'string' && w.note.length > 0, `第 ${w.wave} 波缺少考点说明`);
}
const r1 = waves.acts[0].rule;
const r2 = waves.acts[1].rule;
const r3 = waves.acts[2].rule;
const r4 = waves.acts[3].rule;
const r5 = waves.acts[4].rule;
must(r1.id === 'none' && r1.burnDpsMult === 1 && r1.spitterIntervalMult === 1 && r1.breachHoldSec === 5, '第一幕应为标准规则');
must(r2.id === 'acid_rain' && r2.burnDpsMult === 1.5 && r2.spitterIntervalMult === 0.8, '第二幕酸雨应使燃烧 ×1.5、喷吐者停用间隔 ×0.8');
must(r3.id === 'hive' && r3.breachHoldSec === 4, '第三幕母巢应使失守判定 4 秒');
must(r4.id === 'inferno' && r4.burnDpsMult === 2.0 && r4.spitterIntervalMult === 0.7 && r4.breachHoldSec === 5, '第四幕燎原应使燃烧 ×2、腐蚀间隔 ×0.7、失守回 5 秒');
must(r5.id === 'dawn' && r5.burnDpsMult === 2.0 && r5.spitterIntervalMult === 1.3 && r5.breachHoldSec === 3.5, '第五幕破晓应使燃烧 ×2、喷吐变钝 ×1.3、失守 3.5 秒');

const paletteKeys = ['background', 'zombie', 'structure', 'weapon', 'gunmetal', 'brass', 'rarity', 'items', 'blood', 'ui', 'flash', 'bloodFx'];
for (const k of paletteKeys) must(k in palette, `色板缺少 ${k}`);
for (const k of ['blue', 'purple', 'orange']) must(Array.isArray(palette.rarity[k]) && palette.rarity[k].length >= 2, `稀有度色板缺少 ${k}`);
for (const k of ['dark', 'mid', 'bright', 'mist']) must(palette.blood[k], `血色缺少 ${k}`);
for (const k of ['gauge', 'gaugeDim', 'gaugeTrack']) must(palette.ui[k], `HUD 血量条缺少 ${k}`);
must(palette.items.medkit[0] === '#f2eee4' && palette.items.medkit[1] === '#c8323f', '血包应为白底红十字');
must(Array.isArray(palette.items.shield) && palette.items.shield.length >= 2, '盾牌应为自然语义配色');
must(Array.isArray(palette.items.formation) && palette.items.formation.length === 3, '阵型按钮应为低饱和钢蓝三阶配色');
must(palette.bloodFx.particleCap === 3600, '血液粒子上限应为 3600');
must(palette.bloodFx.mistPerKill === 3 && palette.bloodFx.sprayPerKill === 2, '每只血粒系数应为 3 / 2');
must(palette.bloodFx.globPerKill === 0.6 && palette.bloodFx.streakPerKill === 1, '大血块与血线系数应为 0.6 / 1');
must(palette.bloodFx.burstParticleMax === 900, '单次爆炸血液粒子封顶应为 900');
const bpx = palette.bloodFx.particlePx;
must(
  bpx && bpx.mist[0] === 20 && bpx.spray[1] === 68 && bpx.glob[1] === 108 && bpx.streak[1] === 36 && bpx.stain[1] === 84,
  '血粒像素尺寸应为 血雾 20–46 / 飞溅 22–68 / 大血块 54–108 / 血线 18–36 / 溅痕 20–84',
);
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

// 预算示例：一局通关、总击杀约等于出怪总数、击杀 5 个首领（阶梯血晶 3/5/7/10/15 按序累加）
const c = economy.crystal.parts;
must(Array.isArray(c.perBossKill) && c.perBossKill.join(',') === '3,5,7,10,15', '首领血晶阶梯应为 3/5/7/10/15');
must(c.perBossKill.reduce((n, v) => n + v, 0) === 40, '5 个首领的阶梯血晶合计应为 40');
const tierBoss = Array.isArray(c.perBossKill) ? c.perBossKill : [c.perBossKill];
let bossPartSum = 0;
for (let i = 0; i < bossKills; i++) bossPartSum += tierBoss[Math.min(i, tierBoss.length - 1)];
const winCrystal = Math.floor(15 * c.perWaveCleared + Math.floor(totalSpawn / 100) * c.per100Kills + bossPartSum + c.victoryBonus);
const buffTotal = economy.meta.buffs.reduce((n, b) => n + b.costs.reduce((a, v) => a + v, 0), 0);
const blueprintTotal = blueprints.reduce((n, x) => n + x.cost, 0);
const perkTotal = economy.meta.perks.reduce((n, x) => n + x.cost, 0);
const metaTotal = blueprintTotal + buffTotal + perkTotal;
const metaItems = blueprints.length + economy.meta.buffs.length * 3 + economy.meta.perks.length;

if (errors.length) {
  console.error(`数据校验失败（${errors.length} 项）：`);
  for (const e of errors) console.error(`- ${e}`);
  process.exit(1);
}
console.log(`几何：${width}×${height}，墙高 ${layout.wall.height}（占高 ${Math.round((layout.wall.height / height) * 100)}%），尸山 ${pile.angleDegrees}° 最多 ${pile.maxZombies} 格（${pile.cellWidth}×${pile.cellHeight}），槽位 武器位 ${slotByTier.normal.count} / 重器位 ${slotByTier.special.count}`);
console.log(`武器：${weaponIds.length} 种（持续 6 / 绝境武器 3：${blueprints.map((x) => x.name).join(' → ')}），改装 ${modIds.length} 条，绝境武器冷却 ${weaponById.missile.cooldown}/${weaponById.metalstorm.cooldown}/${weaponById.lasercannon.cooldown} 秒，射程 武器完整圆形 ${rg.normal} / 绝境武器射程全屏（导弹六联装 ${weaponById.missile.salvo} 枚、单枚爆炸半径 ${weaponById.missile.kill.radius}）/ 迫击炮完整环形内径 ${rg.mortarMin}`);
console.log(`敌人：${enemyIds.length} 种（首领 5），15 波基础出怪 ${totalSpawn} 只，纯出怪 ${totalSeconds} 秒，每幕血量倍率 ${waves.hpByAct.join('/')}×（幕内 +${Math.round(waves.hpPerWaveInAct * 100)}%/波）、出怪成长 +${Math.round(waves.countPerWave * 100)}%/波`);
console.log(`预算：通关结算示例 ${winCrystal} 血晶；局外 ${metaItems} 项共 ${metaTotal} 血晶（重器蓝图 ${blueprintTotal} / 增益 ${buffTotal} / 暗牌 ${perkTotal}）`);
const tierCount = (arr) => arr.reduce((n, x) => { n[x.tier] = (n[x.tier] || 0) + 1; return n; }, {});
const wTiers = tierCount(weapons.weapons);
const mTiers = tierCount(weapons.mods);
console.log(`稀有度：武器 蓝 ${wTiers.blue} / 橙 ${wTiers.orange}；改装 蓝 ${mTiers.blue} / 紫 ${mTiers.purple} / 橙 ${mTiers.orange}；三选一改装位按幕权重 橙 ${rarity.modSlot.byAct.map((r) => r.orange + '%').join('/')}；橙保底 ${rarity.pity.orange.afterNonOrangeOffers} 张、紫保底连续 ${rarity.pity.purple.afterAllBlueDrafts} 次全蓝；全局 buff 橙、仅前四幕首领战利品 ${rarity.globalBuffs.chancePct}/${rarity.globalBuffs.secondChancePct}/${rarity.globalBuffs.thirdChancePct}/${rarity.globalBuffs.fourthChancePct}%`);
console.log('数据校验通过');
