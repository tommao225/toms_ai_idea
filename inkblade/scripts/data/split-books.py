"""One-time migration: split the monolithic catalogue into one file per book.

Run after scripts/data/import-books.py has produced data/books.json and the editorial
metadata lives in data/book-meta.json. The split output becomes the source of
truth; the two input files are removed afterwards.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
BOOKS = DATA / "books"


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def main() -> None:
    catalogue = load(DATA / "raw" / "books-catalog.json")
    meta = {item["id"]: item for item in load(DATA / "book-meta.json")["books"]}
    BOOKS.mkdir(parents=True, exist_ok=True)

    index = []
    for book in catalogue["books"]:
        extra = meta.get(book["id"])
        if extra is None:
            raise SystemExit(f"missing metadata: {book['id']}")
        merged = {
            "id": book["id"],
            "title": book["title"],
            "seal": extra["seal"],
            "category": extra["category"],
            "hand": extra["hand"],
            "handStatus": extra["handStatus"],
            "script": extra["script"],
            "carrier": extra["carrier"],
            "summary": extra["summary"],
            "featured": extra["featured"],
            "source": catalogue["source"],
            "sourceNote": catalogue["sourceNote"],
            "pageCount": book["pageCount"],
            "regions": book["regions"],
            "pages": book["pages"],
        }
        path = BOOKS / f"{book['id']}.json"
        path.write_text(json.dumps(merged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        index.append(
            {
                "id": book["id"],
                "title": book["title"],
                "seal": extra["seal"],
                "category": extra["category"],
                "pageCount": book["pageCount"],
                "regions": book["regions"],
                "featured": extra["featured"],
            }
        )

    manifest = {
        "source": catalogue["source"],
        "sourceNote": catalogue["sourceNote"],
        "bookCount": len(index),
        "pageCount": sum(item["pageCount"] for item in index),
        "books": index,
    }
    (BOOKS / "index.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"wrote {len(index)} books, {manifest['pageCount']} pages")


if __name__ == "__main__":
    main()

