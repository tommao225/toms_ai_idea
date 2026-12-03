# 标记收件箱

用来放游戏内截图或你标好的图；这里的东西不会直接进站点，处理后再复制到 `public/assets/game/`。

## 页面清单

全站 22 册、218 页在 [`page-inventory.csv`](page-inventory.csv)：

- `current_image`：当前页面用的图；`image_status` 为「高清 / 低清 / 缺图」。
- `marked_file`：你填写的文件名，或把文件按 `<book-id>-<page>.webp` 命名后放 `pages/`。
- 158 页在游戏包内没有页图；60 页有图，其中只有 3 页找到 1024 源。

## 命名

| 类别 | 放这里 | 文件名 |
|---|---|---|
| 书札页图 | `pages/` | `<book-id>-<page_no>.webp`，如 `investigating-the-villagers-belongings-2.webp` |
| 书札封面 | `covers/` | `book-<pinyin>.webp` |
| 题字 / 章节 / 结局 | `titles/` | `chaptername-<slug>.webp`、`chapter-<slug>.webp`、`ending-<id>.webp` |
| 对联 / 石刻 / 牌匾 | `inscriptions/` | `<place>-<slug>.webp`，并注明上联、下联、横批 |

截图尽量保留原始分辨率，不要裁掉文字；有 UI 遮挡也没关系，能看清字就行。处理后站点只保留低清 WebP，原图和标注留在 `data/raw/` 或本目录。
