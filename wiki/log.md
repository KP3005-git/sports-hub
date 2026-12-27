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
