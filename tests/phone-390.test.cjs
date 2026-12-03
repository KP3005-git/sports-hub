const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { createReadStream, existsSync, mkdirSync, statSync } = require('node:fs');
const { createServer } = require('node:http');
const { createServer: createNetServer } = require('node:net');
const { extname, join } = require('node:path');
const { chromium } = require('playwright');

const root = join(__dirname, '..');
const shots = process.env.PHONE_SHOTS || join(root, 'docs/screenshots/phone-390');
let port;
let app;

// Pages that are allowed to overflow the 390px viewport. Add an issue number
// if the check finds a real overflow on main; do not fix it in this change.
const overflowAllow = new Set(
  (process.env.PHONE_OVERFLOW_ALLOW || '').split(',').map((s) => s.trim()).filter(Boolean),
);

const pages = [
  { name: 'mine', hash: '#mine' },
  { name: 'cfb', hash: '#cfb' },
  { name: 'cbb', hash: '#cbb' },
  { name: 'nfl', hash: '#nfl' },
  { name: 'nba', hash: '#nba' },
  { name: 'bets', hash: '#bets' },
  { name: 'blitz', hash: '#blitz' },
  { name: 'social', hash: '#social' },
  { name: 'settings', hash: '#settings' },
];

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};

let browser;
let server;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createNetServer();
    probe.unref();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port: next } = probe.address();
      probe.close((err) => (err ? reject(err) : resolve(next)));
    });
  });
}


function startServer() {
  return new Promise((resolve, reject) => {
    const httpServer = createServer((req, res) => {
      try {
        const url = new URL(req.url, app);
        const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
        const file = join(root, relative);
        if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) {
          res.writeHead(404).end();
          return;
        }
        res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
        createReadStream(file).pipe(res);
      } catch (err) {
        res.writeHead(500).end(String(err));
      }
    });
    httpServer.once('error', reject);
    httpServer.listen(port, '127.0.0.1', () => resolve(httpServer));
  });
}

async function audit(page, entry) {
  const errors = [];
  const onConsole = (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  };
  const onError = (err) => errors.push(String(err && err.message ? err.message : err));
  page.on('console', onConsole);
  page.on('pageerror', onError);
  await page.goto(app + entry.hash, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  const measure = await page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    const clientWidth = doc.clientWidth;
    const scrollWidth = Math.max(doc.scrollWidth, body ? body.scrollWidth : 0);
    return { clientWidth, scrollWidth, overflow: scrollWidth > clientWidth + 1 };
  });
  mkdirSync(shots, { recursive: true });
  await page.screenshot({
    path: join(shots, entry.name + '.png'),
    animations: 'disabled',
  });
  page.off('console', onConsole);
  page.off('pageerror', onError);
  const ignored = overflowAllow.has(entry.name);
  return { errors, measure, ignored };
}

before(async () => {
  port = Number(process.env.PORT) || await freePort();
  app = 'http://127.0.0.1:' + port + '/';
  server = await startServer();
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
});

after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

for (const entry of pages) {
  test('390px ' + entry.name + ' has no page overflow or console errors', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'docs.google.com' || url.hostname.endsWith('googleusercontent.com')) {
        const tqx = url.searchParams.get('tqx') || '';
        const cb = /responseHandler:([^;]+)/.exec(tqx);
        if (cb) {
          const payload = { status: 'ok', table: { cols: [], rows: [] } };
          return route.fulfill({
            contentType: 'application/javascript',
            body: cb[1] + '(' + JSON.stringify(payload) + ');',
          });
        }
        return route.fulfill({ contentType: 'text/csv; charset=utf-8', body: 'id,date\n' });
      }
      if (url.hostname.endsWith('espn.com')) {
        if (url.pathname.endsWith('/scoreboard')) return route.fulfill({ json: { events: [] } });
        if (url.pathname.endsWith('/summary')) return route.fulfill({ json: { header: {} } });
        return route.fulfill({ json: {} });
      }
      if (url.hostname.endsWith('script.google.com') || url.hostname.endsWith('script.googleusercontent.com')) {
        return route.fulfill({ contentType: 'application/json', body: '{"status":"ok"}' });
      }
      return route.continue();
    });
    const { errors, measure, ignored } = await audit(page, entry);
    await context.close();
    assert.deepEqual(errors, [], entry.name + ' console: ' + errors.join(' | '));
    if (measure.overflow && ignored) return;
    assert.equal(
      measure.overflow,
      false,
      entry.name + ' overflow ' + measure.scrollWidth + 'px at ' + measure.clientWidth + 'px viewport',
    );
  });
}

