const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const html = readFileSync(join(__dirname, '../index.html'), 'utf8');
const app = 'http://sports-hub.test/';
const entry = (id, value) => ({ team: { id }, stats: [{ type: 'playoffseed', value }] });
const conference = (abbreviation, entries) => ({ abbreviation, standings: { entries } });
const standings = {
  children: [
    conference('East', [entry('14', 11), entry(2, 3), entry('20', 0), { team: { id: '4' } }]),
    conference('West', [entry('13', 7), entry('25', 1)]),
    conference('Unknown', [entry('18', 4)]),
  ],
};
const competition = {
  date: '2026-12-03T00:30:00Z',
  status: { type: { state: 'pre', shortDetail: 'Scheduled' } },
  competitors: [
    { homeAway: 'away', rank: 8, team: { id: '13', displayName: 'Los Angeles Lakers' } },
    { homeAway: 'home', curatedRank: { current: 5 }, team: { id: '2', displayName: 'Boston Celtics' } },
  ],
};
const event = { id: '123', date: competition.date, competitions: [competition] };

let browser;
before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
});
after(async () => { await browser?.close(); });

async function setup(t, standingsStatus = 200) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    serviceWorkers: 'block',
  });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.href === app) return route.fulfill({ contentType: 'text/html', body: html });
    if (url.pathname.endsWith('/scoreboard')) {
      return route.fulfill({ json: { events: url.pathname.includes('/nba/') ? [event] : [] } });
    }
    if (url.pathname.endsWith('/standings')) {
      requests.push(url.pathname + '?level=' + url.searchParams.get('level'));
      return route.fulfill({ status: standingsStatus, json: standingsStatus === 200 ? standings : {} });
    }
    if (url.pathname.endsWith('/summary')) return route.fulfill({ json: { header: event } });
    if (url.hostname.endsWith('espn.com')) return route.fulfill({ json: {} });
    return route.abort();
  });
  await page.goto(app + '#nba');
  return { page, requests };
}

test('formats East and West conference positions from playoffseed in unsorted standings', async t => {
  const { page } = await setup(t);
  const seeds = await page.evaluate(data => [...nbaConferenceSeeds(data)], standings);
  assert.deepEqual(seeds, [['14', 'E11'], ['2', 'E3'], ['13', 'W7'], ['25', 'W1']]);
});

test('attaches NBA seeds by team ID and reuses standings for the details header', async t => {
  const { page, requests } = await setup(t);
  const card = page.locator('#all [data-ev="123"]');
  await card.waitFor();
  assert.deepEqual(await card.locator('.rk').allTextContents(), ['W7', 'E3']);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await card.locator('[data-gd]').click();
  await page.locator('.gdwho b', { hasText: 'E3 Boston Celtics' }).waitFor();
  await page.locator('.gdwho b', { hasText: 'W7 Los Angeles Lakers' }).waitFor();
  assert.deepEqual(requests, ['/apis/v2/sports/basketball/nba/standings?level=2']);
});

test('omits NBA badges when standings fail, are missing, or lack a team', async t => {
  const { page } = await setup(t, 503);
  const card = page.locator('#all [data-ev="123"]');
  await card.waitFor();
  assert.equal(await card.locator('.rk').count(), 0);
  await card.locator('[data-gd]').click();
  const name = page.locator('.gdwho b', { hasText: 'Boston Celtics' });
  await name.waitFor();
  assert.equal((await name.textContent()).trim(), 'Boston Celtics');

  const labels = await page.evaluate(({ event, standings }) => {
    function badges(data) {
      const game = attachNbaConferenceSeeds(normEvent(event, 'nba'), nbaConferenceSeeds(data));
      const container = document.createElement('div');
      container.innerHTML = teamRow(game, game.away) + teamRow(game, game.home);
      return [...container.querySelectorAll('.rk')].map(badge => badge.textContent);
    }
    return [badges(undefined), badges({ children: [standings.children[0]] })];
  }, { event, standings });
  assert.deepEqual(labels, [[], ['E3']]);
});

test('college team rows and name prefixes use only eligible poll ranks', async t => {
  const { page } = await setup(t);
  const actual = await page.evaluate(({ event, standings }) => {
    const game = attachNbaConferenceSeeds(normEvent(event, 'cbb'), nbaConferenceSeeds(standings));
    const container = document.createElement('div');
    container.innerHTML = teamRow(game, game.away) + teamRow(game, game.home);
    const unranked = normSide({ ...event.competitions[0].competitors[0], rank: 26 }, 'cbb');
    return {
      badges: [...container.querySelectorAll('.rk')].map(badge => badge.textContent),
      prefix: teamRankLabel(game.lg, game.home, '#'),
      unranked: teamRankLabel(game.lg, unranked, '#'),
    };
  }, { event, standings });
  assert.deepEqual(actual, { badges: ['8', '5'], prefix: '#5', unranked: '' });
});
