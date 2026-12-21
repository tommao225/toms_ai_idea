# 游戏素材目录

这些是站点实际引用的低清 WebP。原图、映射文件和未处理导出都在 `data/raw/`，不进 `public/`。

## 目录

```text
game/
├─ README.md
├─ credits.json              # 素材出处与权利说明
├─ ui/                       # 读物界面底图与纸张
├─ books/
│  ├─ covers/                # 22 册封面 + 四凶斧卷轴
│  └─ pages/                 # 书页图，按书札名分目录：<册名>/<NN-页名>.webp
├─ titles/
│  ├─ logo/                  # 主标题「影之刃零」
│  ├─ calligraphy/           # 18 帧游戏内题字
│  ├─ moments/               # 2 张生死题字：殒命、斩
│  ├─ chapters/              # 10 个章节徽记
│  └─ endings/               # 4 个结局题字
└─ inscriptions/
   ├─ couplets/              # 对联（待补）
   ├─ steles/                # 石刻（待补）
   └─ plaques/               # 牌匾（待补）
```

## 命名

| 目录 | 文件名 | 说明 |
|---|---|---|
| `books/covers/` | `book-<pinyin>.webp` | 册名拼音，需与 `data/cover-map.json` 一致 |
| `books/pages/<册名>/` | `<NN-页名>.webp` | 00 起的册内页码，册名见 `data/books/*.json` |
| `titles/logo/` | `logo-yingzhirenling-hi.webp` | 主标题（2048 源图） |
| `titles/calligraphy/` | `chaptername-<slug>.webp` | 游戏内题字 |
| `titles/moments/` | `moment-<id>.webp` | 生死题字：殒命、斩 |
| `titles/chapters/` | `chapter-<region>.webp` | 章节徽记 |
| `titles/endings/` | `ending-<id>.webp` | 结局题字 |
| `inscriptions/couplets/` | `<place>-<slug>.webp` | 对联图 |
| `inscriptions/steles/` | `<place>-<slug>.webp` | 石刻图 |
| `inscriptions/plaques/` | `<place>-<slug>.webp` | 牌匾图 |

## 现状

| 类别 | 数量 | 状态 |
|---|---:|---|
| 书札封面 | 23 | 齐；22 册 + 卷轴 |
| 书页图 | 211 | 210 页来自游戏内整页截图，1 页旧图 |
| 题字 | 18 | 齐 |
| 生死题字 | 2 | 齐 |
| 章节徽记 | 10 | 齐 |
| 结局题字 | 4 | 齐 |
| 主标题 | 1 | 齐 |
| 对联、石刻、牌匾 | 0 | 待补 |

全站 218 页里，**7 页没有页图**（游戏内尚未收集）；211 页有图中，210 页为游戏内整页截图按版面矩形裁切（宽高不固定），1 页保留旧图。

## 标记与替换

1. 截图或标记图放在 `data/inbox/` 对应子目录，文件名用 `<book-id>-<page>.webp` 或 `<place>-<slug>.webp`；整屏读物截图先放 `data/raw/game-pages-all/<book-id>/`。
2. 对照 `data/inbox/page-inventory.csv` 找到缺图页。
3. 处理成低清 WebP 后放到本目录对应分类，再改 `data/books/*.json` 的 `image` 或 `data/places/*.json` 的 `image`。

收到权利人通知时，删除对应文件与 `credits.json` 条目，重新构建即可。

