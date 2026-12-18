/* Derive observed player statistics from raw ESPN summary plays. Shared by the UI and Node tests. */
const PlayerBreakdown = (() => {
  const number = value => value != null && String(value).trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
  const pair = value => {
    const match = /^(\d+)[-/](\d+)$/.exec(String(value ?? ''));
    return match ? [Number(match[1]), Number(match[2])] : [null, null];
  };
  const id = athlete => String(athlete?.id ?? '');
  const normalize = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function aliases(athlete) {
    const full = athlete.displayName || athlete.fullName || '';
    const [first, ...rest] = full.split(' ');
    const last = athlete.lastName || rest.join(' ');
    const baseLast = last.replace(/\s+(?:jr|sr|ii|iii|iv|v)\.?$/i, '');
    const initial = (athlete.firstName || first || '')[0];
    return [...new Set([full, athlete.shortName, initial && last && `${initial} ${last}`, initial && baseLast && `${initial} ${baseLast}`].filter(Boolean).map(normalize))];
  }
  function nameMatcher(athlete, roster) {
    const names = aliases(athlete).filter(name => !roster.some(other => id(other) !== id(athlete) && aliases(other).includes(name)));
    return text => names.some(name => (` ${normalize(text)} `).includes(` ${name} `));
  }
  function rawPlays(summary) {
    const drives = summary.drives || {};
    const plays = [...(summary.plays || []), ...(drives.previous || []).flatMap(drive => drive.plays || []), ...(drives.current?.plays || [])];
    const byId = new Map();
    for (const play of plays) {
      if (!play) continue;
      const key = play.id == null ? play : String(play.id);
      const previous = byId.get(key);
      if (!previous) byId.set(key, play);
      else byId.set(key, {...previous, ...play, participants: play.participants?.length ? play.participants : previous.participants});
    }
    return [...byId.values()];
  }
  function periodLabel(period, halves = false) {
    const regulation = halves ? 2 : 4;
    if (!period) return '—';
    if (period <= regulation) return `${halves ? 'H' : 'Q'}${period}`;
    return period === regulation + 1 ? 'OT' : `${period - regulation}OT`;
  }
  function playerProfile(summary, teamId, athleteId) {
    const teams = summary.boxscore?.players || [];
    const team = teams.find(side => id(side.team) === String(teamId));
    if (!team) return null;
    const groups = [];
    let athlete, reason;
    for (const category of team.statistics || []) {
      const row = (category.athletes || []).find(row => id(row.athlete) === String(athleteId));
      if (!row) continue;
      athlete = {...athlete, ...row.athlete};
      reason ||= row.reason;
      const labels = category.labels || category.names || [];
      const stats = (row.stats || []).map((value, i) => ({label: labels[i] || category.names?.[i] || `Stat ${i + 1}`, value}));
      if (stats.length) groups.push({name: category.name || '', label: category.text || category.name || '', stats});
    }
    if (!athlete) return null;
    const roster = teams.flatMap(side => (side.statistics || []).flatMap(group => (group.athletes || []).map(row => row.athlete).filter(Boolean)));
    return {athlete, team: team.team, groups, roster, reason};
  }
  const add = (stats, key, amount = 1) => { stats[key] = amount === null || stats[key] === null ? null : (stats[key] || 0) + amount; };
  function basketball(play, actor, stats, sole, role) {
    const text = play.text || play.shortDescription || '';
    const type = play.type?.text || '';
    const description = `${text} ${type}`;
    if (/\b(?:nullified|no play)\b/i.test(description)) return;
    // ESPN describes the primary actor before the action; assists, steals and blocks are secondary clauses.
    const primary = text.split(/\s+(?:makes?|miss(?:es|ed)?|made|blocks?|steals?|gets?|commits?|turns?|travels?|offensive|defensive|personal|shooting|technical|flagrant|loose ball|bad pass|lost ball|turnover|foul|rebound)\b/i)[0];
    const owns = actor(primary) || actor(/\bfoul on\s+([^()]+)/i.exec(text)?.[1]) || (sole && !actor(text) && !role(/assist|block|steal/) && !/\b(?:assists?|steals?|blocks?|assisted by|stolen by|blocked by)\b/i.test(text));
    const secondary = action => {
      const clauses = [...text.matchAll(new RegExp(`([^()]+?)\\s+${action}s?\\b|${action}(?:ed)?\\s+by\\s+([^(),]+)`, 'gi'))];
      return clauses.some(match => actor(match[1]?.split(/\b(?:makes?|misses?|made|bad pass|lost ball|turnover)\b/i).at(-1) || match[2] || ''));
    };
    const shot = /\b(makes?|made|miss(?:es|ed)?)\b/i.exec(description);
    const shotType = /shot|layup|dunk|jumper|hook|tip[- ]?in|basket|three[- ]point|3[- ]point|free throw/i.test(description);
    if ((owns || role(/shooter/)) && shotType && (shot || play.scoringPlay && [1,2,3].includes(play.scoreValue)) && !/\bno shot\b/i.test(description)) {
      const made = shot ? /^(make|made)/i.test(shot[0]) : true;
      const free = play.scoreValue === 1 || /free throw/i.test(description);
      const three = play.scoreValue === 3 || /\b(?:three[- ]point|3[- ]point|3pt)\b/i.test(description);
      const key = free ? 'FT' : 'FG';
      add(stats, `${key}A`);
      if (made) { add(stats, `${key}M`); add(stats, 'PTS', free ? 1 : three ? 3 : 2); }
      if (three && !free) { add(stats, '3PA'); if (made) add(stats, '3PM'); }
    }
    const blockedShooter = /\bblocks?\s+(.+?)(?:'s|’s)\s+(.+)/i.exec(text);
    if (!shot && blockedShooter && actor(blockedShooter[1])) {
      add(stats, 'FGA');
      if (/three[- ]point|3[- ]point|3pt/i.test(blockedShooter[2])) add(stats, '3PA');
    }
    if ((owns || role(/rebounder/)) && /\b(?:(?:offensive|defensive) )?rebound\b/i.test(description) && !/team rebound/i.test(description)) add(stats, 'REB');
    if ((secondary('assist') || role(/assist/)) && (/\b(makes?|made)\b/i.test(description) || play.scoringPlay || /^assist$/i.test(type))) add(stats, 'AST');
    if (secondary('block') || role(/blocker/) || (owns && !shot && /\bblock(?:s|ed)?\b/i.test(description))) add(stats, 'BLK');
    if (secondary('steal') || role(/stealer/) || (owns && /\bsteal(?:s)?\b/i.test(type))) add(stats, 'STL');
    if (owns && /\b(?:turnover|bad pass|lost ball|traveling|travelling|shot clock violation|double dribble|offensive foul|out of bounds)\b/i.test(description)) add(stats, 'TO');
    if (owns && /\b(?:personal|shooting|offensive|loose ball|flagrant|technical|away from play|clear path|take) foul\b/i.test(description)) add(stats, 'PF');
  }
  function football(play, actor, stats, role) {
    const text = play.text || play.shortDescription || '';
    const type = play.type?.text || '';
    const description = `${text} ${type}`;
    if (/\b(?:no play|nullified|two[- ]point|2[- ]point conversion)\b/i.test(description)) return;
    const td = /\b(?:touchdown|TD)\b/i.test(description) && !/intercept|fumble.*recover/i.test(description);
    const yardMatch = /\bfor\s+(-?\d+)\s+(?:yards?|yds?)\b/i.exec(text) || /\b(-?\d+)\s+(?:yards?|yds?)\s+(?:pass|run|rush)/i.exec(text);
    const loss = /\bfor a loss of (\d+)\s+(?:yards?|yds?)\b/i.exec(text);
    const yards = yardMatch ? Number(yardMatch[1]) : loss ? -Number(loss[1]) : /\b(?:no gain|no yards)\b/i.test(text) ? 0 : null;
    const pass = /\bpass(?:es|ed|ing)?\b/i.test(description);
    const sack = /\bsack(?:ed|s)?\b/i.test(description);
    const intercepted = /\bintercept(?:ed|ion)\b/i.test(description);
    const incomplete = /\bincomplete\b/i.test(description);
    const receiver = /\b(?:complete\s+to|pass\s+to|pass\s+(?:short|deep)(?:\s+(?:left|middle|right))?\s+to|to)\s+([^,()]+?)(?=\s+(?:for|at|to the|pushed|ran|\d+\s+yd)|[,()]|$)/i.exec(text);
    const scoringPass = /^(.*?)\s+\d+\s+(?:yds?|yards?)\s+pass from\s+([^()]+?)(?:\s*\(|$)/i.exec(text);
    const passer = actor(scoringPass ? scoringPass[2] : text.split(/\bpass(?:es|ed)?\b/i)[0]) || role(/passer|quarterback/);
    const complete = pass && !incomplete && !intercepted && !sack && (/\bcomplete\b/i.test(description) || ((receiver || scoringPass) && (yards !== null || td)) || /pass reception/i.test(type));
    if (pass && !sack && passer && (complete || incomplete || intercepted)) {
      add(stats, 'ATT');
      if (complete) { add(stats, 'CMP'); add(stats, 'PASS_YDS', yards); if (td) add(stats, 'PASS_TD'); }
      if (intercepted) add(stats, 'INT');
    }
    const receiving = complete && (actor(scoringPass?.[1] || receiver?.[1]) || role(/receiver/));
    if (receiving) {
      add(stats, 'REC'); add(stats, 'REC_YDS', yards); if (td) add(stats, 'REC_TD');
    }
    const rush = !pass && !sack && /\b(?:rush(?:es|ing|ed)?|run(?:s|ning)?|rushed|scrambles?|kneels?|kneel|left end|right end|left tackle|right tackle|left guard|right guard|up the middle)\b/i.test(description);
    const rushing = rush && (actor(text.split(/\b(?:rush(?:es|ed)?|runs?|scrambles?|kneels?|left|right|up the middle|for)\b/i)[0]) || role(/rusher|runner/));
    if (rushing) {
      add(stats, 'CAR'); add(stats, 'RUSH_YDS', yards); if (td) add(stats, 'RUSH_TD');
    }
    // NFL text-only drives often put the tackler(s) at the end of the play in parentheses.
    const tackleClause = /\(([^()]+)\)\s*\.?$/.exec(text)?.[1];
    const namedTackler = !td && !incomplete && !intercepted && !rushing && !receiving && !(pass && passer) && (rush || complete || sack) && !/injur|penalty|out of bounds|fumble/i.test(tackleClause || '') && actor(tackleClause);
    const tackle = role(/tackler|tackle/) || actor(/\btackled by\s+([^()]+?)(?:[,;()]|$)/i.exec(text)?.[1]) || namedTackler;
    if (tackle) add(stats, 'TACK');
    const sacker = role(/sacker|sack/) || actor(/\bsacked by\s+([^()]+?)(?:\s+for|[,;()]|$)/i.exec(text)?.[1]);
    if (sack && (sacker || namedTackler && !/[,;&]/.test(tackleClause))) add(stats, 'SACK');
    if (intercepted && (role(/interceptor|interception/) || actor(/\bintercepted by\s+([^()]+?)(?:\s+at|[,;()]|$)/i.exec(text)?.[1]))) add(stats, 'DEF_INT');
    const punt = /\bpunts?\s+(\d+)\s+(?:yards?|yds?)\b/i.exec(text);
    if (punt && (actor(text.slice(0,punt.index)) || role(/punter/))) { add(stats, 'PUNT'); add(stats, 'PUNT_YDS', Number(punt[1])); }
    if (actor(text.split(/\b(?:field goal|extra point|PAT|kick)\b/i)[0]) || role(/kicker/)) {
      const kick = /field goal/i.test(description) ? 'FG' : /extra point|\bPAT\b/i.test(description) ? 'XP' : null;
      if (kick && /good|made|makes|miss|blocked|failed|no good/i.test(description)) {
        add(stats, `${kick}A`);
        if (!/no good|not good|miss|blocked|failed/i.test(description)) add(stats, `${kick}M`);
      }
    }
  }
  const basketballColumns = [['PTS','PTS'], ['REB','REB'], ['AST','AST'], ['STL','STL'], ['BLK','BLK'], ['FG','FGM','FGA'], ['3PT','3PM','3PA'], ['FT','FTM','FTA'], ['TO','TO'], ['PF','PF']];
  const footballColumns = [
    ['Passing', [['C/ATT','CMP','ATT'], ['YDS','PASS_YDS'], ['TD','PASS_TD'], ['INT','INT']]],
    ['Rushing', [['CAR','CAR'], ['YDS','RUSH_YDS'], ['TD','RUSH_TD']]],
    ['Receiving', [['REC','REC'], ['YDS','REC_YDS'], ['TD','REC_TD']]],
    ['Defense', [['TACK','TACK'], ['SACK','SACK'], ['INT','DEF_INT']]],
    ['Kicking', [['FG','FGM','FGA'], ['XP','XPM','XPA']]],
    ['Punting', [['PUNT','PUNT'], ['YDS','PUNT_YDS']]],
  ];
  function derive(summary, profile, {sport, halves = false}) {
    const plays = rawPlays(summary);
    const match = nameMatcher(profile.athlete, profile.roster || []);
    const periods = new Map();
    const log = [];
    const total = {};
    const supported = ['basketball', 'football'].includes(sport);
    for (const play of plays) {
      const period = Number(play.period?.number || 0);
      const text = play.text || play.shortDescription || '';
      if (!text && !play.type?.text) continue;
      if (period && !periods.has(period)) periods.set(period, {});
      const participants = play.participants || [];
      const selected = participants.filter(p => id(p.athlete) && id(p.athlete) === id(profile.athlete));
      // A named conflicting participant takes precedence over a name-only match.
      const conflict = participants.some(p => id(p.athlete) && id(p.athlete) !== id(profile.athlete) && aliases(p.athlete).some(match));
      const actor = part => !conflict && match(part);
      if (!selected.length && !actor(text)) continue;
      const role = re => selected.some(p => re.test(p.type?.text || p.type?.name || p.type || p.role || ''));
      const stats = {};
      if (sport === 'basketball') basketball(play, actor, stats, selected.length === 1 && participants.length === 1, role);
      if (sport === 'football') football(play, actor, stats, role);
      if (period) for (const [key, value] of Object.entries(stats)) { add(periods.get(period), key, value); add(total, key, value); }
      log.push({period, label: periodLabel(period, halves), clock: play.clock?.displayValue || '', away: play.awayScore, home: play.homeScore, scoring: !!play.scoringPlay, text: text || play.type?.text || ''});
    }
    const columns = sport === 'basketball' ? basketballColumns : footballColumns.flatMap(([group, cols]) => cols.some(col => col.slice(1).some(key => key in total)) ? cols.map(([label,...keys]) => [`${group} ${label}`, ...keys]) : []);
    const rows = [...periods].sort(([a], [b]) => a - b).map(([period, stats]) => ({period, label: periodLabel(period, halves), stats}));
    const clockSeconds = clock => { const parts = clock.split(':').map(Number); return parts.length === 2 ? parts[0] * 60 + parts[1] : Number(clock) || 0; };
    log.reverse().sort((a,b) => b.period - a.period || clockSeconds(a.clock) - clockSeconds(b.clock));
    return {available: supported && periods.size > 0 && Object.keys(total).length > 0, rows, total, columns, log, periods: rows.map(row => ({period:row.period, label:row.label}))};
  }
  function efficiency(groups, sport) {
    const rates = [], splits = [];
    const get = (group, ...labels) => group?.stats.find(s => labels.includes(String(s.label).toUpperCase()))?.value;
    const ratio = (label, numerator, denominator, percent = false, showUnavailable = false) => {
      if (numerator !== null && denominator > 0) rates.push({label, value: (numerator / denominator * (percent ? 100 : 1)).toFixed(1) + (percent ? '%' : '')});
      else if (showUnavailable) rates.push({label, value: '—'});
    };
    if (sport === 'basketball') {
      const group = groups.find(g => g.stats.some(s => s.label === 'PTS'));
      if (!group) return {rates, splits};
      const [fgm, fga] = pair(get(group, 'FG', 'FGM-FGA')), [threeM, threeA] = pair(get(group, '3PT', '3P', '3PM-3PA')), [ftm, fta] = pair(get(group, 'FT', 'FTM-FTA'));
      const pts = number(get(group, 'PTS'));
      ratio('FG%', fgm, fga, true, true); ratio('3P%', threeM, threeA, true, true); ratio('FT%', ftm, fta, true, true);
      ratio('eFG%', fgm !== null && threeM !== null ? fgm + 0.5 * threeM : null, fga, true, true);
      ratio('TS%', pts, fga !== null && fta !== null ? 2 * (fga + 0.44 * fta) : null, true, true);
      if ([pts, fgm, threeM, ftm].every(n => n !== null) && fgm >= threeM && 2 * (fgm - threeM) + 3 * threeM + ftm === pts) {
        for (const [label, value] of [['2PT', 2 * (fgm - threeM)], ['3PT', 3 * threeM], ['FT', ftm]]) splits.push({label, value, percent: pts > 0 ? value / pts * 100 : null});
      }
    } else if (sport === 'football') {
      let totalYards = 0, hasYards = false, missingYards = false;
      for (const [name, label, attempts] of [['passing','Passing','ATT'], ['rushing','Rushing','CAR'], ['receiving','Receiving','REC']]) {
        const group = groups.find(g => g.name === name);
        if (!group) continue;
        const yds = number(get(group, 'YDS')), td = number(get(group, 'TD'));
        const [cmp, att] = pair(get(group, 'C/ATT', 'CMP/ATT'));
        const count = name === 'passing' ? att ?? number(get(group, 'ATT')) : number(get(group, attempts));
        if (name === 'passing') ratio('COMP%', cmp ?? number(get(group, 'CMP', 'C')), count, true);
        ratio(`YDS/${attempts}`, yds, count);
        if (count > 0 || yds || td) {
          if (yds !== null) { totalYards += yds; hasYards = true; } else missingYards = true;
          if (td !== null) splits.push({label: `${label} TD`, value: td});
        }
      }
      if (hasYards || missingYards) rates.push({label: 'Total yards', value: missingYards ? '—' : String(totalYards)});
    }
    return {rates, splits};
  }
  function cell(stats, [, ...keys]) {
    return keys.map(key => stats[key] === null ? '—' : stats[key] ?? 0).join(keys[1] === 'ATT' ? '/' : '-');
  }
  return {rawPlays, playerProfile, periodLabel, derive, efficiency, cell};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = PlayerBreakdown;
