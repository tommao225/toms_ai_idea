import { b, sway, BONE, BONE_D, BLOOD_D, BLOOD_M, GOLD, GOLD_L, type G } from './bossInk';

/** 尸语枢机：枯瘦长袍；冠冕立在头上，双臂等长接肩垂落，长指从手掌连续伸出 */
export function drawPontifex(g: G, f: number, climb: boolean): void {
  const W = g.canvas.width;
  const H = g.canvas.height;
  const s = sway(f) * 0.008;
  const armLift = climb ? 0.03 : 0;
  const SK0 = '#3c3a36';
  const SK1 = '#575149';
  const SK2 = '#736b5f';
  const ROBE = '#33251f';
  const ROBE_L = '#4d2f2a';
  const EYE = '#d8c05a';
  // 长袍：从肩腰一路垂到地面，下摆外扩并长出根须状袍角
  b(g, W, H, 0.34, 0.32, 0.66, 0.60, ROBE);
  b(g, W, H, 0.38, 0.32, 0.62, 0.56, ROBE_L);
  b(g, W, H, 0.28, 0.56 + s, 0.72, 0.82 + s, ROBE);
  b(g, W, H, 0.32, 0.56 + s, 0.68, 0.78 + s, ROBE_L);
  b(g, W, H, 0.20, 0.80 + s, 0.80, 0.95 + s, ROBE);
  b(g, W, H, 0.24, 0.80 + s, 0.76, 0.91 + s, ROBE_L);
  b(g, W, H, 0.18, 0.93 + s, 0.34, 0.995 + s, ROBE);
  b(g, W, H, 0.36, 0.94, 0.46, 0.995, ROBE);
  b(g, W, H, 0.54, 0.94, 0.64, 0.995, ROBE);
  b(g, W, H, 0.66, 0.93 - s, 0.82, 0.995 - s, ROBE);
  // 肩披与肋骨胸甲
  b(g, W, H, 0.24, 0.28, 0.36, 0.39, SK1);
  b(g, W, H, 0.64, 0.28, 0.76, 0.39, SK1);
  b(g, W, H, 0.32, 0.28, 0.68, 0.46, SK0);
  b(g, W, H, 0.35, 0.29, 0.65, 0.43, SK1);
  b(g, W, H, 0.38, 0.32, 0.62, 0.34, SK2);
  b(g, W, H, 0.38, 0.36, 0.62, 0.375, BONE_D);
  b(g, W, H, 0.38, 0.40, 0.62, 0.415, BONE_D);
  // 颈与头
  b(g, W, H, 0.44, 0.25, 0.54, 0.33, SK0);
  b(g, W, H, 0.39, 0.13, 0.58, 0.28, SK0);
  b(g, W, H, 0.41, 0.14, 0.56, 0.26, SK1);
  b(g, W, H, 0.42, 0.19, 0.47, 0.22, EYE);
  b(g, W, H, 0.50, 0.19, 0.55, 0.22, EYE);
  b(g, W, H, 0.42, 0.23, 0.57, 0.28, SK0);
  b(g, W, H, 0.44, 0.245, 0.53, 0.26, '#d8d3a8');
  // 骸骨冠：底箍压在头顶，短冠刺整体成冠形
  b(g, W, H, 0.37, 0.11, 0.61, 0.15, BONE_D);
  b(g, W, H, 0.38, 0.10, 0.60, 0.12, BONE);
  b(g, W, H, 0.39, 0.04, 0.43, 0.12, BONE);
  b(g, W, H, 0.46, 0.02, 0.50, 0.12, BONE);
  b(g, W, H, 0.52, 0.03, 0.56, 0.12, BONE);
  b(g, W, H, 0.58, 0.05, 0.61, 0.12, BONE_D);
  // 左臂：肩 → 上臂 → 前臂 → 掌 → 长指
  b(g, W, H, 0.22, 0.32, 0.35, 0.40 - armLift, SK1);
  b(g, W, H, 0.10, 0.37 - armLift, 0.23, 0.53 - armLift, SK0);
  b(g, W, H, 0.12, 0.38 - armLift, 0.22, 0.51 - armLift, SK1);
  b(g, W, H, 0.05, 0.51 - armLift, 0.17, 0.69 - armLift, SK0);
  b(g, W, H, 0.07, 0.52 - armLift, 0.16, 0.67 - armLift, SK2);
  b(g, W, H, 0.03, 0.67 - armLift, 0.15, 0.75 - armLift, BONE);
  b(g, W, H, 0.04, 0.75 - armLift, 0.05, 0.83 - armLift, BONE);
  b(g, W, H, 0.07, 0.75 - armLift, 0.08, 0.84 - armLift, BONE);
  b(g, W, H, 0.11, 0.75 - armLift, 0.12, 0.82 - armLift, BONE_D);
  // 右臂：与左臂等长对称
  b(g, W, H, 0.65, 0.32, 0.78, 0.40 - armLift, SK1);
  b(g, W, H, 0.77, 0.37 - armLift, 0.90, 0.53 - armLift, SK0);
  b(g, W, H, 0.78, 0.38 - armLift, 0.88, 0.51 - armLift, SK1);
  b(g, W, H, 0.83, 0.51 - armLift, 0.95, 0.69 - armLift, SK0);
  b(g, W, H, 0.84, 0.52 - armLift, 0.93, 0.67 - armLift, SK2);
  b(g, W, H, 0.85, 0.67 - armLift, 0.97, 0.75 - armLift, BONE);
  b(g, W, H, 0.85, 0.75 - armLift, 0.86, 0.83 - armLift, BONE);
  b(g, W, H, 0.89, 0.75 - armLift, 0.90, 0.84 - armLift, BONE);
  b(g, W, H, 0.93, 0.75 - armLift, 0.94, 0.82 - armLift, BONE_D);
  // 胸前骨串
  b(g, W, H, 0.40, 0.46, 0.43, 0.48, BONE);
  b(g, W, H, 0.45, 0.50, 0.48, 0.52, BONE);
  b(g, W, H, 0.40, 0.54, 0.43, 0.56, BONE);
}

