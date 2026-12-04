# -*- coding: utf-8 -*-
"""자동 사본의 「틀」 갱신 — 원본 운영판 화면(HTML) + 숫자 외 문서(계획·할 일 등) 스냅숏을 PIN 암호화해 src.enc.json 으로.
원본 운영판 화면을 고쳤거나 계획·할 일을 크게 바꿨을 때 클로드가 실행 (db_list 결과를 docs.json 으로 저장한 뒤):
  python3 kr-meta/pack.py <docs.json>   → 다음 정시 회차에 사본에 반영
"""
import datetime as dt, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
from publish import encrypt, pin
html = open(os.path.expanduser("~/ad-ops/boards/kr-meta-launch/index.html"), encoding="utf-8").read()
docs = {k: v for k, v in json.load(open(sys.argv[1], encoding="utf-8")).items() if k not in ("daily", "creatives")}
at = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).strftime("%m/%d %H:%M")
json.dump(encrypt(json.dumps({"html": html, "docs": docs, "at": at}, ensure_ascii=False), pin()),
          open(os.path.join(HERE, "src.enc.json"), "w"))
print("src.enc.json 갱신", at, "문서", len(docs))
