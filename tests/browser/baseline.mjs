import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const base = new URL(process.env.API_BASE_URL || 'http://127.0.0.1:3001');
if (!['localhost','127.0.0.1'].includes(base.hostname)) throw new Error('Browser baseline must target loopback, never production');
const toolRoot = process.env.TASALLY_BROWSER_TOOLS;
const require = createRequire(toolRoot ? join(resolve(toolRoot),'package.json') : import.meta.url);
const { chromium } = require('playwright');
const axePath = require.resolve('axe-core/axe.min.js');
const output = resolve(process.env.TASALLY_BROWSER_OUTPUT || 'artifacts/browser-baseline');
await mkdir(output,{recursive:true});
const routes = ['/', '/games', '/games/wordle', '/games/connections', '/games/numbers', '/games/trivia', '/games/waffle', '/games/combinations', '/premium', '/login', '/leaderboard', '/profile', '/تسالي', '/العاب-تسالي'];
const sizes = [{width:390,height:844},{width:1280,height:720}];
const results=[];
const browser=await chromium.launch({headless:true});
try {
  for(const viewport of sizes) for(const [index,route] of routes.entries()) {
    const context=await browser.newContext({viewport,locale:'en-US',timezoneId:'Africa/Cairo',serviceWorkers:'block'});
    // All page requests remain local; no mail, payment, analytics or live user data.
    await context.route('**/*',async r=>{
      const url=new URL(r.request().url());
      if (url.origin===base.origin || ['data:','blob:'].includes(url.protocol)) await r.continue();
      else await r.abort();
    });
    const page=await context.newPage();
    const item={route,viewport,status:null,overflow:null,pageErrors:[],failedRequests:[],violations:[]};
    page.on('pageerror',error=>item.pageErrors.push(String(error.message).slice(0,300)));
    page.on('response',response=>{
      const url=new URL(response.url());
      if(url.origin===base.origin && response.status()>=400) item.failedRequests.push({path:url.pathname,status:response.status()});
    });
    try {
      const response=await page.goto(new URL(route,base).href,{waitUntil:'domcontentloaded',timeout:45000});
      item.status=response?.status() ?? null;
      await page.locator('body').waitFor({state:'visible',timeout:15000});
      await page.waitForTimeout(750);
      item.overflow=await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+1);
      const name=viewport.width+'-'+String(index).padStart(2,'0')+'.png';
      await page.screenshot({path:join(output,name),fullPage:true,timeout:15000});
      item.screenshot=name;
      await page.addScriptTag({path:axePath});
      const report=await page.evaluate(()=>window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
      item.violations=report.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length}));
    } catch(error) { item.error=String(error.message).slice(0,500); }
    finally { results.push(item);await context.close(); }
    console.log(JSON.stringify({route,viewport,status:item.status,overflow:item.overflow,violations:item.violations.length,error:item.error}));
  }
} finally {
  await browser.close();
  await writeFile(join(output,'report.json'),JSON.stringify(results,null,2)+'\n');
}
if(results.some(item=>item.error || item.status!==200))process.exitCode=1;
