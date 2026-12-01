const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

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
