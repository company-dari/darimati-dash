const pw=require('playwright');const [,,eng,list,size,path]=process.argv;const [w,h]=size.split('x').map(Number);
(async()=>{const b=await pw[eng].launch();for(const cc of list.split(',')){const n=[eng,cc,size].join('-');const ctx=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,locale:'en-US'});
await ctx.route(/facebook\.com\/|google-analytics|doubleclick|tiktok/,r=>r.abort());const p=await ctx.newPage();
try{const r=await p.goto('https://www.darimati.us/products/'+path+'?country='+cc,{waitUntil:'load',timeout:30000});if(r.status()!=200)throw Error('page '+r.status());await p.waitForTimeout(2500);
const a=p.waitForResponse(r=>/cart\/add/.test(r.url()),{timeout:9000}).catch(()=>null);await p.locator('button[name=add]:visible').first().click({timeout:7000});const ar=await a;if(!ar||ar.status()!=200)throw Error('add '+(ar&&ar.status()));await p.waitForTimeout(3000);
const s=await p.evaluate(()=>{const s=document.querySelector('.cart-drawer__summary'),b=document.querySelector('[name=checkout]'),c=getComputedStyle(s),r=b.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return{c:Shopify.country,mask:c.maskImage||c.webkitMaskImage,pos:c.position,hit:b.contains(h),inview:r.top>=0&&r.bottom<=innerHeight+1}});
await p.screenshot({path:n+'.png'});await p.locator('[name=checkout]:visible').first().click({timeout:5000});await p.waitForURL(/checkouts/,{timeout:15000});
console.log('RES',n,s.c===cc&&s.mask==='none'&&s.hit&&s.inview?'OK':'BAD',JSON.stringify(s),'checkout');
}catch(e){console.log('RES',n,'ERR',e.message.split('\n')[0].slice(0,120));await p.screenshot({path:n+'.png'}).catch(()=>{})}await ctx.close();await new Promise(r=>setTimeout(r,2500))}await b.close()})();
