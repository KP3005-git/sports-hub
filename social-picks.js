const SocialPicks = (() => {
  function parse(rows) {
    const picks = new Map();
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const text = key => String(row[key] ?? '').trim();
      const id = text('id'), match = /^(court|blitz)-social-(\d{4}-\d{2}-\d{2})-\d+$/i.exec(id);
      const result = text('result').toLowerCase(), selection = text('selectionname') || text('selectionName');
      if (!match || !selection || !['','won','lost','push'].includes(result)) continue;
      let href = '';
      try {
        const url = new URL(text('source_url'));
        if (['https:', 'http:'].includes(url.protocol)) href = url.href;
      } catch {}
      picks.set(id, {date: text('date') || match[2], analyst: match[1].toLowerCase() === 'court' ? 'Court' : 'BLITZ',
        selection, result, eventId:text('eventid') || text('eventId'), game:text('game'), market:text('market'), line:text('line'), odds:text('odds'),
        platform:text('source_platform'), source:text('source_name'), href, claim:text('source_claim'),
        why:text('why_chosen'), take:text('analyst_take') || text('court_take')});
    }
    return [...picks.values()].sort((a,b) => b.date.localeCompare(a.date));
  }

  function record(picks) {
    const counts = {won:0, lost:0, push:0};
    for (const pick of picks) if (pick.result) counts[pick.result]++;
    const decisions = counts.won + counts.lost;
    return {...counts, pct: decisions ? Math.round(100 * counts.won / decisions) + '%' : '—'};
  }

  function card(p, esc, details = false) {
    const source = esc([p.platform,p.source].filter(Boolean).join(' · ') || 'Source');
    const link = p.href ? '<a class="badge" href="' + esc(p.href) + '" target="_blank" rel="noopener noreferrer">' + source + ' ↗</a>' : details ? '<span class="badge">' + source + '</span>' : source;
    const quote = (label, value) => value ? '<p><b>' + label + '</b> ' + esc(value) + '</p>' : '';
    const odds = Number(p.odds) > 0 ? '+' + Number(p.odds) : p.odds;
    const heading = details ? 'h4' : 'h3';
    return '<article class="panel"><div class="ptop"><b>' + esc(p.analyst) + '</b><span class="badge">' +
      esc(p.result || 'Pending') + '</span></div><' + heading + '>' + esc(p.selection) + '</' + heading + '><p>' +
      (details ? [p.market,p.line,odds] : [p.date,p.game,p.market,p.line,odds]).filter(Boolean).map(esc).join(' · ') + '</p>' + link +
      (details ? '' : quote('Source claim',p.claim)) + quote('Why chosen',p.why) + quote('Analyst take',p.take) + '</article>';
  }

  function renderGame(rows, gameId, esc) {
    if (gameId == null || String(gameId).trim() === '') return '';
    const picks = parse(rows).filter(p => p.eventId && p.eventId === String(gameId));
    if (!picks.length) return '';
    return '<section class="gd-social" aria-labelledby="gdsocial-heading"><h3 id="gdsocial-heading">' +
      '<span class="badge"><span aria-hidden="true">◎</span> Social</span></h3>' +
      picks.map(p => card(p, esc, true)).join('') + '</section>';
  }

  function render(rows, esc) {
    const picks = parse(rows);
    if (!picks.length) return '<section class="panel">No community picks yet. Court and BLITZ picks will appear here.</section>';
    const graded = picks.filter(p => p.result);
    const score = list => {
      const r = record(list);
      return r.won + '–' + r.lost + '–' + r.push + ' · ' + r.pct;
    };
    const groups = (list, key) => {
      const map = new Map();
      for (const item of list) {
        const name = item[key] || 'Unknown';
        if (!map.has(name)) map.set(name, []);
        map.get(name).push(item);
      }
      return [...map];
    };
    const breakdown = (caption, key) => {
      let grouped = groups(graded,key).sort((a,b) => b[1].length - a[1].length);
      if (key === 'analyst') grouped = ['Court','BLITZ'].map(name => [name, graded.filter(p => p.analyst === name)]);
      if (key === 'source') grouped = grouped.slice(0,5);
      return grouped.length ? '<h3>' + caption + '</h3>' + grouped.map(([name,list]) =>
        '<div class="ptop"><span>' + esc(name) + '</span><b>' + score(list) + '</b></div>').join('') : '';
    };
    const pending = picks.filter(p => !p.result);
    return '<section class="panel"><h2>Social record</h2><p>W–L–P · Win percentage</p><b>Overall · ' +
      score(graded) + '</b>' + breakdown('By analyst','analyst') + breakdown('By platform','platform') +
      breakdown('Top sources','source') + '</section>' + (pending.length ? '<h2>Pending</h2>' + pending.map(p => card(p, esc)).join('') : '') +
      groups(graded,'date').map(([date,list]) => '<h2>' + esc(date) + '</h2>' + list.map(p => card(p, esc)).join('')).join('');
  }
  return {parse, record, render, renderGame};
})();
if (typeof module !== 'undefined') module.exports = SocialPicks;
