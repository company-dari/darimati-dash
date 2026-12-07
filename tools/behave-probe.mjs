// 행동 기록(dm-behave) 점검 — 상세 페이지를 폰 크기 실제 브라우저로 열어 구간 인식·스크롤·누름 이벤트를 확인 (12/07)
// 사용: node tools/behave-probe.mjs "<주소>" [human|bot]
//   human = 자동화 표시를 끈 브라우저(손님처럼) → 메타 이벤트가 나가야 정상
//   bot   = 기본 자동화 브라우저 → 우리 이벤트가 메타로 안 나가야 정상(점검 로봇 제외)
import { chromium, devices } from 'playwright';
const URL = process.argv[2], MODE = process.argv[3] || 'human';
const b = await chromium.launch(MODE === 'human' ? { args: ['--disable-blink-features=AutomationControlled'] } : {});
const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ko-KR' });
await ctx.addCookies(['localization', 'cart_currency'].map((n, i) => ({ name: n, value: i ? 'KRW' : 'KR', domain: 'darimati.us', path: '/' })));
const p = await ctx.newPage();
if (MODE === 'human') await p.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); });
const tr = [], errs = [];
await ctx.addInitScript(() => { window.__ev = []; const w = () => { if (window.fbq && !window.fbq.__w) { const o = window.fbq; const f = function () { try { window.__ev.push([arguments[0], arguments[1], JSON.stringify(arguments[2] || {}).slice(0, 80)]); } catch (e) {} return o.apply(this, arguments); }; Object.assign(f, o); f.__w = 1; window.fbq = f; } }; setInterval(w, 100); }); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
await ctx.route(/facebook\.com\/tr/, r => { const m = r.request().url().match(/[?&]ev=([^&]+)/); const cd = decodeURIComponent((r.request().url().match(/cd\[(sec|depth|el)\]=([^&]+)/) || [, , ''])[2]); if (m) tr.push(decodeURIComponent(m[1]) + (cd ? ':' + cd : '')); r.abort(); });  // 점검이라 메타로 실제 발송은 막고 기록만
let res = await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
// 깃허브 서버는 미국 → 한국 전용 상품은 404. 쇼피파이 나라 바꾸기 양식으로 한국 지정 후 다시 (pdp-probe 와 같은 방법)
if (!(await p.evaluate(() => (window.Shopify && Shopify.currency && Shopify.currency.active) === 'KRW'))) {
  await p.evaluate(async () => { const f = new FormData(); f.append('form_type', 'localization'); f.append('utf8', '✓'); f.append('_method', 'put'); f.append('country_code', 'KR'); f.append('return_to', '/'); await fetch('/localization', { method: 'POST', body: f, credentials: 'include' }); });
  res = await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
}
await p.waitForTimeout(3000);
console.log('HTTP', res && res.status(), '| url', p.url().slice(0, 120));
console.log('PAGE', JSON.stringify(await p.evaluate(() => ({ title: document.title.slice(0, 60), theme: window.Shopify && Shopify.theme && Shopify.theme.id, dmLoaded: !!window.__dmTrackLoaded, fbq: typeof window.fbq, sections: document.querySelectorAll('[id^="shopify-section-"]').length }))));
const H = await p.evaluate(() => document.documentElement.scrollHeight);
for (let y = 0; y <= H; y += 300) { await p.evaluate(v => scrollTo(0, v), y); await p.waitForTimeout(250); }
await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(1500);
await p.evaluate(() => document.addEventListener('click', e => { if (e.target.closest && e.target.closest('a')) e.preventDefault(); }));  // 링크는 이동 막고 기록만
// 누름 시험: 첫 사이즈 선택지·「후기」 관련 버튼·아무 상품 링크 아닌 버튼 하나
for (const sel of ['[id*="__main"] input[type="radio"]:visible, [id*="__main"] label:visible', '[id*="__main"] button:visible', '[id*="__pdp8"] button:visible, [id*="__pdp8"] a:visible']) {
  try { const el = p.locator(sel).first(); if (await el.count()) { await el.scrollIntoViewIfNeeded(); await el.click({ timeout: 3000, noWaitAfter: true }); await p.waitForTimeout(600); } } catch (e) {}
}
await p.waitForTimeout(2500);
const info = await p.evaluate(() => { const B = window.__dmBehave; return B ? { flag: B.flag, layout: B.layout, secs: B.secs.map(s => s.i + '.' + s.k + (s.seen ? ' ✓' : ' ·') + ' ' + Math.round((s.ms + (s.on ? Date.now() - s.on : 0)) / 1000) + 's ' + s.h), clicks: B.clicks } : null; });
console.log('DIAG', JSON.stringify(await p.evaluate(() => { const h = document.documentElement.outerHTML; return { len: h.length, dmtrack: (h.match(/dm-track v2/g) || []).length, behave: (h.match(/dm-behave/g) || []).length, liquidErr: (h.match(/Liquid (syntax )?error[^<]{0,120}/g) || []).slice(0, 3), ids: [...document.querySelectorAll('[id^="shopify-section-"]')].map(e => e.id).slice(0, 12) }; }))); console.log('ERRS', JSON.stringify(errs.slice(0, 5)));
console.log('MODE', MODE, '| webdriver', await p.evaluate(() => navigator.webdriver));
console.log('BEHAVE', JSON.stringify(info, null, 1));
const ours = tr.filter(e => /^DM(SectionView|Scroll|Click)/.test(e));
const ev = await p.evaluate(() => window.__ev || []);
console.log('FBQ_CALLS', ev.length, JSON.stringify(ev.filter(e => /^DM(SectionView|Scroll|Click)/.test(e[1])).map(e => e[1] + ' ' + e[2])));
console.log('META_SENT_ALL', tr.length, '| OURS', ours.length);
console.log('OURS_LIST', JSON.stringify(ours));
await b.close();
