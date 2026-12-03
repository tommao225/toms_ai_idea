"""把书页贴图挂到对应页码，并给每册选一张封面图。

页内正文的 bodySource 形如 DT_LocTable:ReadingDes_Xigu_Letter_018，
对应的贴图是 Reading_Xigu_Letter_018_w。只挂实际存在的低清图。
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BOOKS = ROOT / "data" / "books"
GAME = ROOT / "public" / "assets" / "game"

# 没有书页贴图的册，用游戏内书册图标作封面，并在数据里标 coverKind=book。
FALLBACK = {
    "disciples-of-moji": "bookicon-08.webp",
    "fragments-of-the-blackwater-crew": "bookicon-xc_01.webp",
    "mojis-final-letter": "bookicon-mojizi.webp",
    "people-of-pangzhen": "bookicon-09.webp",
    "prayers-and-vows": "bookicon-12.webp",
    "the-heralds-experiment-notes": "bookicon-mengchai.webp",
    "the-mirage-estates-past": "bookicon-05.webp",
    "the-order": "bookicon-03.webp",
}


def main() -> None:
    total = matched = 0
    for path in sorted(BOOKS.glob("*.json")):
        if path.name == "index.json":
            continue
        book = json.loads(path.read_text(encoding="utf-8"))
        cover = None
        for page in book["pages"]:
            total += 1
            source = page.get("bodySource", "")
            if ":ReadingDes_" not in source:
                continue
            key = source.split(":")[-1]
            image_key = key.replace("ReadingDes_", "Reading_", 1) + "_w"
            slug = image_key.removeprefix("Reading_").removesuffix("_w").lower()
            relative = f"game/books/pages/reading-{slug}.webp"
            if (GAME / "books" / "pages" / f"reading-{slug}.webp").exists():
                page["image"] = relative
                cover = cover or relative
                matched += 1
        book["coverKind"] = "page" if cover else "book"
        if not cover:
            fallback = FALLBACK.get(book["id"])
            if fallback and (GAME / "books" / "icons" / fallback).exists():
                cover = f"game/books/icons/{fallback}"
        book["coverImage"] = cover
        path.write_text(json.dumps(book, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"pages={total} with_image={matched}")
    no_cover = []
    for path in sorted(BOOKS.glob("*.json")):
        if path.name == "index.json":
            continue
        book = json.loads(path.read_text(encoding="utf-8"))
        if not book.get("coverImage"):
            no_cover.append(book["title"])
    print("no cover:", "、".join(no_cover) or "无")


if __name__ == "__main__":
    main()
