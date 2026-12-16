"""부동산 3사 바로가기 — data/complexes.json 생성 스크립트.

단지마다
  · 아실  : JSON 검색(/json/getAptname_ver_3_4.jsp) → seq
  · 호갱노노: 자동완성 API(/api/v2/searches/suggestions/new) → hash
  · 네이버: 통합검색 결과에 실린 fin.land.naver.com/complexes/{id} → id
를 한 번씩, 간격을 두고 조회해 3사 번호를 묶습니다.

사용법
  pip install requests
  python tools/build_seed.py            # data/complexes.json 덮어쓰기

주의
  세 사이트 모두 검색 결과를 대량으로 긁는 것은 약관/robots 에서 금지하고 있습니다.
  이 스크립트는 '내가 보는 단지' 목록(ASIL_LISTS, EXTRA)만 한 번씩 확인하는 용도로 쓰세요.
"""
from __future__ import annotations

import html
import json
import os
import re
import time

import requests

UA_PC = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
         "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
UA_MOBILE = ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) "
             "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")

# 아실 검색어(지역 단지 묶음) — 여기 이름으로 검색해 나오는 세종 단지를 인덱스에 넣는다
ASIL_LISTS = ["도램", "해밀"]
# 개별로 확인할 단지
EXTRA = ["반포자이", "헬리오시티", "서울역센트럴자이", "래미안원베일리", "잠실엘스",
         "파크리오", "올림픽파크포레온", "은마", "목동신시가지7단지", "효성청솔"]

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "complexes.json")


# ---------------------------------------------------------------- 매칭
def norm(s):
    s = (s or "").lower()
    s = re.sub(r"\([^)]*\)", "", s)
    return re.sub(r"[\s·.\-_~,]+", "", s)


def core(s):
    return norm(s).replace("마을", "")


def tokens(s):
    m = re.search(r"([가-힣a-z]+?)(\d+)단지", core(s))
    return (m.group(1), m.group(2)) if m else None


def match(q, name):
    nq, nn = core(q), core(name)
    if not nq or not nn:
        return 0
    if nq == nn:
        return 4
    tq, tn = tokens(q), tokens(name)
    if tq and tn and tq == tn:
        return 3
    if len(nq) >= 3 and (nn.startswith(nq) or nq.startswith(nn)):
        return 3
    if tq and tn and tq[1] == tn[1] and tq[0][:2] == tn[0][:2]:
        return 2
    return 0


def best(q, items, min_score=3):
    it, bs = None, 0
    for x in items or []:
        sc = match(q, x["name"])
        if sc > bs:
            it, bs = x, sc
    return it if bs >= min_score else None


def short_region(addr):
    t = [x for x in (addr or "").split() if x]
    while t and re.fullmatch(r"[\d\-]+", t[-1]):
        t.pop()
    s = " ".join(t).replace("특별자치시", "").replace("특별시", "").replace("광역시", "")
    return re.sub(r"\s+", " ", s).strip()


def num(v):
    try:
        return int(str(v).replace(",", ""))
    except Exception:
        return None


def year(v):
    m = re.search(r"(\d{4})", str(v or ""))
    return int(m.group(1)) if m else None


# ---------------------------------------------------------------- 3사
def asil(q):
    r = requests.get("https://asil.kr/json/getAptname_ver_3_4.jsp",
                     params={"os": "pc", "aptname": q},
                     headers={"User-Agent": UA_MOBILE,
                              "Referer": "https://asil.kr/app/area_list.jsp?os=pc",
                              "Accept": "application/json, text/javascript, */*; q=0.01"},
                     timeout=20)
    r.raise_for_status()
    out = []
    for it in r.json() or []:
        if not it.get("name") or not it.get("seq"):
            continue
        parts = [p.strip() for p in (it.get("desc") or "").split("/")]
        hh = next((num(m.group(1)) for p in parts for m in [re.search(r"([\d,]+)\s*세대", p)] if m), None)
        yr = next((int(m.group(1)) for p in parts for m in [re.search(r"(\d{4})년", p)] if m), None)
        out.append({"seq": str(it["seq"]).strip(), "name": it["name"].strip(),
                    "region": parts[0] if parts else "", "households": hh, "built": yr})
    return out


