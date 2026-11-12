import { withBrowser } from './browser.mjs';
import assert from 'node:assert/strict';
await withBrowser(async context=>{
 await context.addInitScript(()=>localStorage.setItem('jobSearchBuilder.tour.v1',JSON.stringify({completed:true})));
 const page=await context.newPage();await page.setViewportSize({width:1440,height:1400});await page.goto('http://localhost:3000/?tab=direct');await page.locator('.direct-job-card').first().waitFor();
 const cards=page.locator('.direct-job-card');const a=await cards.nth(0).boundingBox(),b=await cards.nth(1).boundingBox(),c=await cards.nth(2).boundingBox();assert.equal(a.y,b.y);assert.equal(a.y,c.y);
 await page.mouse.move(a.x+a.width*.6,a.y+100);await page.waitForTimeout(300);assert.equal(await cards.first().evaluate(el=>el.style.getPropertyValue('--glow-opacity')),'1');
 const glowing=await cards.evaluateAll(nodes=>nodes.filter(n=>n.style.getPropertyValue('--glow-opacity')==='1').length);assert(glowing<12, `Too many glowing cards: ${glowing}`);
 await page.screenshot({path:'/tmp/jobsearch-cards-desktop.png'});
 await cards.first().getByRole('button').first().click();await page.getByRole('dialog').waitFor();await page.keyboard.press('Escape');
 await page.setViewportSize({width:430,height:1000});await page.screenshot({path:'/tmp/jobsearch-cards-mobile.png'});const m=await cards.first().boundingBox(),n=await cards.nth(1).boundingBox();assert(n.y>m.y);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 console.log('PASS: 3 desktop columns, 1 mobile column, cursor glow, details dialog, no mobile overflow.');
});
