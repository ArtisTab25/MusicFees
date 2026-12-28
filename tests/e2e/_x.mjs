import { chromium } from "playwright-core"; import { readFileSync } from "node:fs";
const L=JSON.parse(readFileSync("src/legal.json","utf8")).version; const b=await chromium.launch({executablePath:process.env.CHROME_PATH||"/usr/bin/google-chrome",args:["--no-sandbox"]});
const c=await b.newContext({viewport:{width:320,height:720},serviceWorkers:"block"}); await c.route(/supabase\.co/,r=>r.abort()); await c.addInitScript(v=>localStorage.setItem("mf:prefs",JSON.stringify({legal:v,offline:true,tour:"x"})),L);
const p=await c.newPage(); await p.goto("http://localhost:4173/"); await p.getByRole("button",{name:/Continuar/}).click(); await p.waitForTimeout(1500);
console.log(await p.evaluate(()=>{const o=[];for(const e of document.querySelectorAll("body *")){const r=e.getBoundingClientRect();if(r.right>322&&r.width&&!e.closest("svg")&&!e.closest("#scoreWrap")) o.push(e.tagName+"."+e.className+"#"+e.id+" "+Math.round(r.left)+"-"+Math.round(r.right));}return o.slice(0,25).join("\n")+"\n"+[...document.querySelectorAll(".chip,.tempo")].map(e=>e.outerHTML.slice(0,300)).join("\n")}));
await p.screenshot({path:"/tmp/sh/320.png"});

await b.close();
