#!/usr/bin/env python3
"""Validate editorial JSON, prepend cases, and preserve every other byte of index.html."""
import datetime as dt
import json
import re
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
CASES = re.compile(r"(const cases=\[\s*\n)([\s\S]*?)(\n\];)")
TRAITS = re.compile(r"(const voteTraits=\{)([^\n]*?)(\};)")
EDITORIAL = re.compile(r"(const editorialCards=\{)([^\n]*?)(\};)")
EDITORIAL_MOTIFS = {"sosyal medya":"phone","arkadaşlık":"mic","aile":"book","para":"receipt","iş":"briefcase","ilişki":"mirror","günlük hayat":"calendar"}
FIELDS = {"region", "cat", "tag", "title", "story", "a", "b", "sourceType", "sourceLabel", "sourceUrl", "traits"}
TRAIT_KEYS = {"boundaries", "empathy", "fairness", "harmony", "autonomy", "nuance", "critical", "trust"}
REGIONS = {"turkiye", "dunya"}
CATEGORIES = {"aile", "iş", "günlük hayat", "para", "sosyal medya", "arkadaşlık", "ilişki"}
LIMITS = {"tag": 55, "title": 180, "story": 900, "a": 350, "b": 350, "sourceType": 120, "sourceLabel": 150, "sourceUrl": 2000}
def require(ok, message):
    if not ok:
        raise ValueError(message)

def today():
    return dt.datetime.now(ZoneInfo("Europe/Istanbul")).date().isoformat()

def strict_json(raw):
    def pairs(items):
        result = {}
        for key, value in items:
            require(key not in result, f"Duplicate JSON key: {key}")
            result[key] = value
        return result
    return json.loads(raw, object_pairs_hook=pairs)

def normalized(text):
    return "".join(c for c in unicodedata.normalize("NFKD", text.casefold()) if c.isalnum())

def parse(html):
    cm, tm = list(CASES.finditer(html)), list(TRAITS.finditer(html))
    require(len(cm) == len(tm) == 1, "Unexpected cases/voteTraits anchors; no write")
    c, t = cm[0], tm[0]
    cases = strict_json("[" + c[2] + "]")
    ids = [x["id"] for x in cases]
    require(all(type(i) is int and i > 0 for i in ids) and len(set(ids)) == len(ids), "Existing IDs invalid or duplicated")
    # The current literal uses numeric keys and single/double quoted ASCII trait names.
    raw = "{" + re.sub(r"(\d+)\s*:", r'"\1":', t[2]).replace("'", '"') + "}"
    traits = strict_json(raw)
    require(set(traits) == set(map(str, ids)), "Existing trait IDs do not match case IDs")
    return c, t, cases, traits

def check_js(html):
    scripts = re.findall(r"<script\b[^>]*>([\s\S]*?)</script\s*>", html, re.I)
    require(bool(scripts), "No scripts found")
    with tempfile.TemporaryDirectory() as directory:
        for index, script in enumerate(scripts):
            if script.strip():
                path = Path(directory) / f"script-{index}.js"
                path.write_text(script, encoding="utf-8")
                subprocess.run(["node", "--check", str(path)], check=True)

