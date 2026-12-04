# 数据目录

一本书一个文件，一个地域一个文件；不维护全书单文件。

## 书籍

`books/<book-id>.json`，22 册各一份；`books/index.json` 只放索引与总数。

| 字段 | 说明 |
|---|---|
| `id` | 稳定 slug，与文件名一致 |
| `title` | 游戏内册名 |
| `seal` | 卡片上用的两字印章 |
| `category` | 信札、案卷、典籍、发愿文等 |
| `hand` | 书写者或书写群体 |
| `handStatus` | `documented`（有公开考据）/ `inferred`（据篇目推断）/ `unknown`（待考） |
| `script` | 书体；不确定写 `null` |
| `carrier` | 纸、竹简、木、石等 |
| `summary` | 一句话说明这一册收什么 |
| `featured` | 是否进首页精选 |
| `pageCount` | 页数，必须与 `pages` 长度一致 |
| `regions` | 去重后的地域 |
| `coverImage` | 书册封面相对路径，统一为 `game/books/covers/book-<pinyin>.webp` |
| `coverKind` | `page`（旧书页图）或 `book`（书册图） |
| `coverLabel` | 项目所有者标记的中文册名，用于核对映射 |
| `gameTitle` | 游戏内册名，与攻略站译名不同时才写 |
| `pages[]` | `no`、`title`、`region`、`regionGroup`、`hasLocationShot`、`body`、`bodySource`、`image` |

页内正文取自游戏 `DT_LocTable`，键为 `Reading_*` / `ReadingDes_*`；`image` 取对应的书页图，按册名与页码归档为 `game/books/pages/<册名>/<NN-页名>.webp`，没有图就不写。

## 题壁

`places/<place-id>.json`，一个地域一份；`places/index.json` 只放索引。

| 字段 | 说明 |
|---|---|
| `id` | 稳定 slug |
| `kind` | `couplet` / `plaque` / `carving` / `wall` / `sign` |
| `title` | 编辑标题，不是原文 |
| `location` | 游戏内位置 |
| `carrier` | 木、石、纸、墙面等 |
| `transcription` | 释文；未录文为 `null` |
| `transcriptionStatus` | `verified` / `reported` / `pending` |
| `image` | 低清图相对路径；未摄为 `null` |
| `imageStatus` | `have` / `pending` |
| `certainty` | `documented` / `located` / `reported` |
| `instances` | 同文多处时记数量，不拆成多条 |
| `note` | 考据说明，不写空话 |
| `evidence` | 资产路径等间接证据 |
| `sources[]` | `label` 与 `url` |

## 题壁补录模板

新增一处地域时，复制 [`place-template.json`](place-template.json) 为 `places/<id>.json`，填完再跑：

```bash
python scripts/data/build-places-index.py
```

模板里所有字段都是必填项；没有的内容用 `null`，不要删字段。`image` 只写处理后的低清图相对路径（如 `game/books/pages/沉思杂记/01-影境武林.webp`），原图留在 `data/raw/`。缺图就写 `null`，页面会显示“待拓”。

## 原始文件

`data/raw/` 只放抓取缓存与导出原图，已加入 `.gitignore`。仓库里只提交处理后的低清图，放在 `assets/game/`，并由 `assets/game/credits.json` 登记出处。

## 命名

- 文件名与 `id` 一致，全小写，短横线分词。
- 新增一册或一个地域时，同批更新对应的 `index.json`。
- 改动页序或页码时，保持 `pages` 按 `no` 升序。
