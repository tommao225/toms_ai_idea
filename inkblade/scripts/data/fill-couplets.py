"""把游戏本地化表里的联文补进题壁数据。

只补已经拿到上下联的条目；没有截图的仍标 imageStatus=pending。
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PLACES = ROOT / "data" / "places"


def load(name: str):
    return json.loads((PLACES / f"{name}.json").read_text(encoding="utf-8"))


def couplet(
    work_id: str,
    title: str,
    location: str,
    lines: list[str],
    key: str,
    note: str,
) -> dict:
    return {
        "id": work_id,
        "kind": "couplet",
        "title": title,
        "location": location,
        "carrier": "木",
        "script": None,
        "transcription": "\n".join(lines),
        "transcriptionStatus": "verified",
        "image": None,
        "imageStatus": "pending",
        "certainty": "reported",
        "note": note,
        "evidence": [f"loc: {key}"],
        "sources": [],
    }


def fill(existing: dict, lines: list[str], key: str, note: str) -> None:
    existing["transcription"] = "\n".join(lines)
    existing["transcriptionStatus"] = "verified"
    existing["certainty"] = "reported"
    existing["note"] = note
    existing["evidence"] = [f"loc: {key}"]
    existing.pop("instances", None)


def main() -> None:
    pz = load("pangzhen")
    by_id = {work["id"]: work for work in pz["works"]}

    fill(
        by_id["pz-jiulou-couplet"],
        ["洗尘何必桃源去", "留客全凭酒肴香", "且尽杯中"],
        "Dlg_PZ_DuiLian_JiuLou",
        "上、下联与横批取自游戏内本地化；匾额与门面截图待补。",
    )
    fill(
        by_id["pz-baguage-couplet"],
        ["量功量名无量天下英雄", "利真利是还利武林众生"],
        "Dlg_PZ_DuiLian_BaGuaGe",
        "联文取自游戏内本地化；位置与字迹待截图确认。",
    )

    pz["works"] = [work for work in pz["works"] if work["id"] not in {"pz-minju-couplets", "pz-wushi-couplet"}]
    pz["works"].extend(
        [
            couplet(
                "pz-minju-1",
                "民居对联（一）",
                "庞镇·民居",
                ["琴棋书画诗酒花", "柴米油盐酱醋茶", "人间仙境"],
                "Dlg_PZ_DuiLian_MinJu1",
                "生活对联，横批“人间仙境”。",
            ),
            couplet(
                "pz-minju-2",
                "民居对联（二）",
                "庞镇·民居",
                ["春夏冰酿凝玉翠", "秋冬冻醪耀金光", "四时来财"],
                "Dlg_PZ_DuiLian_MinJu2",
                "与庞镇冰酿有关的民居联。",
            ),
            couplet(
                "pz-minju-3",
                "民居对联（三）",
                "庞镇·民居",
                ["荆树有花兄弟乐", "砚田无税子孙耕"],
                "Dlg_PZ_DuiLian_MinJu3",
                "无横批；联文取自本地化。",
            ),
            couplet(
                "pz-wushi-1",
                "武师宅对联（一）",
                "庞镇·武师宅",
                ["声震河山除百祟", "身披锦绣吐千祥", "狮舞太平"],
                "Dlg_PZ_DuiLian_WuShi1",
                "舞狮与武师宅相关。",
            ),
            couplet(
                "pz-wushi-2",
                "武师宅对联（二）",
                "庞镇·武师宅",
                ["鼓声雷动惊天地", "狮影神威烁古今"],
                "Dlg_PZ_DuiLian_WuShi2",
                "舞狮主题；无横批。",
            ),
            couplet(
                "pz-wushi-3",
                "武师宅对联（三）",
                "庞镇·武师宅",
                ["腾挪辗转动惊三千世界", "起落跌宕气贯九重高天"],
                "Dlg_PZ_DuiLian_WuShi3",
                "长联，舞狮身法。",
            ),
            couplet(
                "pz-zuzhijiuguan-couplet",
                "组织酒馆对联",
                "庞镇·组织酒馆",
                ["杯中幻梦迷仙客", "醉里孤歌作鬼邻"],
                "Dlg_PZ_DuiLian_ZuZhiJiuGuan1",
                "组织酒馆门联，无横批。",
            ),
        ]
    )
    (PLACES / "pangzhen.json").write_text(
        json.dumps(pz, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    lj = load("lujiacun")
    lj_by_id = {work["id"]: work for work in lj["works"]}
    fill(
        lj_by_id["lj-yuanzi-couplet"],
        ["风调雨顺岁岁好", "五谷丰登年年兴", "万事如意"],
        "Dlg_LJC_DuiLian_MinZhai1",
        "攻略写“河道东面院子”；联文对应本地化第一副民宅联，具体院落待截图确认。",
    )
    fill(
        lj_by_id["lj-duilian-3"],
        ["蒙花普度麟子送", "圣母赐福人丁兴", "儿孙满堂"],
        "Dlg_LJC_DuiLian_MinZhai3",
        "圣母信仰进入民宅的一副；位置待截图。",
    )
    fill(
        lj_by_id["lj-duilian-4"],
        ["带犬入山平安返", "携弓出猎满载归", "圣母慈佑"],
        "Dlg_LJC_DuiLian_MinZhai4",
        "猎户门联；位置待截图。",
    )
    lj["works"].extend(
        [
            couplet(
                "lj-minzhai-2",
                "民宅对联（二）",
                "陆家村·民宅",
                ["富贵平安福满堂", "吉祥如意家兴旺", "心想事成"],
                "Dlg_LJC_DuiLian_MinZhai2",
                "本地化中的第二副民宅联。",
            ),
            couplet(
                "lj-minzhai-5",
                "民宅对联（五）",
                "陆家村·民宅",
                ["蒙花慈母施甘霖，救苦救难慰众心", "乱世迷途得指引，极乐洪恩启陆门"],
                "Dlg_LJC_DuiLian_MinZhai5",
                "长联，圣母信仰主题；无横批。",
            ),
            couplet(
                "lj-minzhai-6",
                "民宅对联（六）",
                "陆家村·民宅",
                ["蒙花广布陆氏列祖承福泽", "结缨梦里百代子孙沐慈光"],
                "Dlg_LJC_DuiLian_MinZhai6",
                "长联，陆氏宗族主题；无横批。",
            ),
        ]
    )
    (PLACES / "lujiacun.json").write_text(
        json.dumps(lj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()