/** 血墙本源：上半身从墙体里长出；头冠、双肩、双臂与墙基连续相接，柱子手臂左右等长 */
export function drawWellspring(g: G, f: number, climb: boolean): void {
  const W = g.canvas.width;
  const H = g.canvas.height;
  const s = sway(f) * 0.006;
  const armLift = climb ? 0.03 : 0;
  const SK0 = '#342e2b';
  const SK1 = '#4c423b';
  const SK2 = '#695c51';
  const WALL = '#2c2623';
  const WALL_L = '#463c35';
  const pulse = f % 2 === 0 ? GOLD : '#c8943e';
  // 墙基：下宽上窄、带砖缝与城垛缺口，托住半身
  b(g, W, H, 0.10, 0.66, 0.90, 0.985, WALL);
  b(g, W, H, 0.14, 0.68, 0.86, 0.95, WALL_L);
  b(g, W, H, 0.08, 0.92, 0.24, 0.995, WALL);
  b(g, W, H, 0.32, 0.94, 0.44, 0.995, WALL);
  b(g, W, H, 0.56, 0.94, 0.68, 0.995, WALL);
  b(g, W, H, 0.76, 0.92, 0.92, 0.995, WALL);
  b(g, W, H, 0.10, 0.74, 0.90, 0.752, '#241f1d');
  b(g, W, H, 0.12, 0.83, 0.88, 0.842, '#241f1d');
  b(g, W, H, 0.34, 0.68, 0.36, 0.94, '#241f1d');
  b(g, W, H, 0.64, 0.68, 0.66, 0.94, '#241f1d');
  // 墙肩与上身躯干：从墙里向上连续收束
  b(g, W, H, 0.16, 0.56 + s, 0.84, 0.72 + s, SK0);
  b(g, W, H, 0.22, 0.56 + s, 0.78, 0.70 + s, SK1);
  b(g, W, H, 0.22, 0.36, 0.78, 0.62, SK0);
  b(g, W, H, 0.26, 0.36, 0.74, 0.60, SK1);
  b(g, W, H, 0.18, 0.30, 0.84, 0.44, SK1);
  b(g, W, H, 0.22, 0.32, 0.78, 0.40, SK2);
  // 胸口源核与向墙基延伸的血脉（与墙相连）
  b(g, W, H, 0.40, 0.40, 0.60, 0.56, '#3a1c1c');
  b(g, W, H, 0.43, 0.42, 0.57, 0.53, pulse);
  b(g, W, H, 0.47, 0.44, 0.53, 0.48, GOLD_L);
  b(g, W, H, 0.42, 0.54, 0.46, 0.72, BLOOD_D);
  b(g, W, H, 0.54, 0.54, 0.58, 0.72, BLOOD_D);
  b(g, W, H, 0.49, 0.56, 0.51, 0.70, BLOOD_M);
  // 颈与头
  b(g, W, H, 0.44, 0.25, 0.56, 0.34, SK0);
  b(g, W, H, 0.36, 0.09, 0.60, 0.26, SK0);
  b(g, W, H, 0.38, 0.10, 0.58, 0.24, SK1);
  b(g, W, H, 0.40, 0.16, 0.45, 0.20, GOLD_L);
  b(g, W, H, 0.51, 0.16, 0.56, 0.20, GOLD_L);
  b(g, W, H, 0.40, 0.21, 0.56, 0.24, SK0);
  b(g, W, H, 0.42, 0.225, 0.52, 0.24, '#d8d3a8');
  // 血冠：底箍压头，冠刺与头一体
  b(g, W, H, 0.34, 0.07, 0.62, 0.11, BONE_D);
  b(g, W, H, 0.36, 0.06, 0.60, 0.08, BONE);
  b(g, W, H, 0.32, 0.00, 0.36, 0.08, BLOOD_D);
  b(g, W, H, 0.40, 0.01, 0.44, 0.08, BLOOD_D);
  b(g, W, H, 0.48, 0.00, 0.52, 0.08, BLOOD_D);
  b(g, W, H, 0.56, 0.01, 0.60, 0.08, BLOOD_D);
  b(g, W, H, 0.64, 0.02, 0.68, 0.08, BLOOD_M);
  // 柱状双臂：肩 → 上臂 → 肘环 → 前臂 → 拳，左右等长
  b(g, W, H, 0.06, 0.26 - armLift, 0.22, 0.42 - armLift, SK1);
  b(g, W, H, 0.08, 0.27 - armLift, 0.20, 0.36 - armLift, SK2);
  b(g, W, H, 0.04, 0.40 - armLift, 0.19, 0.62 - armLift, SK0);
  b(g, W, H, 0.06, 0.42 - armLift, 0.17, 0.60 - armLift, SK2);
  b(g, W, H, 0.03, 0.59 - armLift, 0.20, 0.66 - armLift, SK1);
  b(g, W, H, 0.04, 0.64 - armLift, 0.19, 0.84 - armLift, SK0);
  b(g, W, H, 0.06, 0.66 - armLift, 0.17, 0.82 - armLift, SK2);
  b(g, W, H, 0.02, 0.82 - armLift, 0.21, 0.94 - armLift, SK1);
  b(g, W, H, 0.04, 0.84 - armLift, 0.19, 0.90 - armLift, SK2);
  b(g, W, H, 0.78, 0.26 + armLift, 0.94, 0.42 + armLift, SK1);
  b(g, W, H, 0.80, 0.27 + armLift, 0.92, 0.36 + armLift, SK2);
  b(g, W, H, 0.81, 0.40 + armLift, 0.96, 0.62 + armLift, SK0);
  b(g, W, H, 0.83, 0.42 + armLift, 0.94, 0.60 + armLift, SK2);
  b(g, W, H, 0.80, 0.59 + armLift, 0.97, 0.66 + armLift, SK1);
  b(g, W, H, 0.81, 0.64 + armLift, 0.96, 0.84 + armLift, SK0);
  b(g, W, H, 0.83, 0.66 + armLift, 0.94, 0.82 + armLift, SK2);
  b(g, W, H, 0.79, 0.82 + armLift, 0.98, 0.94 + armLift, SK1);
  b(g, W, H, 0.81, 0.84 + armLift, 0.96, 0.90 + armLift, SK2);
  // 臂上缠裹的血纹
  b(g, W, H, 0.08, 0.58 - armLift, 0.17, 0.60 - armLift, BLOOD_D);
  b(g, W, H, 0.84, 0.58 + armLift, 0.93, 0.60 + armLift, BLOOD_D);
}
