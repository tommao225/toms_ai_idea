# 游戏素材目录

这些是站点实际引用的低清 WebP。原图、映射文件和未处理导出都在 `data/raw/`，不进 `public/`。

## 目录

```text
game/
├─ README.md
├─ credits.json              # 素材出处与权利说明
├─ ui/                       # 读物界面底图、纸张、翻页控件
├─ books/
│  ├─ covers/                # 22 册封面 + 四凶斧卷轴
│  ├─ icons/                 # 早期书册图标，封面改用 covers/ 后留档
│  └─ pages/                 # 书页图，按书札名分目录：<册名>/<NN-页名>.webp
├─ titles/
│  ├─ logo/                  # 主标题「影之刃零」
│  ├─ calligraphy/           # 19 帧游戏内题字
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
| `titles/logo/` | `logo-yingzhirenling.webp` | 主标题 |
| `titles/calligraphy/` | `chaptername-<slug>.webp` | 游戏内题字 |
| `titles/chapters/` | `chapter-<region>.webp` | 章节徽记 |
| `titles/endings/` | `ending-<id>.webp` | 结局题字 |
| `inscriptions/couplets/` | `<place>-<slug>.webp` | 对联图 |
| `inscriptions/steles/` | `<place>-<slug>.webp` | 石刻图 |
| `inscriptions/plaques/` | `<place>-<slug>.webp` | 牌匾图 |

## 现状

| 类别 | 数量 | 状态 |
|---|---:|---|
| 书札封面 | 23 | 齐；22 册 + 卷轴 |
| 书页图 | 60 | 60 页有图，其中 3 页有 1024 高清源 |
| 题字 | 19 | 齐 |
| 章节徽记 | 10 | 齐 |
| 结局题字 | 4 | 齐 |
| 主标题 | 1 | 齐 |
| 对联、石刻、牌匾 | 0 | 待补 |

全站 218 页里，**158 页在游戏包内没有页图**，不是漏拷；有页图的 60 页中，只有 3 页找到 1024 原图，其余原包上限 256。需要更清晰只能使用游戏内截图。

## 标记与替换

1. 截图或标记图放在 `data/inbox/` 对应子目录，文件名用 `<book-id>-<page>.webp` 或 `<place>-<slug>.webp`。
2. 对照 `data/inbox/page-inventory.csv` 找到缺图页。
3. 处理成低清 WebP 后放到本目录对应分类，再改 `data/books/*.json` 的 `image` 或 `data/places/*.json` 的 `image`。

收到权利人通知时，删除对应文件与 `credits.json` 条目，重新构建即可。
