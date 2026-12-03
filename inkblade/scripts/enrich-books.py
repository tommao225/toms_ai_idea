"""把游戏本地化表里的正文补进每册书的数据文件。

输入：data/raw/loc-table.json（由 tools/PbzExtract 导出）
输出：重写 data/books/*.json，补上正文与册简介。

不同书的页码键不统一：有的用 `Reading_<code>_Page_001`，有的用
`Reading_<code>_Letter_004`。因此先按页名匹配，再用同一后缀取正文；
页名实在对不上时，才用包含关系和相似度兜底。
"""

from __future__ import annotations

import json
import re
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
BOOKS = DATA / "books"
LOC = DATA / "raw" / "loc-table.json"

TAG_RE = re.compile(r"<[^>]+>")
TITLE_KEY_RE = re.compile(r"^Reading_(?!Des)(.+?)_(Page|Letter|TreasureList|XiongFu|Map)_(\d+)$")
# 人工校对过的页码对应：页名与游戏内标题差异较大，按册内顺序固定下来。
ALIASES = {
    ("reflections", 3): "Reading_ChenSi_Page_012",
    ("the-heralds-experiment-notes", 3): "Reading_MengChai_Page_003",
    ("the-heralds-experiment-notes", 5): "Reading_MengChai_Page_005",
    ("thread-binding-sect", 5): "Reading_FZMD_Map_001",
}
for number in range(1, 10):
    ALIASES[("fragments-of-the-blackwater-crew", number)] = f"Reading_BHC_Letter_{number:03d}"


def norm(value: str) -> str:
    """去掉标签、空白和标点，只留下可比较的字符。"""
    return re.sub(r"[\s\W_]+", "", TAG_RE.sub("", value), flags=re.UNICODE)


def plain(value: str) -> str:
    """去掉富文本标签，保留正文。"""
    return TAG_RE.sub("", value)


def score(wanted: str, candidate: str) -> float:
    """包含关系优先，其次看相似度。"""
    if not wanted or not candidate:
        return 0.0
    if wanted in candidate or candidate in wanted:
        short, long = sorted((len(wanted), len(candidate)))
        return 0.9 + 0.1 * short / long
    return SequenceMatcher(None, wanted, candidate).ratio()


def main() -> None:
    rows = json.loads(LOC.read_text(encoding="utf-8"))
    by_key = {row["key"]: row["zh"] for row in rows}

    title_items: list[tuple[str, str]] = []
    for key, value in by_key.items():
        if TITLE_KEY_RE.match(key):
            title_items.append((key, norm(value)))

    total_pages = matched_pages = 0
    missing: list[str] = []

    for path in sorted(BOOKS.glob("*.json")):
        if path.name == "index.json":
            continue
        book = json.loads(path.read_text(encoding="utf-8"))
        used: set[str] = set()

        code = None
        for key, value in by_key.items():
            match = re.match(r"^Reading_(.+?)_Book_\d+$", key)
            if match and norm(value) == norm(book["title"]):
                code = match.group(1)
                break
        if code:
            book["gameCode"] = code
            desc_key = next(
                (key for key in by_key if f"_{code}_" in key and "BookDes" in key),
                None,
            )
            if desc_key:
                book["gameDescription"] = plain(by_key[desc_key]).strip()

        for page in book["pages"]:
            total_pages += 1
            wanted = norm(page["title"])
            alias = ALIASES.get((book["id"], page["no"]))
            candidates = [(1.0, alias)] if alias in by_key else [
                (score(wanted, value), key)
                for key, value in title_items
                if key not in used
            ]
            candidates = [item for item in candidates if item[0] >= 0.5]
            if not candidates:
                missing.append(f"{book['id']} p{page['no']} {page['title']}")
                continue

            best_score, key = max(candidates)
            if best_score < 0.5:
                missing.append(f"{book['id']} p{page['no']} {page['title']}")
                continue

            body_key = key.replace("Reading_", "ReadingDes_", 1)
            if body_key not in by_key:
                suffix = key.split("_")[-1]
                body_key = next(
                    (
                        item
                        for item in by_key
                        if item.startswith("ReadingDes_") and item.endswith("_" + suffix)
                    ),
                    "",
                )
            raw = by_key.get(body_key, "")
            if not raw:
                missing.append(f"{book['id']} p{page['no']} body missing")
                continue
            page["body"] = plain(raw).strip()
            page["bodySource"] = f"DT_LocTable:{body_key}"
            used.add(key)
            matched_pages += 1

        path.write_text(json.dumps(book, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"pages={total_pages} matched={matched_pages} missing={len(missing)}")
    for item in missing[:40]:
        print("  ", item)


if __name__ == "__main__":
    main()

