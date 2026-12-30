import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeShape, ik, pose } from '../src/render/body.ts';
import { planPlates, stackWidth, PLATE_RADIUS } from '../src/render/plates.ts';
import { PLATE_COLORS } from '../src/render/palette.ts';

const R = { arm: 0.44, leg: 0.48, torso: 0.3, shoulder: 0.22 };

test('杠铃片：按标准配色与重量计算，每侧片重之和正确', () => {
  const kg = (w: number): number => planPlates(w).reduce((s, p) => s + p.kg, 0);
  assert.deepEqual(planPlates(20), []);
  assert.equal(kg(100), 40);
  assert.deepEqual(planPlates(60).map((p) => p.color), [PLATE_COLORS['20']]);
  assert.deepEqual(planPlates(140).map((p) => p.kg), [25, 25, 10], '从大片起装，片数最少');
  assert.deepEqual(planPlates(150).map((p) => p.kg), [25, 25, 15], '大重量出现多种配色');
  assert.equal(PLATE_COLORS['25'], '#d9302c'); assert.equal(PLATE_COLORS['20'], '#2457c5');
  assert.equal(PLATE_COLORS['15'], '#e9b81f'); assert.equal(PLATE_COLORS['10'], '#2f9550'); assert.equal(PLATE_COLORS['5'], '#f4f4f4');
  for (let w = 22.5; w <= 420; w += 2.5) assert.equal(Math.round(kg(w) * 2 + 20), Math.round(w), `每侧重 ${w}`);
  assert.equal(planPlates(60)[0].r * PLATE_RADIUS, PLATE_RADIUS, '25kg 标准片直径决定离地高度');
  assert.ok(stackWidth(planPlates(400)) > stackWidth(planPlates(100)), '越重片堆越宽');
});

test('体型：体重相同肌肉不同围度不同，体重增加腰腹增加', () => {
  const lean = computeShape(R, 175, 67, 20);
  const fat = computeShape(R, 175, 98, 20);
  const big = computeShape(R, 175, 98, 88);
  assert.ok(fat.belly > big.belly && big.belly > lean.belly, '腰腹随体脂增加');
  assert.ok(big.uArm > fat.uArm && fat.uArm > lean.uArm, '手臂围度随肌肉增加');
  assert.ok(big.cut > 0.5 && fat.cut === 0, '只有低体脂高肌肉才有线条');
  assert.ok(fat.fat > 0.9 && big.fat < 0.6, '同样体重，肌肉高体脂低');
  assert.ok(computeShape(R, 200, 90, 50).hipY > 0.4, '身高只影响绝对尺寸，比例不变');
});

test('姿态：锁定站直、最低点到位、杠铃位置符合举法', () => {
  const s = computeShape(R, 175, 90, 60);
  for (const kind of ['S', 'D', 'B'] as const) {
    const top = pose(kind, 0, s); const bottom = pose(kind, 1, s);
    if (kind === 'S') {
      assert.ok(top.hip.y > 0.45 && bottom.hip.y < 0.35, '深蹲髋部下降');
      assert.ok(top.bar.y > bottom.bar.y + 0.25, '杠铃随下蹲下降');
    } else if (kind === 'D') {
      assert.ok(Math.abs(bottom.bar.y - 0.128) < 1e-9, '硬拉起始杠铃在地面的标准片高度');
      assert.ok(top.bar.y > 0.35 && top.shoulder.y > 0.7, '硬拉锁定杠铃到大腿');
    } else {
      assert.ok(top.bar.y > bottom.bar.y + 0.2, '卧推杠铃从锁定落到胸口');
      assert.ok(bottom.bar.y < 0.5 && top.bar.y > 0.6);
    }
    for (const L of [top.near, top.far, bottom.near, bottom.far]) {
      assert.ok(L.knee.y > 0.15, '膝盖高于脚踝');
      if (kind !== 'B' && (L === bottom.near || L === bottom.far)) assert.ok(L.knee.x > L.ankle.x + 0.03, '低位时膝盖明显前移');
    }
  }
  assert.ok(pose('idle', 0, s).near.hand.y < pose('idle', 0, s).shoulder.y - 0.3, '待机时手臂下垂');
});

test('反向运动学：中间关节到两端距离等于骨长', () => {
  const a = { x: 0, y: 0 }; const b = { x: 0.3, y: 0.2 };
  const k = ik(a, b, 0.3, 0.25, (p) => p.y);
  assert.ok(Math.abs(Math.hypot(k.x - a.x, k.y - a.y) - 0.3) < 1e-6);
  assert.ok(Math.abs(Math.hypot(k.x - b.x, k.y - b.y) - 0.25) < 1e-6);
  assert.ok(k.y < 0.2, '取值更小的一侧');
});