def json_js(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c").replace(">", r"\u003e").replace("\u2028", r"\u2028").replace("\u2029", r"\u2029")

def prepare(html, batch, date):
    require(type(batch) is dict and set(batch) == {"date", "questions"}, "Invalid batch envelope")
    require(batch["date"] == date, "Batch date is not today's Istanbul date; refresh instead of backdating")
    questions = batch["questions"]
    require(type(questions) is list and len(questions) == 5, "Exactly five questions required")
    c, t, old, old_traits = parse(html)
    em = list(EDITORIAL.finditer(html))
    require(len(em) == 1, "Missing editorial card catalog; no write")
    e = em[0]
    old_editorial = strict_json("{" + e[2] + "}")
    require(set(old_editorial) == set(str(q["id"]) for q in old), "Existing editorial coverage is incomplete; no write")
    titles = {normalized(x["title"]) for x in old}
    urls = {x.get("sourceUrl") for x in old if x.get("sourceUrl")}
    ids = []
    new = []
    new_traits = {}
    first_id = max(x["id"] for x in old) + 1
    for i, question in enumerate(questions):
        require(type(question) is dict and set(question) == FIELDS, f"Invalid question fields at {i+1}")
        require(question["region"] in REGIONS and question["cat"] in CATEGORIES, "Unknown region/category")
        for field, limit in LIMITS.items():
            value = question[field]
            require(type(value) is str and value == value.strip() and 0 < len(value) <= limit, f"Invalid {field}")
            require(not re.search(r"[<>\x00-\x1f\x7f]", value), f"Markup/control characters in {field}")
            require("kurgu" not in value.casefold(), f"Forbidden wording in {field}")
        require(question["sourceType"] == "Gündem kaynağı · Örnek olay" and "örnek" in question["story"].casefold(), "Explicit example framing required")
        url = question["sourceUrl"]
        parsed = urlsplit(url)
        require(parsed.scheme == "https" and parsed.hostname and "." in parsed.hostname and not parsed.username and not parsed.password and not re.search(r"""[\s"'<>\\]""", url), "Unsafe source URL")
        require(parsed.path not in ("", "/") or bool(parsed.query), "Use a direct source, not a homepage")
        require(url not in urls, "Repeated source URL")
        urls.add(url)
        title = normalized(question["title"])
        require(title not in titles, "Repeated question title")
        titles.add(title)
        require(normalized(question["a"]) != normalized(question["b"]), "A/B must differ")
        traits = question["traits"]
        require(type(traits) is list and len(traits) == 2 and all(v in TRAIT_KEYS for v in traits) and traits[0] != traits[1], "Invalid A/B traits")
        sid = first_id + i
        ids.append(sid)
        new_traits[str(sid)] = traits
        new.append({"id": sid, "publishedAt": date, **{k: v for k, v in question.items() if k != "traits"}, "votes": [0, 0, 0, 0]})
    require(sum(q["region"] == "turkiye" for q in new) == 3, "Expected 3 Turkey / 2 world")
    case_insert = ",\n".join(map(json_js, new)) + ",\n"
    trait_insert = "".join(f"{k}:{json_js(v)}," for k, v in new_traits.items())
    # Preserve the original wording; a category-appropriate drawn motif is the safe fallback.
    new_editorial = {str(q["id"]): {"kind": "poster", "heading": q["title"], "context": q["story"], "motif": EDITORIAL_MOTIFS[q["cat"]]} for q in new}
    editorial_insert = json_js(new_editorial)[1:-1] + ","
    # Insert from right to left; no regeneration or reformatting of existing code/data.
    insertions = sorted([(c.start(2), case_insert), (t.start(2), trait_insert), (e.start(2), editorial_insert)], reverse=True)
    output = html
    for offset, value in insertions:
        output = output[:offset] + value + output[offset:]
    _, _, actual, actual_traits = parse(output)
    require(actual[:5] == new and actual[5:] == old, "Existing questions changed")
    require(actual_traits == {**old_traits, **new_traits}, "Existing traits changed")
    # Exact round trip, proving every other original byte remains unchanged.
    cc, tt, _, _ = parse(output)
    ee = EDITORIAL.search(output)
    require(ee is not None and strict_json("{" + ee[2] + "}") == {**old_editorial, **new_editorial}, "Editorial coverage changed")
    restored = output
    for offset, value in sorted([(cc.start(2), case_insert), (tt.start(2), trait_insert), (ee.start(2), editorial_insert)], reverse=True):
        require(restored[offset:offset+len(value)] == value, "Insertion mismatch")
        restored = restored[:offset] + restored[offset+len(value):]
    require(restored == html, "Unexpected changes outside content")
    check_js(output)
    return output, ids

def self_test(html):
    check_js(html)
    date = today()
    demo = {"date": date, "questions": [
        {"region": "turkiye" if i < 3 else "dunya", "cat": "günlük hayat", "tag": "TEST",
         "title": f"Yalnızca sentetik test başlığı {i}", "story": "Bu bir örnek olay; yayımlanmaz.",
         "a": "Birinci görüş.", "b": "İkinci görüş.", "sourceType": "Gündem kaynağı · Örnek olay",
         "sourceLabel": "Test kaynağı", "sourceUrl": f"https://example.com/test-{i}", "traits": ["fairness", "empathy"]}
        for i in range(5)]}
    output, ids = prepare(html, demo, date)
    require(len(ids) == 5 and len(set(ids)) == 5, "Test insertion failed")
    for invalid in [
        {"date": "2000-01-01", "questions": demo["questions"]},
        {"date": date, "questions": demo["questions"][:4]},
        {"date": date, "questions": [{**demo["questions"][0], "sourceUrl": "javascript:alert(1)"}] + demo["questions"][1:]},
        {"date": date, "questions": [{**demo["questions"][0], "story": "<img src=x onerror=alert(1)>"}] + demo["questions"][1:]},
        {"date": date, "questions": [{**demo["questions"][0], "region": "dunya"}] + demo["questions"][1:]},
    ]:
        try:
            prepare(html, invalid, date)
        except ValueError:
            continue
        raise AssertionError("Invalid batch accepted")
    try:
        prepare(output, demo, date)
    except ValueError:
        pass
    else:
        raise AssertionError("Duplicate batch accepted")
    print("PASS: existing inline JavaScript, insertion, editorial coverage, old data, traits, dates, duplicate and invalid batch tests (no files changed)")

def main():
    path = ROOT / "index.html"
    html = path.read_bytes().decode("utf-8")
    self_test(html)
    if "--self-test" in sys.argv:
        return
    date = today()
    inbox = ROOT / "content" / "daily-inbox.json"
    ledger = ROOT / "content" / "published" / f"{date}.json"
    if not inbox.exists():
        print("NOOP: no editorial batch")
        return
    batch = strict_json(inbox.read_text(encoding="utf-8"))
    if batch.get("date") != date:
        print("NOOP: inbox is not today's Istanbul date")
        return
    if ledger.exists():
        record = strict_json(ledger.read_text(encoding="utf-8"))
        _, _, cases, _ = parse(html)
        require(record["date"] == date and len(record["ids"]) == 5 and len(set(record["ids"])) == 5, "Invalid publication receipt")
        require(all(any(c["id"] == i and c.get("publishedAt") == date for c in cases) for i in record["ids"]), "Receipt does not match site")
        print("NOOP: already published", record["ids"])
        return
    output, ids = prepare(html, batch, date)
    ledger.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(output.encode("utf-8"))
    ledger.write_text(json.dumps({"date": date, "ids": ids, "sources": [q["sourceUrl"] for q in batch["questions"]]}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("VALIDATED:", date, ids)

if __name__ == "__main__":
    main()
