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
const PAGES = [['home', '/'], ['beige', '/products/br-001-sand-beige'], ['grey', '/products/br-001-oyster-grey']];
fs.mkdirSync('out', { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const rows = [];
const b = await chromium.launch();
for (const [cc, lang, pre] of L) {
  const ctx = await b.newContext({ locale: lang, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1,
    extraHTTPHeaders: { 'Accept-Language': lang + ',' + lang.split('-')[0] + ';q=0.9' } });
  const p = await ctx.newPage();
  for (const [name, path] of PAGES) {
    const r = { cc, lang, page: name };
    try {
      const url = `${B}${pre}${path === '/' && pre ? '' : path}?country=${cc}${PV}`;
      const resp = await p.goto(url, { waitUntil: 'networkidle', timeout: 90000 });
      r.http = resp?.status();
      await wait(2500);
      Object.assign(r, await p.evaluate(() => {
        const main = document.querySelector('main') || document.body;
        const lines = main.innerText.split('\n').map(s => s.trim()).filter(s => s.length > 2);
        const hangul = lines.filter(s => /[가-힣]/.test(s));
        const enSent = lines.filter(s => /^[A-Za-z0-9 ,.'’—\-!?&:()/%·→↑]+$/.test(s) && s.split(' ').length >= 4);
        const prices = [...new Set((main.innerText.match(/(₩\s?[\d,]+|\$\s?[\d,.]+|€\s?[\d,.]+|[\d.,]+\s?€|¥\s?[\d,]+)/g) || []))].slice(0, 6);
        const chat = [...main.querySelectorAll('[data-dm-open-chat]')].filter(a => a.offsetParent).map(a => a.innerText.trim().slice(0, 40));
        const kakao = [...main.querySelectorAll('a[href*="kakao"]')].filter(a => a.offsetParent).map(a => a.innerText.trim().slice(0, 40));
        return { locale: window.Shopify?.locale, cur: window.Shopify?.currency?.active, market: document.documentElement.lang,
                 lines: lines.length, hangul, enSent, prices, chat, kakao, fbq: typeof window.fbq,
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
await b.close();
fs.writeFileSync('out/result.json', JSON.stringify(rows, null, 1));
let md = '## 언어별 손님 화면 (홈 v8 · 상세 v8 베이지·그레이)\n\n| 나라 | 화면 | 언어 | 한글 줄 | 영어 문장 | 가격 | 상담(채팅/카카오) | 픽셀 | 넘침 |\n|---|---|---|---|---|---|---|---|---|\n';
for (const r of rows) {
  if (r.err) { md += `| ${r.cc} | ${r.page} | 오류 ${r.err} ||||||\n`; continue; }
  md += `| ${r.cc} | ${r.page} | ${r.locale} | ${r.hangul.length}${r.hangul.length ? ' ' + r.hangul.slice(0, 2).join(' / ').slice(0, 60) : ''} | ${r.enSent.length} | ${r.prices.join(' ')} | ${r.chat.length}/${r.kakao.length} | ${r.fbq === 'function' ? '✅' : '❌'} | ${r.ox ? '❌' : '✅'} |\n`;
}
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY || 'out/summary.md', md);
console.log(md);
