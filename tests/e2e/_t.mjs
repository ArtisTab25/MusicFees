import { chromium } from "playwright-core"; import { readFileSync } from "node:fs";
const L=JSON.parse(readFileSync("src/legal.json","utf8")).version; const b=await chromium.launch({executablePath:process.env.CHROME_PATH||"/usr/bin/google-chrome",args:["--no-sandbox"]});
for (const port of [4180,4173]) { const c=await b.newContext({viewport:{width:375,height:800},serviceWorkers:"block"}); await c.route(/supabase\.co/,r=>r.abort()); await c.addInitScript(v=>localStorage.setItem("mf:prefs",JSON.stringify({legal:v,offline:true,tour:"x"})),L);
const p=await c.newPage(); await p.goto(`http://localhost:${port}/`); await p.getByRole("button",{name:/Continuar/}).click(); await p.waitForTimeout(1200); await p.keyboard.press("Control+k"); await p.locator("#cmd-q").fill("Plugins de efectos"); await p.waitForTimeout(200); await p.keyboard.press("Enter"); await p.waitForTimeout(700);
console.log(port,(await p.locator(".sheet").innerText()).replace(/\s+/g," ").slice(0,900)); }
await b.close();
