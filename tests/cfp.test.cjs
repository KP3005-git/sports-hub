const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const {events} = require('./fixtures/cfp-season.json');
const rankings = require('./fixtures/cfp-rankings.json');
const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const helpers = html.slice(html.indexOf('function cfpBracket('), html.indexOf('function cfpCurrentRound('));
const {cfpBracket, cfpCard} = runInNewContext(helpers + ';({cfpBracket,cfpCard})', {
  esc: value => String(value),
  teamLogoURL: (_, id, team) => team.logo,
  fmt: (date, options) => new Intl.DateTimeFormat('en-US', options).format(date),
});

test('Dec 30 ESPN sample excludes other bowls, orders the CFP paths and shows the actual field', () => {
  const rounds = cfpBracket([...events].reverse(), rankings);
  const [first, quarters, semis, title] = rounds;
  assert.deepEqual(Array.from(rounds, round => round.length), [4,4,2,1]);
  assert.equal(new Set(rounds.flat().map(g => g.id)).size, 11);
  assert.deepEqual(Array.from(rounds.flat().filter(g => g.state === 'in'),g=>g.bowl), ['Fiesta Bowl']);
  assert.deepEqual(Array.from(quarters, g => g.bowl), ['Peach Bowl','Rose Bowl','Fiesta Bowl','Cotton Bowl']);
  assert.deepEqual(Array.from(quarters, g => g.slots[0].seed), [1,4,2,3]);
  first.forEach((game, i) => {
    assert.equal(game.winner.team.id, quarters[i].slots[1].team.id);
    assert.match(cfpCard(game), /Final/);
    assert.match(cfpCard(game), /aria-label="Winner"/);
    assert.match(cfpCard(game), new RegExp('>'+game.winner.score+'<'));
  });
  assert.match(cfpCard(first[1]), /#12.*Boise State/);
  assert.match(cfpCard(quarters[2]), /Fiesta Bowl.*LIVE.*Halftime.*#2.*Utah.*>7<.*#7.*Miami.*>10<.*State Farm Stadium.*TNT/);
  assert.doesNotMatch(cfpCard(quarters[2]), /Q2|0:00/);
  assert.match(cfpCard(quarters[0]), /Peach Bowl.*4:00 PM ET/);
  assert.doesNotMatch(cfpCard(quarters[0]), /<strong>/);
  for(const [round,games] of rounds.entries()){
    games.forEach((game,i)=>{
      const feeders=Array.from(cfpCard(game).matchAll(/data-feeder="(.*?)"/g),m=>m[1]);
      const start=round===1?i:i*2;
      const expected=round?Array.from(rounds[round-1].slice(start,start+(round===1?1:2)),g=>g.id):[];
      assert.deepEqual(feeders,expected);
    });
  }
  assert.match(cfpCard(semis[0]), /Orange Bowl.*Winner of Georgia vs BYU.*Winner of Wake Forest vs Texas/);
  assert.match(cfpCard(semis[1]), /Sugar Bowl.*Winner of Utah vs Miami.*Winner of Notre Dame vs Iowa/);
  assert.match(cfpCard(title[0]), /Winner of Orange Bowl.*Winner of Sugar Bowl/);
  assert.doesNotMatch(cfpCard(title[0]), /TBD|#99|<strong>|<img/);
  assert.equal(cfpBracket(events.slice(0,2), rankings), null);
});

test('seed poll overrides curated rank and scoreboard seeds work independently of rankings', () => {
  const copy = structuredClone(events);
  assert.match(cfpCard(cfpBracket(copy, {})[0][1]), /#12.*Boise State/);
  // Synthetic stale scoreboard seed and out-of-window duplicate.
  copy[4].competitions[0].competitors[1].curatedRank.current = 99;
  copy.push({...copy[4], date:'2027-02-05T12:30Z', id:'excluded'});
  assert.match(cfpCard(cfpBracket(copy, rankings)[0][1]), /#12.*Boise State/);
  assert.equal(cfpBracket([copy.at(-1)], rankings), null);
});

test('synthetic live quarterfinal and later finals advance only completed winners', () => {
  const copy = structuredClone(events);
  const fiesta = copy[2].competitions[0];
  fiesta.status = {type:{state:'in'}, period:3, displayClock:'5:43'};
  fiesta.competitors[0].score = '14';
  fiesta.competitors[1].score = '17';
  let [,quarters,semis] = cfpBracket(copy, rankings);
  assert.match(cfpCard(quarters[2]), /LIVE.*Q3.*5:43.*>14<.*>17</);
  assert.match(cfpCard(semis[1]), /Winner of Utah vs Miami/);
  fiesta.status.type = {state:'post', completed:true};
  fiesta.competitors[1].winner = true;
  const sugar = copy[11].competitions[0];
  const title = copy[12].competitions[0];
  const [, , advanced] = cfpBracket(copy, rankings);
  assert.match(cfpCard(advanced[1]), /#7.*Miami.*Winner of Notre Dame vs Iowa/);
  assert.doesNotMatch(cfpCard(advanced[1]), />17</);
  sugar.status.type = {state:'post',completed:true};
  sugar.competitors = [structuredClone(fiesta.competitors[1]), structuredClone(copy[7].competitions[0].competitors[0])];
  sugar.competitors[0].score = '24';
  sugar.competitors[1].score = '21';
  assert.equal(title.competitors[0].team.id, '-1');
  assert.match(cfpCard(cfpBracket(copy, rankings)[3][0]), /Winner of Orange Bowl.*#7.*Miami/);
});

test('synthetic assigned semifinalists take precedence over default bowl paths', () => {
  const copy = structuredClone(events);
  const orange = copy[10].competitions[0];
  orange.competitors[0] = structuredClone(copy[2].competitions[0].competitors[0]);
  const [,quarters,semis] = cfpBracket(copy, rankings);
  assert.equal(quarters[0].bowl,'Fiesta Bowl');
  assert.match(cfpCard(semis[0]), /Utah/);
  assert.doesNotMatch(cfpCard(semis[1]), /Utah/);
});

test('synthetic end of period uses the ESPN break text', () => {
  const copy = structuredClone(events);
  copy[2].competitions[0].status.type = {name:'STATUS_END_PERIOD',state:'in',detail:'End of the 2nd Quarter'};
  const card = cfpCard(cfpBracket(copy, rankings)[1][2]);
  assert.match(card,/LIVE.*End of the 2nd Quarter/);
  assert.doesNotMatch(card,/Q2|0:00/);
});
