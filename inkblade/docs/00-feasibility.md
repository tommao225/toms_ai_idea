# 可行性与资产现状

结论：这个项目可行，但要把它拆成两件事——书札可以做“全集”，题壁只能做“田野调查式的持续补录”。把“所有书法”理解成上线即 100% 收录，不现实；理解成一部有明确收录规则、能持续长的档案，成立。

## 1. 本地游戏

| 项 | 值 |
|---|---|
| 安装目录 | `D:\steamapp\steamapps\common\PBZ` |
| 引擎 | UE 5.7（社区资料与包版本一致；安装目录没有 `Build.version`，无法本地复核小版本号） |
| 容器 | IoStore：`ProjectPBZ-Windows.utoc` + 76 个 2 GB 分片 `.ucas`，另有 10 个 `.pak` |
| 加密 | 主容器加密；AES key 为社区公开值（来源见末节） |

### 已跑通的验证

用 CUE4Parse 1.2.0 以 UE5.6 模式挂载 `ProjectPBZ/Content/Paks`，成功列出：

```text
files=305037
```

挂载成功说明分片 `.ucas` 的读取路径是通的。包内容解析另说：同一套代码读取 `DT_BookData`、字体、TextStyle 时报“Read size is bigger than remaining archive length”，说明 UE5.6 的包版本不足以正确解析 5.7 的包体。这是工具版本问题，不是文件损坏。

另一条路 `retoc 0.1.5` 能读 `global.utoc` 和电影容器，读主容器时报：

```text
Failed to read chunk FIoChunkId { chunk_type: ContainerHeader }
failed to fill whole buffer
```

原因是 retoc 尚未支持多 `.ucas` 分片。作者仓库里有对应的未合并 PR #84（`ayokiru/retoc` 的 `partitioned-ucas` 分支），专门修这一点。

## 2. 书法资产在哪

以下路径来自实际挂载后的文件索引，大小写按原始路径。

| 类型 | 路径 | 说明 |
|---|---|---|
| 书籍数据 | `ProjectPBZ/Content/PBZContent/DataTable/Item/DT_BookData.uasset` | 书籍条目数据表，优先解析目标 |
| 书籍配置 | `ProjectPBZ/Content/PBZContent/UI/Config/DA_LiteratureConfig.uasset` | 读物界面的配置资产，可能含分册与页面引用 |
| 标题字体 | `ProjectPBZ/Content/PBZContent/UI/Fonts/ZH_ZiKuTangKuangShanKaiShuJF_Font.uasset` | 字酷堂匡山楷书 JF，主标题同源字体 |
| 备用标题字 | `.../UI/Fonts/ZKTKuangSKSJ-M1013.uasset`、`TC_Title.uasset`、`STZhongs.uasset` | 标题与界面用字 |
| 匾额贴图 | `ProjectPBZ/Content/PBZContent/Environments/Arch/Deco/Texture/T_Hall_Plaque_001_BC.uasset` | 匾额底色/文字贴图，可作为“题字”图像来源 |
| 匾额材质 | `.../Environments/Arch/Plaque/Material/MI_Plaque_*.uasset` | 多种匾额变体 |
| 书信道具 | `.../Environments/IP/Letter/Texture/T_Letter_01_BC.uasset` | 场景中信件的通用贴图 |
| 章节题字 | `ProjectPBZ/Content/Movies/UI/ChapterVideo/Chap_*_RGB/Alpha.uasset` | 章节标题的预渲染视频帧 |
| 结局题字 | `ProjectPBZ/Content/Movies/UI/Ending/Ending_*_RGB/Alpha.uasset` | 决战、龙吟、湮灭、隐恨等结局字 |
| 对联蓝图 | `.../Blueprint/FlowGraph/QuestFlowGraph/**/BPF_*Duilian*.uasset` | 351 条含 `duilian` 的路径，能定位到具体场景与交互 |
| 石刻/石碑 | `.../Environments/Props/Stele/**`、`.../IP/StoneShrines/**` | 134 条含 `stele` 的路径，模型与材质为主 |

字体资产里另有一批中文字体，可用来判断“字迹”是字体渲染还是贴图：`ZH_FZKaiTi`（方正楷体）、`FZQingKBYSJF`（清刻本悦宋）、`AAGuDianKeBenSong`（古典刻本宋）、`BaiGeTianXingTi`（百格天星体）、`ChineseBlackFont`、`PB3`。真正的手写差异是否来自这些字体，待 W0 解析 `DA_LiteratureConfig` 后确认。

## 3. 内容盘点

### 书札：22 册 218 页，目录已齐

来源为玩家攻略站按游戏内册页顺序整理的清单，含册名、页名、区域。22 册是：

沉思杂记、村民遗物调查、组织、“四凶斧”案卷、新娘阿花、正道联盟拾遗、江湖异闻线索、杀气改造之谜、昆仑三杰、左殇棋局、荒行子的背叛、圣母娘娘之谜、各式发愿文、梦差、囚命、庞镇众生相、妙手小张珍宝清单、墨玑子的弟子们、墨玑子绝笔、梦差实验手札、戏梦山庄的过往、水行帮拾遗。

