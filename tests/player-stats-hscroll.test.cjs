const { mkdirSync, readFileSync } = require('node:fs');
const { once } = require('node:events');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium } = require('playwright');

const html = readFileSync(join(__dirname, '../index.html'), 'utf8');

test('player stats tables retain their scrollports and sticky label columns', () => {
  assert.match(html, /<hub-table-scroll><div class="glscroll" id="plog"[^>]*><table class="gl"><thead><tr><th>Date<\/th>/);
  assert.match(html, /<hub-table-scroll><div class="pscroll"[^>]*><table class="ptbl">/);
  assert.match(html, /<th data-psort="[^"]+">Player<\/th>/);
  assert.match(html, /table\.gl td:first-child,table\.gl th:first-child\{[^}]*position:sticky;left:0/);
  assert.match(html, /table\.ptbl th:first-child,table\.ptbl td:first-child\{[^}]*position:sticky;left:0/);
});

test('indicator appears only with overflow and tracks the viewport across the table', () => {
  const source = /customElements\.define\('hub-table-scroll',[\s\S]*?^\}\);/m.exec(html);
  assert.ok(source);
  let ScrollShell;
  runInNewContext(source[0], {
    HTMLElement: class {},
    customElements: { define: (_, constructor) => { ScrollShell = constructor; } },
  });
  const shell = new ScrollShell();
  const classes = new Set();
  const port = { clientWidth: 360, scrollWidth: 360, scrollLeft: 0 };
  const track = { firstElementChild: { style: {} } };
  shell.children = [port, track];
  shell.classList = {
    toggle(name, on) { if (on) classes.add(name); else classes.delete(name); },
  };
  const update = (width, left) => {
    port.scrollWidth = width;
    port.scrollLeft = left;
    shell.updateIndicator();
  };

  update(360, 0);
  assert.equal(track.hidden, true);
  assert.equal(classes.has('more-right'), false);
  update(600, 0);
  assert.equal(track.hidden, false);
  assert.equal(track.firstElementChild.style.width, '60%');
  assert.equal(track.firstElementChild.style.left, '0%');
  assert.equal(classes.has('more-right'), true);
  update(600, 120);
  assert.equal(track.firstElementChild.style.left, '20%');
  update(600, 240);
  assert.equal(track.firstElementChild.style.left, '40%');
  assert.equal(classes.has('more-right'), false);
  update(600, 260); // Safari can report scrollLeft beyond the end during a bounce.
  assert.equal(track.firstElementChild.style.left, '40%');
  update(360, 0);
  assert.equal(track.hidden, true);
});

const players = [
  {
    lg: 'nfl', id: '3139477', name: 'Patrick Mahomes', pos: 'QB', jersey: '15',
    labels: ['CMP', 'ATT', 'YDS', 'TD', 'INT', 'CAR', 'YDS', 'TD'],
    names: ['completions', 'passingattempts', 'passingyards', 'passingtouchdowns',
      'interceptions', 'rushingattempts', 'rushingyards', 'rushingtouchdowns'],
    categories: [{ name: 'passing', count: 5 }, { name: 'rushing', count: 3 }],
    stats: i => [23, 34, 285 + i * 3, 2, i % 3, 4, 21, 0],
    opponents: ['DEN', 'LAC', 'LV', 'BUF'],
    props: [['passing_yards', 249.5], ['rushing_yards', 19.5], ['passing_touchdowns', 1.5]],
  },
  {
    lg: 'nba', id: '1966', name: 'LeBron James', pos: 'SF', jersey: '23',
    labels: ['MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TO', 'FG', '3PT', 'FT'],
    stats: i => [34, 23 + i % 12, 7, 8, 2, 1, 3, '10-18', '3-6', '5-6'],
    opponents: ['GS', 'DEN', 'PHX', 'LAC'],
    props: [['player_points', 24.5], ['rebounds', 6.5], ['assists', 7.5]],
  },
];

function gameLog(player) {
  const events = {};
  const games = Array.from({ length: 24 }, (_, i) => {
    const eventId = String(i + 1);
    events[eventId] = {
      gameDate: new Date(Date.UTC(2025, 9, i + 1, 20)).toISOString(),
      opponent: { abbreviation: player.opponents[i % player.opponents.length] },
      atVs: i % 2 ? '@' : 'vs',
      gameResult: i % 3 ? 'W' : 'L',
      score: player.lg === 'nfl' ? '28-21' : '117-109',
    };
    return { eventId, stats: player.stats(i) };
  });
  return {
    labels: player.labels, names: player.names, categories: player.categories, events,
    seasonTypes: [{ categories: [{ events: games }] }],
    filters: [{ name: 'season', value: '2025', options: [{ value: '2025', displayValue: '2025 Season' }] }],
  };
}

let app, server, browser;

test.before(async () => {
  server = createServer((req, res) => {
    if (req.url === '/social-picks.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript' });
      res.end(readFileSync(join(__dirname, '../social-picks.js')));
    } else if (req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(html);
    } else {
      res.writeHead(204).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  app = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    ignoreDefaultArgs: ['--hide-scrollbars'],
  });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
});

