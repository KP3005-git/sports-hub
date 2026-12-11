// Regression test: a live over/plus prop (or over total) shows "Needs N more" for any gap,
// not only gaps of 30 or less (issue #90: Jordan Mason over 50.5 rush yds at 15 said "Not hitting").
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright');

const app='https://sports-hub.test/';
const html=readFileSync(join(__dirname,'../index.html'),'utf8');
const social=readFileSync(join(__dirname,'../social-picks.js'),'utf8');
let browser;
before(async()=>{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/google-chrome'});});
after(async()=>{await browser?.close();});

const eventId='401880001';
const game={id:eventId,date:'2026-12-10T18:00:00Z',competitions:[{
  date:'2026-12-10T18:00:00Z',status:{period:2,displayClock:'12:09',type:{state:'in',shortDetail:'12:09 - 2nd',detail:'12:09 - 2nd Quarter'}},
  competitors:[
    {homeAway:'away',score:'7',team:{id:'25',abbreviation:'SF',displayName:'San Francisco 49ers'}},
    {homeAway:'home',score:'10',team:{id:'26',abbreviation:'SEA',displayName:'Seattle Seahawks'}}
  ]}]};
const athlete={id:'4241457',displayName:'Jordan Mason'};
const summary={
  header:{id:eventId,competitions:[game.competitions[0]]},
  boxscore:{players:[{team:game.competitions[0].competitors[0].team,statistics:[
    {name:'rushing',labels:['CAR','YDS','AVG','TD','LONG'],athletes:[{athlete,stats:['5','15','3.0','0','8']}]}
  ]}]}
};
const prop=(id,selection,line)=>({id,kind:'rec',source:'sheet',analyst:'Blitz',verdict:'Wait',date:'2026-12-10',odds:-115,betType:'prop',
  legs:[{league:'nfl',eventId,athleteId:athlete.id,market:'prop',propType:'rushing_yards',selection,line,odds:-115,
    game:'San Francisco 49ers at Seattle Seahawks',date:'2026-12-10'}]});

async function open(t){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    timezoneId:'America/Indiana/Indianapolis',serviceWorkers:'block'});
  t.after(()=>context.close());
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin==='https://sports-hub.test'){
      if(url.pathname==='/'||url.pathname.endsWith('/index.html')) return route.fulfill({contentType:'text/html',body:html});
      if(url.pathname.endsWith('/social-picks.js')) return route.fulfill({contentType:'text/javascript',body:social});
      return route.fulfill({status:404,body:''});
    }
    if(url.hostname.includes('espn.com')){
      if(url.pathname.endsWith('/summary')) return route.fulfill({json:summary});
      if(url.pathname.endsWith('/scoreboard')) return route.fulfill({json:{events:[game],leagues:[{season:{year:2026,type:2}}]}});
    }
    return route.fulfill({json:{}});
  });
  return {page,errors};
}

test('hitCount: live overs show "Needs N more" for gaps over 30; other outcomes unchanged',async t=>{
  const {page,errors}=await open(t);
  await page.goto(app+'?season=in');
  const r=await page.evaluate(()=>({
    mason:hitCount(15,50.5,'over',false).chip,          // 35.5 gap
    under30:hitCount(30,50.5,'over',false).chip,         // 20.5 gap
    exactly30:hitCount(20.5,50.5,'over',false).chip,     // 30 gap
    big:hitCount(0,275.5,'over',false).chip,
    plus:hitCount(15,100,'plus',false).chip,
    zero:hitCount(15,25,'over',false).chip,              // whole-number line, not cleared? 25 over at 15 -> needs 10
    onLine:hitCount(50,50,'over',false).chip,            // not cleared yet, nothing to count
    hit:hitCount(51,50.5,'over',false).chip,
    underLive:hitCount(15,50.5,'under',false).chip,
    underBusted:hitCount(60,50.5,'under',false).chip,
    finalMiss:hitCount(15,50.5,'over',true).chip,
    finalPush:hitCount(50,50,'over',true).chip,
    finalUnder:hitCount(15,50.5,'under',true).chip,
  }));
  assert.deepEqual(r,{
    mason:'Needs 35.5 more', under30:'Needs 20.5 more', exactly30:'Needs 30 more', big:'Needs 275.5 more',
    plus:'Needs 85 more', zero:'Needs 10 more', onLine:'Not hitting', hit:'Hit ✓', underLive:'Hitting',
    underBusted:'Missed', finalMiss:'Miss', finalPush:'Push', finalUnder:'Hit ✓',
  });
  assert.deepEqual(errors,[]);
});

test('game details: live Jordan Mason over 50.5 at 15 yds shows "Needs 35.5 more" at 390px',async t=>{
  const {page,errors}=await open(t);
  await page.goto(app+'?season=in');
  await page.evaluate(recs=>{ DATA.recommendations=recs; DATA.placedBets=[]; },[
    prop('mason-far','Jordan Mason Over 50.5',50.5),
    prop('mason-near','Jordan Mason Over 25.5',25.5),
  ]);
  await page.evaluate(id=>openGame('nfl',id),eventId);
  const picks=page.locator('#gdpicks');
  await picks.getByText('Needs 35.5 more').first().waitFor();
  assert.ok(await picks.getByText('Needs 10.5 more').count()>=1);
  assert.equal(await picks.getByText('Not hitting',{exact:true}).count(),0);
  assert.match(await picks.innerText(),/Jordan Mason 15 \/ 50\.5/);
  const folder=process.env.NEEDS_MORE_SHOTS||join(__dirname,'../docs/screenshots/needs-more');
  mkdirSync(folder,{recursive:true});
  await picks.scrollIntoViewIfNeeded();
  await page.screenshot({path:join(folder,'after-390-live-prop-gap-over-30.png'),animations:'disabled'});
  assert.deepEqual(errors,[]);
});
