"""把项目所有者标记过的书册封面同步到每册数据。

封面已经按拼音落到 public/assets/game/book-<拼音>.webp；本脚本只做三件事：
1. 校验封面文件存在；
2. 写回每册的 coverImage / coverKind / coverLabel；
3. 补齐 credits.json 中的封面条目。

中文标记目录已删除，不再需要源文件。
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GAME = ROOT / "public" / "assets" / "game"
BOOKS = ROOT / "data" / "books"

# bookId, 中文册名（原标记名）, 拼音名
COVERS = [
    ("reflections", "沉思杂记", "chensizaji"),
    ("investigating-the-villagers-belongings", "村民遗物调查", "cunminyiwudiaocha"),
    ("the-order", "组织行册", "zuzhixingce"),
    ("the-four-axes-case-files", "四凶斧", "sixiongfu"),
    ("hua-the-bride", "阿花辑录", "ahuajilu"),
    ("fragments-of-the-mandate", "正道联盟拾遗", "zhengdaolianmengshiyi"),
    ("wulin-tales", "江湖异闻线索", "jianghuyiwenxiansuo"),
    ("mystery-of-transcension", "杀气改造之谜", "shaqigaizaozhimi"),
    ("pillars-of-kunlun", "昆仑三杰", "kunlunsanjie"),
    ("zuo-shangs-game", "左殇棋局", "zuoshangqiju"),
    ("huangxings-betrayal", "荒行子的背叛", "huangxingzidebeipan"),
    ("mystery-of-the-lady", "圣母娘娘之谜", "shengmuniangniangzhimi"),
    ("prayers-and-vows", "各式发愿文", "geshifayuanwen"),
    ("the-herald", "梦差", "mengcha"),
    ("thread-binding-sect", "囚命", "qiuming"),
    ("people-of-pangzhen", "庞镇众生", "pangzhenzhongsheng"),
    ("quick-hand-zhangs-relic-list", "妙手小张珍宝清单", "miaoshouxiaozhangzhenbaoqingdan"),
    ("disciples-of-moji", "墨玑子的弟子们", "mojizidedizimen"),
    ("mojis-final-letter", "抱朴手记", "baopushouji"),
    ("the-heralds-experiment-notes", "梦差实验手札", "mengchashiyanshouzha"),
    ("the-mirage-estates-past", "戏梦山庄的过往", "ximengshanzhuangdeguowang"),
    ("fragments-of-the-blackwater-crew", "水行帮拾遗", "shuixingbangshiyi"),
]


def main() -> None:
    manifest = []
    for book_id, cn_name, pinyin in COVERS:
        target_name = f"books/covers/book-{pinyin}.webp"
        target = GAME / target_name
        if not target.exists():
            raise SystemExit(f"缺少拼音封面：{target}")

        path = BOOKS / f"{book_id}.json"
        book = json.loads(path.read_text(encoding="utf-8"))
        book["coverImage"] = f"game/{target_name}"
        book["coverKind"] = "book"
        book["coverLabel"] = cn_name
        path.write_text(json.dumps(book, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

        manifest.append(
            {
                "bookId": book_id,
                "label": cn_name,
                "pinyin": pinyin,
                "file": target_name,
            }
        )

    (ROOT / "data" / "cover-map.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    credits_path = GAME / "credits.json"
    credits = json.loads(credits_path.read_text(encoding="utf-8"))
    known = {item["output"] for item in credits["assets"]}
    for item in manifest:
        if item["file"] in known:
            continue
        credits["assets"].append(
            {
                "output": item["file"],
                "note": "书册封面，按项目所有者标记重命名；原标记名：" + item["label"],
            }
        )
    credits_path.write_text(
        json.dumps(credits, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"covers={len(manifest)} credits={len(credits['assets'])}")


if __name__ == "__main__":
    main()