已抓到的字段：册名、册内页码、页名、区域、是否有位置截图。缺的字段：全文、书写者、书体、载体、字迹特征。全文优先从 `DT_BookData` / `DA_LiteratureConfig` 取；取不到再用攻略站转录校对。

### 题字：已知三层

- 主标题“影之刃零”由品牌与字体设计师刘辉书写，章节标题、结局标题也出自其手。公开访谈提到“斩”“殒命”的初版，以及“零”字里融入刀剑划破空间的波动。
- 章节标题在 `Movies/UI/ChapterVideo` 下有独立视频资产，结局同理，属于可直接取帧的平面素材。
- 匾额有通用件与专门设计件。社区考据提到戏楼的红绿匾为颜体变体、荒行子居所“砺锋阁”为专门设计；这类“专门件”需要逐块核对，不能拿通用匾额冒充。

### 题壁：数量未知，不能拍脑袋

对联、石刻、壁题散落在关卡里，攻略只会写“这里有个对联，互动得尘埃”，不录文字。资产侧能定位到 `BPF_*Duilian*` 蓝图和石碑材质，但蓝图里存的是交互与对话引用，不等于石面上的字。要得到“作品”，只有两条路：

1. 游戏内截图，再按透视校正、裁切、去 UI。这是唯一能保证字形原样的办法。
2. 解包关卡，找到对应的贴花/材质/文字组件，逐个导出。工作量大，且部分石刻是模型浮雕，不是平面贴图。

因此题壁只能按区域做普查，先建立“位置 + 载体 + 释文 + 截图”的条目，再谈“全”。

## 4. 三条硬边界

### 边界一：3D 场景里的字，解包不等于作品

解包能拿到模型和材质，拿不到一张已经排好版、有笔触、有破损的“作品图”。对联和石刻尤其如此。站点如果要用原迹，必须有游戏内截图或引擎内摄像机导出；如果两者都做不到，就只能展示释文与位置，不能假装是原图。

### 边界二：工具链还差一层

- CUE4Parse 1.2.0 能挂载，但不能正确解析 5.7 的包体。
- CUE4Parse 1.2.2（net8）仍然只到 UE5.6；支持 5.7 的 1.2.2.2026xx 版本目标框架是 net10.0。
- 本机只有 .NET SDK 8；.NET 10 SDK 的官方下载在当前网络下约 20 KB/s，300 MB 需要数小时。
- 备选是 FModel（自带较新 CUE4Parse，可手动导出），或给 retoc 打 PR #84 的补丁自行编译（需要 Rust 与 MSVC，本机都没有）。

这一层不影响“能不能做”，只影响“自动化到什么程度”。W0 用半天到一天打通，后面才谈批量。

### 边界三：版权

游戏资产版权归灵游坊。粉丝站可以引用低分辨率局部做评论与考据，但不能做成可下载的素材库，也不能用游戏原图做站点装饰。可执行的做法：

- 图像最长边压到 1200 px 以内，加站点水印，保留出处。
- 只展示与考据直接相关的局部，不整页整本地放。
- 不提供打包下载、不做壁纸区。
- 页面放权利声明与联系入口，收到通知即下架。
- 上线前由项目所有者确认使用范围；商业合作另谈授权。

## 5. 工作量判断

| 工作 | 判断 | 依据 |
|---|---|---|
| W0 工具链打通 | 0.5–1 天 | 已有挂载成功；只差 5.7 解析或 FModel 手动导出 |
| 书札数据整理 | 2–3 天 | 218 页目录已齐，补全文、书者、书体、载体 |
| 题壁普查 | 3–5 天 | 需要进游戏逐区域截图、录文、校对 |
| 站点设计与实现 | 4–6 天 | 静态站，无后端；数据驱动，三卷结构 |
| 校对与上线 | 1–2 天 | 释文、出处、移动端、可访问性 |
| 合计 MVP | 约 2 周 | 单人、不含等待工具下载的时间 |

## 6. 来源

- 书籍目录与区域：<https://www.phantombladezero.space/zh/books>
- 主标题执笔者访谈：<https://mp.weixin.qq.com/s/_8bc6wP7wI4Mv2YXKk-02A>
- 书法叙事分析（下篇）：<https://mp.weixin.qq.com/s/_F5ta-2F6HYV7Ozabl3Icw>
- 央美九幅山水舆图：<https://dzrb.dzng.com/general/1/DZHN904094QDTIZELENT>
- 玩家字迹讨论：<https://ngabbs.com/read.php?tid=47864756>
- 解包 AES key 与工具讨论：<https://bbs.3dmgame.com/thread-6716842-1-1.html>
- retoc 分片支持 PR：<https://github.com/trumank/retoc/pull/84>
- CUE4Parse：<https://github.com/FabianFG/CUE4Parse>
