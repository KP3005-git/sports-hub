const test = require('node:test');
const assert = require('node:assert/strict');
const social = require('../social-picks.js');
test('pending, graded and malformed rows stay separate from wager data', () => {
  const rows = ['', 'won', 'lost', 'push', 'bogus'].map((result,i) => ({
    id:'court-social-2026-11-30-'+i, result, selectionname:'<fixture>', source_url:'javascript:bad',
    court_take:'review', odds:110
  }));
  const picks = social.parse([...rows, null, {}]);
  assert.equal(picks.length,4);
  assert.equal(picks[0].href,'');
  assert.equal(picks[0].take,'review');
  assert.deepEqual(social.record(picks),{won:1,lost:1,push:1,pct:'50%'});
  const html = social.render(rows, s=>String(s).replaceAll('<','&lt;'));
  assert.ok(!html.includes('<fixture>') && !html.includes('javascript:'));
  assert.ok(html.indexOf('<h2>Pending') < html.indexOf('<h2>2026'));
});

test('game rendering requires an event ID and accepts numeric game IDs', () => {
  const row = {id:'court-social-2026-11-30-1', eventId:401910065.0, selectionName:'Mavericks'};
  assert.equal(social.parse([row])[0].eventId,'401910065');
  assert.match(social.renderGame([row],401910065,String),/Mavericks/);
  for (const gameId of [undefined,null,'','  ']) {
    assert.equal(social.renderGame([row,{...row,eventId:''}],gameId,String),'');
  }
});
