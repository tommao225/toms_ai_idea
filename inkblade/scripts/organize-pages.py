"""把 books/pages 下的书页图按「书札名 + 页码-页名」归档。

数据里的 page.image 会在本脚本中同步改写；旧扁平文件移到
data/raw/retired-pages/，不直接删除。
"""

from __future__ import annotations

import csv
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "public" / "assets" / "game"
PAGES = GAME / "books" / "pages"
BOOKS = ROOT / "data" / "books"
RETIRED = ROOT / "data" / "raw" / "retired-pages"


def safe_name(value: str) -> str:
    value = re.sub(r'[\\/:*?"<>|“”]', "", value).strip()
    return value.replace(" ", "-") or "page"


def main() -> None:
    RETIRED.mkdir(parents=True, exist_ok=True)
    old_sources: set[str] = set()
    new_entries: dict[str, str] = {}
    books = []

    for path in sorted(BOOKS.glob("*.json")):
        if path.name == "index.json":
            continue
        book = json.loads(path.read_text(encoding="utf-8"))
        folder = PAGES / safe_name(book["title"])
        folder.mkdir(parents=True, exist_ok=True)
        has_image = False
        for page in book["pages"]:
            source = page.get("image")
            # 重新跑贴图处理后，优先用刚生成的扁平 reading-*.webp；
            # 已经是高清替换的页保留现有高清图。
            body_source = page.get("bodySource", "")
            if ":ReadingDes_" in body_source and page.get("imageQuality") != "hi":
                key = body_source.split(":")[-1].replace("ReadingDes_", "Reading_", 1) + "_w"
                slug = key.removeprefix("Reading_").removesuffix("_w").lower()
                flat = PAGES / f"reading-{slug}.webp"
                if flat.exists():
                    source = f"game/books/pages/{flat.name}"
            if not source:
                continue
            source_abs = ROOT / "public" / "assets" / source
            if not source_abs.exists():
                print("缺文件", book["id"], page["no"], source)
                continue
            filename = f"{int(page['no']):02d}-{safe_name(page['title'])}.webp"
            target_abs = folder / filename
            target_rel = f"game/books/pages/{folder.name}/{filename}"
            if source_abs != target_abs:
                shutil.copy2(source_abs, target_abs)
                old_sources.add(str(source_abs))
            if "page-hi-" in source or "/pages/page-hi-" in source:
                page["imageQuality"] = "hi"
            page["image"] = target_rel
            new_entries[target_rel] = f"书页图：{book['title']} · 第 {page['no']} 页《{page['title']}》"
            has_image = True
        if not has_image:
            (folder / ".gitkeep").touch()
        path.write_text(json.dumps(book, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        books.append(book)

    # 旧的扁平页图只有在没有任何页面引用后才移走
    referenced = {p["image"] for book in books for p in book["pages"] if p.get("image")}
    for source in sorted(old_sources):
        source_path = Path(source)
        rel = f"game/{source_path.relative_to(GAME).as_posix()}"
        if rel in referenced or source_path.parent != PAGES:
            continue
        target = RETIRED / source_path.name
        if target.exists():
            target.unlink()
        shutil.move(str(source_path), str(target))

    credits_path = GAME / "credits.json"
    credits = json.loads(credits_path.read_text(encoding="utf-8"))
    credits["assets"] = [item for item in credits["assets"] if not item["output"].startswith("books/pages/")]
    for output, note in sorted(new_entries.items()):
        credits["assets"].append({"output": output.removeprefix("game/"), "note": note})
    credits_path.write_text(json.dumps(credits, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    csv_path = ROOT / "data" / "inbox" / "page-inventory.csv"
    rows = []
    for book in books:
        for page in book["pages"]:
            image = page.get("image") or ""
            if page.get("imageQuality") == "hi":
                status = "高清"
            elif image:
                status = "低清"
            else:
                status = "缺图"
            rows.append([book["id"], book["title"], page["no"], page["title"], page.get("region", ""), image, status, ""])
    with csv_path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["book_id", "book_title", "page_no", "page_title", "region", "current_image", "image_status", "marked_file"])
        writer.writerows(rows)
    print("pages folders", len(books), "images", len(new_entries))


if __name__ == "__main__":
    main()
