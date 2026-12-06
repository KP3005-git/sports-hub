const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile, mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require('playwright');

function event(id, date, away, home, state = 'post') {
  return { id, date, competitions: [{ id, date,
    status: { type: { state, shortDetail: state === 'post' ? 'Final' : 'Scheduled' } },
    competitors: [away, home].map(([id, abbreviation, name, displayName, score], i) => ({
      id, homeAway: i ? 'home' : 'away', score,
      team: { id, abbreviation, name, shortDisplayName: name, displayName },
    })),
  }] };
}
const jaguars = event('401873100', '2026-12-06T18:00:00Z',
  ['30', 'JAX', 'Jaguars', 'Jacksonville Jaguars', '9'], ['3', 'CHI', 'Bears', 'Chicago Bears', '27']);
const rams = event('401873096', '2026-12-04T01:15:00Z',
  ['12', 'KC', 'Chiefs', 'Kansas City Chiefs', '17'], ['14', 'LAR', 'Rams', 'Los Angeles Rams', '10']);
const utah = event('401869533', '2026-12-05T01:00:00Z',
  ['2641', 'TTU', 'Texas Tech', 'Texas Tech Red Raiders', '33'], ['254', 'UTAH', 'Utah', 'Utah Utes', '34']);
const upcoming = event('401873107', '2026-12-07T01:20:00Z',
  ['34', 'HOU', 'Texans', 'Houston Texans'], ['23', 'PIT', 'Steelers', 'Pittsburgh Steelers'], 'pre');
const live = event('401873108', '2026-12-06T19:00:00Z',
  ['30', 'JAX', 'Jaguars', 'Jacksonville Jaguars', '21'], ['12', 'KC', 'Chiefs', 'Kansas City Chiefs', '7'], 'in');

function pick(date, n, eventId, market, selectionName, extra = {}) {
  return { id: 'blitz-social-' + date + '-' + n, date, league: 'nfl', eventId, market, selectionName,
    source_platform: 'YouTube', source_name: 'Fixture analyst', ...extra };
}
const rows = [
  pick('2026-12-06', 1, 401873100, 'spread', 'Jaguars +3', { line: 3 }),
  pick('2026-12-03', 1, 401873096, 'spread', 'Los Angeles Rams +1.5', { line: 1.5 }),
  pick('2026-12-03', 2, 401873096, 'total', 'Under 42.5', { line: 42.5 }),
  pick('2026-12-04', 1, 401869533, 'moneyline', 'Utah Utes', { league: 'cfb' }),
  pick('2026-12-03', 3, 401873096, 'prop', 'Kelce Over 48.5 receiving yards', { line: 48.5 }),
  pick('2026-12-03', 4, 401873096, 'spread', 'Rams +2.5', { line: 2.5, result: 'won' }),
  pick('2026-12-03', 5, null, 'spread', 'LAR +7', { line: 7, game: 'KC @ LAR' }),
  pick('2026-11-30', 1, null, 'total', 'Under 43.5', { line: 43.5, game: 'Unknown at Unknown' }),
  pick('2026-12-06', 2, 401873107, 'spread', 'Steelers +2.5', { line: 2.5 }),
  pick('2026-12-06', 3, 401873108, 'moneyline', 'Jaguars ML'),
  pick('2026-12-06', 4, null, 'prop', 'Voided pick', { result: 'void' }),
];

test('Social Picks settle from ESPN finals in the tab and game details', async t => {
  const server = createServer(async (req, res) => {
    const js = req.url === '/social-picks.js';
    res.setHeader('Content-Type', js ? 'text/javascript' : 'text/html');
    res.end(await readFile(join(__dirname, '..', js ? 'social-picks.js' : 'index.html')));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await page.addInitScript(() => {
    localStorage.setItem('sportsHub.data.v1', JSON.stringify({ settings: { sheetId: 'fixture' } }));
    localStorage.setItem('sportsHub.theme', JSON.stringify({ accent: 'gold', scope: 'app' }));
  });
  let liveEvent = live;
  await page.route('**/*', route => {
    const request = new URL(route.request().url());
    if (request.origin === url) return route.continue();
    if (request.pathname.endsWith('/gviz/tq')) {
      const callback = request.searchParams.get('tqx').split('responseHandler:')[1];
      const sheet = request.searchParams.get('sheet');
      const main = request.searchParams.get('headers') === '1';
      const keys = [...new Set(rows.flatMap(Object.keys))];
      const table = sheet === 'Social Picks' && main ? {
        cols: keys.map(label => ({ label, type: label === 'eventId' ? 'number' : 'string' })),
        rows: rows.map(row => ({ c: keys.map(key => row[key] == null ? null : { v: row[key] }) })),
      } : { cols: [], rows: [] };
      return route.fulfill({ contentType: 'text/javascript', body: callback + '(' + JSON.stringify({ status: 'ok', table }) + ')' });
    }
    if (request.hostname === 'site.api.espn.com') {
      const events = [jaguars, rams, utah, upcoming, liveEvent];
      const summary = events.find(g => g.id === request.searchParams.get('event'));
      const dates = request.searchParams.get('dates');
      const board = dates === '20261203' && request.pathname.includes('/nfl/') ? [rams] : [];
      return route.fulfill({ json: summary ? { header: summary } : { events: board } });
    }
    return route.abort();
  });
  const shots = process.env.SOCIAL_SHOTS;
  const baseline = shots === 'before';
  async function capture(name, card) {
    if (!shots) return;
    const dir = join(__dirname, '..', 'docs', 'social-bets');
    await mkdir(dir, { recursive: true });
    await card.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: join(dir, shots + '-390-' + name + '.png') });
  }
  const card = (scope, title) => page.locator(scope + ' article').filter({
    has: page.getByRole('heading', { name: title, exact: true }),
  });
  async function badge(scope, title) {
    return (await card(scope, title).locator('.ptop .badge').innerText()).trim();
  }

  await page.goto(url + '/#social');
  assert.equal(await badge('#view', 'Jaguars +3'), baseline ? 'Pending' : 'Lost');
  await capture('social', card('#view', 'Los Angeles Rams +1.5'));
  if (!baseline) {
    for (const [title, result] of [
      ['Los Angeles Rams +1.5', 'Lost'], ['Under 42.5', 'Won'], ['Utah Utes', 'Won'],
      ['Kelce Over 48.5 receiving yards', 'Grade manually'], ['Rams +2.5', 'Won'],
      ['LAR +7', 'Push'], ['Under 43.5', 'Needs event ID'], ['Steelers +2.5', 'Pending'],
      ['Jaguars ML', 'Pending'], ['Voided pick', 'Void'],
    ]) assert.equal(await badge('#view', title), result, title);
    assert.match(await page.locator('#view').innerText(), /Overall · 3–2–1 · 60%/);
  }
  await page.evaluate(() => openGame('nfl', '401873096'));
  assert.equal(await badge('#gdsocial', 'Under 42.5'), baseline ? 'Pending' : 'Won');
  await capture('details', card('#gdsocial', 'Under 42.5'));
  if (!baseline) {
    assert.equal(await badge('#gdsocial', 'LAR +7'), 'Push');
    await page.evaluate(() => openGame('nfl', '401873108'));
    assert.equal(await badge('#gdsocial', 'Jaguars ML'), 'Pending');
    liveEvent = { ...live, competitions: live.competitions.map(competition => ({
      ...competition, status: { type: { state: 'post' } },
    })) };
    await page.evaluate(() => openGame('nfl', '401873108', { refresh: true }));
    await page.waitForFunction(() => document.querySelector('#gdsocial .ptop .badge')?.textContent === 'Won');
  }
});
