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

async function openMonitor(context,page,games,summary={},league='nfl'){
  await page.clock.install({time:new Date('2026-11-29T18:30:00Z')});
  await page.addInitScript(lg=>localStorage.setItem('sportsHub.monitor.league',lg),league);
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.href===app)return route.fulfill({contentType:'text/html',body:html});
    if(url.pathname.endsWith('/scoreboard'))return route.fulfill({json:{events:games}});
    if(url.pathname.endsWith('/summary')){
      const game=games.find(g=>g.id===url.searchParams.get('event'));
      return route.fulfill({json:typeof summary==='function'?summary(game):{header:game,...summary}});
    }
    return route.abort();
  });
  await page.goto(app+'#monitor');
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
    await openMonitor(context,page,games);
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

for(const viewport of [{width:1024,height:466},{width:1366,height:768},{width:390,height:844}]){
  test('Monitor panel content fits at '+viewport.width+'×'+viewport.height,async t=>{
    const phone=viewport.width===390;
    const context=await browser.newContext({viewport,isMobile:phone,hasTouch:phone,serviceWorkers:'block'});
    t.after(()=>context.close());
    const page=await context.newPage();
    page.setDefaultTimeout(6000);
    const teams=['away','home'].map(homeAway=>({homeAway,
      statistics:Array.from({length:40},(_,i)=>({name:'stat'+i,label:'Game stat '+(i+1),displayValue:String(i)}))
    }));
    await openMonitor(context,page,[matchup('101','SF','NYG','in')],{boxscore:{teams}});
    const board=page.locator('#monboard');
    const opener=page.locator((phone?'#monsetup':'#monboard')+' [data-wall-open="101"]');
    await opener.click();
    if(phone)await page.locator('#monenter').click();
    const panel=board.getByRole('article',{name:'Game Panel 1',exact:true});
    const screen=panel.getByRole('combobox',{name:'Screen',exact:true});
    await screen.selectOption('fantasy');
    await screen.selectOption('auto');
    const empty=panel.getByText('No fantasy players in this game.');
    await empty.waitFor();
    assert.equal(await panel.locator('[data-wall-current]').innerText(),'Showing Fantasy points');
    assert.ok(parseFloat(await empty.evaluate(el=>getComputedStyle(el).fontSize))<=16);
    if(!phone)await board.locator('#monstage').evaluate(el=>el.scrollTop=0);
    const geometry=await panel.evaluate(el=>{
      const body=el.querySelector('.wall-panel-body');
      const screen=el.querySelector('[data-wall-panel]').getBoundingClientRect();
      const interval=el.querySelector('[data-wall-delay]').getBoundingClientRect();
      const bounds=body.getBoundingClientRect();
      const chrome=bounds.top-el.getBoundingClientRect().top;
      return {chrome,visibleBody:Math.min(bounds.bottom,innerHeight)-bounds.top,sameRow:Math.abs(screen.top-interval.top)<=1,
        fits:el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth};
    });
    assert.equal(geometry.fits,true);
    assert.ok(geometry.chrome<=(phone?160:105),JSON.stringify(geometry));
    if(!phone)assert.equal(geometry.sameRow,true);
    if(viewport.height===466)assert.ok(geometry.visibleBody>=120,JSON.stringify(geometry));
    await panel.getByLabel('Seconds per game panel').selectOption('20');
    await screen.selectOption('stats');
    const body=panel.locator('.wall-panel-body');
    await body.getByRole('table').waitFor();
    assert.equal(await body.getByRole('row').count(),41);
    assert.ok(await body.evaluate(el=>{
      el.scrollTop=el.scrollHeight;
      return el.scrollTop>0&&el.scrollWidth<=el.clientWidth+1;
    }));
    assert.equal(await screen.inputValue(),'stats');
    await panel.getByRole('button',{name:'Close Game Panel 1'}).click();
    assert.equal(await panel.count(),0);
  });
}

