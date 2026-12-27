const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {chromium} = require('playwright');
const {sheetId, eventId, date, rec, recId, headers} = require('./bet-log-fixture.cjs');

const app = 'https://sports-hub.test/';
const html = readFileSync(join(__dirname, '../index.html'), 'utf8');
const socialScript = readFileSync(join(__dirname, '../social-picks.js'), 'utf8');
const event = {id:eventId, date:date+'T23:30:00Z', name:'Indiana Pacers at Cleveland Cavaliers', competitions:[{
  date:date+'T23:30:00Z', status:{type:{state:'pre', name:'Scheduled', shortDetail:'Scheduled'}}, broadcasts:[{names:['League Pass']}],
  competitors:[
    {homeAway:'away', team:{id:'11', displayName:'Indiana Pacers', shortDisplayName:'Pacers', abbreviation:'IND'}},
    {homeAway:'home', team:{id:'5', displayName:'Cleveland Cavaliers', shortDisplayName:'Cavaliers', abbreviation:'CLE'}}
  ]
}]};
const social = {id:'court-social-'+date+'-1', league:'nba', eventId, selectionName:'Pacers +3.5',
  market:'Spread', odds:'-110', source_name:'Fixture analyst'};
let browser;
before(async () => { browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH}); });
after(async () => { await browser?.close(); });

async function fixture(t, {tab='settings', picks=[rec], community=[social], configured=true}={}) {
  const page = await browser.newPage({viewport:{width:390,height:844}, isMobile:true, hasTouch:true,
    timezoneId:'America/Indiana/Indianapolis', serviceWorkers:'block'});
  page.setDefaultTimeout(5000);
  let desk = Promise.withResolvers();
  const socials = Promise.withResolvers();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    desk.resolve();
    socials.resolve();
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.clock.setFixedTime(new Date(date+'T17:00:00Z'));
  await page.addInitScript(id => localStorage.setItem('sportsHub.data.v1',
    JSON.stringify({settings:{sheetId:id}})), configured ? sheetId : '');
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.href === app) return route.fulfill({contentType:'text/html', body:html});
    if (url.href === app+'social-picks.js') return route.fulfill({contentType:'text/javascript', body:socialScript});
    if (url.hostname.endsWith('espn.com')) {
      const json = url.pathname.endsWith('/summary') ? {header:event} :
        url.pathname.endsWith('/scoreboard') ? {events:[event]} : {};
      return route.fulfill({json});
    }
    if (url.hostname !== 'docs.google.com') return route.abort();
    const sheet = url.searchParams.get('sheet');
    const callback = url.searchParams.get('tqx').split('responseHandler:')[1];
    if (sheet === 'Recommendations') await desk.promise;
    if (sheet === 'Social Picks') await socials.promise;
    const data = sheet === 'Recommendations' ? picks : sheet === 'Social Picks' ? community : [];
    if (!data) return route.abort();
    const keys = sheet === 'Placed' ? headers : Object.keys(data[0] || rec);
    const table = {cols:keys.map(label => ({label,type:'string'})),
      rows:data.map(row => ({c:keys.map(key => ({v:row[key] ?? null}))}))};
    return route.fulfill({contentType:'text/javascript', body:callback+'('+JSON.stringify({status:'ok',table})+');'});
  });
  await page.goto(app+'#'+tab, {waitUntil:'domcontentloaded'});
  if (tab === 'settings') await page.evaluate(id => openGame('nba', id), eventId);
  async function holdResync() {
    desk = Promise.withResolvers();
    const request = page.waitForRequest(req => new URL(req.url()).searchParams.get('sheet') === 'Recommendations');
    await page.evaluate(() => { syncSheet(true); });
    await request;
  }
  return {page, desk, socials, holdResync};
}

async function checkWidth(page) {
  assert.deepEqual(await page.evaluate(() => {
    return ['html', '#gdmodal', '#gdpicks', '#gdsocial'].filter(selector => {
      const el = document.querySelector(selector);
      return el.scrollWidth > el.clientWidth;
    });
  }), []);
}

