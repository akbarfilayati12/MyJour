"""
Build a reconciliation fixture from the original Excel workbook (read-only, stdlib only).

Usage:  py -I export_excel_fixture.py <workbook.xlsx> <out.json>

The output holds (a) every row mapped to the app's data model and (b) the "expected" figures:
  * cached values that Excel itself computed (Dashboard sums, IBADAH Total column), and
  * figures recomputed here straight from the raw cells, independent of the app code.
Write the output somewhere git-ignored (e.g. data/): it contains personal data.
"""
import collections
import datetime
import hashlib
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

NS = {
    "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "rel": "http://schemas.openxmlformats.org/package/2006/relationships",
}
EPOCH = datetime.date(1899, 12, 30)
MONTHS = {"January", "February", "March", "April", "May", "June", "July", "August", "Agustus",
          "September", "October", "November", "December", "Desember"}
HABITS = ["Shubuh", "Dzuhur", "Ashar", "Magrib", "Isya", "Baca Al-Qur'an", "Dhuha", "Tarawih", "Tahajud", "Puasa Sunnah"]
YEAR = 2026


# ---------------------------------------------------------------- minimal xlsx reader
def col_idx(ref):
    n = 0
    for ch in re.match(r"[A-Z]+", ref).group(0):
        n = n * 26 + ord(ch) - 64
    return n - 1


def load(path):
    z = zipfile.ZipFile(path, "r")
    rels = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels")).findall("rel:Relationship", NS)}
    sst = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS):
            sst.append("".join(t.text or "" for t in si.iter("{%s}t" % NS["m"])))
    numfmts, is_date, xf_fmt = {}, [], []
    st = ET.fromstring(z.read("xl/styles.xml"))
    for nf in st.findall("m:numFmts/m:numFmt", NS):
        numfmts[int(nf.get("numFmtId"))] = nf.get("formatCode")
    for xf in st.findall("m:cellXfs/m:xf", NS):
        fid = int(xf.get("numFmtId", 0))
        xf_fmt.append(fid)
        if fid >= 164:
            code = re.sub(r'"[^"]*"|\[[^\]]*\]|\\.', "", numfmts.get(fid, ""))
            is_date.append(bool(re.search(r"[dmyh]", code, re.I)))
        else:
            is_date.append(fid in set(range(14, 23)) | set(range(45, 48)))
    sheets = {}
    for s in ET.fromstring(z.read("xl/workbook.xml")).findall("m:sheets/m:sheet", NS):
        target = rels[s.get("{%s}id" % NS["r"])].lstrip("/")
        sheets[s.get("name")] = target if target.startswith("xl/") else "xl/" + target
    return z, sst, numfmts, xf_fmt, is_date, sheets


def read_sheet(z, path, sst, numfmts, xf_fmt, is_date):
    """row number -> {col index -> (value, kind, number-format-code)}"""
    rows = {}
    for row in ET.fromstring(z.read(path)).iter("{%s}row" % NS["m"]):
        cells = {}
        for c in row.findall("m:c", NS):
            t, s = c.get("t"), int(c.get("s", 0))
            v = c.find("m:v", NS)
            val, kind = None, "empty"
            if t == "s" and v is not None:
                val, kind = sst[int(v.text)], "str"
            elif t == "inlineStr":
                val, kind = "".join(x.text or "" for x in c.iter("{%s}t" % NS["m"])), "str"
            elif t == "str" and v is not None:
                val, kind = v.text, "str"
            elif t == "b" and v is not None:
                val, kind = bool(int(v.text)), "bool"
            elif v is not None and v.text is not None:
                val = float(v.text)
                kind = "date" if s < len(is_date) and is_date[s] else "num"
            fid = xf_fmt[s] if s < len(xf_fmt) else 0
            cells[col_idx(c.get("r"))] = (val, kind, numfmts.get(fid, fid))
        rows[int(row.get("r"))] = cells
    return rows


def iso(serial):
    return (EPOCH + datetime.timedelta(days=int(serial))).isoformat()


def txt(v):
    return "" if v is None else str(v).strip()


