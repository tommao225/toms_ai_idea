import { PILE_CELL_HP, geo } from './config';

/** 坍塌时从一格滑到另一格的尸体，渲染层拿去做翻滚动画 */
export interface PileMove {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * 45° 尸山：heights[i] 是第 i 列（贴着外墙，向右递增）堆的格数，实心柱体。
 * 稳定条件：相邻列高差 ≤ 1，且 h[i] ≤ maxHeight - i；墙（第 0 列左侧）提供支撑。
 * 加体积时从靠墙一侧加；被打掉一部分后由 settle() 把多出来的格逐格滑向低处，形成塌方。
 * 满堆时 heights[i] = 32 - i，共 528 格。
 */
export class Pile {
  readonly heights = new Uint16Array(geo.maxCols);
  /** 每列顶格的剩余血量；顶格被打掉后重置 */
  readonly topHp = new Float32Array(geo.maxCols);
  volume = 0;
  /** 每次高度变化后自增，渲染层用它判断缓存的尸山图层是否要重画 */
  version = 0;
  /** 本次改动产生的滑落；由 World 取走生成翻滚尸体后毁灭 */
  moves: PileMove[] = [];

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

  addCell(): boolean {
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
    this.heights[col]++;
    this.topHp[col] = PILE_CELL_HP;
    this.volume++;
    this.settle();
    this.version++;
    return true;
  }

  addMass(cells: number): number {
    let added = 0;
    for (let n = 0; n < cells; n++) {
      if (!this.addCell()) break;
      added++;
    }
    return added;
  }

  private slide(from: number, to: number): void {
    const rowFrom = this.heights[from] - 1;
    const rowTo = this.heights[to];
    // 滑落的尸体是“原顶格”本身，已吃掉的伤害跟着它一起走，不能在新位置回满血
    const movingHp = this.topHp[from] > 0 ? this.topHp[from] : PILE_CELL_HP;
    this.heights[from]--;
    this.heights[to]++;
    this.topHp[from] = this.heights[from] > 0 ? PILE_CELL_HP : 0;
    this.topHp[to] = movingHp;
    this.moves.push({
      x0: this.columnX(from),
      y0: this.cellY(rowFrom),
      x1: this.columnX(to),
      y1: this.cellY(rowTo),
    });
  }

