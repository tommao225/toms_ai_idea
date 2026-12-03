"""把导出的原图处理成站点用的低清 WebP，并登记出处。

原图在 data/raw/textures/（不进版本库）；输出在 assets/game/。
游戏素材只做低清局部，版权归灵游坊，收到通知即下架。
"""

from __future__ import annotations

import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "textures"
OUT = ROOT / "public" / "assets" / "game"
OUT.mkdir(parents=True, exist_ok=True)

ASSETS: list[dict[str, str]] = []


def save(image: Image.Image, name: str, *, quality: int = 82, note: str = "") -> None:
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=quality, method=6)
    print(f"{name:34} {image.width}x{image.height} {path.stat().st_size // 1024} KB")
    if note:
        ASSETS.append({"output": name, "note": note})


def crop_alpha(image: Image.Image, margin: int = 40) -> Image.Image:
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


def fit(image: Image.Image, longest: int) -> Image.Image:
    if max(image.size) <= longest:
        return image
    scale = longest / max(image.size)
    return image.resize(
        (round(image.width * scale), round(image.height * scale)),
        Image.LANCZOS,
    )


def paper_texture(width: int = 1600, height: int = 1000) -> Image.Image:
    """程序生成的宣纸底：暖白、纤维、少量水渍，不依赖游戏原图。"""
    random.seed(23)
    base = Image.new("RGB", (width, height), (231, 223, 205))
    pixels = base.load()
    for y in range(height):
        for x in range(width):
            grain = random.randint(-7, 7)
            warm = int(4 * (1 - y / height))
            pixels[x, y] = (
                max(0, min(255, 231 + grain + warm)),
                max(0, min(255, 223 + grain)),
                max(0, min(255, 205 + grain - warm)),
            )
    draw = ImageDraw.Draw(base, "RGBA")
    for _ in range(160):
        x = random.randrange(width)
        y = random.randrange(height)
        length = random.randrange(20, 140)
        draw.line(
            [(x, y), (x + length, y + random.randint(-3, 3))],
            fill=(120, 100, 70, random.randint(3, 10)),
            width=1,
        )
    for _ in range(14):
        x = random.randrange(width)
        y = random.randrange(height)
        radius = random.randrange(20, 90)
        draw.ellipse(
            (x - radius, y - radius, x + radius, y + radius),
            fill=(150, 120, 70, random.randint(2, 6)),
        )
    return base.filter(ImageFilter.GaussianBlur(0.4))


def main() -> None:
    bg = Image.open(RAW / "ui" / "T_Literature_BG.png").convert("RGB")
    bg = fit(bg, 1800)
    save(bg, "ui/literature-bg.webp", quality=80, note="读物界面底图，降采样")

    scroll = Image.open(RAW / "books" / "T_Book_XiongFu.png").convert("RGBA")
    scroll = fit(crop_alpha(scroll), 900)
    save(scroll, "books/covers/book-scroll.webp", quality=84, note="书册图标，裁去空白并降采样")

    for path in sorted((RAW / "chapters").glob("T_Chapter_*.png")):
        region = path.stem.removeprefix("T_Chapter_").lower()
        art = Image.open(path).convert("RGBA")
        art = fit(crop_alpha(art, 16), 256)
        save(art, f"titles/chapters/chapter-{region}.webp", quality=80, note="章节徽记，裁切并降采样")

    for name, out in {
        "T_BookPage_Active": "ui/bookpage-active.webp",
        "T_BookPage_Inactive": "ui/bookpage-inactive.webp",
        "T_Literature_ArrowL": "ui/arrow-left.webp",
        "T_Literature_ArrowR": "ui/arrow-right.webp",
    }.items():
        art = Image.open(RAW / "ui" / f"{name}.png").convert("RGBA")
        save(fit(art, 64), out, quality=84, note="读物界面控件")

    for path in sorted((RAW / "chapternames").glob("T_chaptername_*.png")):
        slug = path.stem.removeprefix("T_chaptername_").lower()
        art = Image.open(path).convert("RGBA")
        art = fit(crop_alpha(art, 18), 520)
        save(art, f"titles/calligraphy/chaptername-{slug}.webp", quality=82, note="游戏内题字贴图，裁切并降采样")

    for path in sorted((RAW / "readings").glob("Reading_*_w.png")):
        slug = path.stem.removeprefix("Reading_").removesuffix("_w").lower()
        art = Image.open(path).convert("RGBA")
        art = fit(crop_alpha(art, 10), 360)
        save(art, f"books/pages/reading-{slug}.webp", quality=82, note="书页贴图，裁切并降采样")

    for path in sorted((RAW / "books").glob("T_Book_*.png")):
        slug = path.stem.removeprefix("T_Book_").lower()
        art = Image.open(path).convert("RGBA")
        art = fit(crop_alpha(art, 24), 480)
        save(art, f"books/icons/bookicon-{slug}.webp", quality=82, note="书册图标，裁切并降采样")

    ending_files = {
        "T_Ending_JueZhan_W.png": "juezhan",
        "T_Ending_LongYin_W.png": "longyin",
        "T_Ending_YanMie_W.png": "yanmie",
        "T_Ending_YinHen_W.png": "yinhen",
    }
    for filename, slug in ending_files.items():
        path = RAW / "endings" / filename
        if not path.exists():
            continue
        art = Image.open(path).convert("RGBA")
        mask = art.getchannel("A").point(lambda value: 255 if value > 12 else 0)
        box = mask.getbbox()
        if box:
            art = art.crop(box)
        red, green, blue, alpha = art.split()
        alpha = alpha.point(lambda value: min(255, int(value * 1.8)))
        art = Image.merge("RGBA", (red, green, blue, alpha))
        art = fit(art, 760)
        save(art, f"titles/endings/ending-{slug}.webp", quality=84, note="结局题字贴图，裁切、提亮并降采样")

    save(paper_texture(), "ui/paper.webp", quality=76)
    ASSETS.append({"output": "ui/paper.webp", "note": "本站程序生成，非游戏素材"})

    credits = {
        "note": "游戏内素材版权归灵游坊。本站只使用低分辨率局部，用于非商业考据展示，收到通知即下架。",
        "source": "本地游戏 ProjectPBZ/Content/Paks，2026-12-03 导出",
        "assets": ASSETS,
    }
    (OUT / "credits.json").write_text(
        json.dumps(credits, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"credits: {len(ASSETS)} 项")


if __name__ == "__main__":
    main()

