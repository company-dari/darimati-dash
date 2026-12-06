# -*- coding: utf-8 -*-
"""국내 메타 광고 운영판 — 자동 사본(보기 전용) · 12/5 지운님 「1」
원본 = claude.ai 운영판(2vyZj8n1V5FXMcdr748QCJ, 편집은 거기서). 이 사본은 숫자(성과·소재)만 1시간마다 새로 계산한다.

  src.enc.json  = 원본 화면 HTML + 계획·할 일 등 숫자 외 문서 스냅숏 (PIN 암호화 · pack.py 가 만든다)
  index.html    = 잠금 화면(PIN) 안에 원본 화면 + 최신 숫자
  at.json       = 마지막 확인 시각·숫자 기준 시각 (감시용 · 숫자 없음)

숫자 출처 (fill.py 와 같은 규칙):
  광고비·노출·클릭·3초 조회·결제 시작 = 메타 광고 API (캠페인 이름 PUR_ 로 시작)
  구매·매출 = 쇼피파이 실주문 (방문 utm_campaign = 캠페인 이름, 테스트·취소 제외) — 메타 구매 숫자는 쓰지 않음
실행: HUB_PIN=… META_ACCESS_TOKEN=… SHOPIFY_CLIENT_ID=… SHOPIFY_CLIENT_SECRET=… python3 kr-meta/build.py
"""
import base64, collections, datetime as dt, hashlib, json, os, sys, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from publish import gate_page, pin, ITERATIONS  # noqa: E402
from cryptography.hazmat.primitives import hashes  # noqa: E402
from cryptography.hazmat.primitives.ciphers.aead import AESGCM  # noqa: E402
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC  # noqa: E402

KST = dt.timezone(dt.timedelta(hours=9))
NOW = dt.datetime.now(KST)
ACCT = "act_2158888001241986"
PREFIX = "PUR_"
SINCE = "2026-12-03"          # 이 운영판 캠페인 집행 시작
STORE = "pgwbea-fc.myshopify.com"
# 광고 이름 → 카드 정보(페르소나 번호·훅 번호·영상 파일). 새 광고는 한 줄 추가 (~/ad-ops/boards/kr-meta-launch/fill.py 와 같이)
CARDS = {
    "C5_신청성공_티켓v4": {"p": "", "h": "2", "src": "m/c5_ticket_v4.mp4"},
    "C6_간호사_수술신발편했어요": {"p": "", "h": "", "src": "https://www.instagram.com/reel/DgjHxEqhT27/"},   # 12/5 켜짐 · 영상 원본 맥에 없음 → 릴스 링크
    "C7_김대환_프로골퍼_VT001": {"p": "", "h": "", "src": "https://www.instagram.com/reel/Dgmoth6hJia/"},   # 12/6 VT-001 판매 시작 · 영상 26MB → 릴스 링크
}


def decrypt(blob, password):
    b = lambda s: base64.b64decode(s)
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=b(blob["salt"]), iterations=blob.get("iter", ITERATIONS)).derive(password.encode())
    return AESGCM(key).decrypt(b(blob["iv"]), b(blob["ct"]), None).decode("utf-8")


def http(url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers=headers or {}, method="POST" if data else "GET")
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


# ── 메타 ─────────────────────────────────────────────
def meta_get(path, **p):
    p["access_token"] = os.environ["META_ACCESS_TOKEN"].strip()
    url, out = "https://graph.facebook.com/v21.0/" + path + "?" + urllib.parse.urlencode(p), []
    while url:
        d = http(url)
        out += d.get("data", [])
        url = (d.get("paging") or {}).get("next")
    return out


rows = meta_get(f"{ACCT}/insights", level="ad", time_increment=1,
                time_range=json.dumps({"since": SINCE, "until": NOW.date().isoformat()}),
                fields="date_start,campaign_name,ad_name,spend,impressions,inline_link_clicks,actions", limit=500)
