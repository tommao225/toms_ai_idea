import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NAMES = ['anthropometry', 'attributes', 'training', 'meet', 'injury', 'cuts', 'events', 'opponents'];
const data = {};
const errors = [];
let checks = 0;

function ok(cond, msg) {
  checks += 1;
  if (!cond) errors.push(msg);
}
function load(name) {
  const text = readFileSync(join(ROOT, 'data', `${name}.json`), 'utf8');
  const parsed = JSON.parse(text);
  ok(parsed && typeof parsed === 'object', `${name}.json 不是对象`);
  data[name] = parsed;
}
function keys(obj, list, label) {
  for (const k of list) ok(Object.hasOwn(obj, k), `${label} 缺字段 ${k}`);
}
function num(v, label) {
  ok(typeof v === 'number' && Number.isFinite(v), `${label} 不是有限数字`);
}

for (const name of NAMES) {
  try { load(name); } catch (e) { errors.push(`${name}.json 解析失败: ${e.message}`); }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const { anthropometry: ant, attributes: att, training: tr, meet, injury, cuts, events, opponents } = data;
const LIFTS = ['S', 'B', 'D'];
ok(JSON.stringify(meet.lifts) === JSON.stringify(LIFTS), 'meet.lifts 必须是 S/B/D');
for (const L of LIFTS) {
  keys(att.base, [L], 'attributes.base');
  keys(att.weights, [L], 'attributes.weights');
  keys(ant.leverage, [L], 'anthropometry.leverage');
  ok(att.weights[L].muscle > 0 && att.weights[L].neural > 0, `weights.${L} 权重应为正`);
}

const RATIOS = ['arm', 'leg', 'torso', 'shoulder'];
keys(ant, ['margin', 'height', 'reference', 'defaultRatios', 'extreme', 'leverage', 'clamp', 'outputBand'], 'anthropometry');
ok(ant.margin > 0 && ant.margin <= 0.02, 'margin 应为「一点点」，不超过 0.02');
ok(ant.clamp.min < ant.outputBand.min && ant.outputBand.max < ant.clamp.max, '输出带应在 clamp 安全网内');
for (const r of RATIOS) {
  keys(ant.extreme, [r], 'extreme');
  num(ant.extreme[r].min, `extreme.${r}.min`);
  num(ant.extreme[r].max, `extreme.${r}.max`);
  num(ant.reference[r], `reference.${r}`);
  ok(ant.extreme[r].min < ant.extreme[r].max, `extreme.${r} 上下限顺序错误`);
  const lo = ant.extreme[r].min - ant.margin;
  const hi = ant.extreme[r].max + ant.margin;
  ok(ant.defaultRatios[r] >= lo && ant.defaultRatios[r] <= hi, `defaultRatios.${r} 越出允许区间`);
}
num(ant.height.min, 'height.min'); num(ant.height.max, 'height.max');
ok(ant.height.default >= ant.height.min && ant.height.default <= ant.height.max, 'height.default 越界');

function leverage(L, ratios) {
  let v = 1;
  for (const [r, coef] of Object.entries(ant.leverage[L])) v += coef * (ratios[r] - ant.reference[r]);
  return Math.min(ant.outputBand.max, Math.max(ant.outputBand.min, Math.min(ant.clamp.max, Math.max(ant.clamp.min, v))));
}
for (const L of LIFTS) {
  ok(leverage(L, ant.defaultRatios) === 1, `${L} 参考比例应得 leverage=1`);
  for (const r of RATIOS) {
    for (const side of ['min', 'max']) {
      const ratios = { ...ant.defaultRatios, [r]: ant.extreme[r][side] + (side === 'max' ? ant.margin : -ant.margin) };
      const v = leverage(L, ratios);
      ok(v >= ant.outputBand.min && v <= ant.outputBand.max, `${L}/${r}/${side} 映射越出输出带: ${v}`);
    }
  }
}
const longArm = { ...ant.defaultRatios, arm: ant.extreme.arm.max };
ok(leverage('B', longArm) < 1, '长臂应让卧推杠杆变差');
ok(leverage('D', longArm) > 1, '长臂应让硬拉杠杆变好');

keys(att, ['base', 'bmi', 'start', 'growth', 'weights', 'techniqueMult', 'readiness', 'readinessMult', 'fatigueClear'], 'attributes');
for (const k of ['muscle', 'neural', 'mobility', 'stability', 'workCapacity', 'fitness', 'fatigue', 'nerves']) {
  ok(typeof att.start[k] === 'number', `attributes.start 缺 ${k}`);
}
ok(att.bmi > 0 && att.techniqueMult.base + att.techniqueMult.per * 20 === 1, '普通人技术系数应为 1');
ok(att.readiness.divisor > 0 && att.readinessMult.base > 0, '就绪度常数应为正');

keys(tr, ['cycleDays', 'taperDays', 'baseTrain', 'mainGain', 'intensity', 'volume', 'assistance', 'diet', 'goals', 'deload', 'taper', 'keyDay', 'extra', 'events'], 'training');
ok(tr.cycleDays > tr.taperDays, '周期天数应大于 taper 天数');
for (const [k, v] of Object.entries(tr.intensity)) {
  keys(v, ['pct', 'stimulus', 'fatigue', 'technique'], `intensity.${k}`);
  ok(v.pct > 0 && v.pct <= 1, `intensity.${k}.pct 应在 0–1`);
}
for (const [k, v] of Object.entries(tr.assistance)) {
  ok(typeof att.start[v.target] === 'number', `assistance.${k}.target 指向未知属性`);
  num(v.gain, `assistance.${k}.gain`);
}
for (const [k, v] of Object.entries(tr.goals)) ok(typeof v.name === 'string', `goals.${k} 缺名称`);
ok(Object.keys(tr.diet).length >= 3, '饮食应至少三档');

keys(meet, ['attemptsPerLift', 'step', 'powerAxis', 'style', 'techFault', 'judges', 'redsToFail', 'grind', 'warmup'], 'meet');
ok(meet.attemptsPerLift === 3, '每项应三次试举');
ok(meet.step === 2.5, '报重步进应为 2.5kg');
ok(meet.judges === 3 && meet.redsToFail === 2, '三裁判两红失败');
ok(meet.powerAxis.easy < meet.powerAxis.grind, '力量轴区间顺序错误');
ok(meet.grind.windowCenter + meet.grind.windowWidth / 2 < meet.grind.maxTicks, '蓄力窗口越出进度上限');
ok(meet.style.safe.fault < meet.style.push.fault, '拼的技术风险应高于稳');
ok(meet.techFault.min < meet.techFault.max, 'techFault 上下限顺序错误');

keys(injury, ['base', 'loadPer', 'fatiguePer', 'ego', 'warmupPer', 'healthFactor', 'recoveryDays'], 'injury');
ok(injury.healthFactor > 0 && injury.healthFactor < 1, '伤病健康系数应在 0–1');
keys(cuts, ['options', 'rehydration', 'weighInHours'], 'cuts');
for (const [k, v] of Object.entries(cuts.options)) {
  ok(v.dehydration >= 0 && v.dehydration < 1 && v.weightLoss >= 0, `cuts.${k} 数值不合理`);
}
ok(cuts.options.none.weightLoss < cuts.options.light.weightLoss && cuts.options.light.weightLoss < cuts.options.hard.weightLoss, '减重幅度应递增');

keys(events, ['weightClasses', 'tiers', 'final', 'gl'], 'events');
let last = 0;
for (const wc of events.weightClasses) {
  ok(wc.max > last, '体重级上限应递增');
  last = wc.max;
}
const tierIds = new Set(events.tiers.map((t) => t.id));
keys(events.final, ['tierId', 'condition', 'title'], 'events.final');
ok(tierIds.has(events.final.tierId), 'final 指向的档位不存在');
ok(events.final.condition === 'rank1', '夺冠条件应可判定为第 1 名');
ok(typeof events.final.title === 'string' && events.final.title.length > 0, 'final 缺冠军称号');
let prevStandard = 0;
for (const t of events.tiers) {
  keys(t, ['id', 'name', 'venue', 'crowd', 'standard', 'pool', 'flightSize', 'qualifiesTo'], `tier ${t.id}`);
  ok(t.standard.base > 0 && t.standard.base > prevStandard, `${t.id} 达标线应为正且逐级抬高`);
  prevStandard = t.standard.base;
  ok(t.qualifiesTo === null || tierIds.has(t.qualifiesTo), `${t.id} 晋级目标不存在`);
  ok(Object.hasOwn(opponents.poolRules, t.pool), `${t.id} 对手池规则不存在`);
  ok(t.flightSize >= 3 && t.flightSize <= 5, `${t.id} 航班人数应在 3–5`);
  ok(t.crowd > 0, `${t.id} 观众数应为正`);
}
const finalTier = events.tiers.find((t) => t.id === events.final.tierId);
ok(finalTier?.qualifiesTo === null, '终局档不应再晋级');
ok(finalTier?.final === true && finalTier.pool === 'legends', '终局档应标记 final 且用全明星池');
let cursor = events.tiers[0].id;
const chain = [cursor];
while (cursor !== null) {
  const cur = events.tiers.find((t) => t.id === cursor);
  cursor = cur?.qualifiesTo ?? null;
  if (cursor !== null) chain.push(cursor);
}
ok(chain.at(-1) === events.final.tierId, '阶梯链末端应是谢菲尔德');
ok(new Set(chain).size === chain.length && chain.length === events.tiers.length, '阶梯链不应有环或漏档');

keys(opponents, ['opponents', 'legends', 'poolRules', 'sources', 'factorBand', 'meetCountGrowthCap'], 'opponents');
ok(opponents.sources.length >= 2, '现实选手名单应带来源');
ok(opponents.opponents.length >= 3, '至少三名虚构对手');
ok(opponents.legends.length >= Math.max(...events.tiers.map((t) => t.flightSize)), '现实选手池应够填满最大航班');
for (const [name, rule] of Object.entries(opponents.poolRules)) {
  ok(typeof rule.legendQuota === 'number', `poolRules.${name} 缺 legendQuota`);
}
const seen = new Set();
for (const [group, list] of [['opponents', opponents.opponents], ['legends', opponents.legends]]) {
  for (const o of list) {
    ok(!seen.has(o.id), `对手 id 重复: ${o.id}`);
    seen.add(o.id);
    keys(o, ['id', 'name', 'trait', 'ratio', 'aggression', 'growth'], `${group}.${o.id}`);
    const sum = LIFTS.reduce((s, L) => s + o.ratio[L], 0);
    ok(Math.abs(sum - 1) < 0.001, `${o.id} 三项比例和应为 1`);
    ok(o.aggression > 0 && o.growth >= 0, `${o.id} 数值不合理`);
    if (group === 'opponents') ok(o.total > 0, `${o.id} 缺绝对总成绩`);
    else {
      keys(o, ['nation', 'standardFactor'], `legends.${o.id}`);
      ok(o.standardFactor >= opponents.factorBand.min && o.standardFactor <= opponents.factorBand.max, `${o.id} 系数越出区间`);
      ok(typeof o.nation === 'string' && o.nation.length > 0, `${o.id} 缺国家/地区`);
    }
  }
}

if (errors.length) {
  console.error(`check-data 失败：${errors.length} 项 / ${checks} 项断言\n` + errors.join('\n'));
  process.exit(1);
}
console.log(`check-data 通过：${NAMES.length} 个数据文件，${checks} 项断言全过`);
