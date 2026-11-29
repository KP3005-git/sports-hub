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
    const side=games[0].competitions[0].competitors;
    games[0].competitions[0].situation={possession:side[0].team.id,possessionText:'IND 25'};
    const leader=(name,player,value)=>({name,leaders:[{athlete:{shortName:player},value}]});
    side[0].leaders=[leader('passingYards','A. Quarterback',168),leader('rushingYards','A. Runner',44)];
    side[1].leaders=[leader('rushingYards','B. Runner',91),leader('receivingYards','B. Receiver',67)];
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
    const panel=n=>wall.getByRole('article',{name:'Game Panel '+n,exact:true});
    const screen=n=>panel(n).getByRole('combobox',{name:'Screen',exact:true});
    const game=n=>panel(n).getByRole('combobox',{name:'Game',exact:true});
    const cycle=n=>panel(n).getByRole('checkbox',{name:'Rotate games'});
    const target=()=>wall.getByRole('combobox',{name:'Add games to'});
    const rows=wall.locator('.wall-card').filter({has:page.locator('[data-wall-open="101"]')}).locator('.wall-leader');
    await rows.first().waitFor();
    const card=()=>wall.locator('.wall-card').filter({has:page.locator('[data-wall-open="101"]')});
    assert.equal(await card().getByRole('img',{name:'Has possession'}).innerText(),'🏈');
    assert.match(await card().locator('.wall-team').filter({has:page.locator('.wall-ball')}).innerText(),/IND/);
    assert.deepEqual(await card().locator('.wall-endzone').allTextContents(),['IND','HOU']);
    assert.deepEqual(await rows.locator('span').allTextContents(),['A. Quarterback','B. Runner','B. Receiver']);
    assert.deepEqual(await rows.locator('b').allTextContents(),['168 pass yds','91 rush yds','67 rec yds']);
    await open('101').click();
    await screen(1).selectOption('plays');
    await open('102').click();
    await open('102').click();
    assert.equal(await wall.locator('.wall-detail').count(),1);
    assert.equal(await game(1).locator('option').count(),2);
    assert.equal(await game(1).inputValue(),'102');
    assert.equal(await screen(1).inputValue(),'score');
    await game(1).selectOption('101');
    assert.equal(await screen(1).inputValue(),'plays');
    assert.equal(await wall.locator('[data-wall-open][aria-expanded=true]').count(),2);

    await screen(1).selectOption('auto');
    await panel(1).getByLabel('Seconds per game panel').selectOption('8');
    await page.clock.fastForward(8100);
    assert.equal(await panel(1).locator('[data-wall-current]').innerText(),'Showing Scoring summary');
    await cycle(1).check();
    await page.clock.fastForward(8100);
    assert.equal(await game(1).inputValue(),'102');
    assert.equal(await screen(1).inputValue(),'score');
    await page.clock.fastForward(12100);
    assert.equal(await game(1).inputValue(),'101');
    assert.equal(await panel(1).locator('[data-wall-current]').innerText(),'Showing Field position');
    await cycle(1).uncheck();
    await screen(1).selectOption('stats');
    await page.clock.fastForward(8100);
    assert.equal(await screen(1).inputValue(),'stats');

    // The same matchup can show another screen in its own panel.
    await target().selectOption({label:'New panel'});
    await open('101').click();
    await screen(2).selectOption('plays');
    assert.equal(await screen(1).inputValue(),'stats');
    assert.equal(await wall.locator('.wall-detail').count(),2);
    await target().selectOption({label:'Game Panel 1'});
    await open('102').click();
    await wall.locator('[data-wall-stats="101"]').click();
    await wall.locator('[data-wall-filter="live"]').click();
    assert.equal(await open('102').count(),0);
    assert.equal(await game(1).inputValue(),'102');
    games[1].competitions[0].status.type.state='in';
    games[1].competitions[0].competitors[0].score='24';
    games[0].competitions[0].situation.possession=side[1].team.id;
    await page.clock.fastForward(31000);
    await panel(1).locator('.monpts').filter({hasText:/^24$/}).waitFor();
    assert.match(await card().locator('.wall-team').filter({has:page.locator('.wall-ball')}).innerText(),/HOU/);

    if(phone)await page.locator('#monenter').click();
    else await page.locator('#monboard [data-mon="exit"]').click();
    wall=page.locator(phone?'#monboard .league-wall':'#monsetup .league-wall');
    assert.equal(await game(1).inputValue(),'102');
    assert.equal(await screen(2).inputValue(),'plays');
    assert.equal(await wall.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    await panel(1).getByRole('button',{name:'Remove CHI at GB from this panel'}).click();
    assert.equal(await open('102').getAttribute('aria-expanded'),'false');
    assert.equal(await open('102').evaluate(el=>el===document.activeElement),true);
    assert.equal(await screen(1).inputValue(),'stats');
    await panel(1).getByRole('button',{name:'Close Game Panel 1'}).click();
    assert.equal(await target().inputValue(),'2');
    assert.equal(await screen(2).inputValue(),'plays');
    await panel(2).getByRole('button',{name:'Close Game Panel 2'}).click();
    assert.equal(await wall.locator('.wall-details').isHidden(),true);
    assert.deepEqual(errors,[]);
  });
}