def hogang(q):
    r = requests.get("https://hogangnono.com/api/v2/searches/suggestions/new",
                     params={"query": q},
                     headers={"User-Agent": UA_PC, "Accept": "application/json",
                              "Referer": "https://hogangnono.com/"},
                     timeout=20)
    r.raise_for_status()
    d = r.json()
    lst = ((((d.get("data") or {}).get("matched") or {}).get("apt") or {}).get("list")) or []
    return [{"id": str(x["id"]), "name": (x.get("name") or "").strip(),
             "address": (x.get("address") or "").strip(),
             "households": num(x.get("household")), "built": year(x.get("start_date"))}
            for x in lst if x.get("id") and x.get("name")]


def strip_tags(s):
    return re.sub(r"<[^>]+>", "", html.unescape(s or "")).strip()


def parse_naver(page):
    t = html.unescape(page or "")
    out, seen = [], set()

    def add(cid, name):
        cid, name = str(cid or "").strip(), strip_tags(name)
        if not cid or not name or cid in seen:
            return
        seen.add(cid)
        out.append({"id": cid, "name": name})

    for m in re.finditer(r'href="https://fin\.land\.naver\.com/complexes/(\d+)"[^>]*class="tit" title="([^"]+)"', t):
        add(m.group(1), m.group(2))
    for m in re.finditer(r'<strong class="title"><a href="https://fin\.land\.naver\.com/complexes/(\d+)"[^>]*>([^<]+)</a>', t):
        add(m.group(1), m.group(2))
    for m in re.finditer(r'\{index:"[A-Z]",title:"([^"]+)",latlng:\["[\d.]+","[\d.]+"\],status:"[^"]*",'
                         r'url:"https://fin\.land\.naver\.com/complexes/(\d+)"\}', t):
        add(m.group(2), m.group(1))
    for m in re.finditer(r'"href":"https://fin\.land\.naver\.com/complexes/(\d+)"', t):
        cid = m.group(1)
        if cid in seen:
            continue
        seg = t[m.start():m.start() + 6000]
        for tm in re.finditer(r'"title":"([^"]{1,120})"', seg):
            nm = strip_tags(tm.group(1))
            if nm and "부동산" not in nm and not nm.startswith("$"):
                add(cid, nm)
                break
    return out


def naver(sess, q):
    r = sess.get("https://search.naver.com/search.naver", params={"query": q},
                 headers={"Referer": "https://www.naver.com/"}, timeout=20)
    return parse_naver(r.text) if r.status_code == 200 else []


# ---------------------------------------------------------------- main
def main():
    sess = requests.Session()
    sess.headers.update({"User-Agent": UA_PC, "Accept-Language": "ko-KR,ko;q=0.9"})
    try:
        sess.get("https://www.naver.com/", timeout=(5, 8))
    except Exception:
        pass

    seed = {}
    for q in ASIL_LISTS:
        for a in asil(q):
            if "세종" in (a.get("region") or "") and a["name"] not in seed:
                seed[a["name"]] = {"n": a["name"], "r": short_region(a["region"]), "a": "",
                                   "h": a.get("households"), "y": a.get("built"),
                                   "hn": None, "na": None, "as": a["seq"]}
        time.sleep(0.8)

    for name in EXTRA:
        if any(match(name, k) >= 3 for k in seed):
            continue
        a = best(name, asil(name), 3)
        time.sleep(0.7)
        if not a:
            print("skip (아실에 없음):", name)
            continue
        seed[a["name"]] = {"n": a["name"], "r": short_region(a["region"]), "a": "",
                           "h": a.get("households"), "y": a.get("built"),
                           "hn": None, "na": None, "as": a["seq"]}

    for name, row in seed.items():
        try:
            h = best(name, hogang(name), 2)
            if h:
                row["hn"] = h["id"]
                row["a"] = h.get("address") or ""
                row["h"] = row["h"] or h.get("households")
                row["y"] = row["y"] or h.get("built")
                if not row["r"]:
                    row["r"] = short_region(h.get("address"))
            else:
                print("호갱노노 미확인:", name)
        except Exception as e:
            print("호갱노노 오류", name, e)
        time.sleep(0.6)

        try:
            n = best(name, naver(sess, name), 3)
            if n:
                row["na"] = n["id"]
            else:
                print("네이버 미확인:", name)
        except Exception as e:
            print("네이버 오류", name, e)
        time.sleep(0.9)
        print(json.dumps(row, ensure_ascii=False))

    items = sorted(seed.values(), key=lambda x: (x["r"], x["n"]))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({"updated": time.strftime("%Y-%m-%d"), "items": items},
              open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("저장", OUT, "단지", len(items),
          "| 호갱노노", sum(1 for x in items if x["hn"]),
          "| 네이버", sum(1 for x in items if x["na"]),
          "| 아실", sum(1 for x in items if x["as"]))


if __name__ == "__main__":
    main()
