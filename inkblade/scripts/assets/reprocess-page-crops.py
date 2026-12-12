"""Rebuild page crops from the original captures.

Page widths differ: wide banners, tall scrolls and small scraps need different
rectangles.  This script finds each page's bright/colored connected region,
crops that region with a small margin, and falls back to a generous central
crop when the region is too small or too dark to detect reliably.
"""

from __future__ import annotations

import json
import os
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "data" / "raw" / "game-pages-all"
SAFE_CROP = (650, 270, 1710, 1250)
MIN_WIDTH = 280
MIN_HEIGHT = 300
MARGIN = 24


def selected_index(image: Image.Image) -> int:
    gray = np.asarray(image.convert("L").crop((1650, 430, 2400, 475)))
    columns = (gray > 150).sum(axis=0)
    runs: list[tuple[int, int]] = []
    start: int | None = None
    for offset, value in enumerate(columns > 2):
        if value and start is None:
            start = offset
        elif not value and start is not None:
            runs.append((start + 1650, offset - 1 + 1650))
            start = None
    if start is not None:
        runs.append((start + 1650, len(columns) - 1 + 1650))
    glow = max(runs, key=lambda run: run[1] - run[0])
    return round(((glow[0] + glow[1]) / 2 - 1726) / 33)


def component_bbox(mask: np.ndarray, scale_x: float, scale_y: float, x0: int, y0: int):
    height, width = mask.shape
    seed = None
    for radius in range(140):
        for y in range(max(0, height // 2 - radius), min(height, height // 2 + radius + 1)):
            for x in range(max(0, width // 2 - radius), min(width, width // 2 + radius + 1)):
                if mask[y, x]:
                    seed = (y, x)
                    break
            if seed:
                break
        if seed:
            break
    if not seed:
        return None

    seen = np.zeros_like(mask, dtype=bool)
    queue = deque([seed])
    seen[seed] = True
    min_x = min_y = 10**9
    max_x = max_y = -1
    count = 0
    while queue:
        y, x = queue.popleft()
        count += 1
        min_x, max_x = min(min_x, x), max(max_x, x)
        min_y, max_y = min(min_y, y), max(max_y, y)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < height and 0 <= nx < width and mask[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                queue.append((ny, nx))
    if count < 180:
        return None
    return (
        round(x0 + min_x * scale_x),
        round(y0 + min_y * scale_y),
        round(x0 + (max_x + 1) * scale_x),
        round(y0 + (max_y + 1) * scale_y),
    )


def page_bbox(image: Image.Image):
    x0, y0, x1, y1 = 100, 270, 1710, 1250
    roi = image.crop((x0, y0, x1, y1)).resize(((x1 - x0) // 4, (y1 - y0) // 4), Image.BILINEAR)
    scale_x = (x1 - x0) / roi.width
    scale_y = (y1 - y0) / roi.height

    hsv = np.asarray(roi.convert("HSV"))
    for mask in ((hsv[:, :, 1] > 70) & (hsv[:, :, 2] > 60),):
        bbox = component_bbox(mask, scale_x, scale_y, x0, y0)
        if bbox:
            break
    else:
        gray = np.asarray(roi.convert("L"))
        bbox = component_bbox(gray > 70, scale_x, scale_y, x0, y0)
    return bbox


def main() -> int:
    books = {}
    for path in sorted((ROOT / "data" / "books").glob("*.json")):
        if path.name == "index.json":
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        books[data["id"]] = data

    widths = {}
    changed = 0
    for book_id, data in books.items():
        pages = sorted(data["pages"], key=lambda page: page["no"])
        for shot in sorted((SOURCE / book_id).glob("*.png")):
            index = selected_index(Image.open(shot))
            if index < 0 or index >= len(pages):
                continue
            page = pages[index]
            image = Image.open(shot)
            bbox = page_bbox(image)
            if bbox:
                left, top, right, bottom = bbox
                if right - left < MIN_WIDTH or bottom - top < MIN_HEIGHT:
                    bbox = None
            # 太窄或太暗时退回到整页安全框，宁可多留背景也不截断。
            crop = bbox if bbox else SAFE_CROP
            crop = (
                max(0, crop[0] - MARGIN),
                max(270, crop[1] - 10),
                min(1710, crop[2] + MARGIN),
                min(1440, crop[3] + MARGIN),
            )
            target = ROOT / "public" / "assets" / page["image"]
            temp = target.with_suffix(".tmp.webp")
            image.crop(crop).save(temp, "WEBP", quality=90, method=6)
            Image.open(temp).verify()
            os.replace(temp, target)
            size = Image.open(target).size
            widths[size] = widths.get(size, 0) + 1
            changed += 1

    print(f"rebuilt {changed} page images")
    for size, count in sorted(widths.items(), key=lambda item: -item[1])[:15]:
        print(size, count)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())




