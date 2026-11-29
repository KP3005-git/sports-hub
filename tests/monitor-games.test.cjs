const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright');

const app='https://sports-hub.test/';
const html=readFileSync(join(__dirname,'../index.html'),'utf8');
let browser;
before(async()=>{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});});
after(async()=>{await browser?.close();});

function matchup(id,away,home,state){
  const date='2026-11-29T18:00:00Z';
  const competitors=[away,home].map((abbr,i)=>({
    homeAway:i?'home':'away',score:i?'14':'10',team:{id:id+i,abbreviation:abbr,displayName:abbr}
  }));
  return {id,date,competitions:[{date,competitors,status:{period:2,type:{state}}}]};
}

for(const phone of [false,true]){
  test('NFL multi-game monitor on '+(phone?'phone':'desktop'),async t=>{
    const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1366,height:900},
      isMobile:phone,hasTouch:phone,serviceWorkers:'block'});
    t.after(()=>context.close());
    const page=await context.newPage();
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const games=[matchup('101','IND','HOU','in'),matchup('102','CHI','GB','pre')];
    await page.clock.install({time:new Date('2026-11-29T18:30:00Z')});
    await page.addInitScript(()=>localStorage.setItem('sportsHub.monitor.league','nfl'));
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.href===app)return route.fulfill({contentType:'text/html',body:html});
      if(url.pathname.endsWith('/scoreboard'))return route.fulfill({json:{events:games}});
      if(url.pathname.endsWith('/summary')){
        const game=games.find(g=>g.id===url.searchParams.get('event'));
        return route.fulfill({json:{header:game}});
      }
      return route.abort();
    });
    await page.goto(app+'#monitor');
    let wall=page.locator(phone?'#monsetup .league-wall':'#monboard .league-wall');
    const open=id=>wall.locator('[data-wall-open="'+id+'"]');
    const panel=id=>wall.locator('.wall-detail[data-game="'+id+'"]');
    const view=id=>panel(id).getByRole('combobox',{name:'View',exact:true});
    await open('101').click();
    await view('101').selectOption('plays');
    await open('102').click();
    await open('101').click();
    assert.equal(await wall.locator('.wall-detail').count(),2);
    assert.equal(await view('101').inputValue(),'plays');
    assert.equal(await view('102').inputValue(),'score');
    assert.equal(await wall.locator('[data-wall-open][aria-expanded=true]').count(),2);
    assert.equal(await view('101').evaluate(el=>el===document.activeElement),true);
    assert.equal(await wall.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);

    await panel('101').getByLabel('Seconds per game panel').selectOption('8');
    await panel('101').getByRole('button',{name:'Auto-rotate game panels'}).click();
    await page.clock.fastForward(8100);
    assert.equal(await view('101').inputValue(),'scoring');
    assert.equal(await view('102').inputValue(),'score');
    assert.equal(await panel('102').getByLabel('Seconds per game panel').inputValue(),'12');
    await panel('101').getByRole('button',{name:'Auto-rotate game panels'}).click();

    await wall.locator('[data-wall-stats="101"]').click();
    await wall.locator('[data-wall-filter="live"]').click();
    assert.equal(await open('102').count(),0);
    assert.equal(await wall.locator('.wall-detail').count(),2);
    games[1].competitions[0].status.type.state='in';
    games[1].competitions[0].competitors[0].score='24';
    await page.clock.fastForward(31000);
    await panel('102').locator('.monpts').filter({hasText:/^24$/}).waitFor();
    assert.equal(await view('101').inputValue(),'scoring');

    if(phone)await page.locator('#monenter').click();
    else await page.locator('#monboard [data-mon="exit"]').click();
    wall=page.locator(phone?'#monboard .league-wall':'#monsetup .league-wall');
    assert.equal(await wall.locator('.wall-detail').count(),2);
    assert.equal(await view('101').inputValue(),'scoring');
    await panel('101').getByRole('button',{name:'Close IND at HOU'}).click();
    assert.equal(await panel('101').count(),0);
    assert.equal(await open('101').getAttribute('aria-expanded'),'false');
    assert.equal(await open('101').evaluate(el=>el===document.activeElement),true);
    assert.equal(await open('102').getAttribute('aria-expanded'),'true');
    assert.equal(await panel('102').isVisible(),true);
    await panel('102').getByRole('button',{name:'Close CHI at GB'}).click();
    assert.equal(await wall.locator('.wall-details').isHidden(),true);
    assert.deepEqual(errors,[]);
  });
}