for(const league of ['nfl','cfb','nba','cbb']){
  test(league.toUpperCase()+' live timeouts in Monitor and game details',async t=>{
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    t.after(()=>context.close());
    const page=await context.newPage();
    page.setDefaultTimeout(6000);

    const football=league==='nfl'||league==='cfb';
    const live=matchup('101','Away','Home','in');
    const missing=matchup('102','Missing','Timeouts','in');
    const upcoming=matchup('103','Before','Tipoff','pre');
    const finished=matchup('104','After','Buzzer','post');
    for(const game of [live,upcoming,finished]){
      game.competitions[0].situation=football?{awayTimeouts:2,homeTimeouts:0}:{lastPlay:{text:'Made basket'}};
    }
    missing.competitions[0].situation=null;

    let available=true;
    let awayRemaining=league==='nba'?6:4;
    const summary=game=>{
      const header=structuredClone(game);
      const competition=header.competitions[0];
      delete competition.situation;
      if(!football)competition.timeoutsAvailable=available&&game!==missing;
      // Feed order is independent from the order of rows rendered on screen.
      competition.competitors.reverse();
      for(const team of competition.competitors){
        const away=team.homeAway==='away';
        team.timeoutsUsed=game===missing&&football?null:away?0:2;
        if(!football)team.timeoutsRemaining=game===missing?null:away?awayRemaining:0;
      }
      return {header};
    };
    await openMonitor(context,page,[live,missing,upcoming,finished],summary,league);
    const wall=page.locator('#monsetup .league-wall');
    const card=game=>wall.locator('.wall-card').filter({has:page.locator('[data-wall-open="'+game.id+'"]')});
    const indicators=host=>host.locator('.team-timeouts');
    const labels=async host=>indicators(host).evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-label')));
    const expected=[(football?2:awayRemaining)+' timeouts left','0 timeouts left'];
    await indicators(card(live)).last().waitFor();
    assert.deepEqual(await labels(card(live)),expected);
    assert.deepEqual(await indicators(card(live)).evaluateAll(nodes=>nodes.map(node=>node.title)),expected);
    for(const game of [missing,upcoming,finished]){
      await card(game).waitFor();
      assert.equal(await indicators(card(game)).count(),0);
    }
    if(football){
      assert.deepEqual(await indicators(card(live)).evaluateAll(nodes=>nodes.map(node=>
        [node.querySelectorAll('.timeout-dot').length,node.querySelectorAll('.timeout-dot.left').length]
      )),[[3,2],[3,0]]);
    }else{
      assert.deepEqual(await indicators(card(live)).allTextContents(),['TO '+awayRemaining,'TO 0']);
    }

    const detail=page.locator('#gdmodal');
    const open=async game=>{
      await page.evaluate(([lg,id])=>openGame(lg,id),[league,game.id]);
      await detail.locator('.gdteam').last().waitFor();
    };
    await open(live);
    assert.deepEqual(await labels(detail),expected);
    if(football){
      live.competitions[0].situation={awayTimeouts:null,homeTimeouts:1};
      await page.clock.fastForward(31000);
      await card(live).getByRole('img',{name:'1 timeout left',exact:true}).waitFor();
      await page.clock.fastForward(21000);
      await detail.getByRole('img',{name:'3 timeouts left',exact:true}).waitFor();
      assert.deepEqual(await labels(detail),['3 timeouts left','1 timeout left']);
      assert.deepEqual(await labels(card(live)),['1 timeout left']);
    }else{
      awayRemaining=1;
      await page.clock.fastForward(21000);
      await detail.getByRole('img',{name:'1 timeout left',exact:true}).waitFor();
      await page.clock.fastForward(11000);
      await card(live).getByRole('img',{name:'1 timeout left',exact:true}).waitFor();
      available=false;
      await page.clock.fastForward(31000);
      await indicators(card(live)).first().waitFor({state:'detached'});
      await indicators(detail).first().waitFor({state:'detached'});
      available=true;
    }
    await open(missing);
    assert.equal(await indicators(detail).count(),0);
    await open(upcoming);
    assert.equal(await indicators(detail).count(),0);
    await open(finished);
    assert.equal(await indicators(detail).count(),0);
  });
}
