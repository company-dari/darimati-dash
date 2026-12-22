"""해외 화면 지킴이 알림 — 지난번에 없던 문제만 슬랙으로 1번. 기억은 이슈 본문에 둔다."""
import json, os, subprocess, urllib.request

T = '해외 화면 지킴이'
RUN = os.environ.get('RUN', '')


def gh(*a, **k):
    return subprocess.run(['gh', *a], capture_output=True, text=True, check=True, **k).stdout


def slack(text):
    h = os.environ.get('HOOK')
    if not h:
        raise SystemExit('슬랙 주소(SLACK_WEBHOOK)가 없어 알리지 못함')
    q = urllib.request.Request(h, json.dumps({'text': text}).encode(), {'Content-Type': 'application/json'})
    urllib.request.urlopen(q, timeout=20)


r = json.load(open('out/result.json')) if os.path.exists('out/result.json') else {'at': '점검 실패', 'problems': [], 'failed': ['점검 전체']}
iss = [i for i in json.loads(gh('issue', 'list', '--state', 'open', '--limit', '200', '--json', 'number,title,body')) if i['title'] == T]
old = {}
if iss and '<!--' in iss[0]['body']:
    old = json.loads(iss[0]['body'].split('<!--')[1].split('-->')[0])
known, blind = old.get('known', {}), bool(r['failed'])
now = {p['key']: p['text'] for p in r['problems']}
new = [t for k, t in now.items() if k not in known]
# 못 본 화면이 있는 날은 지난 문제를 「해결됨」으로 지우지 않는다
keep = {**known, **now} if blind else now
if new:
    slack(f'🌏 해외 화면에 새 문제 {len(new)}건\n' + '\n'.join('• ' + t for t in new[:8]) + f'\n{RUN}')
elif blind and not old.get('blind'):
    slack(f'🌏 해외 화면 지킴이가 일부 화면을 못 봤습니다. 「이상 없음」이 아닙니다.\n{RUN}')
state = json.dumps({'known': keep, 'blind': blind}, ensure_ascii=False).replace('-->', '--')
body = f"마지막 점검: {r['at']} · {RUN}\n\n" + ('\n'.join('- ' + t for t in keep.values()) or '지금 알려진 문제 없음')
if blind:
    body += '\n\n⚠️ 못 본 화면: ' + ', '.join(r['failed'])
body += f'\n\n<!--{state}-->'
if iss:
    gh('issue', 'edit', str(iss[0]['number']), '--body-file', '-', input=body)
else:
    gh('issue', 'create', '--title', T, '--body-file', '-', input=body)
print('새 문제', len(new), '· 알고 있는 문제', len(keep), '· 못 본 화면', len(r['failed']))
