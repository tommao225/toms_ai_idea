"""把 public/assets/game 从扁平目录整理成分类目录。

分类：
  ui/                    读物界面底图、纸张、翻页控件
  books/covers/          书札封面
  books/icons/           旧书册图标（备用）
  books/pages/           书札页图（低清原图与高清替换）
  titles/logo/           主标题
  titles/calligraphy/    游戏内题字
  titles/chapters/       章节徽记
  titles/endings/        结局题字
  inscriptions/          石刻、对联、牌匾（待补）
"""

from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GAME = ROOT / "public" / "assets" / "game"
DATA = ROOT / "data"


def target_dir(name: str) -> str | None:
    if name == "credits.json" or name.endswith(".md"):
        return None
    if name in {"paper.webp", "literature-bg.webp", "bookpage-active.webp", "bookpage-inactive.webp"}:
        return "ui"
    if name.startswith("arrow-"):
        return "ui"
    if name.startswith("bookicon-"):
        return "books/icons"
    if name.startswith("book-"):
        return "books/covers"
    if name.startswith("reading-") or name.startswith("page-hi-"):
        return "books/pages"
    if name.startswith("logo-"):
        return "titles/logo"
    if name.startswith("chaptername-"):
        return "titles/calligraphy"
    if name.startswith("chapter-"):
        return "titles/chapters"
    if name.startswith("ending-"):
        return "titles/endings"
    return None


def remap(path: str) -> str:
    if not path.startswith("game/"):
        return path
    rest = path.removeprefix("game/")
    if rest.startswith(("books/", "titles/", "ui/", "inscriptions/")):
        return path
    folder = target_dir(rest)
    return f"game/{folder}/{rest}" if folder else path


def main() -> None:
    for folder in [
        "ui",
        "books/covers",
        "books/icons",
        "books/pages",
        "titles/logo",
        "titles/calligraphy",
        "titles/chapters",
        "titles/endings",
        "inscriptions/couplets",
        "inscriptions/steles",
        "inscriptions/plaques",
    ]:
        (GAME / folder).mkdir(parents=True, exist_ok=True)

    for path in sorted(GAME.iterdir()):
        if not path.is_file():
            continue
        folder = target_dir(path.name)
        if not folder:
            continue
        target = GAME / folder / path.name
        if target.exists():
            raise SystemExit(f"目标已存在：{target}")
        shutil.move(str(path), str(target))
        print(f"{path.name} -> {folder}/")

    for path in sorted((DATA / "books").glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        data = remap_tree(data)
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    for path in sorted((DATA / "places").glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        data = remap_tree(data)
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    cover_map = DATA / "cover-map.json"
    if cover_map.exists():
        items = json.loads(cover_map.read_text(encoding="utf-8"))
        for item in items:
            item["path"] = remap("game/" + item["file"]).removeprefix("game/")
        cover_map.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    credits_path = GAME / "credits.json"
    credits = json.loads(credits_path.read_text(encoding="utf-8"))
    for item in credits["assets"]:
        item["output"] = remap("game/" + item["output"]).removeprefix("game/")
    credits_path.write_text(json.dumps(credits, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print("done")


def remap_tree(value):
    if isinstance(value, str):
        return remap(value)
    if isinstance(value, list):
        return [remap_tree(item) for item in value]
    if isinstance(value, dict):
        return {key: remap_tree(item) for key, item in value.items()}
    return value


if __name__ == "__main__":
    main()
