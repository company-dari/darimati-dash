// 11/30 깊은 점검 — 일본 BR-001 결제 막힘(장바구니까지)·다른 나라 정상·니트 표기·출시예정 가격·정책 문구·파트너 숨김
// 실행: gh workflow run deep-check.yml  (맥에서 돌리면 429 — 깃허브에서만)
import { chromium } from 'playwright';
import fs from 'fs';
const B = 'https://www.darimati.us';
const wait = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync('out', { recursive: true });
const out = []; const log = (k, v) => { const s = `${k}\t${typeof v === 'string' ? v : JSON.stringify(v)}`; out.push(s); console.log(s); };
const b = await chromium.launch();
const mk = async (lang) => { const c = await b.newContext({ locale: lang, viewport: { width: 390, height: 844 }, extraHTTPHeaders: { 'Accept-Language': lang } }); return [c, await c.newPage()]; };
const vid = p => p.evaluate(() => (window.ShopifyAnalytics?.meta?.product?.variants || [])[0]?.id || document.querySelector('form[action*="/cart/add"] [name=id]')?.value);
const checkoutTry = async (p, pre, cc, tag) => {
  await p.goto(`${B}${pre}/cart?country=${cc}`, { waitUntil: 'networkidle', timeout: 90000 }); await wait(2500);
  const btn = await p.$('[name="checkout"]:visible, a[href^="/checkout"]:visible');
  if (!btn) return log(tag, '결제 버튼 없음');
  await btn.click().catch(e => log(tag + ' click', String(e).slice(0, 80))); await wait(6000);
  const r = await p.evaluate(() => ({ url: location.pathname, jc: [...document.querySelectorAll('.dm-jc')].map(e => e.innerText.slice(0, 80)), mk: document.querySelector('.dm-jc a')?.href?.slice(0, 120) }));
  log(tag, r); await p.screenshot({ path: `out/${tag}.png` });
};
// A. 일본
{
  const [c, p] = await mk('ja-JP');
  await p.goto(`${B}/ja/products/br-001-sand-beige?country=JP`, { waitUntil: 'networkidle', timeout: 90000 }); await wait(2500);
  log('A0 일본 시장', await p.evaluate(() => ({ cur: window.Shopify?.currency?.active, country: window.Shopify?.country, br: document.documentElement.classList.contains('dm-jp-br') })));
  const bv = await vid(p);
  // A1 숨겨진 담기 폼을 억지로 제출 → 막혀야
  const before = await p.evaluate(() => fetch('/cart.js').then(r => r.json()).then(c => c.item_count));
  await p.evaluate(() => { const f = document.querySelector('form[action*="/cart/add"]:not(sticky-add-to-cart form)'); f && (f.requestSubmit ? f.requestSubmit() : f.submit()); }).catch(() => {});
  await wait(3000);
  log('A1 BR-001 담기 강제 제출 후 장바구니 수(0이어야)', { before, after: await p.evaluate(() => fetch('/cart.js').then(r => r.json()).then(c => c.item_count)).catch(e => 'nav ' + String(e).slice(0, 40)) });
  // A2 다른 경로로 BR-001 이 장바구니에 들어간 경우 → 결제 클릭 시 막혀야
  await p.goto(`${B}/ja/products/br-001-sand-beige?country=JP`, { waitUntil: 'networkidle', timeout: 90000 });
  log('A2 담은 BR-001 변형', await p.evaluate(v => fetch('/cart/add.js', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: +v, quantity: 1 }) }).then(r => r.status), bv));
  await checkoutTry(p, '/ja', 'JP', 'A2-JP-장바구니에BR001-결제클릭');
  // A3 모자만 → 결제로 넘어가야
  await p.evaluate(() => fetch('/cart/clear.js', { method: 'POST' }));
  await p.goto(`${B}/ja/products/cap?country=JP`, { waitUntil: 'networkidle', timeout: 90000 }); await wait(2000);
  const cv = await vid(p);
  log('A3 모자 담기', await p.evaluate(v => fetch('/cart/add.js', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: +v, quantity: 1 }) }).then(r => r.status), cv));
  await checkoutTry(p, '/ja', 'JP', 'A3-JP-모자만-결제클릭');
  // A4 블랙 상세
  await p.goto(`${B}/ja/products/br-001-core-black-new-color?country=JP`, { waitUntil: 'networkidle', timeout: 90000 }); await wait(2500);
  log('A4 JP 블랙 상세', await p.evaluate(() => ({ jc: document.querySelectorAll('.dm-jc').length, atc: [...document.querySelectorAll('form[action*="/cart/add"] [type=submit]')].filter(e => e.offsetParent).length, sticky: !!document.querySelector('sticky-add-to-cart')?.offsetParent })));
  await c.close();
}
// B. 미국·한국은 그대로 사져야
for (const [cc, lang, pre] of [['US', 'en-US', '/en'], ['KR', 'ko-KR', '']]) {
  const [c, p] = await mk(lang);
  await p.goto(`${B}${pre}/products/br-001-sand-beige?country=${cc}`, { waitUntil: 'networkidle', timeout: 90000 }); await wait(2500);
  log(`B ${cc} 베이지 상세`, await p.evaluate(() => ({ jc: document.querySelectorAll('.dm-jc').length, atc: [...document.querySelectorAll('form[action*="/cart/add"] [type=submit]')].filter(e => e.offsetParent).length, br: document.documentElement.classList.contains('dm-jp-br') })));
  const v = await vid(p);
  await p.evaluate(v => fetch('/cart/add.js', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: +v, quantity: 1 }) }), v);
  await checkoutTry(p, pre, cc, `B-${cc}-BR001-결제클릭`);
  await c.close(); await wait(2500);
}
// C~E. 언어별: 블랙 상세 니트 표기 · 상품 목록 원화 · 정책 문구
// maille(fr)·malha(pt)는 「니트 원단」이라 정상(11/30 확인) · fi verkko 는 verkkokauppa(온라인 상점) 오검출 → verkkokangas 만
const MESH = /mesh|メッシュ|\bnetz|\bmalla\b|\brete\b|gaas|verkkokangas|ตาข่าย|메쉬|메시/i;
const KNIT = /knit|ニット|strick|tricot|punto|maglia|brei|malha de tricô|neule|ถัก|니트/i;
const BAD = /₩\s?8,000|8,000\s?원|KRW\s?8,000|kakao|カカオ|카카오|free (size )?exchange|無料.{0,6}交換|kostenlos.{0,20}umtausch|échange gratuit|cambio gratuito|gratis.{0,10}(ruil|omruil)|ilmainen.{0,10}vaihto/i;
for (const [cc, lang, pre] of [['JP', 'ja-JP', '/ja'], ['US', 'en-US', '/en'], ['DE', 'de-DE', '/de'], ['FR', 'fr-FR', '/fr'], ['ES', 'es-ES', '/es'], ['IT', 'it-IT', '/it'], ['NL', 'nl-NL', '/nl'], ['PT', 'pt-PT', '/pt'], ['FI', 'fi-FI', '/fi'], ['TH', 'th-TH', '/th']]) {
  const [c, p] = await mk(lang);
  for (const [k, path] of [['black', '/products/br-001-core-black-new-color'], ['beige', '/products/br-001-sand-beige'], ['grey', '/products/br-001-oyster-grey'], ['all', '/collections/all'], ['refund', '/policies/refund-policy'], ['ship', '/policies/shipping-policy']]) {
    try {
      const resp = await p.goto(`${B}${pre}${path}?country=${cc}`, { waitUntil: 'networkidle', timeout: 90000 }); await wait(2000);
      const t = await p.evaluate(() => (document.querySelector('main') || document.body).innerText);
      fs.writeFileSync(`out/${cc}-${k}.txt`, t);
      const lines = t.split('\n').map(s => s.trim()).filter(Boolean);
      log(`C ${cc} ${k}`, { http: resp?.status(), mesh: lines.filter(s => MESH.test(s)).slice(0, 3).map(s => s.slice(0, 90)), knit: lines.filter(s => KNIT.test(s)).length,
        won: lines.filter(s => /₩/.test(s)).slice(0, 4), hangul: lines.filter(s => /[가-힣]/.test(s)).slice(0, 3).map(s => s.slice(0, 60)), bad: lines.filter(s => BAD.test(s)).slice(0, 3).map(s => s.slice(0, 110)) });
    } catch (e) { log(`C ${cc} ${k}`, 'ERR ' + String(e).slice(0, 80)); }
    await wait(2500);
  }
  await c.close();
}
// F. 파트너 상품이 목록·검색·사이트맵에 안 나오나
{
  const P = ['victorynam', 'sprap', 'crossfit-hannam', 'bigbro-sangdo', 'f45-beomgye', 'f45-godeok'];
  const [c, p] = await mk('ko-KR');
  for (const path of ['/collections/all', '/search?q=br-001&type=product', '/search?q=VT-001&type=product', '/sitemap.xml']) {
    const r = await p.goto(B + path, { waitUntil: 'networkidle', timeout: 90000 }); await wait(1500);
    let body = await p.content();
    if (path === '/sitemap.xml') { const subs = [...body.matchAll(/https:\/\/[^<"]+sitemap_products[^<"]+/g)].map(m => m[0].replace(/&amp;/g, '&')); for (const s of subs) { const x = await c.request.get(s); body += await x.text(); await wait(1500); } }
    log('F 파트너 노출 ' + path, { http: r?.status(), hit: P.filter(h => body.includes(h)) });
    await wait(2000);
  }
  await c.close();
}
await b.close();
fs.writeFileSync('out/deep.tsv', out.join('\n'));
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY || 'out/summary.md', '## 깊은 점검\n\n```\n' + out.join('\n') + '\n```\n');
