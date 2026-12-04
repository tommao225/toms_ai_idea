"""把桌面 pbz 文件夹里的全屏截图裁成书页区域，接入对应册页。

只做固定区域裁剪与 WebP 转码，不做抠图、去背或超分。
已有的两张高清页（绝望血书、村民借据）不在映射里，保持原图。
"""

from __future__ import annotations

import csv
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SCREENSHOTS = Path.home() / "Desktop" / "pbz"
GAME = ROOT / "public" / "assets" / "game"
BOOKS = ROOT / "data" / "books"

# 截图文件名 -> (册 id, 页码, 需要更正的页名或 None)
MAPPING = [
    ("ScreenShot_2026-12-04_105007_897.png", "fragments-of-the-mandate", 16, "鸡毛文书"),
    ("ScreenShot_2026-12-04_105146_091.png", "fragments-of-the-mandate", 17, "升降机开关遭劫"),
    ("ScreenShot_2026-12-04_105157_576.png", "fragments-of-the-mandate", 1, None),
    ("ScreenShot_2026-12-04_105205_652.png", "fragments-of-the-mandate", 2, None),
    ("ScreenShot_2026-12-04_105218_015.png", "fragments-of-the-mandate", 3, None),
    ("ScreenShot_2026-12-04_105225_595.png", "fragments-of-the-mandate", 4, None),
    ("ScreenShot_2026-12-04_105232_659.png", "fragments-of-the-mandate", 5, None),
    ("ScreenShot_2026-12-04_105239_342.png", "fragments-of-the-mandate", 6, None),
    ("ScreenShot_2026-12-04_105246_625.png", "fragments-of-the-mandate", 7, None),
    ("ScreenShot_2026-12-04_105253_712.png", "fragments-of-the-mandate", 8, None),
    ("ScreenShot_2026-12-04_105300_112.png", "fragments-of-the-mandate", 9, None),
    ("ScreenShot_2026-12-04_105306_613.png", "fragments-of-the-mandate", 10, None),
    ("ScreenShot_2026-12-04_105320_400.png", "fragments-of-the-mandate", 11, None),
    ("ScreenShot_2026-12-04_105327_605.png", "fragments-of-the-mandate", 12, None),
    ("ScreenShot_2026-12-04_105334_103.png", "fragments-of-the-mandate", 13, None),
    ("ScreenShot_2026-12-04_105340_452.png", "fragments-of-the-mandate", 14, None),
    ("ScreenShot_2026-12-04_105346_681.png", "fragments-of-the-mandate", 15, None),
    ("ScreenShot_2026-12-04_105424_717.png", "investigating-the-villagers-belongings", 2, None),
    ("ScreenShot_2026-12-04_105436_247.png", "investigating-the-villagers-belongings", 4, None),
    ("ScreenShot_2026-12-04_105444_693.png", "investigating-the-villagers-belongings", 5, None),
    ("ScreenShot_2026-12-04_105450_481.png", "investigating-the-villagers-belongings", 6, None),
    ("ScreenShot_2026-12-04_105456_312.png", "investigating-the-villagers-belongings", 7, None),
    ("ScreenShot_2026-12-04_105502_784.png", "investigating-the-villagers-belongings", 8, None),
    ("ScreenShot_2026-12-04_105508_568.png", "investigating-the-villagers-belongings", 9, None),
    ("ScreenShot_2026-12-04_105514_500.png", "investigating-the-villagers-belongings", 10, None),
    ("ScreenShot_2026-12-04_105520_422.png", "investigating-the-villagers-belongings", 11, None),
    ("ScreenShot_2026-12-04_105535_680.png", "disciples-of-moji", 1, None),
    ("ScreenShot_2026-12-04_105553_826.png", "disciples-of-moji", 2, None),
    ("ScreenShot_2026-12-04_105604_655.png", "disciples-of-moji", 3, None),
    ("ScreenShot_2026-12-04_105610_483.png", "disciples-of-moji", 4, None),
    ("ScreenShot_2026-12-04_105616_519.png", "disciples-of-moji", 5, None),
    ("ScreenShot_2026-12-04_105621_773.png", "disciples-of-moji", 6, None),
    ("ScreenShot_2026-12-04_105626_755.png", "disciples-of-moji", 7, None),
    ("ScreenShot_2026-12-04_105632_160.png", "disciples-of-moji", 8, None),
]


def safe_name(value: str) -> str:
    value = value.replace("“", "").replace("”", "").replace("/", "").replace("\\", "")
    return value.strip() or "page"


def main() -> None:
    books = {}
    for _, book_id, _, _ in MAPPING:
        if book_id not in books:
            path = BOOKS / f"{book_id}.json"
            books[book_id] = json.loads(path.read_text(encoding="utf-8"))

    for filename, book_id, page_no, title_override in MAPPING:
        book = books[book_id]
        page = next(item for item in book["pages"] if item["no"] == page_no)
        if title_override:
            page["title"] = title_override
        source = SCREENSHOTS / filename
        image = Image.open(source).convert("RGB")
        width, height = image.size
        # 只裁中间书页区域：去掉左侧书格、右侧文字栏、上下导航。
        crop = image.crop(
            (
                int(width * 0.26),
                int(height * 0.17),
                int(width * 0.67),
                int(height * 0.93),
            )
        )
        folder_name = safe_name(book["title"])
        file_name = f"{int(page_no):02d}-{safe_name(page['title'])}.webp"
        target_dir = GAME / "books" / "pages" / folder_name
        target_dir.mkdir(parents=True, exist_ok=True)
        target = target_dir / file_name
        crop.save(target, "WEBP", quality=88, method=6)
        page["image"] = f"game/books/pages/{folder_name}/{file_name}"
        page["imageQuality"] = "hi"
        print(f"{book_id} p{page_no:02d} <- {filename} ({crop.width}x{crop.height})")

    for book_id, book in books.items():
        (BOOKS / f"{book_id}.json").write_text(
            json.dumps(book, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

    # 重建书页图的 credits 条目
    credits_path = GAME / "credits.json"
    credits = json.loads(credits_path.read_text(encoding="utf-8"))
    credits["assets"] = [
        item for item in credits["assets"] if not item["output"].startswith("books/pages/")
    ]
    all_page_books = []
    for path in sorted(BOOKS.glob("*.json")):
        if path.name == "index.json":
            continue
        all_page_books.append(json.loads(path.read_text(encoding="utf-8")))
    for book in all_page_books:
        for page in book["pages"]:
            image = page.get("image")
            if image:
                credits["assets"].append(
                    {
                        "output": image.removeprefix("game/"),
                        "note": f"书页图：{book['title']} · 第 {page['no']} 页《{page['title']}》",
                    }
                )
    credits_path.write_text(
        json.dumps(credits, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    # 刷新标记清单
    all_books = []
    for path in sorted(BOOKS.glob("*.json")):
        if path.name == "index.json":
            continue
        all_books.append(json.loads(path.read_text(encoding="utf-8")))
    with (ROOT / "data" / "inbox" / "page-inventory.csv").open(
        "w", encoding="utf-8-sig", newline=""
    ) as handle:
        writer = csv.writer(handle)
        writer.writerow(
            ["book_id", "book_title", "page_no", "page_title", "region", "current_image", "image_status", "marked_file"]
        )
        for book in all_books:
            for page in book["pages"]:
                image = page.get("image") or ""
                status = "高清" if page.get("imageQuality") == "hi" else ("低清" if image else "缺图")
                writer.writerow([book["id"], book["title"], page["no"], page["title"], page.get("region", ""), image, status, ""])


if __name__ == "__main__":
    main()