rows = [r for r in rows if r.get("campaign_name", "").startswith(PREFIX)]   # 메타 필터는 이름 앞글자 검색 불가(#100) → 여기서 거름
ads = meta_get(f"{ACCT}/ads", fields="name,effective_status,campaign{name}", limit=500,
               effective_status=json.dumps(["ACTIVE", "PAUSED", "CAMPAIGN_PAUSED", "ADSET_PAUSED", "PENDING_REVIEW", "WITH_ISSUES", "IN_PROCESS"]))
status = {a["name"]: a.get("effective_status") for a in ads if (a.get("campaign") or {}).get("name", "").startswith(PREFIX)}

# ── 쇼피파이 실주문 ───────────────────────────────────
tok = http(f"https://{STORE}/admin/oauth/access_token", json.dumps({
    "client_id": os.environ["SHOPIFY_CLIENT_ID"].strip(), "client_secret": os.environ["SHOPIFY_CLIENT_SECRET"].strip(),
    "grant_type": "client_credentials"}).encode(), {"Content-Type": "application/json"})["access_token"]
Q = """query($c:String){ orders(first:100, after:$c, query:"created_at:>=%s", sortKey:CREATED_AT){ pageInfo{hasNextPage endCursor}
  nodes{ id createdAt cancelledAt test totalPriceSet{shopMoney{amount}}
    customerJourneySummary{ firstVisit{utmParameters{campaign}} lastVisit{utmParameters{campaign}} } } } }""" % SINCE
orders, cur = [], None
while True:
    d = http(f"https://{STORE}/admin/api/2025-10/graphql.json", json.dumps({"query": Q, "variables": {"c": cur}}).encode(),
             {"Content-Type": "application/json", "X-Shopify-Access-Token": tok})
    if d.get("errors"):
        sys.exit(f"쇼피파이 오류: {str(d['errors'])[:200]}")
    o = d["data"]["orders"]
    orders += o["nodes"]
    if not o["pageInfo"]["hasNextPage"]:
        break
    cur = o["pageInfo"]["endCursor"]

# ── 계산 (fill.py 와 같은 모양) ───────────────────────
camps = {r["campaign_name"].lower(): r["campaign_name"] for r in rows}
daily = collections.defaultdict(lambda: dict(spend=0, impr=0, clicks=0, checkout=0, purch=0, rev=0))
cre = collections.defaultdict(lambda: dict(spend=0, impr=0, clicks=0, v3=0, purch=0, rev=0))
camp_of = {}
for r in rows:
    a = {x["action_type"]: float(x["value"]) for x in r.get("actions") or []}
    d, c = daily[r["date_start"]], cre[r["ad_name"]]
    camp_of.setdefault(r["ad_name"], r["campaign_name"])
    for t in (d, c):
        t["spend"] += float(r.get("spend") or 0); t["impr"] += int(r.get("impressions") or 0)
        t["clicks"] += int(r.get("inline_link_clicks") or 0)
    d["checkout"] += a.get("offsite_conversion.fb_pixel_initiate_checkout", 0)
    c["v3"] += a.get("video_view", 0)
n_orders = 0
for o in orders:
    if o.get("test") or o.get("cancelledAt"):
        continue
    js = o.get("customerJourneySummary") or {}
    cs = {((js.get(v) or {}).get("utmParameters") or {}).get("campaign") or "" for v in ("firstVisit", "lastVisit")}
    camp = next((camps[x.lower()] for x in cs if x and x.lower() in camps), None)
    if not camp:
        continue
    n_orders += 1
    day = dt.datetime.fromisoformat(o["createdAt"].replace("Z", "+00:00")).astimezone(KST).date().isoformat()
    amt = float(o["totalPriceSet"]["shopMoney"]["amount"])
    daily[day]["purch"] += 1; daily[day]["rev"] += amt
    ad = next((a for a, c in camp_of.items() if c == camp), None)   # 1캠페인 1광고 원칙 — 첫 광고에
    if ad:
        cre[ad]["purch"] += 1; cre[ad]["rev"] += amt
for name in CARDS:
    cre[name]
