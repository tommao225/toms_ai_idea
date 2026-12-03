# 部署

站点是纯静态产物，无后端、无数据库、无运行时请求。构建后把 `dist/` 交给任意静态托管即可。

## 构建

```bash
pnpm install
pnpm build
```

产物：

```text
dist/
├─ index.html
├─ favicon.svg
├─ assets/game/          # 低清 WebP、credits.json
└─ static/               # 带哈希的 JS、CSS、字体
```

## 本地预览

```bash
pnpm preview
```

## 托管

- 上传 `dist/` 整个目录，不要只传 `index.html`。
- 路由用哈希（`#/books/...`），静态托管不需要重写规则；子路径部署也能用，`vite.config.ts` 里 `base: './'`。
- `static/` 带内容哈希，可设长缓存；`index.html` 建议不缓存，保证发版后能拿到新入口。
- 不需要 Node 运行时；托管只负责发文件。

## 上线前检查

```bash
pnpm build
pnpm preview
```

- 打开 `#/`、`#/titles`、`#/books`、`#/books/hua-the-bride`、`#/places/pangzhen`，确认页面与图片正常。
- 确认 `dist/assets/game/credits.json` 存在；它是素材出处与权利说明的随包副本。
- 不要把 `data/raw/` 或原始导出图放进 `dist/`。
- 不要在仓库里提交游戏 AES key 或映射文件。

## 权利与下架

游戏素材版权归灵游坊。站点只使用低清局部，页面注明“非官方素材，仅作考据”。收到权利人通知时，删除 `public/assets/game/` 中对应图片与 `credits.json` 条目，重新构建即可；释文与书目数据不受影响。
