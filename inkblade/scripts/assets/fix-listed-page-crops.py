"""Fix only the pages reported as under-cropped or over-padded."""

from __future__ import annotations

import os
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
REPORT = ROOT / "data" / "raw" / "shots" / "review24" / "report.txt"
# 自动检测失败的三张：按原图人工确定整页范围
MANUAL = {
    "“四凶斧”案卷/06-武队长绝笔信.webp": (560, 260, 1660, 1150),
    "村民遗物调查/08-水井封锁告示.webp": (700, 270, 1670, 1170),
    "囚命/07-【人偶基地簿书】第一处实验基地.webp": (820, 300, 1670, 1180),
}


def page_bbox(image: Image.Image):
    x0, y0, x1, y1 = 550, 220, 1710, 1250
    roi = image.convert("HSV").crop((x0, y0, x1, y1)).resize(((x1 - x0) // 4, (y1 - y0) // 4), Image.BILINEAR)
    hsv = np.asarray(roi)
    mask = (hsv[:, :, 1] > 40) & (hsv[:, :, 2] > 45)
    height, width = mask.shape
    seed = None
    for radius in range(150):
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
    if count < 150:
        return None
    scale_x = (x1 - x0) / width
    scale_y = (y1 - y0) / height
    return (
        round(x0 + min_x * scale_x),
        round(y0 + min_y * scale_y),
        round(x0 + (max_x + 1) * scale_x),
        round(y0 + (max_y + 1) * scale_y),
    )


def main() -> int:
    lines = REPORT.read_text(encoding="utf-8").splitlines()
    changed = 0
    for line in lines:
        rel, book_id, _no, _title, shot, _w, _h = line.split("\t")
        source = ROOT / "data" / "raw" / "game-pages-all" / book_id / shot
        target = ROOT / "public" / "assets" / "game" / "books" / "pages" / rel
        image = Image.open(source)
        if rel in MANUAL:
            crop = MANUAL[rel]
        else:
            bbox = page_bbox(image)
            if not bbox:
                continue
            left, top, right, bottom = bbox
            crop = (
                max(550, left - 24),
                max(240, top - 24),
                min(1710, right + 24),
                min(1300, bottom + 24),
            )
        temp = target.with_suffix(".tmp.webp")
        image.crop(crop).save(temp, "WEBP", quality=90, method=6)
        Image.open(temp).verify()
        os.replace(temp, target)
        changed += 1
        print(f"{rel} -> {crop[2]-crop[0]}x{crop[3]-crop[1]}")
    print(f"fixed {changed}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
