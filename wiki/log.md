# Sports Hub wiki — log

Append-only. Newest entries go at the bottom. Format: `## [YYYY-MM-DD] <operation> | <title>`.

## [2026-12-17] ingest | Wiki created

- Created `wiki/index.md` and `wiki/log.md`, and added the wiki schema to `AGENTS.md`, following Karpathy's LLM Wiki pattern.
- Installed all 27 stable Matt Pocock skills (engineering and productivity) in `.agents/skills/` and `.cursor/skills/`, keeping the repo's `pr` rule (phone-width screenshots, agents never merge).

## [2026-12-18] ingest | Player game breakdown

- Added the player game breakdown modal and documented ESPN play attribution, supported leagues, and missing-feed behavior in [player-game-breakdown.md](player-game-breakdown.md).

## [2026-12-27] ingest | Picks loading states (#96)

- Documented [Picks Desk and Social loading](picks-loading.md) and the first sync on Bets and Picks Desk records. The initial render treated a cache miss as an empty result. Delayed sheet fixtures now check the interval before responses arrive.

## [2026-12-27] fix | Keep Picks Desk results visible during re-syncs (#96)

- [Picks Desk](picks-loading.md) treated every active sheet read as an initial load. It now checks for a completed sync, including a failure. The regression tests hold a second sync open across game details, Social, Bets, and Picks Desk records.

## [2026-12-30] feature | Live College Football Playoff picture (#98)

- Added the [2026–27 CFP bracket](cfp.md) to the CFB Playoff picture with live scores, advancement, game details and collapsible committee rankings. Documented the verified bowl paths and saved [phone and desktop screenshots](../docs/screenshots/cfp-live/).

## [2026-12-30] fix | CFP kickoff refresh and scoreboard fallback (#98)

- The [CFP view](cfp.md) now schedules the next kickoff and limits retries for delayed ESPN status updates. An initial scoreboard failure shows the committee projection with a warning and Retry when rankings are available. Added 390px tests for both paths.

## [2026-12-30] feature | Animated CFP bracket (#98, PR #99)

- Replaced the live [CFP](cfp.md) round picker with four connected columns and phone snap scrolling. Updated the ESPN fixture at Fiesta Bowl halftime. Added tests for connector geometry, live updates, focus, scrolling and reduced motion. Saved [review screenshots and a load clip](../docs/screenshots/cfp-live/v2/).
