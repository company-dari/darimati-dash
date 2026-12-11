// 쇼피파이 채팅(Inbox) 투명 패널이 PC 화면 버튼을 가리는지 (12/11 발견: VT 영어 상세 PC에서 사이즈 버튼 클릭 안 됨)
import { chromium } from 'playwright';
const urls = process.argv[2].split(';');
const b = await chromium.launch(); const out = [];
for (const u of urls) for (const [w, h] of [[1440, 900], [1720, 730]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'en-US' }); const p = await ctx.newPage();
  await p.goto(u, { waitUntil: 'networkidle', timeout: 90000 });
  for (let i = 0; i < 12; i++) { await p.mouse.move(200 + i * 40, 300 + i * 10); await p.mouse.wheel(0, i % 2 ? 120 : -120); await p.waitForTimeout(1500); if (await p.$('shopify-chat[shell-ready]')) break; }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => {
    const ready = !!document.querySelector('shopify-chat[shell-ready]');
    const blocked = new Set(), ok = new Set();
    document.querySelectorAll('.product-details fieldset:last-of-type label, .dmc-bh__guide, .product-details button[name=add], .product-details [type=submit]').forEach(e => {
      const r = e.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight || !r.width) return;
      const t = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2)[0];
      (t && t.tagName === 'SHOPIFY-CHAT' ? blocked : ok).add(e.textContent.trim().replace(/\s+/g, ' ').slice(0, 20));
    });
    return { ready, blocked: [...blocked], ok: [...ok] };
  });
  // 실제 클릭: 가려진 사이즈 하나 눌러 선택 바뀌는지
  let click = '-';
  const lab = await p.$$('.product-details fieldset:last-of-type label');
  for (const l of lab) { const t = (await l.textContent()).trim(); if (r.blocked.some(x => t.startsWith(x.slice(0, 5)))) { const bb = await l.boundingBox(); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(800); click = t.slice(0, 14) + ' → 선택됨: ' + await p.evaluate(() => document.querySelector('.product-details fieldset:last-of-type input:checked')?.value); break; } }
  out.push({ u: u.replace('https://www.darimati.us', ''), w, ...r, click }); await ctx.close();
}
console.log(JSON.stringify(out, null, 1)); await b.close();
