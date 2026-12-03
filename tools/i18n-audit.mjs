// 언어별 손님 화면 실측 — 홈 v8·상세 v8 (2026-11-30)
// 11/30 사고: 일본어 화면 본문이 통째 영어(생성기가 빈칸을 영어로 채움) → 언어마다 본문에 한글·영어 문장·가격 통화·상담 버튼·픽셀을 센다
// 실행: gh workflow run i18n-audit.yml   결과: 작업 요약 표 + 캡처·원문(artifact i18n-audit)
import { chromium } from 'playwright';
import fs from 'fs';

const B = 'https://www.darimati.us';
const PV = process.env.PV ? `&preview_theme_id=${process.env.PV}` : '';
const ONLY = (process.env.LANGS || '').split(/[ ,]+/).filter(Boolean);
const L = [ // 나라, 브라우저 언어, 주소 앞
  ['JP', 'ja-JP', '/ja'], ['US', 'en-US', '/en'], ['DE', 'de-DE', '/de'], ['FR', 'fr-FR', '/fr'], ['ES', 'es-ES', '/es'],
  ['IT', 'it-IT', '/it'], ['NL', 'nl-NL', '/nl'], ['PT', 'pt-PT', '/pt'], ['FI', 'fi-FI', '/fi'], ['TH', 'th-TH', '/th'], ['KR', 'ko-KR', ''],
].filter(x => !ONLY.length || ONLY.includes(x[0]));
let PAGES = [['home', '/'], ['beige', '/products/br-001-sand-beige'], ['grey', '/products/br-001-oyster-grey'], ['black', '/products/br-001-core-black-new-color'], ['cap', '/products/cap']];
// 12/3 지운님 「모든 모델 가격 노출」: 점검 목록을 손으로 적지 말고 판매 중 전체 상품(products.json) + 목록 화면을 자동으로 (ALLPROD=1)
if (process.env.ALLPROD) {
  const j = await (await fetch(`${B}/products.json?limit=250`)).json();
  PAGES = [['home', '/'], ['all', '/collections/all'], ['best', '/collections/best-seller'], ['search', '/search?q=BR-001'],
    ...j.products.map(x => [x.handle.replace(/[^a-z0-9-]/g, '').slice(0, 30) || 'p' + x.id, '/products/' + encodeURIComponent(x.handle)])];
  console.log('ALLPROD', PAGES.length, PAGES.map(x => x[0]).join(' '));
}
// 12/3 지운님 「Jeff 전용 링크 영문 점검 — 이 페이지 보다가 다른 데로 넘어가도 오류 없이」: 비공개 시작 페이지(START) + 그 페이지 헤더·푸터·메뉴 링크 자동 수집(FOLLOW=1)
if (process.env.START) {
  const st = process.env.START.split(/\s+/).filter(Boolean);
  if (!process.env.ALLPROD) PAGES = [];
  PAGES.unshift(...st.map(x => ['start-' + x.split('/').pop().slice(0, 24), x]));
  if (process.env.FOLLOW) {
    const bb = await chromium.launch(); const pg = await (await bb.newContext({ locale: 'en-US' })).newPage();
    await pg.goto(`${B}/en${st[0]}?country=US`, { waitUntil: 'load', timeout: 90000 }); await pg.waitForTimeout(4000);
    const hrefs = await pg.evaluate(() => [...document.querySelectorAll('header a[href], footer a[href], nav a[href], [id*="menu" i] a[href], [class*="drawer" i] a[href]')]
      .map(a => a.href).filter(h => h.startsWith(location.origin)));
    await bb.close();
    const seen = new Set(PAGES.map(x => x[1]));
    for (const h of hrefs) {
      const u = new URL(h); let path = u.pathname.replace(/^\/(en|ja|de|fr|es|it|nl|pt|fi|th)(?=\/|$)/, '') || '/';
      if (/^\/(account|cart|checkout|tools|customer_authentication)/.test(path) || seen.has(path)) continue;
      seen.add(path); PAGES.push(['nav' + path.replace(/[^a-z0-9]+/gi, '-').slice(0, 28), path]);
    }
    console.log('FOLLOW', PAGES.length, PAGES.map(x => x[1]).join(' '));
  }
}
fs.mkdirSync('out', { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const rows = [];
const b = await chromium.launch();
for (const [cc, lang, pre] of L) {
  const ctx = await b.newContext({ locale: lang, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1,
    extraHTTPHeaders: { 'Accept-Language': lang + ',' + lang.split('-')[0] + ';q=0.9',
      ...(cc === 'JP' ? { Referer: 'https://www.google.co.jp/' } : {}) } }); // 12/3 일본 손님=구글 재팬·야후 검색으로 들어옴
  const p = await ctx.newPage();
  for (const [name, path] of PAGES) {
    const r = { cc, lang, page: name };
    try {
      const url = `${B}${pre}${path === '/' && pre ? '' : path}?country=${cc}${PV}`;
      // 12/3 영상 반복 재생 페이지(VT-001)는 networkidle 이 영영 안 옴 → load 후 25초까지만 기다림
      const resp = await p.goto(url, { waitUntil: 'load', timeout: 90000 });
      await p.waitForLoadState('networkidle', { timeout: 25000 }).catch(() => {});
      r.http = resp?.status();
      await wait(2500);
      Object.assign(r, await p.evaluate(() => {
        const main = document.querySelector('main') || document.body;
        const chromeHangul = [...document.querySelectorAll('header, footer')].filter(e => e.checkVisibility?.() ?? e.offsetParent).flatMap(e => e.innerText.split('\n')).map(s => s.trim()).filter(s => /[가-힣]/.test(s)).slice(0, 10);
        const lines = main.innerText.split('\n').map(s => s.trim()).filter(s => s.length > 2);
        const hangul = lines.filter(s => /[가-힣]/.test(s));
        const enSent = lines.filter(s => /^[A-Za-z0-9 ,.'’—\-!?&:()/%·→↑]+$/.test(s) && s.split(' ').length >= 4);
        const prices = [...new Set((main.innerText.match(/(₩\s?[\d,]+|[\d,]+\s?원|\$\s?[\d,.]+|€\s?[\d,.]+|[\d.,]+\s?€|¥\s?[\d,]+|[\d,]+\s?円)/g) || []))].slice(0, 8);
        const chat = [...main.querySelectorAll('[data-dm-open-chat]')].filter(a => a.offsetParent).map(a => a.innerText.trim().slice(0, 40));
        const kakao = [...main.querySelectorAll('a[href*="kakao"]')].filter(a => a.offsetParent).map(a => a.innerText.trim().slice(0, 40));
        return { chromeHangul, title: document.title.slice(0, 60), locale: window.Shopify?.locale, cur: window.Shopify?.currency?.active, market: document.documentElement.lang,
                 lines: lines.length, hangul, enSent, prices, chat, kakao, fbq: typeof window.fbq, jc: [...document.querySelectorAll('.dm-jc')].map(e => e.innerText.slice(0, 60)),
                 atc: [...document.querySelectorAll('form[action*="/cart/add"] [type=submit]')].filter(e => e.offsetParent).length,
                 rvq: [...main.querySelectorAll('[data-p8-rv]')].filter(e => e.offsetParent).map(e => e.innerText.slice(0, 50)),
                 ox: document.documentElement.scrollWidth > innerWidth + 1 };
      }));
      fs.writeFileSync(`out/${cc}-${name}.txt`, (await p.evaluate(() => (document.querySelector('main') || document.body).innerText)));
      await p.screenshot({ path: `out/${cc}-${name}.png`, fullPage: true });
    } catch (e) { r.err = String(e).slice(0, 140); }
    rows.push(r); console.log(JSON.stringify(r));
    await wait(2500);
  }
  await ctx.close();
}
// 11/30 파트너 전용 상품(UNLISTED 로 바꿈) 링크가 그대로 열리나
const pc = await b.newContext(); const pp = await pc.newPage();
for (const h of ['br-001-victorynam', 'vt-001-victorynam', 'br-001-sprap', 'br-001-core-black-crossfit-hannam', 'br-001-core-black-bigbro-sangdo', 'br-001-core-black-f45-beomgye-hybrid', 'br-001-core-black-f45-godeok-hybrid']) {
  if (!process.env.PARTNERS) break;
  try { const r = await pp.goto(`${B}/products/${h}`, { timeout: 60000 }); console.log('PARTNER', h, r?.status(), await pp.title()); } catch (e) { console.log('PARTNER', h, 'ERR', String(e).slice(0, 80)); }
  await wait(2500);
}
await b.close();
fs.writeFileSync('out/result.json', JSON.stringify(rows, null, 1));
let md = '## 언어별 손님 화면 (홈 v8 · 상세 v8 베이지·그레이)\n\n| 나라 | 화면 | 언어 | 한글 줄 | 영어 문장 | 가격 | 상담(채팅/카카오) | 픽셀 | 넘침 | 일본닫힘/담기 |\n|---|---|---|---|---|---|---|---|---|---|\n';
for (const r of rows) {
  if (r.err) { md += `| ${r.cc} | ${r.page} | 오류 ${r.err} ||||||\n`; continue; }
  md += `| ${r.cc} | ${r.page} | ${r.locale} | ${r.hangul.length}${r.hangul.length ? ' ' + r.hangul.slice(0, 2).join(' / ').slice(0, 60) : ''} | ${r.enSent.length} | ${r.prices.join(' ')} | ${r.chat.length}/${r.kakao.length} | ${r.fbq === 'function' ? '✅' : '❌'} | ${r.ox ? '❌' : '✅'} | ${r.jc.length}/${r.atc} |\n`;
}
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY || 'out/summary.md', md);
console.log(md);
