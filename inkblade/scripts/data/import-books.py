"""Fetch the 22-book / 218-page catalogue from a public guide and normalize it.

The source is a fan guide that transcribed the in-game book menu. We only keep
bibliographic fields (book title, page number, page title, region) and whether a
pickup-location screenshot exists. Page bodies are not copied here.
"""

from __future__ import annotations

import json
import re
import urllib.request
from datetime import date
from pathlib import Path

from lxml import html

SOURCE = "https://www.phantombladezero.space/zh/books"
OUT = Path(__file__).resolve().parents[2] / "data" / "raw" / "books-catalog.json"

# Keep the guide's wording, but make the region groups explicit. Some pages use
# "赤红森林"/"血色森林" and "魂断山"/"断魂山" interchangeably.
REGION_GROUPS = {
    "赤红森林": "血色森林",
    "血色森林": "血色森林",
    "魂断山": "断魂山",
    "断魂山": "断魂山",
    "梅谷湖域": "梅姑湖",
    "梅姑湖": "梅姑湖",
    "跨区域": "跨区域",
}


def fetch(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=40) as response:
        return response.read().decode("utf-8")


def text(node) -> str:
    return re.sub(r"\s+", " ", node.text_content()).strip()


def main() -> None:
    doc = html.fromstring(fetch(SOURCE))
    books = []

    for section in doc.xpath('//section[starts-with(@aria-labelledby, "grp-")]'):
        heading = section.xpath('.//h2')
        if not heading:
            continue
        title = text(heading[0])
        slug = heading[0].get("id", "").removeprefix("grp-")
        rows = section.xpath('.//tbody/tr')
        if not slug or not rows:
            continue

        pages = []
        for row in rows:
            number = row.xpath("./th[1]")
            page = row.xpath("./td[2]")
            region = row.xpath("./td[3]")
            if not (number and page and region):
                continue
            raw_region = text(region[0])
            pages.append(
                {
                    "no": int(text(number[0])),
                    "title": text(page[0]),
                    "region": raw_region,
                    "regionGroup": REGION_GROUPS.get(raw_region, raw_region),
                    "hasLocationShot": bool(
                        row.xpath('./td[contains(@class, "catalog-thumb-cell")]//a')
                    ),
                }
            )

        pages.sort(key=lambda item: item["no"])
        regions = list(dict.fromkeys(page["regionGroup"] for page in pages))
        books.append(
            {
                "id": slug,
                "title": title,
                "pageCount": len(pages),
                "regions": regions,
                "pages": pages,
            }
        )

    payload = {
        "source": SOURCE,
        "sourceNote": "册名、页名、区域来自玩家攻略站；页内正文未收录。",
        "fetchedAt": date.today().isoformat(),
        "bookCount": len(books),
        "pageCount": sum(book["pageCount"] for book in books),
        "books": books,
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {OUT}")
    print(f"books={payload['bookCount']} pages={payload['pageCount']}")


if __name__ == "__main__":
    main()

