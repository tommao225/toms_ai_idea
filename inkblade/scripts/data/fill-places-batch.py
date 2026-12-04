"""把本地化表里还能确认的题壁文字一次补齐。

- 庞镇：通用联 4 副、神龛联 1 副
- 梅谷湖：民居联 3 副、水行帮联 1 副
- 悲泣溪谷：石刻 14 组
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PLACES = ROOT / "data" / "places"


def couplet(work_id: str, title: str, location: str, lines: list[str], key: str, note: str) -> dict:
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


def carving(work_id: str, title: str, location: str, lines: list[str], key: str, note: str) -> dict:
    return {
        "id": work_id,
        "kind": "carving",
        "title": title,
        "location": location,
        "carrier": "石",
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


def write_place(place_id: str, name: str, order: int, summary: str, works: list[dict]) -> None:
    data = {
        "id": place_id,
        "name": name,
        "order": order,
        "summary": summary,
        "sourceNote": "文字取自游戏本地化表；位置按资源键归入当前地域，截图与现场校字待补。",
        "works": works,
    }
    (PLACES / f"{place_id}.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


def main() -> None:
    pz = json.loads((PLACES / "pangzhen.json").read_text(encoding="utf-8"))
    pz["works"].extend(
        [
            couplet(
                "pz-tongyong-1",
                "通用对联（一）",
                "庞镇·通用门面",
                ["祭天祈福年丰稔", "法祖修为世泽长"],
                "Dlg_PZ_DuiLian_TongYong1",
                "无横批；具体门面待截图确认。",
            ),
            couplet(
                "pz-tongyong-2",
                "通用对联（二）",
                "庞镇·通用门面",
                ["东来紫气西来福", "南进祥光北进财", "时亨运泰"],
                "Dlg_PZ_DuiLian_TongYong2",
                "横批“时亨运泰”，多处通用。",
            ),
            couplet(
                "pz-tongyong-3",
                "通用对联（三）",
                "庞镇·药铺门面",
                ["祈得灾祸无", "药到福寿长"],
                "Dlg_PZ_DuiLian_TongYong3",
                "药铺门联；无横批。",
            ),
            couplet(
                "pz-tongyong-4",
                "通用对联（四）",
                "庞镇·药铺门面",
                ["消灾解厄事和顺", "去病除疾体安康", "蒙花慈佑"],
                "Dlg_PZ_DuiLian_TongYong4",
                "横批“蒙花慈佑”；与圣母信仰并存。",
            ),
            couplet(
                "pz-youshen-couplet",
                "神龛对联",
                "庞镇·神龛",
                ["千烛摇光共仰神威昭日月", "万炉升香同拜圣德佑太平", "福泽众生"],
                "Dlg_PZ_DuiLian_YouShen_1",
                "长联，横批“福泽众生”；具体神龛待截图。",
            ),
        ]
    )
    (PLACES / "pangzhen.json").write_text(
        json.dumps(pz, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    write_place(
        "meiguhu",
        "梅谷湖",
        9,
        "水行帮与渔家、船帮并存的湖域，民居、水行与商号联语都能从本地化表里校出。",
        [
            couplet(
                "mgh-minzhai-1",
                "民居对联（一）",
                "梅谷湖·民居",
                ["顺风顺水平安归", "满舱满篓富贵来", "年年有余"],
                "Dlg_Meiguhu_DuiLian_MinZhai1",
                "渔家联，横批“年年有余”。",
            ),
            couplet(
                "mgh-minzhai-2",
                "民居对联（二）",
                "梅谷湖·民居",
                ["鱼水千年合", "芝兰百世馨", "喜结良缘"],
                "Dlg_Meiguhu_DuiLian_MinZhai2",
                "婚联，横批“喜结良缘”。",
            ),
            couplet(
                "mgh-minzhai-3",
                "民居对联（三）",
                "梅谷湖·民居",
                ["浪平舟稳人安康", "花结梦引鱼满舱", "慈光普照"],
                "Dlg_Meiguhu_DuiLian_MinZhai3",
                "横批“慈光普照”，圣母信仰与湖上生活并用。",
            ),
            couplet(
                "mgh-shuixing-couplet",
                "水行帮对联",
                "梅谷湖·水行帮",
                ["生死与共风浪里", "英名长在碧波间", "情义千古"],
                "Dlg_Meiguhu_DuiLian_ShuiXing1",
                "横批“情义千古”，水行帮主题。",
            ),
        ],
    )

    groups = {
        "CangToushi1": (
            "藏头诗石刻",
            "悲泣溪谷·峡谷",
            ["熠熠星河落翠微，世外仙源醉忘归。", "其下幽泉漱玉冷，伟崖悬松伴云飞。"],
            "按两行藏头诗录文；位置待截图。",
        ),
        "ChuKou1": (
            "谷口石刻",
            "悲泣溪谷·谷口",
            ["幽谷砺剑", "危峰削壁入云端，险径盘空落雨寒。", "风行幽壑追龙啸，云卷松涛起狂澜。", "崇山峻岭终能越，江湖风雨更难安。", "磨刀砺剑明此志，除凶斩恶洗尘寰。"],
            "首行为题，后四行为诗；位置待截图。",
        ),
        "DuanShiKe1": ("断石刻（一）", "悲泣溪谷·断石", ["漱石枕流"], "四字题刻。"),
        "DuanShiKe2": ("断石刻（二）", "悲泣溪谷·断石", ["空谷清音"], "四字题刻。"),
        "DuanShiKe3": ("断石刻（三）", "悲泣溪谷·断石", ["此山中"], "三字题刻。"),
        "DuanShiKe4": ("断石刻（四）", "悲泣溪谷·断石", ["壁立千仞"], "四字题刻。"),
        "DuanShiKe5": ("断石刻（五）", "悲泣溪谷·断石", ["古洞流泉"], "四字题刻。"),
        "DuanShiKe6": ("断石刻（六）", "悲泣溪谷·断石", ["剑横北斗，踏破山河"], "八字题刻。"),
        "JueJu1": (
            "绝句石刻",
            "悲泣溪谷·峡谷",
            ["卸甲抛尘事，披蓑卧烟霞。", "长醉山光里，枕石数落花。"],
            "五言绝句；位置待截图。",
        ),
        "LongZhuMenKou": ("龙柱门口石刻", "悲泣溪谷·龙柱门口", ["禳灾止厄"], "四字题刻。"),
        "LongZhuShanYa": ("龙柱山崖石刻", "悲泣溪谷·龙柱山崖", ["上慰先祖，下安苍生"], "八字题刻。"),
        "ShanDao1": (
            "山道石刻",
            "悲泣溪谷·山道",
            ["绝涧行", "空山人迹远，苍崖古道凶。", "苔篆青阶刻，枯藤刀剑鸣。", "龙吟幽谷寂，雷响百兽惊。", "何日风云定，闲说天下平。"],
            "首行为题，后四句为五言诗；位置待截图。",
        ),
        "ShanDong1": (
            "山洞石刻",
            "悲泣溪谷·山洞",
            ["圣母慈，耀无边。悯苍生，降人间。", "劫火起，世道艰。众生苦，泪涟涟。", "仰圣容，心始安。诚一念，达九天。", "消罪业，解冤愆。度幽冥，济尘寰。", "如甘露，润心田。如明灯，破长暗。", "神恩重，报难全。愿生生，侍座前。"],
            "圣母颂六章；位置待截图。",
        ),
        "TingZi1": (
            "亭子石刻",
            "悲泣溪谷·亭子",
            ["溪山吟", "翠谷流泉绕石深，苍松覆岫锁云痕。", "飞虹饮涧摇清浅，乱竹穿风弄晓昏。", "江湖攘攘多侠客，世道昏昏恨无门。", "待将妖邪祭神鬼，藏锋洗剑隐烟村。"],
            "首行为题，后四句为七言诗；位置待截图。",
        ),
    }
    works = []
    for group, (title, location, lines, note) in groups.items():
        slug = group.lower()
        works.append(carving(f"bxg-shike-{slug}", title, location, lines, f"Dlg_XG_ShiKe_{group}", note))

    write_place(
        "beiqixigu",
        "悲泣溪谷",
        2,
        "峡谷、山洞、山道与龙柱一带的石刻群，题刻内容能从本地化表里完整校出。",
        works,
    )
    print("done")


if __name__ == "__main__":
    main()