# ---------------------------------------------------------------- export
def main(xlsx, out):
    z, sst, numfmts, xf_fmt, is_date, sheets = load(xlsx)
    S = {n: read_sheet(z, p, sst, numfmts, xf_fmt, is_date) for n, p in sheets.items()}
    get = lambda sh, r, c: (S[sh].get(r, {}).get(c) or (None, "empty", None))[0]
    kind = lambda sh, r, c: (S[sh].get(r, {}).get(c) or (None, "empty", None))[1]
    meta = lambda i, p: {"id": f"{p}{i}", "createdAt": 0, "updatedAt": 0}

    # ---- FINANCE: rows with a date. One amount column per row decides the type.
    finance, mismatch = [], []
    f_by_date = collections.defaultdict(lambda: collections.defaultdict(float))
    f_by_label = collections.defaultdict(lambda: collections.defaultdict(float))
    out_by_cat = collections.defaultdict(float)
    totals = {"income": 0.0, "outcome": 0.0, "saving": 0.0}
    month_names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    label_to_num = {m: i + 1 for i, m in enumerate(month_names)}
    for r in sorted(S["FINANCE"]):
        if r == 1 or kind("FINANCE", r, 1) != "date":
            continue
        inc, outc, sav = (get("FINANCE", r, c) for c in (2, 3, 4))
        for typ, val in (("income", inc), ("outcome", outc), ("saving", sav)):
            if not isinstance(val, float):
                continue
            d = iso(get("FINANCE", r, 1))
            finance.append({**meta(len(finance), "f"), "date": d, "type": typ, "amount": int(val), "platform": txt(get("FINANCE", r, 5)),
                            "category": txt(get("FINANCE", r, 7)), "note": txt(get("FINANCE", r, 6))})
            totals[typ] += val
            f_by_date[d[:7]][typ] += val
            lab = label_to_num.get(txt(get("FINANCE", r, 0)))
            if lab:
                f_by_label[f"{YEAR}-{lab:02d}"][typ] += val
                if f"{YEAR}-{lab:02d}" != d[:7]:
                    mismatch.append({"row": r, "type": typ, "amount": int(val), "label": txt(get("FINANCE", r, 0)), "dateMonth": d[:7]})
            if typ == "outcome":
                out_by_cat[txt(get("FINANCE", r, 7))] += val

    # ---- IBADAH: matrix (month blocks x habit rows x day columns)
    ibadah, month_no = [], 0
    raw_true, excel_total = collections.defaultdict(dict), collections.defaultdict(dict)
    for r in sorted(S["IBADAH"]):
        if get("IBADAH", r, 0) in MONTHS:
            month_no += 1
        habit = get("IBADAH", r, 1)
        if habit not in HABITS or month_no == 0:
            continue
        mkey = f"{YEAR}-{month_no:02d}"
        dim = (datetime.date(YEAR + (month_no == 12), month_no % 12 + 1, 1) - datetime.timedelta(days=1)).day
        n_true = 0
        for day in range(1, dim + 1):
            if kind("IBADAH", r, day + 1) != "bool":
                continue
            done = bool(get("IBADAH", r, day + 1))
            n_true += done
            ibadah.append({**meta(len(ibadah), "i"), "date": f"{mkey}-{day:02d}", "habit": habit, "done": done})
        raw_true[mkey][habit] = n_true
        excel_total[mkey][habit] = get("IBADAH", r, 33)

    # ---- DAILY: 365 rows, 5 planning pairs + 5 reality pairs
    def slot(r, c):
        pillar, act = txt(get("DAILY", r, c)), txt(get("DAILY", r, c + 1))
        return {"pillar": pillar, "activity": "" if act == "unplanning" else act}

    daily, pillar_counts, logged = [], collections.Counter(), 0
    for r in range(3, 368):
        d = iso(get("DAILY", r, 1))
        plan = [slot(r, c) for c in (3, 5, 7, 9, 11)]
        real = [slot(r, c) for c in (14, 16, 18, 20, 22)]
        note = lambda c: "" if txt(get("DAILY", r, c)) == "-" else txt(get("DAILY", r, c))
        daily.append({**meta(len(daily), "d"), "date": d, "plan": plan, "planNote": note(13), "real": real, "realNote": note(24)})
        if any(s["pillar"] or s["activity"] for s in real):
            logged += 1
        for s in real:
            if s["pillar"]:
                pillar_counts[s["pillar"]] += 1

    # ---- BOOK: rows 3..20 (book "1984" is stored as a number in Excel)
    books = []
    for r in range(3, 21):
        rating = txt(get("BOOK", r, 5)).count("⭐")
        pages, end = get("BOOK", r, 3), get("BOOK", r, 8)
        raw_title = get("BOOK", r, 0)
        title = str(int(raw_title)) if kind("BOOK", r, 0) == "num" else txt(raw_title)
        books.append({**meta(len(books), "b"), "title": title, "author": txt(get("BOOK", r, 1)), "source": txt(get("BOOK", r, 2)),
                      "pages": int(pages) if isinstance(pages, float) else None,
                      "status": "Finished" if txt(get("BOOK", r, 4)) == "Finish" else "Reading", "rating": rating,
                      "genre": txt(get("BOOK", r, 6)),
                      "startDate": iso(get("BOOK", r, 7)) if kind("BOOK", r, 7) == "date" else "",
                      "endDate": iso(end) if kind("BOOK", r, 8) == "date" else "", "essence": txt(get("BOOK", r, 9))})
    fin_books = [b for b in books if b["status"] == "Finished"]
    rated = [b["rating"] for b in fin_books if b["rating"] > 0]

    # ---- WISHLIST: rows with an item. NOTE column is a checkbox = bought.
    wish = []
    for r in range(2, 990):
        if get("WISHLIST", r, 3) is None:
            continue
        price, rprice, rdate_raw = get("WISHLIST", r, 4), get("WISHLIST", r, 7), get("WISHLIST", r, 6)
        wish.append({**meta(len(wish), "w"), "item": txt(get("WISHLIST", r, 3)), "category": txt(get("WISHLIST", r, 0)),
                     "date": iso(get("WISHLIST", r, 2)), "price": int(price) if isinstance(price, float) else None,
                     "bought": bool(get("WISHLIST", r, 5)),
                     "realDate": iso(rdate_raw) if kind("WISHLIST", r, 6) == "date" else "",
                     "realPrice": int(rprice) if isinstance(rprice, float) else None,
                     "note": rdate_raw if isinstance(rdate_raw, str) else ""})
    pending = [w for w in wish if not w["bought"]]
    bought = [w for w in wish if w["bought"]]

    fmts = collections.defaultdict(set)
    for sh, cols in (("DAILY", [1]), ("FINANCE", [1]), ("BOOK", [7, 8]), ("WISHLIST", [2, 6])):
        for cells in S[sh].values():
            for c in cols:
                if c in cells and cells[c][1] == "date":
                    fmts[sh].add(str(cells[c][2]))

    fixture = {
        "source": {"file": xlsx.replace("\\", "/").split("/")[-1], "sha256": hashlib.sha256(open(xlsx, "rb").read()).hexdigest()},
        "dateDisplayFormats": {k: sorted(v) for k, v in fmts.items()},
        "collections": {"finance": finance, "ibadah": ibadah, "daily": daily, "book": books, "wishlist": wish},
        "excel": {
            "dashboardCached": {"income": get("DASHBOARD", 4, 5), "outcome": get("DASHBOARD", 8, 5), "savings": get("DASHBOARD", 12, 5),
                                "bookCount": get("DASHBOARD", 17, 5), "pages": get("DASHBOARD", 20, 5)},
            "finance": {"rows": len(finance), "recomputed": totals,
                        "byMonthByDate": {k: dict(v) for k, v in f_by_date.items()},
                        "byMonthByLabel": {k: dict(v) for k, v in f_by_label.items()},
                        "labelMismatch": mismatch, "outcomeByCategory": dict(out_by_cat)},
            "ibadah": {"cachedTotal": excel_total, "recountedTrue": raw_true},
            "daily": {"rows": len(daily), "logged": logged, "pillarCounts": dict(pillar_counts)},
            "book": {"rows": len(books), "finished": len(fin_books), "reading": len(books) - len(fin_books),
                     "pagesAll": sum(b["pages"] or 0 for b in books), "pagesFinished": sum(b["pages"] or 0 for b in fin_books),
                     "avgRating": sum(rated) / len(rated) if rated else 0},
            "wishlist": {"rows": len(wish), "pendingCount": len(pending), "pendingTotal": sum(w["price"] or 0 for w in pending),
                         "boughtCount": len(bought),
                         "boughtSpent": sum((w["realPrice"] if w["realPrice"] is not None else (w["price"] or 0)) for w in bought),
                         "priceAll": sum(w["price"] or 0 for w in wish),
                         "unpricedPending": sum(1 for w in pending if w["price"] is None)},
        },
    }
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(fixture, fh, ensure_ascii=False, indent=1)
    print("wrote", out, {k: len(v) for k, v in fixture["collections"].items()})


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
