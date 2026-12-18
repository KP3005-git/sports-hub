# Player game breakdown

Game detail player rows open a native modal with the selected athlete's game stats, period breakdown, and filterable play log. The modal takes a snapshot of the latest summary when opened. It can be dismissed with Escape, the close button, or the backdrop.

- [Game detail UI](../index.html) renders the tables, glass sheet, and filters.
- [Player breakdown helper](../player-breakdown.js) reads raw ESPN summary plays and football drive plays, deduplicates by play ID, prefers participant IDs, and uses bounded, unambiguous name matches for text-only records. Period totals reflect identifiable actions, and may differ from the official box score. Efficiency is calculated from the official game stats.
- Supported league feeds are NBA, men's college basketball, NFL, and college football. College basketball uses halves, while the other feeds use quarters. Overtime is labeled separately.
- Missing or unrecognized play data leaves the full player box score and available efficiency metrics accessible.
- [Unit tests](../tests/player-breakdown.test.cjs) and [interaction tests](../tests/player-breakdown-ui.test.cjs) cover calculations, filtering, dismissal, and phone-width containment.

See the [wiki index](index.md) for project context.
