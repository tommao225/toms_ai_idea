"""Build data/places/index.json from the per-region files."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PLACES = ROOT / "data" / "places"


def main() -> None:
    places = []
    for path in sorted(PLACES.glob("*.json")):
        if path.name == "index.json":
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        works = data.get("works", [])
        kinds = {}
        for work in works:
            kinds[work["kind"]] = kinds.get(work["kind"], 0) + 1
        places.append(
            {
                "id": data["id"],
                "name": data["name"],
                "order": data.get("order", 99),
                "summary": data.get("summary", ""),
                "workCount": len(works),
                "kinds": kinds,
            }
        )

    places.sort(key=lambda item: item["order"])
    manifest = {
        "placeCount": len(places),
        "workCount": sum(item["workCount"] for item in places),
        "places": places,
    }
    (PLACES / "index.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"places={manifest['placeCount']} works={manifest['workCount']}")


if __name__ == "__main__":
    main()
