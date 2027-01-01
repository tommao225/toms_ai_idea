import { PILE_CELL_HP, geo } from './config';
import type { EnemyKind } from './config';

/** 尸山里的一个个体：按原僵尸的种类、剩余血量与废料存着，不再是统一血量的格子 */
export interface PileUnit {
  id: number;
  kind: EnemyKind;
  hp: number;
  maxHp: number;
  scrap: number;
  /** 仍留在尸山里的格数（= 原僵尸 mass；被武器打掉/复活时清零） */
  cells: number;
  /** 受击白闪（渲染用） */
  hitFlash: number;
}

/** 失去墙侧支撑、重新站起来活动的僵尸（World 取走转成活动僵尸） */
export interface PileRevival {
  unit: PileUnit;
  col: number;
  row: number;
}

/** 坍塌时从一格滑到另一格的尸体，渲染层拿去做翻滚动画 */
export interface PileMove {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * 45° 尸山：按「一个个小僵尸」堆起来。
 * - columns[col]：从地面往上的个体列表（同一只大体型僵尸可占多格，重复引用同一 PileUnit）；
 * - heights[col] 与 columns[col].length 同步；
 * - 稳定条件：贴墙向左非增（右侧列不能高过左侧列），相邻列高差 ≤ 1（45° 斜边）。
 * - 右侧列高过左侧列时，高出的个体失去墙侧支撑，恢复为活动僵尸（不再留在堆里）。
 */
export class Pile {
  readonly heights = new Uint16Array(geo.maxCols);
  readonly columns: PileUnit[][] = Array.from({ length: geo.maxCols }, () => []);
  volume = 0;
  /** 每次高度变化后自增，渲染层用它判断缓存的尸山图层是否要重画 */
  version = 0;
  /** 本次改动产生的滑落；由 World 取走生成翻滚尸体后毁灭 */
  moves: PileMove[] = [];
  /** 失去支撑、等待 World 恢复成活动僵尸的个体 */
  readonly revived: PileRevival[] = [];
  private nextUnitId = 1;

  columnX(col: number): number {
    return geo.wallOuterX + col * geo.cell + geo.cell / 2;
  }

  cellY(row: number): number {
    return geo.groundY - (row + 0.5) * geo.cell;
  }

  topY(col: number): number {
    return geo.groundY - this.heights[col] * geo.cell;
  }

  cellCountAt(col: number): number {
    return this.heights[col];
  }

  /** 第 col 列允许堆到的最大格数（保证顶面不越过 45° 天花板） */
  cap(col: number): number {
    return col < 0 || col >= geo.maxCols ? 0 : Math.max(0, geo.maxHeight - col);
  }

  /** 最右侧有尸体的列数（底边宽，单位格） */
  baseCols(): number {
    for (let i = geo.maxCols - 1; i >= 0; i--) {
      if (this.heights[i] > 0) return i + 1;
    }
    return 0;
  }

  footX(): number {
    return geo.wallOuterX + this.baseCols() * geo.cell;
  }

  ridgeY(): number {
    return this.topY(0);
  }

  /**
   * 尸山表面在 x 处的高度（脚底所在 y）。
   * 按列顶连线插值：45° 斜面就是一条直线，塌出坑或台阶时会顺着真实轮廓起伏。
   */
  surfaceY(x: number): number {
    if (x >= this.footX()) return geo.groundY;
    const u = Math.max(0, (x - geo.wallOuterX) / geo.cell);
    const c = Math.min(geo.maxCols - 1, Math.floor(u));
    const f = Math.min(1, u - c);
    const hA = this.heights[c];
    const hB = c + 1 < geo.maxCols ? this.heights[c + 1] : 0;
    return geo.groundY - (hA * (1 - f) + hB * f) * geo.cell;
  }

  /** 某格上的个体（越界返回 null） */
  unitAt(col: number, row: number): PileUnit | null {
    if (col < 0 || col >= geo.maxCols) return null;
    return this.columns[col][row] ?? null;
  }

  /** 某列最顶上的个体 */
  topUnit(col: number): PileUnit | null {
    if (col < 0 || col >= geo.maxCols) return null;
    const arr = this.columns[col];
    return arr.length > 0 ? arr[arr.length - 1] : null;
  }

  /** 某列顶格中心（武器瞄准 / 命中特效位置） */
  topCenter(col: number): { x: number; y: number } {
    return { x: this.columnX(col), y: this.topY(col) + geo.cell * 0.4 };
  }

  /** 个体当前在某列某行的中心位置（用于爆炸/点伤定位）；找不到返回 null */
  unitCenter(u: PileUnit): { x: number; y: number; col: number; row: number } | null {
    for (let col = 0; col < geo.maxCols; col++) {
      const arr = this.columns[col];
      for (let row = arr.length - 1; row >= 0; row--) {
        if (arr[row] === u) {
          return { x: this.columnX(col), y: this.cellY(row), col, row };
        }
      }
    }
    return null;
  }

  private pushCell(col: number, unit: PileUnit): void {
    this.columns[col].push(unit);
    this.heights[col] = this.columns[col].length;
    this.volume++;
    unit.cells++;
  }

  /** 尝试把一格加到符合坡度与容量的列上（不触发 settle） */
  private addCell(unit: PileUnit): boolean {
    if (this.volume >= geo.maxZombies) return false;
    let col = -1;
    for (let i = 0; i < geo.maxCols; i++) {
      if (this.heights[i] >= this.cap(i)) continue;
      if (i === 0 || this.heights[i] < this.heights[i - 1]) {
        col = i;
        break;
      }
    }
    if (col < 0) return false;
    this.pushCell(col, unit);
    return true;
  }