  /**
   * 塌方：反复把高出邻列 1 格以上的格滑向低处（优先滑向靠墙侧，那里有墙挡着能重新堆起来），
   * 直到每对相邻列高差 ≤ 1。
   */
  private settle(maxPasses = 500): void {
    for (let pass = 0; pass < maxPasses; pass++) {
      let moved = false;
      for (let i = 0; i < geo.maxCols; i++) {
        const h = this.heights[i];
        if (h <= 1) continue;
        if (i > 0 && h > this.heights[i - 1] + 1 && this.heights[i - 1] < this.cap(i - 1)) {
          this.slide(i, i - 1);
          moved = true;
          continue;
        }
        if (i < geo.maxCols - 1 && h > this.heights[i + 1] + 1 && this.heights[i + 1] < this.cap(i + 1)) {
          this.slide(i, i + 1);
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  /** 从某列顶部打掉一格，返回是否真的掉了；相邻列超出 45° 时由 settle() 补滑 */
  popCell(col: number): boolean {
    if (this.heights[col] === 0) return false;
    const row = this.heights[col] - 1;
    this.heights[col]--;
    this.volume--;
    this.topHp[col] = this.heights[col] > 0 ? PILE_CELL_HP : 0;
    this.version++;
    // 顶格被削掉后，相邻列可能站不住而滑一格
    const left = col > 0 ? this.heights[col - 1] - this.heights[col] : 0;
    const right = col < geo.maxCols - 1 ? this.heights[col + 1] - this.heights[col] : 0;
    if (left > 1 || right > 1) {
      this.settle();
    }
    return true;
  }

  /** 某列顶格受到伤害；打空会连续掉格，返回掉了几格 */
  damageTop(col: number, dmg: number): number {
    if (this.heights[col] === 0) return 0;
    let left = dmg;
    let popped = 0;
    while (left > 0 && this.heights[col] > 0) {
      const hp = this.topHp[col] || PILE_CELL_HP;
      if (left >= hp) {
        left -= hp;
        this.popCell(col);
        popped++;
      } else {
        this.topHp[col] = hp - left;
        left = 0;
      }
    }
    return popped;
  }

  /**
   * 爆炸：把圆心半径内、柱体里的格子真的挖掉（不只是削顶），柱子剩下的部分原地落下去，
   * 然后 settle() 让上方和两侧的尸堆塌进坑里。返回被炸掉的格数。
   */
  blast(cx: number, cy: number, radius: number, dmg: number): number {
    const r2 = radius * radius;
    const rng = Math.min(geo.maxCols, Math.ceil(radius / geo.cell) + 1);
    const centerCol = Math.floor((cx - geo.wallOuterX) / geo.cell);
    const power = dmg / PILE_CELL_HP;
    const whole = Math.floor(power);
    const frac = power - whole;
    let popped = 0;
    const colLo = Math.max(0, centerCol - rng);
    const colHi = Math.min(geo.maxCols - 1, centerCol + rng);
    let touched = false;
    // 先横向算每列在圆内、且在柱体内的格子数
    for (let col = colLo; col <= colHi; col++) {
      const h = this.heights[col];
      if (h === 0) continue;
      const dx = this.columnX(col) - cx;
      if (Math.abs(dx) > radius) continue;
      const ry = Math.sqrt(Math.max(0, r2 - dx * dx));
      // 圆内格子的行区间（行中心落在 [cy-ry, cy+ry] 内）
      const rowLo = Math.max(0, Math.ceil((geo.groundY - (cy + ry)) / geo.cell - 0.5));
      const rowHi = Math.min(h - 1, Math.floor((geo.groundY - (cy - ry)) / geo.cell - 0.5));
      const inCircle = rowHi - rowLo + 1;
      if (inCircle <= 0) continue;
      let kill = Math.min(inCircle, whole + (Math.random() < frac ? 1 : 0));
      if (kill <= 0 && rowHi === h - 1) {
        // 只擦到顶格：按普通伤害扣血
        const take = Math.min(this.topHp[col] || PILE_CELL_HP, dmg);
        this.topHp[col] = (this.topHp[col] || PILE_CELL_HP) - take;
        if (this.topHp[col] <= 0) kill = 1;
      }
      if (kill <= 0) continue;
      const before = this.heights[col];
      this.heights[col] = before - kill;
      this.volume -= kill;
      popped += kill;
      this.topHp[col] = this.heights[col] > 0 ? PILE_CELL_HP : 0;
      // 被掏空后，坑口上方的尸体往下掉，给几格翻滚动画
      for (let k = 0; k < Math.min(3, kill); k++) {
        this.moves.push({
          x0: this.columnX(col) + (Math.random() - 0.5) * 10,
          y0: this.cellY(before - 1 - k),
          x1: this.columnX(col) + (Math.random() - 0.5) * 12,
          y1: this.cellY(Math.max(0, before - 1 - kill - k)),
        });
      }
      // 炸飞的尸体：朝外抛出去，落在坡面或地面
      const fly = Math.min(kill, 3);
      for (let k = 0; k < fly; k++) {
        const sx = this.columnX(col) + (Math.random() - 0.5) * 14;
        const sy = Math.min(geo.groundY - 8, cy) + (Math.random() - 0.5) * 30;
        const lx = Math.min(geo.W - 40, this.columnX(col) + 60 + Math.random() * 210);
        const ly = Math.min(geo.groundY - 8, this.surfaceY(lx) - 6);
        this.moves.push({ x0: sx, y0: sy, x1: lx, y1: ly });
      }
      touched = true;
    }
    if (touched) {
      this.settle();
      this.version++;
    }
    return popped;
  }

  clear(): { cells: number; profile: number[] } {
    const cells = this.volume;
    const profile = Array.from(this.heights);
    this.heights.fill(0);
    this.topHp.fill(0);
    this.volume = 0;
    this.moves.length = 0;
    this.version++;
    return { cells, profile };
  }
}
