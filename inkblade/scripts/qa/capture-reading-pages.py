"""Capture every page of every unlocked book from the in-game reading menu.

Prerequisites:
- Phantom Blade Zero is running at 2560x1440, reading tab open, book grid visible,
  selection on the top-left book.
- Do not move the mouse or press keys while the script runs.

The script uses fixed UI coordinates for this resolution, page dots to read the
page count, D to turn pages, and the on-screen back button to return to the grid.
"""

from __future__ import annotations

import argparse
import ctypes
import hashlib
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageGrab

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "raw" / "game-pages-all"
USER32 = ctypes.windll.user32

SPACE = 0x20
ESC = 0x1B
D = 0x44
LEFT = 0x25
RIGHT = 0x27
DOWN = 0x28

PAGE_DOT = (1725, 450)
BACK = (2360, 1380)
DOT_CROP = (1650, 430, 2400, 475)


def focus_game() -> None:
    hwnd = USER32.GetForegroundWindow()
    if hwnd:
        USER32.SetForegroundWindow(hwnd)
    time.sleep(0.3)


def click(point: tuple[int, int], wait: float = 0.7) -> None:
    USER32.SetCursorPos(*point)
    time.sleep(0.15)
    USER32.mouse_event(2, 0, 0, 0, 0)
    time.sleep(0.08)
    USER32.mouse_event(4, 0, 0, 0, 0)
    time.sleep(wait)


def press(vk: int, count: int = 1, wait: float = 0.08) -> None:
    for _ in range(count):
        USER32.keybd_event(vk, 0, 0, 0)
        USER32.keybd_event(vk, 0, 2, 0)
        time.sleep(wait)


def grab() -> Image.Image:
    return ImageGrab.grab(all_screens=True)


def dot_count(image: Image.Image) -> int:
    gray = image.convert("L").crop(DOT_CROP)
    columns = (np.asarray(gray) > 150).sum(axis=0)
    runs: list[tuple[int, int]] = []
    start: int | None = None
    for index, value in enumerate(columns > 2):
        if value and start is None:
            start = index
        elif not value and start is not None:
            runs.append((start, index - 1))
            start = None
    if start is not None:
        runs.append((start, len(columns) - 1))

    merged: list[list[int]] = []
    for begin, end in runs:
        if merged and begin - merged[-1][1] <= 4:
            merged[-1][1] = end
        else:
            merged.append([begin, end])
    return len(merged)


def save_page(folder: Path, index: int) -> str:
    image = grab()
    path = folder / f"{index:02d}.png"
    image.save(path)
    return hashlib.md5(image.tobytes()).hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--books", type=int, default=22, help="number of grid cards to capture")
    args = parser.parse_args()

    focus_game()
    OUT.mkdir(parents=True, exist_ok=True)
    log = (OUT / "log.txt").open("w", encoding="utf-8")

    row = col = 0
    total_pages = 0
    try:
        for book in range(1, args.books + 1):
            press(SPACE, wait=0.9)
            time.sleep(0.5)
            count = dot_count(grab())
            print(f"book {book:02d}: {count} pages", flush=True)
            log.write(f"book {book:02d} pages={count}\n")
            log.flush()
            if count < 1 or count > 30:
                print("unexpected page count, stop", file=sys.stderr)
                return 2

            click(PAGE_DOT)
            folder = OUT / f"book-{book:02d}"
            folder.mkdir(exist_ok=True)
            for page in range(1, count + 1):
                save_page(folder, page)
                if page < count:
                    press(D, wait=0.62)
            total_pages += count

            click(BACK)
            time.sleep(0.4)

            if book == args.books:
                break
            if col < 2:
                press(RIGHT, wait=0.25)
                col += 1
            else:
                press(DOWN, wait=0.25)
                press(LEFT, 2, wait=0.12)
                row += 1
                col = 0
    finally:
        log.write(f"total={total_pages}\n")
        log.close()

    print(f"done: {total_pages} pages", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
