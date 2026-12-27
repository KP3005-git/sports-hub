# Picks loading in game details

[Game details](../index.html) reads Picks Desk and Social independently. `openGame` starts the throttled sheet sync before drawing Picks Desk. Cached recommendations and game-level no-bet passes display immediately. When neither is available, `refreshGamePicks` replaces the loading status after sync, including on an empty read or a failure.

Picks Desk shows loading only while a sheet is configured and `DATA.sheetSync` is unset. Both successful and failed reads set it. During later syncs, game details keep showing the previous picks, passes, empty message, or error hint.

`loadGameSocial` reuses the modal’s Social Picks read and the existing section across score refreshes. An empty or failed Social read clears the section. Bets and Picks Desk records defer their empty rows behind the sync bar on a first read without cached data and keep those rows visible during later syncs.

The [regression tests](../tests/picks-loading.test.cjs) hold the two sheet responses independently. See the [390px screenshots](../docs/screenshots/picks-loading/).
