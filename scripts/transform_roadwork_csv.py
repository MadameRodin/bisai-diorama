import csv, json, hashlib, re, unicodedata, sys

SRC = "/root/.claude/uploads/90418c0a-cc8b-5450-891c-a402789ca004/1f083a13-tokyo_road_construction_2026_06_07_official.csv"
OUT = "/home/claude/bisai-diorama/src/data/road_construction_2026_06_07.json"
# 【2026-08-23追記（40回目改修）】町丁目ポリゴン（すみれさんご提供のtokyo_3wards_chome_polygons.geojson）
# との住所照合を、この同じスクリプトに追加した。CSVの起点・終点住所から一致する町丁目のarea_codeを
# 求め、各レコードのrelatedAreaCodesとして持たせる（地図の町丁目選択レイヤーと工事一覧を結びつけるため）。
CHOME_GEOJSON = "/root/.claude/uploads/90418c0a-cc8b-5450-891c-a402789ca004/704cba55-tokyo_3wards_chome_polygons.geojson"

TARGET_WARDS = ["文京区", "新宿区", "豊島区"]

# ---- 町丁目（area_code）照合 ----
# すみれさんのご指示：CSV住所はUnicode NFKCで正規化し、全角数字・半角数字・漢数字の丁目表記を
# 統一してから照合する。加えて、実際に住所を突き合わせたところ「雑司ヶ谷（カタカナ）」と
# 境界データ側の「雑司が谷（ひらがな）」という表記ゆれが1件見つかったため、丁目正規化とは別に
# 「ヶ」→「が」の変換もこの照合専用に行う（表示用の住所文字列そのものは変更しない）。
KANJI_DIGITS = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9}


def kanji_num_to_int(token):
    if token == "十":
        return 10
    if "十" in token:
        parts = token.split("十")
        tens = KANJI_DIGITS.get(parts[0], 1) if parts[0] else 1
        ones = KANJI_DIGITS.get(parts[1], 0) if len(parts) > 1 and parts[1] else 0
        return tens * 10 + ones
    total = 0
    for ch in token:
        total = total * 10 + KANJI_DIGITS.get(ch, 0)
    return total if total else None


CHOME_PAT = re.compile(r"([一二三四五六七八九十0-9]+)丁目")


def normalize_for_match(text):
    """住所・町丁目名を、突合専用の正規化形へ変換する（表示用の文言はここでは変更しない）。"""
    s = unicodedata.normalize("NFKC", text)
    s = re.sub(r"\s+", "", s)
    s = s.replace("ヶ", "が")

    def repl(m):
        token = m.group(1)
        n = int(token) if token.isdigit() else kanji_num_to_int(token)
        return f"{n}丁目"

    return CHOME_PAT.sub(repl, s)


def load_chome_lookup():
    """(区名, 正規化した町丁目名) -> area_code の辞書を作る。"""
    with open(CHOME_GEOJSON, encoding="utf-8") as f:
        geo = json.load(f)
    lookup = {}
    for feature in geo["features"]:
        p = feature["properties"]
        key = (p["city"], normalize_for_match(p["town"]))
        lookup[key] = p["area_code"]
    return lookup


def match_area_code(addr, lookup):
    if not addr:
        return None
    norm = normalize_for_match(addr)
    for w in TARGET_WARDS:
        if norm.startswith(w):
            return lookup.get((w, norm[len(w):]))
    return None

# 【方針】CSVの「工事内容」欄（下水道工事／電気工事／道路工事…）は122件中15種類しかなく、
# 事業者名（24種類、再開発組合・不動産会社等ノイズが多い）よりそのまま絞り込みに使うのに適している。
# すみれさんの実装条件5「工事内容で絞り込める」に沿い、フィルターの主軸は工事内容の原文（workContent）
# とし、地図の丸印（bunkyo_constructions.json、別データ）と表示色を揃えるためのcategoryは、
# 工事内容の文言から機械的に対応付ける（事業者名からの推定より実態に合うため）。
WORK_CONTENT_CATEGORY = {
    "下水道工事": "sewer",
    "仮切回し下水管\n復元工事": "sewer",
    "電気工事": "electric",
    "道路工事": "road",
    "交差点・道路改良": "road",
    "水道工事": "water",
    "電話工事": "telecom",
    "ガス工事": "gas",
    "橋梁工事": "road",
    "地下鉄工事": "rail",
    "鉄道工事": "rail",
    "路面軌道工事": "rail",
    "高速道路工事": "expressway",
    "試掘調査": "other",
    "河川工事": "other",
}

def category_of(work_content):
    return WORK_CONTENT_CATEGORY.get(work_content.strip(), "other")

def wards_of(start_addr, end_addr):
    text = (start_addr or "") + (end_addr or "")
    return [w for w in TARGET_WARDS if w in text]

def make_id(row):
    key = "|".join([
        row["道路名"], row["事業者名"], row["方向"], row["起点住所"], row["終点住所"],
        row["工事内容"], row["工事目的"], row["工事開始期間（年）"], row["工事開始期間（月）"],
        row["工事終了期間（年）"], row["工事終了期間（月）"],
    ])
    h = hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]
    return f"rw-{h}"

def to_int_or_none(v):
    v = (v or "").strip()
    if not v:
        return None
    try:
        return int(v)
    except ValueError:
        return None

