const { chromium } = require('playwright')
;(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:800},colorScheme:'light'});const p=await ctx.newPage()
await p.route('**/api/**',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}))
for (const url of ['/login','/manifiesto']) {
await p.goto('http://localhost:5204'+url,{waitUntil:'networkidle'});await p.click('.cg-menubtn');await p.waitForTimeout(300)
const bg0=await p.evaluate(()=>getComputedStyle(document.querySelector('.cg-frame')).backgroundColor)
await p.click('.cg-drawer .cg-seg__btn:has-text("Oscuro")');await p.waitForTimeout(400)
const bg1=await p.evaluate(()=>getComputedStyle(document.querySelector('.cg-frame')).backgroundColor)
console.log(url,bg0,'->',bg1)
if(url==='/login')await p.screenshot({path:process.env.OUT+'/tema-oscuro-desde-cajon_390.png'})
await p.click('.cg-drawer .cg-seg__btn:has-text("Claro")');await p.waitForTimeout(300);console.log(' claro ->',await p.evaluate(()=>getComputedStyle(document.querySelector('.cg-frame')).backgroundColor))
await p.evaluate(()=>localStorage.removeItem('elv_theme'))}
await b.close()})()
