# 通用规则库

一套去项目化后的工程纪律：核心规则、按技术面取用的约定、自检清单、子 agent 手册、跨项目教训。目标是**新项目一条命令铺进去就能用**，而不是每开一个项目重抄一遍。

## 快速开始

```bash
# 目标目录必须已存在；默认只补齐，不覆盖已有文件
mkdir -p ~/VSCodeProjects/新项目
./scripts/install.sh ~/VSCodeProjects/新项目

# 先看会写哪些文件
./scripts/install.sh --dry-run ~/VSCodeProjects/新项目

# 确实要覆盖已有同名文件时
./scripts/install.sh --force ~/VSCodeProjects/新项目
```

装完需要人工填四处事实段，另把各文件里的 `<占位>` 按项目替换：

1. `AGENTS.md` 第 1 节：项目是什么、怎么跑。
2. `AGENTS.md` 第 2 节：本项目取值后的硬约束（把 `TODO：` 换成真实约束）。
3. `AGENTS.md` 第 4 节：本项目的最小验证门命令。
4. `.dsh/conventions/verification.md` 与 `.dsh/conventions/module-layout.md`：把命令模板、目录职责换成项目真实值。

## 专题目录

本仓库同时承载不含通用价值的专题项目，各占一个顶层目录，自带文档与工程结构，互不依赖：

| 目录 | 专题 | 入口 |
|---|---|---|
| `films/` | 电影榜单导航站（按口径的前 100 部 + 打卡 + 奖项维度） | `films/README.md` |
| `inkblade/` | 书法档案站（站点 MVP 已跑通） | `inkblade/README.md` |
| `bloodwall/` | 2D 侧视剖面、细粒度像素的现代军事肉鸽塔防（设计完成，待 W0 开工） | `bloodwall/README.md` |
| `threelights/` | 举重生涯模拟与比赛日博弈（方案先行） | `threelights/README.md` |

专题目录里的代码与数据只在各自目录内增长；根目录只放通用工具（`scripts/`、`templates/`、`serve.cmd`）与规则（`AGENTS.md`、`.dsh/`）。

## 本地起站

专题项目是 Node + vite 站点时，用根下的 `serve.cmd` 在后台起站，不必进项目目录，也不用常驻终端：

```powershell
serve.cmd                       # 列出可启动的项目与运行状态
serve.cmd <项目>                # 后台启动，默认 preview
serve.cmd <项目> -Mode dev      # 开发服务器；端口冲突时自动往后找
serve.cmd <项目> -Port 5180 -Open
serve.cmd <项目> stop           # 也可以 status / logs / restart
```

`serve.cmd` 只负责拉起和健康检查，几秒内退出；站点进程隐藏运行，日志在 `<项目>/.run/logs/`，状态在 `<项目>/.run/serve.json`，都不进版本库。

## 公共文档

一次改动怎么发生、为什么这么选，放 `docs/`：仓库级在根下，项目级在 `docs/<项目>/`；项目现在的事实与使用说明仍留在项目自己的文档目录。规则和索引见 `docs/README.md`，各项目索引见 `docs/films/README.md`、`docs/inkblade/README.md` 与 `docs/bloodwall/README.md`。

## 内容分级

| 级别 | 文件 | 取用建议 |
|---|---|---|
| 核心 | `.dsh/rules/` 四份 | 任何项目都装，与任务类型无关 |
| 场景 | `.dsh/conventions/` 七份 | 只看与当前技术面相关的那几份 |
| 清单 | `.dsh/checklists/` 两份 | 开工前、提交前各用一次 |
| 手册 | `.dsh/agents/subagent-playbook.md` | 需要并行派子 agent 时 |
| 模板 | `templates/` | 只取部分文件时，用 `dsh-README.template.md` 生成项目自己的索引 |
| 教训 | `.dsh/lessons/cross-project-pitfalls.md` | 设计或排查时对照 |

详细索引见 `.dsh/README.md`；给 agent 的入口是根 `AGENTS.md`。

## 收录判据

一条内容能进库，当且仅当**去掉项目专有名词后，判据仍然可执行、可验证**。

反之不收录：

- 某项目的字段表、接口表、目录树、端口、业务术语。
- 「某某功能的实现说明」——那是项目文档，不是纪律。
- 依赖特定工具链才能成立的流程；没有对应前提的流程降级为人工检查或放弃。

## 改写原则

1. 举例一律中性占位：`<源码目录>`、`<数据文件>`、`某模块`、`领域层`。
2. 命令保留形状、去掉事实：`for f in $(find <源码目录> -name '*.js'); do node --check "$f"; done`。
3. 教训只写「现象（抽象）+ 根因 + 防法」，不写具体文件名、编号、数量。
4. 删除日期、版本、作者和改动过程；`docs/` 的变更文档除外，日期和状态只写在文档开头。
5. 保留每份文件末尾的评审快查与审查清单——它们是这套库最直接可用的部分。

## 机检

```bash
./scripts/check.sh .
```

范围：`.dsh/`、`templates/`、根目录 `*.md` 做三项检查；`docs/` 只查行数，开头的元信息、索引和链接在评审时人工看。
三项全过才算合格：

1. **禁用词 0 命中**：不出现任何具体项目的模块名、路径、端口、业务名词、专有函数名。
2. **交叉引用全部命中**：markdown 相对链接目标存在。
3. **行数预算**：单文件 ≤ 300 行（含 docs）。

`scripts/install.sh` 的干跑、实装、幂等验证命令见根 `AGENTS.md` 第 6 节。

## 目录

```
AGENTS.md                 库入口（agent 读这份）
README.md                 人读总览（本文件）
.dsh/                     规则、约定、清单、手册、教训
templates/                新项目入口骨架，含占位符
scripts/install.sh        铺库到目标项目
scripts/check.sh          禁用词、交叉引用、行数预算（含 docs）
docs/                     公共变更文档：仓库级 + 各项目子目录
serve.cmd                 后台启动某个专题项目的本地服务，几秒后自身退出
serve.ps1                 上面那个 cmd 的实现：start / stop / status / logs / restart
```

## 来源

内容整理自本机两个实际项目长期沉淀的项目内规则目录，经去项目化改写、合并取并集、冲突取严格。具体来源与逐份改写要点见 `docs/PLAN-2026-11-12-通用规则库设计.md`。
