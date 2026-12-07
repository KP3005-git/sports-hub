const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright');
const {runInNewContext}=require('node:vm');
const html=readFileSync(join(__dirname,'..','index.html'),'utf8');
const helpers=html.split('// ---------------- OFF-SEASON PURE HELPERS ----------------')[1]
  .split('// ---------------- OFF-SEASON VIEW ----------------')[0];
const {seasonStatus,applyOverride,parseNews,parseTransactions,nextDraft}=
  runInNewContext(helpers+';Offseason',{Date,URL});
const {football,basketball,news,transactions,moreTransactions}=require('./fixtures/offseason.cjs');

test('football uses dated preseason, regular, postseason and off-season windows',()=>{
  for(const [day,phase,offseason] of [
    ['2026-07-31','off',true],['2026-08-07','pre',false],['2026-12-06','regular',false],
    ['2027-02-01','post',false],['2027-02-17','off',true],['2027-08-04','off',true]
  ]){
    const result=seasonStatus(football,new Date(day),'nfl');
    assert.equal(result.phase,phase,day);
    assert.equal(result.offseason,offseason,day);
  }
  assert.equal(seasonStatus(football,new Date('2026-07-31'),'cfb').nextStart.toISOString(),'2026-08-06T07:00:00.000Z');
  assert.equal(seasonStatus(football,new Date('2027-02-17'),'nfl').nextStart,null);
  assert.equal(seasonStatus(football,new Date('2027-02-17'),'nfl').offEnds.toISOString(),'2027-08-01T06:59:00.000Z');
  const labeled={...football,calendar:[...football.calendar.slice(0,3),{...football.calendar[3],value:undefined}]};
  assert.equal(seasonStatus(labeled,new Date('2027-02-17'),'cfb').reason,'calendar-window');
});

test('basketball uses the first game day and stays in season through season.endDate',()=>{
  for(const lg of ['cbb','nba']){
    const before=seasonStatus(basketball,new Date('2026-10-01'),lg);
    assert.equal(before.offseason,true);
    assert.equal(before.nextStart.toISOString(),'2026-11-02T08:00:00.000Z');
    assert.equal(seasonStatus(basketball,new Date('2026-11-02T08:00Z'),lg).offseason,false);
    assert.equal(seasonStatus(basketball,new Date('2027-04-07T06:59Z'),lg).offseason,false);
    assert.equal(seasonStatus(basketball,new Date('2027-04-08'),lg).offseason,true);
  }
});

test('type 4 wins, and an unavailable feed keeps scores as the default',()=>{
  const now=new Date('2026-12-06');
  const off={...football,season:{...football.season,type:{type:4}}};
  assert.equal(seasonStatus(off,now,'nfl').reason,'season-type');
  assert.equal(seasonStatus(off,now,'nfl').offseason,true);
  assert.deepEqual({...seasonStatus(null,now,'nfl')},{offseason:false,phase:'regular',nextStart:null,reason:'feed-unavailable'});
});

test('query preview wins over saved settings and season=in wins both query options',()=>{
  const status=seasonStatus(football,new Date('2026-12-06'),'nfl');
  const settings={nfl:'off',nba:'in'};
  assert.equal(applyOverride(status,'nfl',settings,new URLSearchParams()).offseason,true);
  assert.equal(applyOverride(status,'nba',settings,new URLSearchParams('offseason=nfl,nba')).offseason,true);
  assert.equal(applyOverride(status,'nfl',settings,new URLSearchParams('season=in&offseason=nfl')).offseason,false);
  assert.deepEqual(settings,{nfl:'off',nba:'in'});
});

test('news excludes recaps, media and unsafe links and matches description keywords',()=>{
  assert.deepEqual(Array.from(parseNews(news),item=>Array.from(item.categories)),[['moves'],['coaching'],['draft'],['moves','portal']]);
  assert.equal(parseNews({}).length,0);
});

test('transactions parse newest first and draft dates use the earliest future start',()=>{
  assert.deepEqual(Array.from(parseTransactions(transactions),item=>item.teamId),['23','22']);
  assert.equal(parseTransactions({count:0}).length,0);
  assert.equal(nextDraft([{startDate:'2028-06-01'},{startDate:'2027-06-01'},{startDate:'2026-06-01'}],new Date('2026-12-06')).toISOString(),'2027-06-01T00:00:00.000Z');
});

