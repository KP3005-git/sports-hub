const {test,before,after} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync,mkdirSync} = require('node:fs');
const {join} = require('node:path');
const {chromium} = require('playwright');
const root=join(__dirname,'..');
const app='https://sports-hub.test/';
const team={id:'5',abbreviation:'CLE',displayName:'Cleveland Cavaliers',color:'860038'};
const away={id:'11',abbreviation:'IND',displayName:'Indiana Pacers'};
const athlete={id:'1966',displayName:'LeBron James',shortName:'L. James',jersey:'23',position:{abbreviation:'SF'}};
const event={id:'401999001',competitions:[{date:'2026-12-15T00:00:00Z',status:{period:4,type:{state:'post',completed:true,shortDetail:'Final'}},competitors:[{homeAway:'away',score:'99',team:away},{homeAway:'home',score:'105',team}]}]};
const play=(id,period,text,scoringPlay=false)=>({id,period:{number:period},text,scoringPlay,participants:[{athlete}],clock:{displayValue:'4:20'},awayScore:23,homeScore:24});
const summary={header:event,boxscore:{players:[{team,statistics:[{labels:['MIN','PTS','REB','AST','STL','BLK','FG','3PT','FT','TO','PF','+/-'],athletes:[{athlete,starter:true,stats:['32','5','1','0','0','0','2-3','1-2','0-0','0','0','+6']}]}]}]},plays:[play('1',1,'LeBron James makes 3-point jumper',true),play('2',1,'LeBron James defensive rebound'),play('3',2,'LeBron James misses 3-point jumper'),play('4',4,'LeBron James makes layup',true)]};
let browser;
before(async()=>{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});});
after(async()=>browser?.close());
async function fixture(t,width,missing=false){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block'});
  t.after(()=>context.close());
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin===new URL(app).origin){
      if(url.pathname==='/') return route.fulfill({contentType:'text/html',body:readFileSync(process.env.BREAKDOWN_BEFORE_HTML||join(root,'index.html'))});
      if(['/social-picks.js','/player-breakdown.js'].includes(url.pathname)) return route.fulfill({contentType:'text/javascript',body:readFileSync(join(root,url.pathname))});
      return route.fulfill({status:204,body:''});
    }
    if(url.pathname.endsWith('/summary')) return route.fulfill({json:missing?{...summary,plays:[]}:summary});
    if(url.pathname.endsWith('/scoreboard')) return route.fulfill({json:{events:[]}});
    return route.fulfill({json:{}});
  });
  await page.goto(app+'#nba');
  await page.evaluate(id=>openGame('nba',id),event.id);
  const row=page.locator('#gdplayers tr.prow').first();
  await row.waitFor();
  return {page,row,errors};
}
async function screenshot(page,name){
  const folder=process.env.BREAKDOWN_SHOTS;
  if(!folder) return;
  mkdirSync(folder,{recursive:true});
  await page.screenshot({path:join(folder,name+'.png'),animations:'disabled'});
}
for(const width of [390,1440]) test(`player breakdown opens, filters and closes at ${width}px`,async t=>{
  const {page,row,errors}=await fixture(t,width);
  await row.scrollIntoViewIfNeeded();
  if(process.env.BREAKDOWN_BEFORE_HTML){
    if(width===390) await screenshot(page,'before-390-box-score');
    return;
  }
  if(width===390) await screenshot(page,'after-390-box-score');
  if(width===390) await row.tap(); else await row.press('Enter');
  const dialog=page.locator('#playerbreakdown');
  await dialog.waitFor();
  assert.equal(await dialog.getByRole('heading',{name:'LeBron James'}).count(),1);
  assert.match(await dialog.locator('.pb-team').innerText(),/CLE #23 · SF/);
  assert.equal(await dialog.getByRole('heading',{name:/^Full Box Score$/i}).count(),1);
  assert.match(await dialog.innerText(),/\+6/);
  assert.match(await dialog.innerText(),/66\.7%/);
  assert.equal(await dialog.locator('.pb-play').count(),4);
  assert.deepEqual(await dialog.evaluate(el=>({page:document.documentElement.scrollWidth,body:document.body.scrollWidth,viewport:document.documentElement.clientWidth,dialog:el.scrollWidth,client:el.clientWidth})).then(o=>[o.page===o.viewport,o.body<=o.viewport,o.dialog===o.client]),[true,true,true]);
  if(width===390){
    const port=dialog.getByRole('region',{name:'Period-by-period stats'});
    const first=port.getByRole('columnheader',{name:'Period'});
    const x=(await first.boundingBox()).x;
    await port.evaluate(el=>el.scrollLeft=el.scrollWidth);
    assert.ok(await port.evaluate(el=>el.scrollLeft)>0);
    assert.ok(Math.abs((await first.boundingBox()).x-x)<=1);
    await port.evaluate(el=>el.scrollLeft=0);
    await screenshot(page,'after-390-breakdown');
  }
  await dialog.getByRole('button',{name:'Q1',exact:true}).click();
  assert.equal(await dialog.locator('.pb-play').count(),2);
  await dialog.getByRole('button',{name:'Scoring',exact:true}).click();
  assert.equal(await dialog.locator('.pb-play').count(),1);
  await dialog.getByRole('button',{name:'Q2',exact:true}).click();
  assert.match(await dialog.locator('#pb-play-log').innerText(),/No matching plays/);
  await page.keyboard.press('Escape');
  assert.equal(await dialog.count(),0);
  assert.equal(await page.locator('#gdmodal').count(),1);
  assert.equal(await row.evaluate(el=>el===document.activeElement),true);
  await row.press('Space');
  await dialog.getByRole('button',{name:'Close'}).click();
  assert.equal(await dialog.count(),0);
  await row.click();
  await page.mouse.click(2,2);
  assert.equal(await dialog.count(),0);
  assert.deepEqual(errors,[]);
});
test('missing plays still open full game stats and efficiency',async t=>{
  if(process.env.BREAKDOWN_BEFORE_HTML) return;
  const {page,row,errors}=await fixture(t,390,true);
  await row.click();
  const dialog=page.locator('#playerbreakdown');
  assert.match(await dialog.innerText(),/Period-by-period play-by-play is not available/);
  assert.equal(await dialog.getByRole('heading',{name:/^Full Box Score$/i}).count(),1);
  assert.match(await dialog.innerText(),/66\.7%/);
  assert.equal(await dialog.locator('.pb-table').count(),0);
  assert.deepEqual(errors,[]);
});
