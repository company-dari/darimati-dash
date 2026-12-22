// 미국 VT-001: 각인 글자 측정(AddonText) · 배지 위치 · 팝업이 6초 뒤 저절로 뜨는지
import {chromium} from 'playwright';import fs from 'fs';fs.mkdirSync('out',{recursive:true});
let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'✅':'❌',n,x)};
const PV=process.env.PV||'',VT='/products/vt-001-hybrid-elite-traning-shoes',b=await chromium.launch();
async function open(cc,w,path='/en'+VT){
  const c=await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:w<500?2:1,locale:'en-US'});
  await c.addCookies([{name:'localization',value:cc,domain:'www.darimati.us',path:'/'}]);
  await c.route(/facebook\.(net|com)|google-analytics|googletagmanager|clarity\.ms/,r=>r.abort());
  const g=await c.newPage();
  await g.addInitScript(()=>{window.__fb=[];const f=function(){__fb.push([].slice.call(arguments))};Object.defineProperty(window,'fbq',{get:()=>f,set(){}})});
  await g.goto('https://www.darimati.us'+path+'?utm_source=meta&utm_medium=paid&utm_campaign=qa'+(PV?'&preview_theme_id='+PV:''),{waitUntil:'domcontentloaded'});
  await g.waitForSelector('.dm-ia__cb',{state:'attached',timeout:15000}).catch(()=>{});
  return{c,g};
}
const texts=g=>g.evaluate(()=>__fb.filter(a=>a[1]==='AddonText').map(a=>a[2]));
async function us(w){
  const {c,g}=await open('US',w),t0=Date.now();
  console.log(w,'테마',await g.evaluate(()=>Shopify.theme.id+' '+Shopify.country));
  const pop=await g.waitForSelector('#dmus:not([hidden])',{timeout:15000}).then(()=>1,()=>0);
  ok(w+' 팝업 저절로 뜸',pop,Math.round((Date.now()-t0)/1000)+'초');
  if(pop)await g.click('#dmus [data-x]');
  const p=await g.evaluate(()=>{const a=[...document.querySelectorAll('.dmus1__pill')],r=a[0].getBoundingClientRect(),h=document.querySelector('.dmc-bh--us h1').getBoundingClientRect();return{n:a.length,gap:Math.round(h.top-r.bottom),dx:Math.round(r.left-h.left),w:Math.round(r.width),over:document.documentElement.scrollWidth-innerWidth}});
  ok(w+' 배지가 제품명 위',p.n===1&&p.gap>=0&&p.gap<30&&!p.dx&&p.w<160&&p.over<=0,JSON.stringify(p));
  await g.evaluate(()=>{const s=document.createElement('style');s.textContent='#PBarNextFrameWrapper,#preview-bar-iframe,shopify-chat{display:none!important}';document.head.append(s);document.querySelector('.dmus1__pill').scrollIntoView({block:'center'})});
  await g.waitForTimeout(500);await g.screenshot({path:`out/badge-${w}.png`});
  await g.evaluate(()=>{const x=document.querySelector('.dm-ia__cb');if(!x.checked)x.click()});await g.waitForTimeout(300);
  const f=g.locator('.dm-ia__text').first();
  await f.focus();await g.keyboard.type('  ');await g.waitForTimeout(1300);ok(w+' 빈칸은 안 셈',!(await texts(g)).length);
  await f.fill('');await f.focus();await g.keyboard.type('Alex 1:08',{delay:40});ok(w+' 적는 중엔 안 셈',!(await texts(g)).length);
  await g.waitForTimeout(1400);let e=await texts(g);ok(w+' 멈추면 한 번',e.length===1&&e[0].len===9&&e[0].at==='inline',JSON.stringify(e));
  await g.keyboard.type('X');await g.evaluate(()=>document.activeElement.blur());await g.waitForTimeout(1300);
  ok(w+' 더 고쳐도 한 번',(await texts(g)).length===1);
  ok(w+' 글자 원문 없음',!/alex|1:08/i.test(await g.evaluate(()=>JSON.stringify(__fb))));
  ok(w+' 칸 켬 측정 그대로',await g.evaluate(()=>__fb.filter(a=>a[1]==='AddonCheck').length)===1);
  await c.close();
}
async function auto(){
  const {c,g}=await open('US',390);
  await g.evaluate(()=>{document.querySelector('.dm-ia__cb').click();const t=document.querySelector('.dm-ia__text');t.value='AUTO';t.dispatchEvent(new Event('input',{bubbles:true}));t.blur()});
  await g.waitForTimeout(1500);ok('자동으로 채운 글자는 안 셈',!(await texts(g)).length);await c.close();
}
async function kr(){
  const {c,g}=await open('KR',390,VT);
  const s=await g.evaluate(()=>({t:document.documentElement.innerHTML.includes("'AddonText'"),p:document.querySelectorAll('.dmus1__pill').length,cc:Shopify.country}));
  ok('한국은 변화 없음',s.cc==='KR'&&!s.t&&!s.p,JSON.stringify(s));await c.close();
}
await Promise.all([us(390),us(1440),auto(),kr()]);
console.log('문제',bad);await b.close();
