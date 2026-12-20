// ES-496: Mi camino, paso 3 (API simulada). Uso: BASE=... OUT=... AXE=<axe.min.js> PLAYWRIGHT_MODULE=<ruta> node scripts/es496-browser.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const axeSource=require("fs").readFileSync(process.env.AXE,"utf8")
const S={now:[['done',null],['done',null],['now',null],['pending','waits_for_map']],done:[['done',null],['done',null],['done',null],['now',null]]}
;(async()=>{ const b=await chromium.launch(); let bad=0
for (const st of ['now','done']) for (const lang of ['es','en']) for (const theme of ['light','dark']) for (const w of [390,768,1060,1280]) {
 const p=await b.newPage({viewport:{width:w,height:900}})
 await p.addInitScript(([l,t])=>{localStorage.setItem('elevation_token','fx');localStorage.setItem('elevation_role','user');localStorage.setItem('elv_lang',l);if(t==='dark')localStorage.setItem('elv_theme','dark')},[lang,theme])
 await p.route('**/api/session',r=>r.fulfill({json:{role:'user',onboardingCompleted:true}}))
 const steps=S[st].map(([state,reason],i)=>({key:['resume','talk','map','delivery'][i],state,reason}))
 await p.route('**/api/user/camino',r=>r.fulfill({json:{steps,next:st==='now'?'map':'delivery'}}))
 await p.goto(process.env.BASE+'/app/camino'); await p.waitForSelector('.cm-path'); await p.waitForTimeout(300)
 await p.evaluate(axeSource);const r={violations:await p.evaluate(async()=>(await window.axe.run(document,{runOnly:["wcag2a","wcag2aa","wcag21a","wcag21aa","best-practice"]})).violations)}; const ov=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)
 if(r.violations.length||ov){bad++;console.log('FALLA',st,lang,theme,w,r.violations.map(v=>v.id),ov)}
 if(theme==='light'&&lang==='es') await p.locator('.cm-page').screenshot({path:`${process.env.OUT}/camino-${st}-${w}.png`})
 if(w===390&&theme==='light'&&lang==='en') console.log(st,'EN:',(await p.locator('h1').innerText()),'|',(await p.locator('.cm-actions a').allInnerTexts()).join(' / '))
 if(w===390&&theme==='light'&&lang==='es') console.log(st,'ES:',(await p.locator('h1').innerText()),'|',(await p.locator('.cm-actions a').evaluateAll(a=>a.map(x=>x.textContent+'→'+x.getAttribute('href')))).join(' / '))
 await p.close() }
console.log(bad?`${bad} fallos`:'axe+overflow OK en 32 combinaciones'); await b.close() })()
