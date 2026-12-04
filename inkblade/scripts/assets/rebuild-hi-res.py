"""用游戏原始 1024/2048 贴图重做高分辨率版本。

只重做有更高清源的文件：主标题、19 帧题字、22 册封面。
书页缩略图原包就是 256，无法凭空变清晰。
"""

from __future__ import annotations

import hashlib
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw" / "textures"
GAME = ROOT / "public" / "assets" / "game"


def fit(image: Image.Image, longest: int) -> Image.Image:
    if max(image.size) <= longest:
        return image
    scale = longest / max(image.size)
    return image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)


def crop_alpha(image: Image.Image, margin: int = 10) -> Image.Image:
    box = image.getchannel("A").getbbox()
    if not box:
        return image
    left, top, right, bottom = box
    return image.crop(
        (
            max(0, left - margin),
            max(0, top - margin),
            min(image.width, right + margin),
            min(image.height, bottom + margin),
        )
    )


def high_res_logo() -> None:
    source = RAW / "logos" / "T_Logo_V2_CN.png"
    logo = crop_alpha(Image.open(source).convert("RGBA"), 8)
    logo.save(GAME / "titles" / "logo" / "logo-yingzhirenling.webp", "WEBP", quality=90, method=6)
    print("logo", logo.size)


def high_res_chapternames() -> None:
    count = 0
    for source in sorted((RAW / "chapternames").glob("T_chaptername_*.png")):
        slug = source.stem.removeprefix("T_chaptername_").lower()
        art = fit(crop_alpha(Image.open(source).convert("RGBA"), 18), 900)
        art.save(GAME / "titles" / "calligraphy" / f"chaptername-{slug}.webp", "WEBP", quality=84, method=6)
        count += 1
    print("chapternames", count)


def high_res_covers() -> None:
    icon_by_hash = {}
    legacy_icons = ROOT / "data" / "raw" / "archive-assets" / "books" / "icons"
    for path in legacy_icons.glob("bookicon-*.webp"):
        icon_by_hash[hashlib.md5(path.read_bytes()).hexdigest()] = path.stem.removeprefix("bookicon-")
    raw_by_name = {path.stem.removeprefix("T_Book_").lower(): path for path in (RAW / "books").glob("T_Book_*.png")}

    count = 0
    for cover in sorted((GAME / "books" / "covers").glob("book-*.webp")):
        icon_name = icon_by_hash.get(hashlib.md5(cover.read_bytes()).hexdigest())
        if cover.name in {"book-sixiongfu.webp", "book-scroll.webp"}:
            icon_name = "xiongfu"
        if not icon_name:
            print("skip", cover.name)
            continue
        source = raw_by_name.get(icon_name.lower())
        if not source:
            print("no raw", cover.name, icon_name)
            continue
        art = fit(crop_alpha(Image.open(source).convert("RGBA"), 24), 900)
        art.save(cover, "WEBP", quality=84, method=6)
        count += 1
    print("covers", count)


if __name__ == "__main__":
    high_res_logo()
    high_res_chapternames()
    high_res_covers()