test('league landing, historical navigation, settings persistence, query preview and feed UI',async t=>{
  const root=join(__dirname,'..');
  const server=createServer((req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    const file={'/':'index.html','/social-picks.js':'social-picks.js'}[path];
    if(!file) return res.writeHead(404).end();
    res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'text/html');
    res.end(readFileSync(join(root,file)));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const app='http://127.0.0.1:'+server.address().port+'/';
  const browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH||'/usr/bin/google-chrome',
    args:['--no-sandbox','--disable-dev-shm-usage']
  });
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const scoreboardRequests=new Set();
  const collegeTransactionRequests=[];
  await page.clock.setFixedTime(new Date('2026-12-06T20:00Z'));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.href.startsWith(app)) return route.continue();
    const path=url.pathname;
    if(path.endsWith('/scoreboard')){
      const slug=path.split('/').at(-2);
      if(url.searchParams.get('limit')==='1') scoreboardRequests.add(slug);
      if(slug==='college-football') return route.fulfill({status:503,json:{}});
      const league=slug==='nfl'?{...football,season:{...football.season,type:{type:4}}}:basketball;
      return route.fulfill({json:{leagues:[league],events:[]}});
    }
    if(url.hostname==='sports.core.api.espn.com'&&path.endsWith('/draft')){
      const year=path.split('/').at(-2);
      return route.fulfill({json:{startDate:year==='2026'?'2026-04-23T20:00Z':'2027-04-30T20:00Z'}});
    }
    if(path.endsWith('/news')) return route.fulfill({json:news});
    if(path.endsWith('/transactions')){
      if(path.includes('college')) collegeTransactionRequests.push(path);
      return route.fulfill({json:url.searchParams.get('page')==='2'?moreTransactions:transactions});
    }
    return route.fulfill({json:{}});
  });
  const selected=mode=>page.locator(`[data-league-view="${mode}"][aria-pressed="true"]`).waitFor();
  const hasText=async (selector,pattern)=>assert.match(await page.locator(selector).innerText(),pattern);
  await page.goto(app+'#nfl');
  await page.locator('#offseason-title').waitFor();
  assert.equal(scoreboardRequests.size,4);
  await selected('offseason');
  await hasText('.offseason-dates',/Apr 30, 2027/);
  await hasText('[data-offseason-moves]',/Signed G Sample <img>/);
  assert.equal(await page.locator('[data-offseason-moves] img').count(),0);
  await page.locator('[data-offseason-team]').selectOption('23');
  assert.equal(await page.getByText('Waived F Example').count(),0);
  await page.getByRole('button',{name:'Load more'}).click();
  await page.getByText('Traded G Sample').waitFor();
  await page.locator('[data-offseason-topic="draft"]').click();
  await hasText('[data-offseason-news] ul',/^Top prospects/);
  assert.equal(await page.getByText('Game recap',{exact:true}).count(),0);
  const link=page.locator('[data-offseason-news] li a').first();
  assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
  assert.equal(await link.getAttribute('target'),'_blank');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);

  await page.locator('[data-league-view="scores"]').first().click();
  await hasText('.historical-banner',/Historical view · 2026 season/);
  await page.getByRole('button',{name:'Back to Off-season'}).click();
  await page.locator('#offseason-title').waitFor();
  await page.goto(app+'#nfl/live');
  await selected('scores');
  await hasText('.historical-banner',/2026 season/);
  await page.locator('[data-league-view="divisions"]').click();
  await selected('divisions');
  await hasText('.historical-banner',/2026 season/);
  await page.goto(app+'#nba');
  await selected('scores');
  assert.equal(await page.locator('.historical-banner').count(),0);
  await page.goto(app+'#cfb');
  await selected('scores');
  assert.equal(await page.locator('.historical-banner').count(),0);

  await page.goto(app+'#settings');
  await page.locator('[data-season-override="nfl"]').selectOption('in');
  await page.locator('[data-season-override="cbb"]').selectOption('off');
  await page.goto(app+'#nfl');
  await selected('scores');
  await page.goto(app+'#cbb');
  await page.locator('#offseason-title').waitFor();
  await hasText('[data-offseason-moves]',/ESPN has no college transactions feed; showing keyword-matched headlines/);
  await page.getByRole('button',{name:'Portal & recruiting'}).click();
  await hasText('[data-offseason-news] ul',/^Roster outlook/);
  assert.deepEqual(collegeTransactionRequests,[]);
  await page.goto(app+'?season=in#cbb');
  await selected('scores');
  await page.goto(app+'?offseason=nfl#nfl');
  await page.locator('#offseason-title').waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('sportsHub.data.v1')).settings.offseason),{nfl:'in',cbb:'off'});
});