for (const player of players) {
  for (const phone of [false, true]) {
    test(player.name + ' game log has a reachable horizontal scrollbar at ' + (phone ? 390 : 1440) + 'px', async t => {
      const context = await browser.newContext({
        viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        deviceScaleFactor: phone ? 2 : 1,
        isMobile: phone,
        hasTouch: phone,
        serviceWorkers: 'block',
      });
      t.after(() => context.close());
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === app) return route.continue();
        if (url.pathname.endsWith('/athletes/' + player.id + '/gamelog')) {
          return route.fulfill({ json: gameLog(player) });
        }
        return route.fulfill({ json: url.pathname.endsWith('/scoreboard') ? { events: [] } : {} });
      });
      await page.goto(app + '/#' + player.lg, { waitUntil: 'load' });
      let enlargedText;
      if (!phone) {
        // The standard desktop modal fits these stats. Enlarge table text to exercise desktop overflow.
        enlargedText = await page.addStyleTag({ content: 'table.gl td, table.gl th { font-size: 32px; padding-inline: 20px }' });
      }
      const { stats, labels, names, categories, opponents, ...profile } = player;
      await page.evaluate(async ({ player, phone }) => {
        if (!phone) {
          DATA = {
            ...DATA,
            recommendations: player.props.map(([propType, line], i) => ({
              id: 'fixture-' + i, odds: -110, date: '2099-01-01',
              legs: [{
                league: player.lg, athleteId: player.id, market: 'prop', propType, line,
                selection: player.name + ' Over ' + line,
              }],
            })),
          };
        }
        await openSlatePlayer(player);
      }, { player: profile, phone });

      const port = page.getByRole('region', { name: 'Player game log' });
      const track = page.locator('#rostermodal .table-scroll-track');
      await port.waitFor();
      await page.evaluate(() => new Promise(requestAnimationFrame));

      if (process.env.PLAYER_STATS_SHOTS) {
        const folder = process.env.PLAYER_STATS_SHOTS;
        mkdirSync(folder, { recursive: true });
        await page.screenshot({
          path: join(folder, (process.env.PLAYER_STATS_STATE || 'after') + '-' +
            (phone ? 'phone' : 'desktop') + '-' + player.name.split(' ').at(-1).toLowerCase() + '.png'),
          animations: 'disabled',
        });
      }

      const dimensions = await port.evaluate(el => {
        const css = getComputedStyle(el);
        return {
          width: el.clientWidth, scrollWidth: el.scrollWidth, top: el.scrollTop,
          nativeHeight: el.offsetHeight - el.clientHeight - parseFloat(css.borderTopWidth) - parseFloat(css.borderBottomWidth),
          portBottom: el.getBoundingClientRect().bottom,
        };
      });
      assert.ok(dimensions.scrollWidth > dimensions.width, JSON.stringify(dimensions));
      assert.equal(dimensions.top, 0);
      const bar = await track.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const css = getComputedStyle(el);
        const modal = el.closest('.modal');
        return {
          x: rect.left, y: rect.top, width: rect.width, height: rect.height,
          modalScroll: modal.scrollTop, modalBottom: modal.getBoundingClientRect().bottom,
          viewportHeight: innerHeight, hidden: el.hidden, display: css.display,
          visibility: css.visibility, opacity: css.opacity, scrollbarWidth: css.scrollbarWidth,
          hit: el.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)),
        };
      });
      assert.equal(bar.modalScroll, 0);
      assert.ok(!bar.hidden && bar.display !== 'none' && bar.visibility === 'visible' &&
        Number(bar.opacity) > 0 && bar.scrollbarWidth !== 'none' && bar.height > 0 &&
        bar.y >= 0 && bar.y + bar.height <= Math.min(bar.viewportHeight, bar.modalBottom) && bar.hit,
      'Scrollbar must be visible and reachable on open: ' + JSON.stringify({ ...dimensions, ...bar }));

      const date = port.getByRole('columnheader', { name: 'Date' });
      const initialX = (await date.boundingBox()).x;
      if (phone) {
        await port.evaluate(el => { el.scrollLeft = el.scrollWidth; });
      } else {
        await page.mouse.move(bar.x + 12, bar.y + bar.height / 2);
        await page.mouse.down();
        await page.mouse.move(bar.x + bar.width - 4, bar.y + bar.height / 2, { steps: 8 });
        await page.mouse.up();
      }
      const scrolled = await port.evaluate(el => ({
        left: el.scrollLeft, top: el.scrollTop,
        nowrap: getComputedStyle(el.querySelector('td')).whiteSpace,
      }));
      assert.ok(scrolled.left > 0, 'Horizontal scrollbar must move the table');
      assert.equal(scrolled.top, 0);
      assert.equal(scrolled.nowrap, 'nowrap');
      assert.ok(Math.abs((await date.boundingBox()).x - initialX) <= 1, 'Date stays pinned');
      const control = page.getByRole('slider', { name: 'Scroll player game log horizontally' });
      if (!phone) {
        await control.press('Home');
        assert.equal(await port.evaluate(el => el.scrollLeft), 0, 'Home resets horizontal scroll');
        const max = await port.evaluate(el => {
          el.scrollLeft = el.scrollWidth;
          return el.scrollLeft;
        });
        await page.waitForFunction(left =>
          document.querySelector('#rostermodal input[aria-controls="plog"]').valueAsNumber === left, max);
        await enlargedText.evaluate(el => el.remove());
        await track.waitFor({ state: 'hidden' });
        assert.equal(await port.evaluate(el => el.scrollWidth), dimensions.width, 'Default desktop table fits');
      }
      assert.deepEqual(errors, []);
    });
  }
}
