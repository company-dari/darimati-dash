// 상세 페이지 검수 캡처 (12/11 VT-001 해외 오픈 검수로 시작) — 나라·언어별로 첫 화면·구매 칸·접이 칸(전부 펼침)·전체 페이지를 찍는다
// 사용: node tools/page-shots.mjs "<이름>|<주소>;<이름>|<주소>"   (주소에 ?country=US 등 나라 지정)
import { chromium, devices } from 'playwright';
import fs from 'node:fs';
const T = process.argv[2].split(';').map(s => s.split('|'));
fs.mkdirSync('shots', { recursive: true });
const b = await chromium.launch();
const info = [];
for (const [name, url] of T) {
  const cc = (url.match(/country=([A-Z]{2})/) || [])[1] || 'US';
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: cc === 'KR' ? 'ko-KR' : cc === 'JP' ? 'ja-JP' : cc === 'DE' ? 'de-DE' : 'en-US' });
  const p = await ctx.newPage();
  await p.goto(url, { waitUntil: 'networkidle', timeout: 90000 }); await p.waitForTimeout(2500);
  await p.addStyleTag({ content: '#shopify-pc__banner,.shopify-pc__banner__dialog,#preview-bar-iframe{display:none!important}' });
  await p.screenshot({ path: `shots/${name}-1-first.jpg`, type: 'jpeg', quality: 80 });
  const price = p.locator('.product-details').first();
  if (await price.count()) { await price.scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, 330)); await p.waitForTimeout(700); await p.screenshot({ path: `shots/${name}-2-buy.jpg`, type: 'jpeg', quality: 80 }); }
  // 접이 칸 전부 펼치기
  await p.evaluate(() => document.querySelectorAll('.product-details details').forEach(d => d.open = true));
  await p.waitForTimeout(500);
  const acc = p.locator('.product-details details').first();
  if (await acc.count()) {
    const box = await p.evaluate(() => { const ds = [...document.querySelectorAll('.product-details details')]; const a = ds[0].getBoundingClientRect(), z = ds[ds.length - 1].getBoundingClientRect(); return { y: a.top + scrollY, h: z.bottom - a.top }; });
    await p.setViewportSize({ width: 390, height: Math.min(Math.ceil(box.h) + 40, 4000) });
    await p.evaluate(y => scrollTo(0, y - 20), box.y); await p.waitForTimeout(600);
    await p.screenshot({ path: `shots/${name}-3-accordion.jpg`, type: 'jpeg', quality: 80 });
    await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate(() => document.querySelectorAll('.product-details details').forEach(d => d.open = false));
  }
  // 사이즈 상담 버튼 눌러 보기(한국어=카카오 창 / 외국어=쇼피파이 채팅)
  const g = p.locator('.product-details .dmc-bh__guide').first();
  if (await g.count()) { await g.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: `shots/${name}-5a-guide.jpg`, type: 'jpeg', quality: 80 }); await g.click(); await p.waitForTimeout(3500); await p.screenshot({ path: `shots/${name}-5b-guide-click.jpg`, type: 'jpeg', quality: 80 }); }
  for (let y = 0; y < 30000; y += 600) { await p.evaluate(v => scrollTo(0, v), y); await p.waitForTimeout(80); }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(800);
  await p.screenshot({ path: `shots/${name}-4-full.jpg`, type: 'jpeg', quality: 55, fullPage: true });
  info.push(await p.evaluate(n => ({ name: n, title: document.title, desc: (document.querySelector('meta[name=description]') || {}).content, lang: document.documentElement.lang,
    currency: window.Shopify && Shopify.currency && Shopify.currency.active, ks: (document.body.innerText.match(/kickstarter|킥스타터|キックスターター|super early|early bird/gi) || []).length,
    hangul: document.documentElement.lang.startsWith('ko') ? '-' : [...new Set(document.body.innerText.match(/[가-힣]{2,}/g) || [])].slice(0, 12).join(' '),
    fbq: typeof fbq }), name));
  await ctx.close();
}
fs.writeFileSync('shots/info.json', JSON.stringify(info, null, 1)); console.log(JSON.stringify(info, null, 1));
await b.close();