numbers = {
    "daily": [dict(date=k, **{x: round(v) for x, v in d.items()}) for k, d in sorted(daily.items())],
    "creatives": [dict(name=n, p=CARDS.get(n, {}).get("p", ""), h=CARDS.get(n, {}).get("h", ""),
                       src=CARDS.get(n, {}).get("src", ""), on=status.get(n) == "ACTIVE",
                       **{x: round(v) for x, v in c.items() if x != "v3"},
                       v3=round(c["v3"] / c["impr"] * 100, 1) if c["impr"] else 0) for n, c in cre.items()],
}
if not numbers["daily"]:
    sys.exit("메타 숫자 0줄 — 토큰·캠페인 이름 확인 (지난 화면 유지)")

# ── 화면 만들기 ──────────────────────────────────────
P = pin()
src = json.loads(decrypt(json.load(open(os.path.join(HERE, "src.enc.json"))), P))
h = hashlib.sha256(json.dumps([numbers, src["at"], src["html"]], ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:16]
at_path = os.path.join(HERE, "at.json")
prev = json.load(open(at_path)) if os.path.exists(at_path) else {}
stamp = NOW.strftime("%m/%d %H:%M")
at = {"checked": NOW.strftime("%Y-%m-%d %H:%M"), "hash": h, "numbers_at": prev.get("numbers_at") if prev.get("hash") == h else NOW.strftime("%Y-%m-%d %H:%M"),
      "orders_matched": n_orders, "meta_rows": len(rows)}
if prev.get("hash") != h:
    label = f"숫자 {stamp} 기준 (메타 광고비 + 쇼피파이 실주문)"
    docs = dict(src["docs"])
    for k in ("daily", "creatives"):
        docs[k] = {"items": numbers[k], "source": label, "updatedAt": int(NOW.timestamp() * 1000)}
    shim = """<script>/* 자동 사본: 원본 운영판 저장소 대신 이 파일 안의 숫자를 읽는다 · 보기 전용 */
(()=>{const D=%s;const snap={docs:Object.entries(D).map(([id,v])=>({id,exists:true,data:()=>v})),metadata:{fromCache:false}};
const ro=()=>Promise.reject({code:"invalid_argument"});
const db={collection:()=>({onSnapshot:(f)=>{setTimeout(()=>f(snap),0);return()=>{}}}),doc:()=>({set:ro,update:ro,delete:ro})};
window.claude={use:async k=>k=="db"?db:null};
addEventListener("DOMContentLoaded",()=>{const b=document.createElement("div");
b.style.cssText="position:sticky;top:0;z-index:999;background:#111;color:#fff;font:600 13px/1.5 -apple-system,sans-serif;padding:8px 14px;text-align:center";
b.innerHTML='자동 사본 · <b>%s</b> · 1시간마다 갱신 <span id="dmChk"></span> · 계획·할 일 수정은 <a style="color:#7fe0c0" href="https://claude.ai/artifact/2vyZj8n1V5FXMcdr748QCJ" target="_blank" rel="noopener">원본 운영판 ↗</a> (계획 사본 %s)';
document.body.prepend(b);fetch("at.json?"+Date.now()).then(r=>r.json()).then(a=>{document.getElementById("dmChk").textContent="· 마지막 확인 "+a.checked.slice(5)}).catch(()=>{})})})();
</script>""" % (json.dumps(docs, ensure_ascii=False).replace("</", "<\\/"), label, src["at"])
    html = src["html"].replace("<script>", shim + "<script>", 1)
    open(os.path.join(HERE, "index.html"), "w", encoding="utf-8").write(
        gate_page("BR-001 국내 메타 광고 (자동)", "📊", html, f"숫자 {stamp} 기준", P))
    print("화면 새로 만듦", label)
else:
    print("숫자 변화 없음 — 화면 그대로, 확인 시각만 갱신")
json.dump(at, open(at_path, "w"), ensure_ascii=False, indent=1)
print(json.dumps({k: at[k] for k in ("checked", "numbers_at", "orders_matched", "meta_rows")}, ensure_ascii=False))
