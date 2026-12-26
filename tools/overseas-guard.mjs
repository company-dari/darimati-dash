// 해외 화면 지킴이 (2026-12-23 지운님 「다 해」)
// 판매 중인 해외 29개국 손님 화면에서 ① 원화만 보이는 가격 ② 번역 안 된 한국어 ③ 가로 넘침·코드 오류를 찾는다. 한국은 원화 그대로인지.
// 라이브 올리기 전: PV=<미리보기 테마> 로 실행 → 문제가 있으면 실패(exit 1). 매일: 라이브로 실행
// 결과 = out/result.json {problems:[{key,text}]} — key 가 같으면 같은 문제로 본다
import {chromium} from 'playwright-core';import fs from 'fs';fs.mkdirSync('out',{recursive:true});
const PV=process.env.PV||'',O='https://www.darimati.us',b=await chromium.launch({channel:'chrome'}),problems=[],failed=[];
const P=['','/products/vt-001-hybrid-elite-traning-shoes','/products/br-001-oyster-grey','/products/br-001-sand-beige','/products/br-001-core-black-new-color'];
const E='€',D='$';
// 나라, 주소 언어, 그 나라 돈. 시장(유로권·달러권)에 나라가 늘면 여기에도 넣는다
const C=[['US','/en',D],['JP','/ja','¥'],['DE','/de',E],['FR','/fr',E],['ES','/es',E],['IT','/it',E],['NL','/nl',E],['FI','/fi',E],['PT','/pt',E],['AT','/de',E],['BE','/fr',E],['IE','/en',E],['TH','/th',D],
...['GB','CA','AU','SG','HK','TW','NZ','MY','AE','IL','CH','SE','NO','DK','PL','CZ'].map(c=>[c,'/en',D]),['KR','','₩']];
const add=(key,text)=>{problems.push({key,text});console.log('❌',text)};
const later=[];let rest=0; // 막히면(429 등) 1분 쉬고, 그 화면은 맨 끝에 한 번만 다시 본다
async function look([cc,lang,sym],path,w,again){
  const name=`${cc} ${path.replace('/products/','')||'홈'} ${w}`;
  const c=await b.newContext({viewport:{width:w,height:900},locale:cc==='KR'?'ko-KR':'en-US'});
  try{
    await c.addCookies([{name:'localization',value:cc,domain:'www.darimati.us',path:'/'}]);
    await c.route(/facebook\.(net|com)|google-analytics|googletagmanager|clarity\.ms|klaviyo/,r=>r.abort());
    const g=await c.newPage();
    const r=await g.goto(O+(lang+path||'/')+(PV?'?preview_theme_id='+PV:''),{waitUntil:'domcontentloaded',timeout:30000});
    if(r.status()!==200){
      console.log('… 막힘',name,r.status());rest=Date.now()+60000;
      if(again)failed.push(name);else later.push([[cc,lang,sym],path,w,true]);
      return;
    }
    await g.waitForTimeout(2500);
    const s=await g.evaluate(()=>{
      const vis=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
      const ko=[],won=[],w=document.createTreeWalker(document.querySelector('main')||document.body,NodeFilter.SHOW_TEXT);let n;
      while(n=w.nextNode()){
        const e=n.parentElement,t=n.nodeValue.trim();
        if(!t||e.closest('script,style,template,noscript,dialog,#dmus')||!vis(e))continue;
        // 후기 본문은 손님이 쓴 말이라 따로 본다(번역 앱이 늦게 바꾼다)
        if(/[가-힣]/.test(t)&&!e.closest('.jdgm-widget,[class*="jm-"],[class*="jdgm"],.dmc-rv,.dm-rv,#dmc-review'))ko.push(t.slice(0,40));
        if(/₩\s?\d/.test(t)&&!/KRW|Hanjin|₩100,000/i.test(t)&&!/KRW|charged|決済|請求|berechnet|abgerechnet/i.test(e.closest('small,p,div')?.innerText||t))won.push(t.slice(0,40));
      }
      return{cc:Shopify.country,th:Shopify.theme.id,ko:[...new Set(ko)],won:[...new Set(won)],text:(document.querySelector('main')||document.body).innerText,over:document.documentElement.scrollWidth-innerWidth,
        // 12/27 넘치면 어느 칸인지도 적는다(가로 스크롤 상자 안에 든 것은 제외)
        wide:document.documentElement.scrollWidth-innerWidth>1?[...document.querySelectorAll('body *')].filter(e=>{const q=e.getBoundingClientRect();if(q.width<1||q.right<=innerWidth+1)return false;for(let a=e.parentElement;a&&a!==document.body;a=a.parentElement)if(getComputedStyle(a).overflowX!=='visible')return false;return true}).slice(-4).map(e=>`${e.tagName}.${String(e.className).slice(0,40)}[${Math.round(e.getBoundingClientRect().right)}] ${(e.innerText||'').trim().slice(0,30)}`):[]};
    });
    if(r.status()!==200||s.cc!==cc){failed.push(name);console.log('⚠️ 못 봄',name,r.status(),s.cc);return}
    const k=`${cc}|${path||'home'}|`;
    if(cc!=='KR'){
      if(s.ko.length)add(k+'ko',`${name}: 번역 안 된 한국어 ${s.ko.length}곳 — ${s.ko.slice(0,3).join(' / ')}`);
      if(s.won.length)add(k+'won',`${name}: 원화로만 보이는 가격 — ${s.won.slice(0,3).join(' / ')}`);
    }
    if(!s.text.includes(sym))add(k+'sym',`${name}: ${sym} 가격이 하나도 안 보임`);
    if(s.over>1)add(k+'over',`${name}: 화면이 가로로 ${s.over}px 넘침 — ${s.wide.join(' | ')}`);
    if(/Liquid (syntax )?error|Translation missing/i.test(s.text))add(k+'err',`${name}: 코드 오류 글자가 보임`);
    if(!path&&cc==='US')await g.screenshot({path:`out/home-us-${w}.png`,fullPage:true});
    console.log('·',name,'테마',s.th);
  }catch(e){failed.push(name);console.log('⚠️ 못 봄',name,String(e).slice(0,120))}finally{await c.close()}
}
// 미국·일본·독일·한국 = 5화면(+미국 홈 PC), 나머지 = 홈·VT·BR 그레이 3화면
// 12/27 ONLY="JP DE" 면 그 나라만(빠른 확인용)
const ONLY=(process.env.ONLY||'').split(/[ ,]+/).filter(Boolean);
const jobs=[];for(const c of C.filter(c=>!ONLY.length||ONLY.includes(c[0])))for(const p of ['US','JP','DE','KR'].includes(c[0])?P:P.slice(0,3))jobs.push([c,p,390]);if(!ONLY.length||ONLY.includes('US'))jobs.push([C[0],'',1440]);
const total=jobs.length,t0=Date.now();
// 한꺼번에 많이 열면 막힌다(12/23 4개씩 열자 99개 중 27개 못 봄) → 2개씩, 사이에 쉬기
const nap=ms=>new Promise(r=>setTimeout(r,ms));
const go=q=>Promise.all([0,1].map(async()=>{let j;while(j=q.shift()){while(Date.now()<rest)await nap(1000);await look(...j);await nap(1500)}}));
await go(jobs);const n2=later.length;await go(later.splice(0));if(n2)console.log('다시 본 화면',n2);
const u=[...new Map(problems.map(x=>[x.key,x])).values()];
fs.writeFileSync('out/result.json',JSON.stringify({at:new Date().toISOString(),theme:PV||'live',problems:u,failed},null,1));
console.log('화면',total,'개 ·',Math.round((Date.now()-t0)/1000)+'초 · 문제',u.length,'· 못 본 화면',failed.length);await b.close();
// 못 본 화면이 있으면 「이상 없음」이라고 하지 않는다
if(PV&&(u.length||failed.length))process.exit(1);
