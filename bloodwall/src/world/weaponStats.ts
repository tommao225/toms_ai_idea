import { K, geo, overclockDef, weaponDefs } from './config';
import type { Weapon } from './types';

/**
 * 由武器等级（L1–L3）与已装改装算出当前数值，写入 Weapon 的派生字段。
 * 每次升级、装配改装、新建武器后调用一次，战斗结算只读这些字段。
 */
export function applyWeaponStats(wp: Weapon): void {
  const d = weaponDefs[wp.id];
  const has = (m: string): boolean => wp.mods.includes(m);
  const L = wp.level;
  // 普通武器有各自的射程系数（近距爆发 / 中程通用 / 远程曲射与贯穿），不再统一 6840
  wp.reach = geo.range.normal * (d.rangeFactor ?? 1);
  wp.minRange = wp.id === 'mortar' ? geo.range.mortarMin : 0;
  wp.pierce = 1;
  wp.maxTargets = 1;
  wp.radius = 0;
  wp.salvo = 0;
  wp.rounds = 0;
  wp.burstDur = 0;
  wp.rampMax = 1;
  wp.rampSec = 3;
  wp.knock = 0;
  wp.burnDur = 0;

  switch (wp.id) {
    case 'mg':
      wp.dmg = (d.damage ?? 1.8) * (L >= 2 ? 1.25 : 1);
      wp.cdMax = 1 / ((d.fireRate ?? 12) * (L >= 3 ? 1.3 : 1));
      break;
    case 'shotgun':
      wp.dmg = d.damage ?? 1.7;
      wp.cdMax = 1 / (d.fireRate ?? 1.6);
      wp.pellets = (d.pellets ?? 8) + (L >= 2 ? 2 : 0) + (has('shotgun_drum') ? 4 : 0);
      wp.knock = (d.kill.knockback ?? 108) * K * (L >= 3 ? 2 : 1) * (has('shotgun_drum') ? 1.5 : 1);
      wp.maxTargets = d.kill.maxTargets ?? 4;
      break;
    case 'ciws':
      wp.dmg = d.damage ?? 0.72;
      wp.cdMax = 1 / ((d.fireRate ?? 25) * (L >= 2 ? 1.25 : 1));
      wp.reach = geo.range.normal * (d.rangeFactor ?? 1) * (has('ciws_radar') ? 1.25 : 1);
      break;
    case 'flamer':
      wp.dmg = 0;
      wp.dps = d.dps ?? 16;
      wp.cdMax = 1;
      wp.burnDur = (d.kill.burnSeconds ?? 4) + (L >= 2 ? 1 : 0) + (has('flamer_pressure') ? 1 : 0);
      wp.reach =
        geo.range.normal * (d.rangeFactor ?? 1) * (has('flamer_pressure') ? 1.2 : 1) * (L >= 3 ? 1.2 : 1);
      wp.maxTargets = d.kill.maxTargets ?? 3;
      break;
    case 'mortar':
      wp.dmg = d.damage ?? 22;
      wp.cdMax = (d.cooldown ?? 2.8) * (L >= 3 ? 0.75 : 1);
      wp.radius = (d.kill.radius ?? 972) * K * (L >= 2 ? 1.2 : 1);
      break;
    case 'laser':
      wp.dmg = 0;
      wp.dps = d.dps ?? 11;
      wp.cdMax = 1;
      wp.rampMax = (d.rampMax ?? 2) * (L >= 3 ? 1.5 : 1) * (has('laser_core') ? 1.5 : 1);
      wp.rampSec = (d.rampSeconds ?? 3) / (has('laser_core') ? 1.5 : 1);
      wp.pierce = (d.kill.pierce ?? 3) + (L >= 2 ? 1 : 0) + (has('laser_focus') ? 2 : 0);
      break;
    case 'missile':
      wp.dmg = d.damage ?? 40;
      wp.radius = (d.kill.radius ?? 2880) * K;
      wp.salvo = (d.salvo ?? 6) + (L >= 2 ? 2 : 0);
      wp.cdMax = (d.cooldown ?? 45) * (L >= 3 ? 0.8 : 1) * (has('missile_quick') ? 0.75 : 1);
      break;
    case 'metalstorm':
      wp.dmg = d.damage ?? 4;
      wp.rounds = Math.round((d.burstRounds ?? 1200) * (L >= 2 ? 1.25 : 1) * (has('metalstorm_belt') ? 1.5 : 1));
      wp.burstDur = (d.burstSeconds ?? 4) * (has('metalstorm_belt') ? 1.5 : 1);
      wp.cdMax = (d.cooldown ?? 30) * (L >= 3 ? 0.75 : 1);
      break;
    case 'lasercannon':
      wp.dps = (d.dps ?? 90) * (L >= 2 ? 1.15 : 1) * (has('lasercannon_focus') ? 1.4 : 1);
      wp.cdMax = (d.cooldown ?? 60) * (L >= 3 ? 0.75 : 1);
      break;
    default:
      wp.dmg = d.damage ?? 1;
      wp.cdMax = d.cooldown ?? 1;
  }
  // 超频（满级后用废料继续强化）：每层 +10% 伤害（喷火塔/激光塔为持续伤害）
  const oc = wp.overclock ?? 0;
  if (oc > 0) {
    const mult = 1 + (overclockDef.damagePct / 100) * oc;
    wp.dmg *= mult;
    wp.dps *= mult;
  }
  if (wp.heavy) {
    wp.reach = geo.range.special;
    wp.minRange = 0;
  }
  wp.cd = Math.min(wp.cd, wp.cdMax);
}
