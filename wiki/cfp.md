# College Football Playoff picture

[College Football → Playoff picture](../index.html) shows the 2026–27 field on one tournament board. The four columns run left to right. Phones snap horizontally to each round, starting at the live round, next scheduled round, or championship after the last final. Each game opens game details. Final committee rankings expand below the board.

- [ESPN postseason scoreboard](https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?groups=80&seasontype=3&dates=2026&limit=300) supplies the games. ESPN rejected the cross-year date range with HTTP 400. The app filters the season locally by date and competition notes. An empty CFP field uses the existing projection.
- [ESPN rankings](https://site.api.espn.com/apis/site/v2/sports/football/college-football/rankings) supplies CFP Seedings. The scoreboard’s curated rank is the backup for seeds 1–12. The committee poll ranks USC 12th while Boise State holds seed 12.
- Peach and Rose feed Orange. Fiesta and Cotton feed Sugar. ESPN team assignments take priority as winners advance. [Official 2026–27 bracket](https://collegefootballplayoff.com/documents/download/2026/12/19/2027_CFP_Bracket_Horizontal_2026-1218.pdf)
- Each destination row references its feeder’s ESPN event ID. The CFP board measures the game and row positions on resize and draws SVG connectors. The four bye teams start in the quarterfinals.
- ESPN’s halftime and end-of-period text replaces the stopped clock. Live refresh keeps the round columns and game buttons mounted to preserve scroll, focus and expanded rankings. Reduced motion disables the entrance, live pulse, shimmer, score and advancement animations.
- If the first scoreboard request fails and committee rankings are available, the projection includes a live data warning and a Retry button. If only rankings fail, the bracket still uses scoreboard seeds.
- The view checks 20 seconds after the next kickoff. If ESPN still lists the game as scheduled, it retries every 30 seconds for up to two minutes after kickoff. It then waits for the next scheduled game.
- While a CFP game is live, the view requests fresh scores every 30 seconds and retains the last bracket on a failed or incomplete refresh. Leaving the view clears the timer.

[Unit tests](../tests/cfp.test.cjs) use trimmed Dec 30 ESPN [scoreboard](../tests/fixtures/cfp-season.json) and [rankings](../tests/fixtures/cfp-rankings.json) responses. The 9:19 p.m. ET sample shows Utah 7, Miami 10 at halftime in the Fiesta Bowl. Tests mark synthetic changes to status, scores and later results. See [phone tests](../tests/phone-390.test.cjs) and [screenshots](../docs/screenshots/cfp-live/v2/) and the [load animation](../docs/screenshots/cfp-live/v2/bracket-load.mp4).