def main():
    with open(SRC, encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        rows = list(reader)

    chome_lookup = load_chome_lookup()

    total_rows = len(rows)
    records = []
    duplicate_row_count = 0
    unmatched_in_scope_addresses = set()

    for row in rows:
        wards = wards_of(row["起点住所"], row["終点住所"])
        if not wards:
            continue

        work_times = []
        pairs = [
            (row["工事開始予定時間1"], row["工事終了予定時間1"]),
            (row["工事開始予定時間2"], row["工事終了予定時間2"]),
        ]
        for start, end in pairs:
            start = (start or "").strip()
            end = (end or "").strip()
            if start or end:
                work_times.append({"start": start, "end": end})

        record = {
            "id": make_id(row),
            "roadName": row["道路名"].strip(),
            "operator": row["事業者名"].strip(),
            "direction": row["方向"].strip() or None,
            "startAddress": row["起点住所"].strip(),
            "endAddress": row["終点住所"].strip() or None,
            "laneRestriction": row["車線制限の状況（制限車線数／現車線数）"].strip() or None,
            "workContent": row["工事内容"].strip(),
            "purpose": row["工事目的"].strip() or None,
            "period": {
                "startYear": to_int_or_none(row["工事開始期間（年）"]),
                "startMonth": to_int_or_none(row["工事開始期間（月）"]),
                "endYear": to_int_or_none(row["工事終了期間（年）"]),
                "endMonth": to_int_or_none(row["工事終了期間（月）"]),
            },
            "workTimes": work_times,
            "category": category_of(row["工事内容"]),
            "relatedWards": wards,
        }

        # 【2026-08-23追記（40回目改修）】起点・終点住所それぞれについて、対象3区内であれば
        # area_codeとの一致を試みる（一致しなかった住所は、架空の対応付けをせず単に含めない）。
        area_codes = []
        for addr in (row["起点住所"].strip(), row["終点住所"].strip()):
            if not addr:
                continue
            code = match_area_code(addr, chome_lookup)
            if code:
                if code not in area_codes:
                    area_codes.append(code)
            else:
                for w in TARGET_WARDS:
                    if addr.startswith(w):
                        unmatched_in_scope_addresses.add(addr)
                        break
        record["relatedAreaCodes"] = area_codes
        records.append(record)

    # dedupe by id（実装条件4「同じ工事データを内部で重複登録しない」対応）。
    # CSV自体に、道路名〜工事終了期間まで全項目が完全一致する行が2組（新宿区の工事2件）含まれていた
    # （行の値を1項目ずつ比較して確認済み。差分は皆無＝単なる転記重複）。id（主要項目のハッシュ）が
    # 一致するためここで1件にまとまる。
    seen = {}
    for r in records:
        if r["id"] in seen:
            duplicate_row_count += 1
        seen[r["id"]] = r
    records = list(seen.values())
    # 安定した並び順：区（文京区→新宿区→豊島区の優先順）→道路名→事業者名
    def sort_key(r):
        ward_priority = min(TARGET_WARDS.index(w) for w in r["relatedWards"])
        return (ward_priority, r["roadName"], r["operator"], r["id"])
    records.sort(key=sort_key)

    # 区ごとの件数は、重複除去後のrecordsから数え直す（datasetのwardCounts・records間の不整合を防ぐ）。
    # すみれさんがCSVから直接数えて確認された件数（文京区19／新宿区88／豊島区16）は、この2件の重複行を
    # 含んだ単純な行カウント。重複除去後はどちらも新宿区の行だったため、新宿区のみ88→86になる。
    ward_counts = {w: 0 for w in TARGET_WARDS}
    for r in records:
        for w in r["relatedWards"]:
            ward_counts[w] += 1

    dataset = {
        "datasetId": "tokyo-road-construction-2026-06-07",
        "description": "東京都建設局「23区内 都道の路上工事情報」（区部2026年6月～2026年7月公開分）のうち、起点・終点住所に文京区・新宿区・豊島区のいずれかが含まれる工事。すみれさんご提供のローカルCSV（tokyo_road_construction_2026_06_07_official.csv）をそのまま使用しており、ネットワークからの再取得は行っていない。CSVに緯度経度・施工線・施工ポリゴンは含まれないため、この工事データからは地図マーカーを作らない（一覧のみで提供する）。各レコードのrelatedAreaCodesは、起点・終点住所をtokyo_3wards_chome_polygons.geojsonの町丁目名と機械的に照合できた場合のみ設定しており（40回目改修）、町丁目そのものを工事地点として地図に描画するものではない。",
        "sourceDataset": "23区内 都道の路上工事情報",
        "sourceEdition": "区部2026年6月～2026年7月",
        "sourceProvider": "東京都建設局",
        "sourceUrl": "https://www.opendata.metro.tokyo.lg.jp/kensetsu/202606_todo_roadconstructioninformation.csv",
        "sourceDatasetPageUrl": "https://catalog.data.metro.tokyo.lg.jp/dataset/t000014d2000000028",
        "license": "CC BY 4.0",
        "localFileName": "tokyo_road_construction_2026_06_07_official.csv",
        "retrievedAt": "2026-08-23",
        "totalRowsInSource": total_rows,
        "matchedRowCount": len(records),
        "wardCounts": ward_counts,
        "records": records,
    }

    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(dataset, f, ensure_ascii=False, indent=2)

    records_with_area = sum(1 for r in records if r["relatedAreaCodes"])
    print("total rows in source:", total_rows)
    print("matched rows (before dedupe, any target ward):", len(records) + duplicate_row_count)
    print("duplicate rows removed:", duplicate_row_count)
    print("matched (after dedupe):", len(records))
    print("ward counts (after dedupe):", ward_counts)
    print(f"records with >=1 matched area_code: {records_with_area}/{len(records)}")
    print(f"in-scope addresses that did not match any area_code ({len(unmatched_in_scope_addresses)}):")
    for a in sorted(unmatched_in_scope_addresses):
        print(" -", a)

if __name__ == "__main__":
    main()
