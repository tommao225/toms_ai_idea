# 架构说明

## 分层

```text
src/
├─ pages/          路由页面：只负责取数和拼装，不实现通用交互
├─ components/     可复用 UI：布局、图片预览、阅读器、筛选
├─ lib/            纯函数：转义、摘要、资源路径、文本度量
├─ data.ts         数据加载、索引、统计
├─ types.ts        领域类型
├─ styles/
│  ├─ tokens.css   颜色、字体、尺寸变量
│  ├─ base.css     全局基础样式
│  ├─ layout.css   页头、页脚、导航
│  ├─ components/  图片预览等跨页组件样式
│  └─ pages/       各页面样式
└─ router.ts       路由与页面生命周期
```

依赖方向固定为 `pages → components → lib` 和 `pages → data`；`lib`、`components` 不反向依赖页面。页面可以组合组件，组件不读取当前路由。

## 页面与组件边界

- 页面：决定用哪些数据、输出哪些区块、注册哪些组件。
- 组件：持有自己的 DOM 查询、事件绑定和关闭逻辑，暴露少量方法。
- 纯函数：只做输入到输出的转换，不碰 `document`、`window`。

当前复用点：

| 组件 | 用途 |
|---|---|
| `components/image-viewer.ts` | 书札详情与题字页共用的全屏图片预览 |
| `components/book-reader.ts` | 书札阅读器、翻页、正文与页图 |
| `components/chip-filter.ts` | 题壁按类型筛选 |
| `lib/html.ts` | 转义、摘要、资源路径、印章、统计 |
| `lib/text.ts` | 按最长行估算题刻字号 |

新增交互时先找这三类：能否做纯函数、能否进组件、页面是否只差数据。

## 目录约定

```text
data/
├─ books/          一册一个 JSON
├─ places/         一处题壁一个 JSON
├─ titles.json     18 帧题字与 4 个结局
├─ hands.json      字迹条目
├─ cover-map.json  22 册封面映射
├─ inbox/          待标记截图与页面清单
└─ raw/            原始导出、归档素材，不进版本库

public/assets/game/
├─ ui/             纸张与读物底图
├─ books/
│  ├─ covers/      22 册封面 + 卷轴
│  └─ pages/       <册名>/<NN-页名>.webp
├─ titles/
│  ├─ logo/        主标题超清 WebP 与源 PNG
│  ├─ calligraphy/ 18 帧题字
│  ├─ chapters/    10 个章节徽记
│  └─ endings/     4 个结局题字
└─ inscriptions/   对联、石刻、牌匾待补

scripts/
├─ data/           书籍、地点、题壁数据导入与补录
├─ assets/         贴图处理、封面与截图导入、目录重整
├─ qa/             浏览器验证、截图、圈复杂度检查
├─ fonts/          字体子集
└─ serve-preview.* 本地预览服务（计划任务使用）
```

资源命名规则见 `public/assets/game/README.md`。原图、旧版素材和一次性导出放 `data/raw/`，不放进 `public/`。

## 圈复杂度

函数圈复杂度上限为 **15**，由 TypeScript AST 脚本机检：

```bash
pnpm check:complexity
```

`pnpm check` 与 `pnpm build` 都会执行该检查。超限时先拆纯函数或组件，不用长 `if/else` 堆叠。

## 修改流程

1. 先判断改的是数据、纯函数、组件还是页面；
2. 能被复用的交互先落组件，页面只调用；
3. 样式先进现有 token/组件样式，不写页面级特例；
4. 改完跑 `pnpm check`，再做目标页面截图验证；
5. 新增目录或资源规则时同步更新本文件和 `public/assets/game/README.md`。
