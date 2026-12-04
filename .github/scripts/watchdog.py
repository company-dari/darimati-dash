#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
다리마티 시스템 감시 — 깃허브 클라우드에서 매일 도는 점검.

맥북과 무관하게 돌아서, 맥이 꺼져 있어도 "무엇이 멈췄는지" 알 수 있다.
문제를 발견하면 종료코드 1 로 끝나고, 워크플로가 깃허브 이슈로 알린다.

⚠️ 여기서 확인하는 것은 전부 **바깥에서 보이는 사실**이다.
   맥 안의 상태를 못 보므로, "결과가 최신인가"로 판단한다.
"""
import json
import os
import ssl
import time
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))
TODAY = datetime.now(KST).strftime('%Y.%m.%d')
CTX = ssl.create_default_context()

DASH = 'https://company-dari.github.io/darimati-dash'
# 10/30 index.html 은 랜딩이 아니라 출고 현황 화면(픽셀 없음이 정상) → 뺌 · 전 페이지 실측은 pixel-audit.yml
LANDINGS = ['s1-landing.html', 's1-landing-kr.html', 's2-landing.html',
            's2-landing-white.html', 'br001-shop.html', 'product-br001.html']

problems = []   # 사람이 읽을 문제 목록
lines = []      # 리포트 본문


def say(s=''):
    lines.append(s)
    print(s)


def get(url, timeout=25):
    """페이지를 받아 문자열로. 실패하면 None."""
    try:
        req = urllib.request.Request(url, headers={
            'User-Agent': 'darimati-watchdog',
            'Cache-Control': 'no-cache',
        })
        with urllib.request.urlopen(req, timeout=timeout, context=CTX) as r:
            return r.read().decode('utf-8', 'replace')
    except Exception:
        return None


def status(url, timeout=25):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'darimati-watchdog'})
        with urllib.request.urlopen(req, timeout=timeout, context=CTX) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception:
        return 0


# ── ① 대시보드가 오늘 갱신됐나 ────────────────────────────────────────
#    맥이 자면 이 값이 어제(또는 그 전)에 멈춘다. 6일 멈춘 사고의 탐지 지점.
say('## ① 대시보드 신선도')
html = get(f'{DASH}/br001/?wd={datetime.now(KST).timestamp()}')
if html is None:
    problems.append('BR-001 대시보드 페이지를 열 수 없음')
    say('- 🔴 BR-001 대시보드: **접속 실패**')
else:
    import re
    stamps = re.findall(r'20\d\d[.\-]\d\d[.\-]\d\d', html)
    latest = max(stamps).replace('-', '.') if stamps else None
    if not latest:
        problems.append('BR-001 대시보드에서 기준일을 못 찾음')
        say('- ⚠️ BR-001 대시보드: 기준일 표기를 찾지 못함')
    else:
        d = datetime.strptime(latest, '%Y.%m.%d').replace(tzinfo=KST)
        days = (datetime.now(KST) - d).days
        if days <= 1:
            say(f'- ✅ BR-001 대시보드: `{latest}` ({days}일 전)')
        else:
            problems.append(f'BR-001 대시보드가 {days}일째 갱신 안 됨 (기준일 {latest}) '
                            f'— 맥이 잠들었거나 자동화가 죽었을 가능성')
            say(f'- 🔴 BR-001 대시보드: `{latest}` — **{days}일 묵음**')

# ── ② 라이브 페이지에 픽셀이 살아있나 ────────────────────────────────
#    다른 에이전트가 페이지를 다시 만들면 픽셀 블록이 통째로 날아간다.
say('')
say('## ② 픽셀 생존')
# 10/15 br001-preview 는 비공개+301(→best-seller). 같은 템플릿을 쓰는 지점 랜딩으로 검사
bridge = get('https://www.darimati.us/pages/br001-f45-yeonsinnae')
if bridge is None:
    problems.append('브릿지 랜딩 접속 실패')
    say('- 🔴 브릿지 랜딩: **접속 실패**')
else:
    need = {'픽셀ID': '821311187492862', 'DeepView': "'DeepView'",
            'NaverClickout': 'NaverClickout', '중복방지': 'eventID:'}
    miss = [k for k, v in need.items() if v not in bridge]
    if miss:
        problems.append('브릿지 랜딩에서 사라진 것: ' + ', '.join(miss))
        say(f'- 🔴 브릿지 랜딩: **{", ".join(miss)} 없음**')
    else:
        say('- ✅ 브릿지 랜딩: 픽셀·DeepView·NaverClickout·중복방지 전부 정상')

alive = 0
for p in LANDINGS:
    h = get(f'https://darimati.github.io/inventory-dashboard/{p}')
    if h and h.count('fbq(') >= 6:
        alive += 1
# 맹그로브(호텔 QR)는 이메일 폼이 없어 fbq 가 5개다 — 갯수 대신 핵심 요소로 본다
mgv = get('https://darimati.github.io/inventory-dashboard/qr-mangrove.html')
if mgv is None:
    say('- ⚪ 맹그로브: 접속 실패')
else:
    need_m = {'픽셀ID': '821311187492862', 'DeepView': "'DeepView'",
              '수집기': 'script.google.com', 'UTM이어붙이기': 'utm_medium'}
    miss_m = [k for k, v in need_m.items() if v not in mgv]
    if miss_m:
        problems.append('맹그로브 페이지에서 사라진 것: ' + ', '.join(miss_m))
        say(f'- 🔴 맹그로브: **{", ".join(miss_m)} 없음**')
    else:
        say('- ✅ 맹그로브: 픽셀·DeepView·수집기·UTM 정상')

if alive == len(LANDINGS):
    say(f'- ✅ 영문 랜딩: {alive}/{len(LANDINGS)}')
else:
    problems.append(f'영문 랜딩 픽셀이 {len(LANDINGS)-alive}개 페이지에서 사라짐 '
                    f'({alive}/{len(LANDINGS)}) — 다른 에이전트가 덮어썼을 가능성')
    say(f'- 🔴 영문 랜딩: **{alive}/{len(LANDINGS)}**')

# ── ③ 구매 링크 ──────────────────────────────────────────────────────
#    깨지면 광고비가 그대로 샌다. 가장 비싼 고장.
say('')
say('## ③ 구매 링크')
for u in ['https://www.darimati.us',
          'https://www.darimati.us/cart',
          'https://www.darimati.us/products/bridge-001']:
    c = status(u)
    if c == 200:
        say(f'- ✅ `{u.replace("https://www.", "")}` {c}')
    else:
        problems.append(f'구매 경로 응답 이상: {u} → {c}')
        say(f'- 🔴 `{u.replace("https://www.", "")}` **{c}**')

# ── ④ 메타 토큰 ──────────────────────────────────────────────────────
#    죽으면 전환 API(서버 전송)와 광고 대시보드가 동시에 멈춘다.
say('')
say('## ④ 메타 토큰')
tok = os.environ.get('META_ACCESS_TOKEN', '')
if not tok:
    say('- ⚪ 토큰이 설정돼 있지 않아 건너뜀 (저장소 Secrets 에 `META_ACCESS_TOKEN` 추가 시 확인)')
else:
    q = urllib.parse.urlencode({'input_token': tok, 'access_token': tok})
    raw = get(f'https://graph.facebook.com/v21.0/debug_token?{q}')
    try:
        d = json.loads(raw).get('data', {})
    except Exception:
        d = {}
    if d.get('is_valid'):
        exp = d.get('expires_at', 0)
        say('- ✅ 토큰 유효 · ' + ('만료 없음' if exp == 0 else
            '만료 ' + datetime.fromtimestamp(exp, KST).strftime('%Y-%m-%d')))
        if exp and exp - datetime.now(KST).timestamp() < 14 * 86400:
            problems.append('메타 토큰이 2주 안에 만료됨 — 재발급 필요')
            say('- 🔴 **2주 안에 만료된다 → 재발급 필요**')
    else:
        problems.append('메타 토큰이 무효 — 전환 API와 광고 대시보드가 동시에 멈춘다')
        say('- 🔴 **토큰 무효**')

# ── ⑤ 공동구매 파트너 대시보드 ───────────────────────────────────────
#    파트너(꾸노핑 등)가 직접 보는 화면이다. 멈추면 우리보다 파트너가 먼저 안다.
#    NCP 서버 cron(매시 10분)이 죽으면 숫자가 그대로 얼어붙는다.
say('')
say('## ⑤ 공동구매 대시보드')
GROUPBUY = 'https://company-dari.github.io/groupbuy-live'
# 토큰은 저장소에 두지 않는다(공개 저장소). Secrets 에 쉼표로 넣는다.
gb_tokens = [t.strip() for t in os.environ.get('GROUPBUY_TOKENS', '').split(',') if t.strip()]
if not gb_tokens:
    say('- ⚪ 토큰이 없어 건너뜀 (저장소 Secrets 에 `GROUPBUY_TOKENS` 추가 시 확인)')
elif status(f'{GROUPBUY}/') != 200:
    problems.append('공동구매 대시보드 페이지 접속 실패')
    say('- 🔴 페이지 **접속 실패**')
else:
    for t in gb_tokens:
        raw = get(f'{GROUPBUY}/data/{t}.json?wd={datetime.now(KST).timestamp()}')
        try:
            d = json.loads(raw)
        except Exception:
            problems.append(f'공동구매 데이터를 읽을 수 없음 (토큰 …{t[-4:]})')
            say(f'- 🔴 `…{t[-4:]}`: **데이터 없음**')
            continue
        who = d.get('partner', '?')
        stamp = d.get('updatedAt', '')
        try:
            upd = datetime.strptime(stamp, '%Y-%m-%d %H:%M').replace(tzinfo=KST)
        except Exception:
            problems.append(f'{who} 대시보드에 기준 시각이 없음')
            say(f'- 🔴 {who}: **기준 시각 없음**')
            continue
        hours = (datetime.now(KST) - upd).total_seconds() / 3600
        s = d.get('summary', {})
        # 매시 도니까 6시간이면 최소 5번을 연달아 건너뛴 것 = 확실한 고장
        if hours > 6:
            problems.append(f'{who} 공동구매 대시보드가 {hours:.0f}시간째 멈춤 '
                            f'(기준 {stamp}) — NCP 서버 cron 또는 배포키 확인')
            say(f'- 🔴 {who}: `{stamp}` — **{hours:.0f}시간 묵음**')
        else:
            say(f'- ✅ {who}: `{stamp}` ({hours:.1f}시간 전) · '
                f'{s.get("count", 0)}건 {s.get("revenue", 0):,}원')


# ── ⑤-2 파트너 정산 화면 (darimati-dash/partner) ────────────────────
#    2026-10-01 점검: 9/19~9/28 열흘 연속 수집 실패했는데 알림은 「맥 바탕화면 경고 파일」뿐이었다.
#    맥이 꺼져 있거나 아무도 바탕화면을 안 보면 파트너가 먼저 안다. 여기서 매일 본다.
#    맥 launchd 가 매일 09:30 에 갱신 → 이 감시(09:30)가 보면 정상일 때 약 24시간 전 값.
say('')
say('## ⑤-2 파트너 정산 화면')
import glob
stamps = []
for f in glob.glob(os.path.join(os.path.dirname(__file__), '..', '..', 'partner', 'data', '*.json')):
    try:
        stamps.append(json.load(open(f, encoding='utf-8')).get('기준시각', ''))
    except Exception:
        pass
latest = max([x for x in stamps if x] or [''])
if not latest:
    problems.append('파트너 정산 화면에 기준 시각이 없음')
    say('- 🔴 **기준 시각 없음**')
else:
    hours = (datetime.now(KST) - datetime.strptime(latest, '%Y-%m-%d %H:%M').replace(tzinfo=KST)).total_seconds() / 3600
    # 깃허브 예약 실행은 몇 시간씩 늦게 돈다(10/4 은 15시) → 30시간이면 정상인데도 경계에 걸린다. 하루 실패 = 약 48시간이므로 40
    if hours > 40:
        problems.append(f'파트너 정산 화면이 {hours:.0f}시간째 멈춤 (기준 {latest}) — 맥 launchd '
                        f'us.darimati.partner-settle · ~/darimati-settlement/settle.log 확인 (쇼피파이 CLI 로그인 만료가 흔함)')
        say(f'- 🔴 `{latest}` — **{hours:.0f}시간 묵음** · 파트너 {len(stamps)}명 화면')
    else:
        say(f'- ✅ `{latest}` ({hours:.1f}시간 전) · 파트너 {len(stamps)}명 화면')

# ── ⑤-3 국내 메타 운영판 자동 사본 (12/5) ─────────────────────────────
#    매시 갱신(kr-meta.yml + 맥 깨움). 6시간 넘게 확인 기록이 없으면 멈춘 것.
say('')
say('## ⑤-3 국내 메타 운영판 사본')
try:
    _a = json.load(open(os.path.join(os.path.dirname(__file__), '..', '..', 'kr-meta', 'at.json'), encoding='utf-8'))
    _h = (datetime.now(KST) - datetime.strptime(_a['checked'], '%Y-%m-%d %H:%M').replace(tzinfo=KST)).total_seconds() / 3600
    if _h > 6:
        problems.append(f"국내 메타 운영판 사본이 {_h:.0f}시간째 멈춤 (마지막 확인 {_a['checked']}) — Actions 「국내 메타 운영판 사본」 실행 기록 확인")
        say(f"- 🔴 마지막 확인 `{_a['checked']}` — **{_h:.0f}시간 묵음**")
    else:
        say(f"- ✅ 마지막 확인 `{_a['checked']}` ({_h:.1f}시간 전) · 숫자 기준 `{_a['numbers_at']}`")
except Exception as _e:
    problems.append(f'국내 메타 운영판 사본 상태 파일을 못 읽음: {_e}')
    say('- 🔴 상태 파일 없음')

# ── ⑥ 네이버 상품 재고 ───────────────────────────────────────────────
#    광고·QR이 보내는 목적지가 품절이면 그 순간부터 광고비가 그대로 샌다.
#    2026-08-18: 광고가 몰리는 원본 상품이 슈팅배송 재고 13개인 걸 우연히 발견했다.
#    "우연히"가 반복되지 않게 매일 본다.
say('')
say('## ⑥ 네이버 상품 재고')
PRODUCTS = [
    ('원본(광고용)', '13462747167'), ('연신내', '13694694284'), ('보라매', '13694795993'),
    ('신용산', '13694797417'), ('합정', '13700303390'), ('당산', '13700303612'),
    ('송도', '13700304040'), ('수유', '13700304233'), ('범계', '13700304469'),
    ('여의도', '13700321697'), ('부평', '13715323029'), ('청라', '13715323353'),
    ('화정', '13715413871'), ('애니타임', '13700171535'),
]
LOW = 20        # 이 아래로 떨어지면 알린다
MOBILE_UA = ('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 '
             '(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')

def stock_of(pid):
    """상품 페이지에서 재고를 읽는다. (재고, 판매중 여부) — 못 읽으면 (None, None).

    ⚠️ 네이버는 봇을 429 로 막는다 → 모바일 UA + 요청 사이 간격이 필요하다.
    ⚠️ 상품마다 구조가 다르다: 슈팅배송 상품은 productLogisticsStocks 안에,
       일반 상품은 최상위 stockQuantity 에 들어 있다. 둘 다 본다.
    """
    req = urllib.request.Request('https://m.brand.naver.com/darimati/products/' + pid,
                                 headers={'User-Agent': MOBILE_UA})
    try:
        with urllib.request.urlopen(req, timeout=25, context=CTX) as r:
            h = r.read().decode('utf-8', 'replace')
    except Exception:
        return None, None
    import re as _re
    nums = [int(x) for x in _re.findall(r'"stockQuantity":(\d+)', h)]
    sale = '"productStatusType":"SALE"' in h
    return (max(nums) if nums else None), sale

low, unknown = [], []
for name, pid in PRODUCTS:
    qty, sale = stock_of(pid)
    if qty is None:
        unknown.append(name)
    elif not sale:
        problems.append(f'네이버 상품 판매중지: {name} ({pid})')
        say(f'- 🔴 {name}: **판매중이 아님**')
    elif qty <= LOW:
        low.append((name, qty, pid))
    time.sleep(2)                      # 429 방지

if low:
    for name, qty, pid in low:
        problems.append(f'재고 부족: {name} {qty}개 남음 (상품 {pid})')
        say(f'- 🔴 {name}: **{qty}개** 남음')
else:
    say(f'- ✅ {len(PRODUCTS) - len(unknown)}개 상품 재고 {LOW}개 초과')
if unknown:
    # 네이버가 막은 것일 뿐 고장은 아니다 → 문제로 올리지 않고 사실만 남긴다
    say(f'- ⚪ 확인 못 함(네이버 차단 가능): {", ".join(unknown)}')


# ── ⑦ 사장님이 넣는 엑셀이 오래되지 않았나 ───────────────────────────
#    구매·광고결제 숫자는 사람이 2주마다 넣어주는 엑셀에서 온다.
#    안 넣으면 화면은 멀쩡한데 숫자만 옛것이 된다 — 가장 알아채기 어려운 고장.
say('')
say('## ⑦ 구매 데이터 신선도')
st = get(f'{DASH}/br001/status.json')
if st is None:
    say('- ⚪ 상태 파일 없음 (다음 갱신 때 만들어집니다)')
else:
    try:
        j = json.loads(st)
        oa, aa = j.get('orders_age_days'), j.get('ads_age_days')
        def note(label, age, limit=16):
            if age is None:
                problems.append(f'{label} 파일이 아직 없습니다 — orders/ 에 넣어주세요')
                say(f'- 🔴 {label}: **파일 없음**')
            elif age > limit:
                problems.append(f'{label} 파일이 {age}일 됐습니다 — 새로 받아 orders/ 에 넣어주세요')
                say(f'- 🔴 {label}: **{age}일 전** (2주 주기 초과)')
            else:
                say(f'- ✅ {label}: {age}일 전')
        # 11/10 사장님 「엑셀 넣으라는 알림 없애」: 주문은 통합 주문 창고(서버 자동)에서 읽는다.
        #   사용자정의채널은 종료(br001-preview 10/15 폐지 · 네이버 API 없음) → 감시 안 함
        if j.get('orders_source') == 'warehouse':
            if oa is None or oa > 2:
                problems.append(f'BR-001 대시보드 구매 숫자가 {oa}일 멈춤 — 주문 창고(서버) 갱신 확인 필요 (클로드 몫, 사장님 할 일 없음)')
                say(f'- 🔴 구매(주문 창고): {oa}일 전')
            else:
                say(f'- ✅ 구매(주문 창고 자동): {oa}일 전')
        else:
            problems.append('BR-001 대시보드가 아직 옛 엑셀 방식으로 갱신됨 — 갱신하는 맥이 새 코드(주문 창고)를 못 받음 (클로드 몫, 사장님 할 일 없음)')
            say(f'- 🔴 구매: 엑셀 방식({oa}일 전) — 새 코드 미반영')
    except Exception as e:
        say(f'- ⚪ 상태 파일을 읽지 못함 ({e})')

# ── ⑧ 나라별 가격 (10/30 해외 가격표 켬) ──────────────────────────────
#    「한국 손님에게 달러가 보이면 절대 안 된다」(사장님 10/30) + 해외 가격표가 꺼지거나 바뀌면 바로 안다.
#    기대값 = /prices/expected.json (darimati-theme/docs/currency/build_price_ledger.py 가 만든다)
#    미국 서버에서 도는 감시라 나라는 Storefront API @inContext(country) 로 지정한다.
SF = 'https://darimati.us/api/2025-07/graphql.json'


def sf(q):
    try:
        req = urllib.request.Request(SF, json.dumps({'query': q}).encode(),
                                     {'Content-Type': 'application/json', 'User-Agent': 'darimati-watchdog'})
        with urllib.request.urlopen(req, timeout=30, context=CTX) as r:
            return json.load(r).get('data')
    except Exception:
        return None


say('')
say('## ⑧ 나라별 가격 (한국=원화 그대로 · 해외=가격표)')
ex = get(f'{DASH}/prices/expected.json')
try:
    ex = json.loads(ex) if ex else None
except Exception:
    ex = None
if not ex:
    problems.append('가격 기대값 파일(prices/expected.json)을 못 읽었습니다')
    say('- 🔴 기대값 파일 없음')
else:
    def prices(cc):
        d = sf('query @inContext(country:%s){ products(first:100){nodes{handle variants(first:1){nodes{price{amount}}}}} }' % cc)
        if not d:
            return None
        return {p['handle']: round(float(p['variants']['nodes'][0]['price']['amount'])) for p in d['products']['nodes'] if p['variants']['nodes']}
    watch = set(ex['expect'].get('US', {}))
    kr = prices('KR')
    if kr is None:
        problems.append('한국 가격을 읽지 못했습니다(Storefront API)')
        say('- 🔴 KR 읽기 실패')
    else:
        bad = [f'{h} ₩{kr.get(h)} (기대 ₩{ex["KR"][h]})' for h in watch if h in kr and kr.get(h) != ex['KR'].get(h)]
        if bad:
            problems.append('🚨 **한국 가격이 바뀌었습니다** — ' + ', '.join(bad))
            say('- 🔴 KR: ' + ', '.join(bad))
        else:
            say(f'- ✅ KR: {len(watch)}개 상품 원화 그대로')
    for cc, want in ex['expect'].items():
        got = prices(cc)
        time.sleep(1)
        if got is None:
            problems.append(f'{cc} 가격을 읽지 못했습니다')
            say(f'- 🔴 {cc} 읽기 실패'); continue
        bad = [f'{h} ₩{got.get(h)} (기대 ₩{v})' for h, v in want.items() if h in got and got[h] != v]
        if bad:
            problems.append(f'{cc} 해외 가격이 가격표와 다릅니다(화면엔 원화만 보임) — ' + ', '.join(bad[:4]))
            say(f'- 🔴 {cc}: ' + ', '.join(bad[:4]))
        else:
            say(f'- ✅ {cc}: {len(want)}개 상품 가격표대로')

# ── ⑨ 외국어 화면에 한글이 새는지 (10/30 9개 언어 공개) ─────────────────
#    상품 이름·설명만 본다(Storefront API). 테마 문구는 맥의 번역 장치로 점검.
say('')
say('## ⑨ 외국어 상품 정보에 한글이 남았나')
import re as _re
_H = _re.compile('[가-힣]')
for lg in ['EN', 'JA', 'DE', 'FR', 'ES', 'IT', 'NL', 'PT_PT', 'FI']:
    d = sf('query @inContext(language:%s){ products(first:60, query:"available_for_sale:true"){nodes{handle title description}} }' % lg)
    time.sleep(1)
    if not d:
        say(f'- ⚪ {lg}: 읽기 실패'); continue
    leak = [p['handle'] for p in d['products']['nodes'] if _H.search((p['title'] or '') + (p['description'] or ''))]
    if leak:
        problems.append(f'{lg} 화면 상품 정보에 한글이 남았습니다: ' + ', '.join(leak[:5]) + (' …' if len(leak) > 5 else ''))
        say(f'- 🔴 {lg}: {len(leak)}개 — ' + ', '.join(leak[:5]))
    else:
        say(f'- ✅ {lg}: 한글 0')

# ── ⑩ 해외 손님 화면 (10/31) — 미국 무료배송 문구 ↔ 할인 · 외화 표시 · 미리보기 띠 ─────────
#    · 미국 무료배송 문구(테마 snippets/dm-ship-free)는 할인 「US Free Shipping」과 짝. 할인이 꺼졌는데 문구가 남으면 거짓 안내
#    · 외화 표시(dm-fx)는 가격표 금액이 바뀌면 조용히 원화로 돌아간다(안전 장치) → 미국 화면에 $ 가 사라지면 알림
#    · 미리보기 띠(dm-preview-banner)는 손님 화면에 절대 나오면 안 된다
#    이 감시는 미국 서버라 상품 페이지가 미국 손님 화면으로 열린다
say('')
say('## ⑩ 해외 손님 화면 (미국 무료배송 · 외화 표시 · 미리보기 띠)')
def admin_token():
    cid = (os.environ.get('SHOPIFY_CLIENT_ID') or '').strip(); sec = (os.environ.get('SHOPIFY_CLIENT_SECRET') or '').strip()
    if not cid or not sec:
        return None
    try:
        req = urllib.request.Request('https://pgwbea-fc.myshopify.com/admin/oauth/access_token',
                                     json.dumps({'client_id': cid, 'client_secret': sec, 'grant_type': 'client_credentials'}).encode(),
                                     {'Content-Type': 'application/json'})
        with urllib.request.urlopen(req, timeout=30, context=CTX) as r:
            return json.load(r).get('access_token')
    except Exception:
        return None
free_on = None
tok = admin_token()
if tok:
    try:
        q = '{automaticDiscountNodes(first:50){nodes{automaticDiscount{... on DiscountAutomaticFreeShipping{title status destinationSelection{... on DiscountCountries{countries}}}}}}}'
        req = urllib.request.Request('https://pgwbea-fc.myshopify.com/admin/api/2025-07/graphql.json', json.dumps({'query': q}).encode(),
                                     {'Content-Type': 'application/json', 'X-Shopify-Access-Token': tok})
        with urllib.request.urlopen(req, timeout=30, context=CTX) as r:
            nodes = json.load(r)['data']['automaticDiscountNodes']['nodes']
        free_on = any((n.get('automaticDiscount') or {}).get('status') == 'ACTIVE'
                      and 'US' in (((n.get('automaticDiscount') or {}).get('destinationSelection') or {}).get('countries') or [])
                      for n in nodes)
    except Exception:
        free_on = None
us = get('https://www.darimati.us/en/products/br-001-oyster-grey?country=US') or ''
time.sleep(2)
if not us:
    problems.append('미국 손님 상품 페이지를 못 읽었습니다(⑩)')
    say('- 🔴 미국 상품 페이지 읽기 실패')
else:
    shown = 'Free shipping to the US' in us
    if free_on is None:
        say(f'- ⚪ 미국 무료배송 할인 상태를 못 읽음(토큰) · 화면 문구 {"있음" if shown else "없음"}')
    elif shown and not free_on:
        problems.append('🚨 **미국 무료배송 할인이 꺼졌는데 화면엔 「Free shipping to the US」가 남아 있습니다** — 테마 snippets/dm-ship-free.liquid 의 free_cc 를 비우세요')
        say('- 🔴 무료배송: 할인 꺼짐 · 문구 남음(거짓 안내)')
    elif free_on and not shown:
        problems.append('미국 무료배송 할인은 켜져 있는데 상품 화면에 안내 문구가 없습니다(dm-ship-free 빠짐?)')
        say('- 🟡 무료배송: 할인 켜짐 · 문구 없음')
    else:
        say(f'- ✅ 무료배송: 할인 {"켜짐" if free_on else "꺼짐"} · 문구 {"있음" if shown else "없음"} (짝 맞음)')
    #    주소에 ?country=US 를 붙여 나라를 고정한다(감시 서버가 KR 로 잡히는 날이 있음 · 74 창 10/31). 금액은 바뀔 수 있어 「$숫자」 모양만 본다
    if _re.search(r'\$\d{2,4}', us) and 'Charged in KRW' in us:
        say('- ✅ 외화 표시: 미국 화면 $ + 원화 결제 안내')
    else:
        problems.append('미국 손님 화면에 달러 표시($149·Charged in KRW)가 사라졌습니다 — 가격표 금액이 바뀌었으면 docs/currency/build_fx_snippet.py 로 dm-fx 다시 생성')
        say('- 🔴 외화 표시 없음')
leak = []
for u in [f'https://www.darimati.us/', 'https://www.darimati.us/en/products/br-001-oyster-grey']:
    h = get(u) or ''
    time.sleep(2)
    if 'id="dm-pv"' in h or "'dm-pv'" in h or '미리보기 화면 · 실제 사이트 아님' in h:
        leak.append(u)
if leak:
    problems.append('🚨 **손님 화면(라이브)에 미리보기 띠 코드가 나갑니다** — ' + ', '.join(leak))
    say('- 🔴 미리보기 띠가 라이브에 나옴')
else:
    say('- ✅ 미리보기 띠: 손님 화면 코드 0')

# ── ⑪ 카드 사진 = 제품 보기 기준 (11/9 사장님 「어디서 노출되든 제품 보기 쪽이 기준」) ─────────
#    제품 보기(/collections/shoes) 카드 사진과 블로그 글 아래 제품 카드 사진이 같은지.
#    블로그 카드·폰 메뉴는 테마 snippets/dm-card-cuts.liquid 목록을 쓴다 → 제품 보기에서 사진을 바꾸고
#    그 목록을 안 바꾸면 여기서 걸린다. 고치는 법: dm-card-cuts 한 줄을 제품 보기 「누끼 사진」 파일 이름으로.
say('')
say('### ⑪ 카드 사진 일치 (제품 보기 기준)')
def _cards(html, cls):
    out = {}
    for part in (html or '').split('data-dm-card="')[1:]:
        h = part.split('"', 1)[0]
        m = re.search(r'<img[^>]*class="[^"]*' + cls + r'[^"]*"[^>]*src="([^"]+)"', part[:2500]) or re.search(r'<img[^>]*src="([^"]+)"[^>]*class="[^"]*' + cls, part[:2500])
        if m and h not in out:
            out[h] = re.sub(r'(_\d+x\d*)?\.(webp|jpe?g|png).*$', '', m.group(1).split('/')[-1].split('?')[0])
    return out
shop = _cards(get('https://www.darimati.us/collections/shoes'), 'dm-sc__cut')
time.sleep(2)
blog = _cards(get('https://www.darimati.us/blogs/archive/ispo-2026-amsterdam-darimati-booth-bnb22'), 'dm-sc__cut')
if not shop or not blog:
    problems.append(f'카드 사진 비교 불가 — 제품 보기 카드 {len(shop)}개 · 블로그 카드 {len(blog)}개를 읽음 (화면 구조가 바뀌었는지 확인)')
    say('- 🔴 비교 불가')
else:
    bad = [f'{h}: 블로그 {v} ≠ 제품 보기 {shop.get(h)}' for h, v in blog.items() if h in shop and shop[h] != v]
    if bad:
        problems.append('블로그 제품 카드 사진이 제품 보기와 다릅니다 — 테마 snippets/dm-card-cuts.liquid 를 제품 보기 「누끼 사진」에 맞추세요: ' + ' / '.join(bad))
        say('- 🔴 ' + ' / '.join(bad))
    else:
        say(f'- ✅ {len(blog)}개 상품 모두 제품 보기와 같은 사진')

# ── ⑫ 검색 노출 주간 점검 심박 (11/9) — 맥 seo-watch.sh 가 매주 월 깃허브 seo-hidden-check 를 부른다 ─────
#    맥이 꺼져 몇 주 안 돌면 아무도 모른다 → 마지막 성공 실행이 8일보다 오래면 문제
say('')
say('## ⑫ 검색 노출 주간 점검 심박')
try:
    import json as _j
    _r = get('https://api.github.com/repos/company-dari/darimati-dash/actions/workflows/seo-hidden-check.yml/runs?per_page=10&status=success')
    _runs = (_j.loads(_r).get('workflow_runs') or []) if _r else None
    if _runs is None:
        say('- ⚠️ 실행 기록을 못 읽음')
    elif not _runs:
        problems.append('검색 노출 주간 점검 성공 기록 없음 — 맥 seo-watch(월 10:07) 확인')
        say('- 🔴 성공 기록 없음')
    else:
        _last = datetime.strptime(_runs[0]['created_at'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
        _d = (datetime.now(timezone.utc) - _last).days
        if _d > 8:
            problems.append(f'검색 노출 주간 점검이 {_d}일째 안 돎 — 맥이 꺼졌거나 seo-watch 고장 (~/darimati-theme/tools/seo-watch.log)')
            say(f'- 🔴 마지막 성공 {_d}일 전')
        else:
            say(f'- ✅ 마지막 성공 {_d}일 전')
except Exception as e:
    say(f'- ⚠️ 심박 확인 오류: {e}')

# ── ⑬ 새 상품 점검 (11/10 사장님 「상품 새로 등록하면 구글·메타 노출 작업까지 자동으로」) ───────────
#    공개 상품마다: 판매 채널(온라인 스토어·Facebook & Instagram·Google & YouTube) · 검색 제목/설명 · 구글 상품 분류 · 사진 설명
#    고치는 법: 맥에서 클로드에게 「새 상품 점검해」 → ~/darimati-theme/tools/new-product-audit.py · 체크리스트 B-5c
say('')
say('## ⑬ 새 상품 점검 (검색 제목·설명·구글 분류·사진 설명)')
try:
    _tok = admin_token()
    if not _tok:
        raise RuntimeError('쇼피파이 관리자 출입증 발급 실패')
    _q = """{ products(first:100, query:"status:active"){ nodes{ handle title tags onlineStoreUrl
        hidden: metafield(namespace:"seo", key:"hidden"){ value } seo{ title description } category{ id }
        media(first:20){ nodes{ alt } } } } }"""   # 판매 채널은 read_publications 권한이 없어 맥 점검(new-product-audit)에서만
    _req = urllib.request.Request('https://pgwbea-fc.myshopify.com/admin/api/2025-07/graphql.json', json.dumps({'query': _q}).encode(),
                                  {'Content-Type': 'application/json', 'X-Shopify-Access-Token': _tok})
    with urllib.request.urlopen(_req, timeout=40, context=CTX) as _r:
        _d = json.load(_r)
    if _d.get('errors'):
        raise RuntimeError(str(_d['errors'])[:200])
    _bad = []
    for _p in _d['data']['products']['nodes']:
        if not _p['onlineStoreUrl'] or 'partner-only' in _p['tags'] or (_p.get('hidden') or {}).get('value') == '1':
            continue
        _m = []
        if not (_p['seo']['title'] or '').strip(): _m.append('검색 제목')
        if not (_p['seo']['description'] or '').strip(): _m.append('검색 설명')
        if not _p['category']: _m.append('구글 상품 분류')
        _na = sum(1 for x in _p['media']['nodes'] if not (x['alt'] or '').strip() or (' ' not in x['alt'] and _re.search(r'[-_]', x['alt'])))
        if _na: _m.append(f'사진 설명 {_na}장')
        if _m:
            _bad.append(f"{_p['title']} — {' · '.join(_m)}")
    if _bad:
        problems.append(f'새 상품 점검: 빠진 것 있는 상품 {len(_bad)}개 → 맥에서 「새 상품 점검해」 (' + ' / '.join(_bad[:4]) + ')')
        for _b in _bad: say(f'- 🔴 {_b}')
    else:
        say('- ✅ 공개 상품 전부 검색 제목·설명·분류·사진 설명 있음')
except Exception as e:
    problems.append(f'새 상품 점검을 못 돌림(⑬): {e}')
    say(f'- 🔴 점검 오류: {e}')

# ── ⑭ 비공개 상품이 손님·로봇에게 보이는 길 전부 (11/12 지운님 「본질적으로 확인하고 규칙」) ─────────────
#    「비공개」= 4겹. seo.hidden(구글 숨김)만 보던 게 사고 원인 — 상태 ACTIVE 로 남아 AI 채널(Copilot·Meta AI)에 자동 게시됨
#      ① 관리자 상태 UNLISTED/DRAFT/ARCHIVED (ACTIVE 금지 — ACTIVE 면 AI 채널 자동 게시, 채널 단위로 못 뺌)
#      ② 검색 숨김 seo.hidden=1 (구글 noindex)
#      ③ 공개 목록에 없음: /products.json · 사이트맵(sitemap.xml) · /collections/all
#      ④ 링크 직접 접속은 열려야 함(파트너가 사야 하니까) — 이건 seo-hidden-check 가 매주 실측
#    비공개 상품 판정 = 태그 partner-only 또는 seo.hidden=1
#    고치는 법: 맥에서 클로드에게 「비공개 상품 점검해」 · 규칙 ~/darimati-handoff/RULES-검색노출.md
say('')
say('## ⑭ 비공개 상품·페이지 4겹 (상태 · 구글 숨김 · 공개 목록 · 링크)')
try:
    _tok = admin_token()
    if not _tok:
        raise RuntimeError('쇼피파이 관리자 출입증 발급 실패')
    _all, _cur = [], None
    while True:
        _q = """query($c:String){ products(first:250, after:$c){ pageInfo{hasNextPage endCursor} nodes{ handle status tags
            hidden: metafield(namespace:"seo", key:"hidden"){ value } } } }"""
        _req = urllib.request.Request('https://pgwbea-fc.myshopify.com/admin/api/2025-07/graphql.json',
                                      json.dumps({'query': _q, 'variables': {'c': _cur}}).encode(),
                                      {'Content-Type': 'application/json', 'X-Shopify-Access-Token': _tok})
        with urllib.request.urlopen(_req, timeout=40, context=CTX) as _r:
            _d = json.load(_r)
        if _d.get('errors'):
            raise RuntimeError(str(_d['errors'])[:200])
        _pp = _d['data']['products']
        _all += _pp['nodes']
        if not _pp['pageInfo']['hasNextPage']: break
        _cur = _pp['pageInfo']['endCursor']
    _priv = [p for p in _all if 'partner-only' in p['tags'] or (p.get('hidden') or {}).get('value') == '1']
    _pq = '{ pages(first:250){ nodes{ handle isPublished hidden: metafield(namespace:"seo", key:"hidden"){ value } } } }'
    _req = urllib.request.Request('https://pgwbea-fc.myshopify.com/admin/api/2025-07/graphql.json', json.dumps({'query': _pq}).encode(),
                                  {'Content-Type': 'application/json', 'X-Shopify-Access-Token': _tok})
    with urllib.request.urlopen(_req, timeout=40, context=CTX) as _r:
        _pd = json.load(_r)
    _pages_ok = not _pd.get('errors') and bool((_pd.get('data') or {}).get('pages'))
    if not _pages_ok:   # 11/12 「재고 대시보드 읽기」 앱에 read_online_store_pages 권한 없음 → 페이지 겹은 맥 seo-watch(매주)가 대신. 권한 추가되면 저절로 켜짐
        say('- ⚠️ 숨김 페이지 사이트맵 점검 꺼짐: 앱 권한(read_online_store_pages) 없음 — 매주 맥 seo-watch 가 대신')
        _pd = {'data': {'pages': {'nodes': []}}}
    _ppriv = {p['handle'] for p in (_pd.get('data') or {}).get('pages', {}).get('nodes', [])
              if p['isPublished'] and (p.get('hidden') or {}).get('value') == '1'}
    _ph = {p['handle'] for p in _priv}
    _f = []
    _act = [p['handle'] for p in _priv if p['status'] == 'ACTIVE']
    if _act: _f.append(f"① 일반 공개(ACTIVE) {len(_act)}개 — AI 채널 자동 게시: " + ', '.join(_act[:6]))
    _nh = [p['handle'] for p in _priv if p['status'] in ('ACTIVE', 'UNLISTED') and 'partner-only' in p['tags']
           and (p.get('hidden') or {}).get('value') != '1']
    if _nh: _f.append(f"② 구글 숨김 없음 {len(_nh)}개: " + ', '.join(_nh[:6]))
    # ③ 공개 목록 — 미국 서버라 몇 번만, 2초 간격
    _seen = set(); _src = {}; _n_pj = 0; _n_sm = 0
    for _pg in range(1, 6):
        _j = get(f'https://www.darimati.us/products.json?limit=250&page={_pg}')
        time.sleep(2)
        if not _j: raise RuntimeError('products.json 못 받음')
        _items = json.loads(_j).get('products', []); _n_pj += len(_items)
        for _it in _items:
            if _it['handle'] in _ph: _seen.add(_it['handle']); _src[_it['handle']] = 'products.json'
        if len(_items) < 250: break
    _sm = get('https://www.darimati.us/sitemap.xml') or ''
    time.sleep(2)
    for _u in _re.findall(r'<loc>([^<]*sitemap_(?:products|pages)[^<]*)</loc>', _sm)[:8]:
        _x = get(_u.replace('&amp;', '&')) or ''; _n_sm += _x.count('/products/')
        time.sleep(2)
        for _h in _ph:
            if f'/products/{_h}<' in _x: _seen.add(_h); _src[_h] = 'sitemap'
        for _h in _ppriv:
            if f'/pages/{_h}<' in _x: _seen.add('page:' + _h); _src['page:' + _h] = 'sitemap'
    _ca = get('https://www.darimati.us/collections/all?page=1') or ''
    for _h in _ph:
        if f'/products/{_h}"' in _ca or f'/products/{_h}?' in _ca: _seen.add(_h); _src[_h] = 'collections/all'
    if _n_pj == 0 or _n_sm == 0 or (_pages_ok and not _ppriv): _f.append(f'③ 공개 목록을 못 읽음(products.json {_n_pj} · 사이트맵 {_n_sm}) — 점검 무효')
    if _seen: _f.append(f"③ 공개 목록에 노출 {len(_seen)}개: " + ', '.join(f'{h}({_src[h]})' for h in sorted(_seen)[:6]))
    if _f:
        problems.append('비공개 상품 새는 곳 → 맥에서 「비공개 상품 점검해」: ' + ' / '.join(_f))
        for _x in _f: say(f'- 🔴 {_x}')
    else:
        say(f'- ✅ 비공개 상품 {len(_priv)}개 · 숨김 페이지 {len(_ppriv)}개: ACTIVE 0 · 구글 숨김 빠짐 0 · products.json({_n_pj}개)·사이트맵({_n_sm}개)·전체 목록 노출 0')
except Exception as e:
    problems.append(f'비공개 상품 점검을 못 돌림(⑭): {e}')
    say(f'- 🔴 점검 오류: {e}')

# ── 경보 시험 ────────────────────────────────────────────────────────
#    "울리지 않는 경보기"가 아닌지 확인하려고 일부러 실패시키는 스위치.
#    Actions 탭에서 alarm_test 를 켜고 실행하면 이슈가 만들어져야 한다.
if os.environ.get('ALARM_TEST', '').lower() == 'true':
    problems.append('🧪 **경보 시험입니다 — 진짜 고장이 아닙니다.** '
                    '이 이슈가 보인다면 알림 경로가 정상이라는 뜻입니다. 닫으셔도 됩니다.')
    say('')
    say('> 🧪 경보 시험 모드로 실행됨')

# ── 총평 ─────────────────────────────────────────────────────────────
say('')
say('---')
if problems:
    say(f'## 🔴 문제 {len(problems)}건')
    for i, p in enumerate(problems, 1):
        say(f'{i}. {p}')
    say('')
    say('맥에서 `morning-check` 를 실행하면 더 자세히 볼 수 있습니다.')
    sys.exit(1)

say('## ✅ 이상 없음')
sys.exit(0)
