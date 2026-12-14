// 12/14 이니셜 새는지 판정 — 화면 2개만(429 규칙): 같은 페이지에서 ①궁금→해제 ②빈칸 ③정상 → 나라 미국으로 바꿔 ④칸 없음
import { chromium } from 'playwright';
const BASE='https://www.darimati.us';const launch=()=>chromium.launch();
const H=process.argv[2]||'vt-001-hybrid-elite-traning-shoes';
const b=await launch();const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const p=await c.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message.slice(0,80)));
await p.goto(BASE+'/products/'+H,{waitUntil:'load',timeout:60000});await p.waitForTimeout(3000);
console.log('⓪모습',JSON.stringify(await p.evaluate(()=>{const q=s=>{const e=document.querySelector('.dm-ia '+s);return e?e.textContent.trim():null};return{b3:!!document.querySelector('.dm-ia--b3'),was:q('.dm-ia__was'),now:q('.dm-ia__now'),pillGone:!document.querySelector('.dm-ia__pill'),title:q('.dm-ia__t'),sub:q('.dm-ia__s'),eta:q('.dm-ia__eta'),fbq:typeof fbq}})));
const box=p.locator('product-form-component .dm-ia').first();
const cart=async()=>{const j=await p.evaluate(()=>fetch('/cart.js').then(r=>r.ok?r.json():{status:r.status}));return j.items?j.items.map(i=>({h:i.handle,price:i.final_line_price/1,props:i.properties})):j;};
const clear=()=>p.evaluate(()=>fetch('/cart/clear.js',{method:'POST'}));
const add=async()=>{await p.locator('product-form-component button[name=add]').first().click({force:true});await p.waitForTimeout(5000);await p.keyboard.press('Escape');await p.waitForTimeout(800);};
const setOn=async on=>{if((await box.locator('.dm-ia__cb').isChecked())!==on){await box.locator('.dm-ia__row').click();await p.waitForTimeout(300);}};
await box.scrollIntoViewIfNeeded();


await setOn(true);await box.locator('.dm-ia__text').fill('TEST');await box.locator('.dm-ia__chip[data-pos="C"]').click();await setOn(false);
await add();console.log('①궁금→해제→담기',JSON.stringify(await cart()));await clear();await p.waitForTimeout(3000);
await setOn(true);await box.locator('.dm-ia__text').fill('');await add();
console.log('②체크·빈칸',JSON.stringify({err:await box.locator('.dm-ia__err').first().isVisible(),cart:await cart()}));await clear();await p.waitForTimeout(3000);
await box.locator('.dm-ia__text').fill('TEST');await box.locator('.dm-ia__chip[data-pos="D"]').click();await add();
console.log('③정상 각인',JSON.stringify(await cart()));await clear();await p.waitForTimeout(3000);
await p.evaluate(()=>fetch('/localization',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'form_type=localization&utf8=%E2%9C%93&country_code=US&_method=put&return_to=%2F'}));
await p.waitForTimeout(3000);await p.goto(BASE+'/products/'+H,{waitUntil:'load',timeout:60000});await p.waitForTimeout(3000);
console.log('④미국',JSON.stringify(await p.evaluate(()=>({country:(window.Shopify||{}).country,box:document.querySelectorAll('.dm-ia').length}))));
console.log('errs',JSON.stringify(errs));await b.close();