for (const [outcome, picks, end] of [
  ['picks', [rec], '[data-pick="'+recId+'"]'],
  ['empty', [], '.empty:not([role=status])'],
  ['failure', null, '.pkhint']
]) {
  test('Picks Desk waits for the sheet before showing '+outcome, async t => {
    const {page, desk, holdResync} = await fixture(t, {picks});
    const host = page.locator('#gdpicks');
    assert.doesNotMatch(await host.innerText(), /No Picks Desk picks/);
    assert.equal(await host.getByRole('status').innerText(), 'Loading picks from the sheet…');
    await checkWidth(page);
    desk.resolve();
    await host.locator(end).waitFor();
    assert.equal(await host.getByRole('status').count(), 0);
    await checkWidth(page);
    if (picks === null) {
      assert.match(await host.innerText(), /Couldn't load the Picks Desk sheet/);
      await holdResync();
      await page.evaluate(id => openGame('nba', id, {refresh:true}), eventId);
      assert.match(await host.innerText(), /Couldn't load the Picks Desk sheet/);
      assert.equal(await host.getByRole('status').count(), 0);
    }
    if (picks?.length === 0) assert.match(await host.innerText(), /No Picks Desk picks/);
  });
}

test('an empty Picks Desk and loaded Social stay visible during a later sync', async t => {
  const {page, desk, socials, holdResync} = await fixture(t, {picks:[]});
  const picks = page.locator('#gdpicks');
  const community = page.locator('#gdsocial');
  desk.resolve();
  socials.resolve();
  await picks.getByText(/No Picks Desk picks/).waitFor();
  await community.locator('article').waitFor();

  await holdResync();
  await page.evaluate(id => openGame('nba', id, {refresh:true}), eventId);
  assert.match(await picks.innerText(), /No Picks Desk picks/);
  assert.equal(await picks.getByRole('status').count(), 0);
  assert.match(await community.innerText(), /Pacers \+3.5/);
  assert.equal(await community.getByRole('status').count(), 0);
});

test('Social waits for its own read and stays loaded across game refreshes', async t => {
  const {page, socials} = await fixture(t);
  const host = page.locator('#gdsocial');
  assert.equal(await host.innerText(), 'Loading social picks…');
  assert.equal(await host.getByRole('status').count(), 1);
  socials.resolve();
  await host.locator('article').waitFor();
  assert.match(await host.innerText(), /Pacers \+3.5/);
  await checkWidth(page);
  await page.evaluate(id => openGame('nba', id, {refresh:true}), eventId);
  assert.equal(await host.getByRole('status').count(), 0);
  assert.equal(await host.locator('article').count(), 1);
});

for (const community of [[], null]) {
  test('Social clears the status on an '+(community ? 'empty' : 'unsuccessful')+' read', async t => {
    const {page, socials} = await fixture(t, {community});
    const host = page.locator('#gdsocial');
    assert.equal(await host.getByRole('status').count(), 1);
    socials.resolve();
    await host.getByRole('status').waitFor({state:'detached'});
    assert.equal(await host.innerText(), '');
  });
}

test('game details skips both loading states without a sheet', async t => {
  const {page} = await fixture(t, {configured:false});
  assert.match(await page.locator('#gdpicks').innerText(), /No Picks Desk picks/);
  assert.equal(await page.locator('#gdsocial').innerText(), '');
});

test('cached picks and game-level passes stay visible during a new read', async t => {
  const {page} = await fixture(t);
  const host = page.locator('#gdpicks');
  await page.evaluate(row => {
    DATA.recommendations = [rowToBet(row, 'rec')];
    refreshGamePicks();
  }, rec);
  assert.equal(await host.locator('[data-pick="'+recId+'"]').count(), 1);
  assert.equal(await host.getByRole('status').count(), 0);
  await page.evaluate(day => {
    DATA.recommendations = [{id:'game-pass', noBet:true, date:day, verdict:'Pass',
      game:GD.last.g.name, notes:'No line available.', legs:[]}];
    refreshGamePicks();
  }, date);
  assert.match(await host.innerText(), /No-bet passes/i);
  assert.doesNotMatch(await host.innerText(), /No Picks Desk picks|Loading picks/);
});

for (const [tab, empty] of [['bets','No recommendations logged.'], ['blitz','No graded picks in this range yet.']]) {
  test(tab+' defers empty rows until the first sync completes', async t => {
    const {page, desk, holdResync} = await fixture(t, {tab, picks:[]});
    const view = page.locator('#view');
    assert.match(await view.innerText(), /Syncing from Google Sheet/);
    assert.doesNotMatch(await view.innerText(), /No recommendations logged|No placed bets|No graded picks|No open slips/);
    desk.resolve();
    await view.getByText(empty, {exact:true}).first().waitFor();
    assert.equal(await view.locator('.syncbar[role=status]').count(), 0);
    await holdResync();
    await page.evaluate(() => { render(); });
    assert.ok((await view.innerText()).includes(empty));
    assert.equal(await view.locator('.syncbar[role=status]').count(), 0);
  });
}