test('NBA East, West and League standings fit at 390px and use the right ESPN stats', async t => {
  const stat = (type, value, displayValue = String(value)) => ({ type, value, displayValue });
  const entries = (name, start) => Array.from({ length: 15 }, (_, i) => {
    const seed = 15 - i;
    return {
      team: {
        id: String(start + seed),
        displayName: name + ' Basketball Team ' + seed,
        shortDisplayName: name + ' Team ' + seed,
        logos: [{ href: '/icons/ball.svg' }],
      },
      stats: [
        stat('playoffseed', seed), stat('winpercent', (70 - seed) / 100, '.' + (70 - seed) + '0'),
        stat('gamesbehind', seed - 1, seed === 1 ? '-' : String(seed - 1)),
        stat('streak', -2, 'L2'), stat('total', undefined, '13-7'),
        stat('wins', 12), stat('losses', 8), stat('inseason', undefined, '4-0'),
      ],
    };
  });
  const east = entries('East', 0);
  const west = entries('West', 15);
  const overall = [...east, ...west].map(entry => ({
    team: entry.team,
    stats: [
      ...entry.stats.filter(s => !['total', 'gamesbehind', 'winpercent'].includes(s.type)),
      stat('leaguestandings', undefined, '16-4'), stat('gamesbehind', 2.5),
      stat('winpercent', Number(entry.team.id) / 40, (Number(entry.team.id) / 40).toFixed(3)),
    ],
  }));
  const leader = overall.find(entry => entry.team.id === '30');
  leader.stats = leader.stats.filter(s => s.type !== 'leaguestandings' && s.type !== 'streak');
  const fixtures = {
    1: { standings: { entries: overall } },
    2: { children: [
      { abbreviation: 'East', standings: { entries: east } },
      { name: 'Western Conference', standings: { entries: west } },
    ] },
    3: {},
  };
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  t.after(() => context.close());
  await context.addInitScript(() => localStorage.setItem('sportsHub.theme', '{"accent":"gold","scope":"app"}'));
  const page = await context.newPage();
  const requests = [];
  let leagueStatus = 200;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/nba/standings')) {
      const level = url.searchParams.get('level');
      requests.push(level);
      return route.fulfill({ status: level === '1' ? leagueStatus : 200, json: fixtures[level] });
    }
    if (url.pathname.endsWith('/scoreboard')) return route.fulfill({ json: { events: [] } });
    if (url.pathname === '/icons/ball.svg') {
      return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="12" cy="12" r="11"/></svg>' });
    }
    return url.origin === new URL(app).origin ? route.continue() : route.abort();
  });
  await page.goto(app + '#nba', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-league-view="conferences"]').click();

  const table = page.locator('.nba-standings-table');
  const rows = table.locator('tbody tr');
  const ranks = () => rows.locator('td:first-child').allTextContents();
  const clickView = name => page.locator('[data-nba-standings="' + name + '"]').click();
  async function checkView(title, count) {
    await page.getByRole('heading', { name: title }).waitFor();
    assert.equal(await rows.count(), count);
    assert.equal(await table.locator('img').count(), count);
    await table.locator('img').first().evaluate(img => img.decode());
    assert.deepEqual(await table.evaluate(el => {
      const doc = document.documentElement;
      return {
        viewport: doc.clientWidth,
        pageFits: doc.scrollWidth === doc.clientWidth && document.body.scrollWidth <= doc.clientWidth,
        tableFits: el.getBoundingClientRect().right <= doc.clientWidth && el.scrollWidth <= el.clientWidth,
      };
    }), { viewport: 390, pageFits: true, tableFits: true });
  }

  for (const [name, firstId] of [['East', 1], ['West', 16]]) {
    if (name === 'West') await clickView(name);
    await checkView(name + 'ern Conference', 15);
    assert.deepEqual(await ranks(), Array.from({ length: 15 }, (_, i) => String(i + 1)));
    assert.equal(await rows.first().locator('button').getAttribute('data-teampage'), 'nba|' + firstId);
    assert.deepEqual(await rows.first().locator('td').allTextContents(), ['1', '13-7', '.690', '-', 'L2']);
    for (const [zone, count] of [['playoff', 6], ['play-in', 4], ['out', 5]]) {
      assert.equal(await table.locator('tbody.nba-zone-' + zone + ' tr').count(), count);
    }
    assert.deepEqual(await page.locator('.nba-standings-legend li').allTextContents(), ['Playoff 1–6', 'Play-in 7–10', 'Out 11–15']);
  }

  await clickView('League');
  await checkView('League standings', 30);
  assert.deepEqual(await ranks(), Array.from({ length: 30 }, (_, i) => String(i + 1)));
  assert.deepEqual(await rows.first().locator('td').allTextContents(), ['1', '12-8', '0.750', '2.5', '—']);
  assert.equal(await rows.first().locator('button').getAttribute('data-teampage'), 'nba|30');
  assert.deepEqual(await rows.nth(1).locator('td').allTextContents(), ['2', '16-4', '0.725', '2.5', 'L2']);
  assert.equal(await table.locator('tbody').count(), 1);
  assert.equal(await page.locator('.nba-standings-legend').count(), 0);
  await page.evaluate(() => window.scrollTo(0, 700));
  assert.equal((await table.locator('thead th').first().boundingBox()).y, 0);

  await clickView('East');
  await checkView('Eastern Conference', 15);
  assert.equal(requests.filter(level => level === '2').length, 1);
  assert.equal(requests.filter(level => level === '1').length, 1);

  leagueStatus = 503;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-league-view="league"]').click();
  const retry = page.getByRole('button', { name: 'Retry', exact: true });
  await retry.waitFor();
  leagueStatus = 200;
  fixtures[1] = { standings: { entries: [] } };
  await retry.click();
  await page.getByText('ESPN has not published these standings yet.').waitFor();
  await clickView('West');
  await checkView('Western Conference', 15);
});