  /** 新进来的僵尸压进尸山：按它的 mass 占格，血量/种类/废料原样带入个体 */
  addZombie(
    kind: EnemyKind,
    hp: number,
    maxHp: number,
    scrap: number,
    mass: number,
  ): PileUnit | null {
    const unit: PileUnit = {
      id: this.nextUnitId++,
      kind,
      hp: Math.max(1, hp),
      maxHp: Math.max(1, maxHp),
      scrap,
      cells: 0,
      hitFlash: 0,
    };
    const want = Math.max(1, Math.round(mass));
    for (let i = 0; i < want; i++) {
      if (!this.addCell(unit)) break;
    }
    if (unit.cells <= 0) return null;
    this.settle();
    this.version++;
    return unit;
  }

  /** 壮尸等死亡补堆的肉块：没有废料，血量按尸块折算 */
  addCorpse(kind: EnemyKind, hp: number, maxHp: number, cells: number): PileUnit | null {
    return this.addZombie(kind, hp, maxHp, 0, cells);
  }

  /** 兼容旧调用：按行尸血量的普通尸体补格（不作击杀/废料归属） */
  addMass(cells: number): number {
    if (cells <= 0) return 0;
    const before = this.volume;
    const unit = this.addZombie('walker', PILE_CELL_HP, PILE_CELL_HP, 0, cells);
    if (!unit) return 0;
    return Math.max(0, this.volume - before);
  }

  private slide(from: number, to: number): void {
    const src = this.columns[from];
    if (src.length === 0) return;
    const unit = src.pop()!;
    this.heights[from] = src.length;
    const rowFrom = this.heights[from];
    const rowTo = this.heights[to];
    this.columns[to].push(unit);
    this.heights[to] = this.columns[to].length;
    this.moves.push({
      x0: this.columnX(from),
      y0: this.cellY(rowFrom),
      x1: this.columnX(to),
      y1: this.cellY(rowTo),
    });
  }

  /** 整只个体从尸山移走（被打死或失去支撑复活）；所有属于它的格一起消失 */
  removeUnit(u: PileUnit): void {
    let removed = 0;
    for (let col = 0; col < geo.maxCols; col++) {
      const arr = this.columns[col];
      if (arr.length === 0) continue;
      const next = arr.filter((cell) => cell !== u);
      if (next.length !== arr.length) {
        removed += arr.length - next.length;
        this.columns[col] = next;
        this.heights[col] = next.length;
      }
    }
    if (removed > 0) {
      this.volume = Math.max(0, this.volume - removed);
      u.cells = 0;
    }
  }

  private reviveUnit(u: PileUnit, col: number, row: number): void {
    this.revived.push({ unit: u, col, row });
    this.removeUnit(u);
  }

  /**
   * 塌方与三角形整理：
   * 1. 左侧列比右侧高 2 格以上 → 顶格向右滑落（45° 斜边约束）；
   * 2. 右侧列高过左侧列 → 多出来的个体失去墙侧支撑，恢复为活动僵尸（不再压在堆里）。
   */
  private settle(maxPasses = 600): void {
    for (let pass = 0; pass < maxPasses; pass++) {
      let moved = false;
      for (let i = 0; i < geo.maxCols - 1; i++) {
        let guard = 0;
        while (
          this.heights[i] > this.heights[i + 1] + 1 &&
          this.heights[i + 1] < this.cap(i + 1) &&
          this.columns[i].length > 0 &&
          guard++ < 64
        ) {
          this.slide(i, i + 1);
          moved = true;
        }
      }
      for (let i = 1; i < geo.maxCols; i++) {
        let guard = 0;
        while (this.heights[i] > this.heights[i - 1] && this.columns[i].length > 0 && guard++ < 64) {
          const row = this.heights[i] - 1;
          const unit = this.columns[i][row];
          this.reviveUnit(unit, i, row);
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  /** World 每帧取走待复活的个体 */
  drainRevived(): PileRevival[] {
    const out = this.revived.splice(0, this.revived.length);
    return out;
  }

  /** 重新整理（外部批量改过血量/移除个体后调用）并递增 version */
  reorganize(): void {
    this.settle();
    this.version++;
  }

  /**
   * 按“一圈圆形范围”找出尸山里受影响的个体（同一只多格只算一次）。
   * 圆的度量与活动僵尸一致：个体格子中心落在圆心半径内。
   */
  unitsInCircle(cx: number, cy: number, radius: number): PileUnit[] {
    const seen = new Set<PileUnit>();
    const out: PileUnit[] = [];
    const r = radius + 8;
    for (let col = 0; col < geo.maxCols; col++) {
      const arr = this.columns[col];
      if (arr.length === 0) continue;
      const x = this.columnX(col);
      if (Math.abs(x - cx) > r) continue;
      for (let row = 0; row < arr.length; row++) {
        const y = this.cellY(row);
        if (Math.hypot(x - cx, y - cy) > r) continue;
        const unit = arr[row];
        if (seen.has(unit)) continue;
        seen.add(unit);
        out.push(unit);
      }
    }
    return out;
  }

  /** 某列的个体（自底向上，去重；供范围/渲染查询） */
  unitsInColumn(col: number): PileUnit[] {
    if (col < 0 || col >= geo.maxCols) return [];
    return Array.from(new Set(this.columns[col]));
  }

  clear(): { cells: number; profile: number[] } {
    const cells = this.volume;
    const profile = Array.from(this.heights);
    this.columns.forEach((arr) => {
      arr.length = 0;
    });
    this.heights.fill(0);
    this.volume = 0;
    this.moves.length = 0;
    this.revived.length = 0;
    this.version++;
    return { cells, profile };
  }
}
