# 影之墨（inkblade）

《影之刃零》书法档案站。把游戏里的题字、书札、题壁收成一部可以翻阅的“墨迹志”，而不是做素材下载站。

## 现在是什么

站点已经可以构建和浏览：

- **22 册书札、218 页目录**，其中 **216 页**已从游戏内 `DT_LocTable` 取到正文。
- **211 页**有书页图，其中 **210 页**来自游戏内整页截图；22 册封面均用项目所有者标记过的书册图，按拼音命名为 `book-<pinyin>.webp`，映射见 [`data/cover-map.json`](data/cover-map.json)。
- 真实主标题书法、**18 帧**游戏内题字贴图、**2 张**生死题字「殒命 / 斩」、4 个结局题字已落到「题字」页。
- 题壁已录 6 处地域、62 条记录：庞镇、陆家村、梅谷湖、悲泣溪谷、血色森林、正道大营；59 条有释文，3 条待拓。
- 顶部导航 5 项：卷首、题字、书札、题壁、字迹；考据页保留在页脚，不占导航。

## 怎么跑

```bash
pnpm install
pnpm dev      # 本地开发
pnpm build    # 产出到 dist/
pnpm preview  # 预览构建产物
pnpm check    # TypeScript 检查 + 圈复杂度机检
```

需要 Node 20+；本项目用 Node 24 验证。`pnpm-workspace.yaml` 里放行了 `esbuild` 的安装脚本。

想让它后台跑、不占终端：在仓库根执行 `serve.cmd inkblade`（默认 preview，端口 4173），关站 `serve.cmd inkblade stop`；启动器自身几秒就退出，日志在 `.run/logs/`。

## 页面

| 路由 | 内容 |
|---|---|
| `#/` | 卷首：标题、数据概览与四个入口 |
| `#/titles` | 题字：真实主标题、18 帧游戏内题字、生死题字、结局书法 |
| `#/books` | 书札：22 册，搜索，一册一卡 |
| `#/books/:id` | 册详情：真实书页配图、逐页释文与横排阅读 |
| `#/places` | 题壁：地域与拓印进度 |
| `#/places/:id` | 地域详情：对联、匾额、石刻条目 |
| `#/hands` | 字迹：8 种人物字迹的释文示意 |
| `#/about` | 版权说明与主要参考（页脚入口） |

## 目录

| 路径 | 内容 |
|---|---|
| `data/books/` | 22 册，一册一个 JSON；`index.json` 只放索引与统计 |
| `data/places/` | 题壁，一个地域一个 JSON；`index.json` 只放索引 |
| `data/titles.json` | 题字页的 18 帧题字、2 张生死题字与结局目录 |
| `data/cover-map.json` | 22 册封面：游戏内标记名、拼音名、文件名 |
| `src/` | Vite + TypeScript 源码，无框架、无后端 |
| `public/assets/game/` | 分类后的低清游戏素材与 `credits.json`，目录见 [`public/assets/game/README.md`](public/assets/game/README.md) |
| `data/inbox/` | 待标记截图与 [`page-inventory.csv`](data/inbox/page-inventory.csv) |
| `src/assets/fonts/` | 字体：标题「对酒当歌行书」、小字「马善政毛笔楷书」（OFL）、题壁卡片「汉仪行楷简」、字迹卡片九套单卡字体 |
| `scripts/` | 按 `data/`、`assets/`、`qa/`、`fonts/` 分目录 |
| `tools/PbzExtract/` | C# 提取工具：`.locres` 替代表与 UI 贴图 |
| `.dsh/skills/` | 项目技能：`frontend-page-editing` 前端模糊需求转确定操作 |

## 数据与图像

- 正文取自游戏本地化表 `DT_LocTable`，键为 `Reading_*` / `ReadingDes_*`。
- 书页图取自 `UI/UINew/Items/Reading_*_w`；部分高清页来自游戏内截图裁剪。
- 主标题用项目所有者提供的 2048 超清图 `logo-yingzhirenling-hi.webp`；18 帧题字用 1024px 源重建为 900px；22 册封面用 2048px 源重建为 900px。
- 书页图 211 页：210 页来自游戏内「读物」整屏截图（按每页实际版面矩形裁切，宽高不固定），1 页保留旧图；未收集的 7 页暂空。
- 章节徽记取自 `UI/InGame/Literature/T_Chapter_*`。
- 原始导出留在 `data/raw/`，不进版本库；`public/assets/game/` 只放低清 WebP 与 `credits.json`。
- 重新处理贴图后，按顺序跑 `scripts/assets/process-textures.py`、`scripts/assets/organize-pages.py`、`scripts/assets/import-marked-covers.py`、`scripts/assets/rebuild-hi-res.py`，再跑 `node scripts/fonts/subset-font.mjs`；否则封面映射与 `credits.json` 会被覆盖。
- 游戏素材版权归灵游坊；只用于非商业考据展示，收到通知即下架。标题「对酒当歌行书」与题壁「汉仪行楷简」由项目所有者提供，授权范围以那两份授权为准；小字马善政与志莽行书为 OFL。

## 提取工具

`tools/PbzExtract` 需要 .NET 10、UE5.7 映射文件和游戏 AES key。命令形状：

```powershell
dotnet run --project tools/PbzExtract -- loc `
  --paks <游戏 Paks 目录> --mapping <usmap> --key <hex> --out data/raw/loc-table.json

dotnet run --project tools/PbzExtract -- textures `
  --paks <游戏 Paks 目录> --mapping <usmap> --key <hex> `
  --filter "ui/uinew/items/reading_" --out data/raw/textures/readings
```

AES key 与映射文件不写进仓库，按公开来源自取。

## 已知缺口

- 书札尚有 2 页正文未匹配到键：`水行帮拾遗`第 2 页、`正道联盟拾遗`第 16 页。
- 题壁 62 条中 59 条已有释文，但全部缺游戏内图像；3 条仍待拓。
- 书札 218 页中 7 页还没收集到页图：沉思杂记 1、江湖异闻线索 1、正道联盟拾遗 1、圣母娘娘之谜 2、水行帮拾遗 3。
- 结局题字是低清贴图提亮后的版本，仍受原始 1400×1024 像素限制。
- 标题「对酒当歌行书」约 1.6 MB、小字「马善政」约 1.5 MB，已按站点用字子集化；题壁的「汉仪行楷简」暂用完整 ttf（约 8.9 MB），待子集化。字迹页一张卡一套字体，只保留该卡样例用字，九个子集合计约 90 KB。新增大量文案后重跑 `node scripts/fonts/subset-font.mjs`。源文件放 `data/raw/fonts/`，不进版本库。

## 文档

- 可行性与资产位置：[`docs/00-feasibility.md`](docs/00-feasibility.md)
- 部署与上线检查：[`docs/02-deploy.md`](docs/02-deploy.md)
- 架构与目录约定：[`docs/03-architecture.md`](docs/03-architecture.md)
- 题壁补录模板：[`data/place-template.json`](data/place-template.json)
- 立项方案：[`../docs/inkblade/plans/feature/PLAN-2026-12-03-书法档案站立项.md`](../docs/inkblade/plans/feature/PLAN-2026-12-03-书法档案站立项.md)
- 数据字段：[`data/README.md`](data/README.md)
- 素材目录：[`public/assets/game/README.md`](public/assets/game/README.md)
- 标记入口：[`data/inbox/README.md`](data/inbox/README.md)
















