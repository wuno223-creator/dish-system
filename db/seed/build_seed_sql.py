#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
把 ingredients.csv / dishes.csv 编译成可直接执行的 003_seed_data.sql。
用法（在本目录下）：
    python build_seed_sql.py
CSV 改动后重跑即可，产物覆盖 ../../db/003_seed_data.sql。
"""
import csv
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "003_seed_data.sql"))


def arr_text(values):
    values = [v for v in values if v]
    if not values:
        return "'{}'::text[]"
    return "array[" + ", ".join("'" + v.replace("'", "''") + "'" for v in values) + "]"


def arr_int(values):
    values = [v for v in values if v]
    if not values:
        return "'{}'::int[]"
    return "array[" + ", ".join(values) + "]"


def split_pipe(value):
    return [v.strip() for v in (value or "").split("|") if v.strip()]


def main():
    with open(os.path.join(HERE, "ingredients.csv"), encoding="utf-8-sig") as f:
        ingredients = list(csv.DictReader(f))
    with open(os.path.join(HERE, "dishes.csv"), encoding="utf-8-sig") as f:
        dishes = list(csv.DictReader(f))

    name_to_id = {row["name"]: row["id"] for row in ingredients}
    lines = []
    lines.append("-- 由 db/seed/build_seed_sql.py 自动生成，请勿手改")
    lines.append("-- 依赖：先执行 001_schema.sql")
    lines.append("begin;")
    lines.append("")

    # 食材
    lines.append("insert into ingredients (id, name, category, allergen_cats, season_months, price_level, unit) values")
    rows = []
    for r in ingredients:
        rows.append("  (%s, %s, %s, %s, %s, %s, %s)" % (
            "'" + r["id"] + "'",
            "'" + r["name"] + "'",
            "'" + r["category"] + "'",
            arr_text([c.strip() for c in (r["allergen_cats"] or "").split(",") if c.strip()]),
            arr_int([m.strip() for m in (r["season_months"] or "").split(",") if m.strip()]),
            r["price_level"],
            "'" + r["unit"] + "'",
        ))
    lines.append(",\n".join(rows))
    lines.append("on conflict (id) do nothing;")
    lines.append("")

    # 菜品
    lines.append("insert into dishes (id, name, status, source, dish_type, protein_level, dark_veg, spice_level, taste_tags, cost_level, work_level, prep_minutes) values")
    rows = []
    for r in dishes:
        rows.append("  (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)" % (
            "'" + r["id"] + "'",
            "'" + r["name"] + "'",
            "'" + r["status"] + "'",
            "'" + r["source"] + "'",
            "'" + r["dish_type"] + "'",
            "'" + r["protein_level"] + "'",
            "true" if r["dark_veg"].lower() == "true" else "false",
            r["spice_level"],
            arr_text(split_pipe(r["taste_tags"])),
            r["cost_level"],
            r["work_level"],
            r["prep_minutes"],
        ))
    lines.append(",\n".join(rows))
    lines.append("on conflict (id) do nothing;")
    lines.append("")

    # 菜品主料
    rows = []
    missing = []
    for r in dishes:
        for ing_name in split_pipe(r["main_ingredients"]):
            ing_id = name_to_id.get(ing_name)
            if not ing_id:
                missing.append(r["name"] + " -> " + ing_name)
                continue
            rows.append("  ('%s', '%s', true)" % (r["id"], ing_id))
    lines.append("insert into dish_ingredients (dish_id, ingredient_id, is_main) values")
    lines.append(",\n".join(rows))
    lines.append("on conflict (dish_id, ingredient_id) do nothing;")
    lines.append("")

    # 演示邀请码
    lines.append("insert into invite_codes (code, week_no, expires_at, max_uses) values")
    lines.append("  ('COMMUNITY-2026', '2026-W49', now() + interval '90 days', 60)")
    lines.append("on conflict (code) do nothing;")
    lines.append("")
    lines.append("commit;")

    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines) + "\n")

    print("ingredients:", len(ingredients))
    print("dishes:", len(dishes))
    print("dish_ingredients:", len(rows))
    if missing:
        print("!! 未匹配的食材:", ", ".join(missing))
    print("written:", OUT)


if __name__ == "__main__":
    main()
