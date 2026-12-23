# LoopBadger

[Play the public beta](https://slopcade.agnostify.com/?src=github) · [Get the editable starter](public/orbit-skip.html)

You can play without an account. In this version, Vercel deployments pause new accounts, game submissions and comments. Existing players can log in. Anyone can use Report to find removal instructions. The creation steps below describe local play.

LoopBadger is a free, open-source arcade built with Next.js, React and TypeScript. Players can try six original starter games, find creators by handle, like games and post comments, named threads and replies. Creators earn 100 XP per visible game and 10 XP per current like on it. A hidden game temporarily contributes no XP. Every 200 XP unlocks another level.

## Discover games

Find a game in Retro arcade, Immersive or 3D worlds. Tap the maker’s name on a featured game to find the original site, source and code license. Choose a category when sharing your own game, or leave it blank to list it in All.

Discover (For You) only shows games that work on desktop and mobile. Test touch controls on a phone first. Players can still find desktop-only games in Browse or open a direct link. To update support, open your game and choose Change devices. Studio games work on desktop and mobile.

The [featured projects](app/picks.json) open on their creators’ sites. Their code licenses apply to the linked projects. See [cover credits](public/picks/credits.txt) for the project screenshots and their license notices.

The newest featured games were built mostly with AI models and released in December 2026. Each credits the maker and the tools they named. Most have no public code license, so LoopBadger links to the maker’s site and uses original illustrated covers. CRITTERZ by OpenAI is a 1.8 GB download for Mac or Windows. The others play in a browser. Existing databases add this batch once, so a moderator can still remove a game for good.

## Run locally

Use Node.js 22.13 or newer and npm. From the repository root, run

```bash
npm ci
npm run dev
```

Open http://127.0.0.1:3218 and choose Sign up. Accounts use a handle and password. No email service or cloud account is needed for local play. Keep the database directory private. It contains account records, sessions, posts and games. Back up the entire directory with the server stopped.

## Test the submission controls

Use a disposable data directory and restart the server between modes. Set `SLOPCADE_PAUSED=1` to test the pause. It takes priority over all other modes. Vercel deployments with the system variable `VERCEL` set always pause. Set the pause explicitly on any other public host.

For a private test only, set `SLOPCADE_REHEARSAL=1` with the pause off. Signup, publishing and comments then require agreement to the current draft terms. The app saves the action, item, account, revision and time together with the accepted submission. Change the revision in `app/policy.ts` whenever the terms change and retain each version. This checkbox records a declaration. It cannot verify age or ownership. Without either flag, local development keeps the original open workflow.

After building, run `node test-safeguards.mjs` to test both modes against temporary SQLite and PostgreSQL databases.

Studio exports use the .loopbadger.json extension. You can still open older Studio files. The file format and scoring messages stay compatible with earlier players.

## Make a game

Choose Add game, then Studio. Studio lets you pick one of six worlds, jump, dodge or catch mechanics and five starting speeds. Try Preview before publishing. To enable AI in Studio, run Ollama on the same machine and set BITCADE_MODEL to an installed model name before starting the app. The local model translates the prompt into editable settings, title and instructions. It does not write or execute arbitrary code. Without a model the manual editor still works.

## Upload a game or share a link

Choose Add game and paste an HTTPS game or store link. Check the destination and edit the suggested title. Add a description and choose Publish game when ready.

For a file, choose Upload and drop in a self-contained HTML file or a ZIP. The ZIP needs one index.html, either at the top level or inside a folder. Include the scripts, styles, images, fonts and sounds it references directly. Canvas games can load bundled sprites and sounds with relative image or audio paths. LoopBadger packs these files into one HTML page in your browser. The archive, extracted contents and finished page must each fit in 1 MB (1,000,000 bytes). A ZIP can have up to 128 entries.

Choose Preview to play before publishing. Games run in an isolated frame with restricted network and storage access. Use Link for larger exports, WebAssembly, ZIPs that use fetch, XMLHttpRequest or dynamic imports, or games on a store. Players see the destination first and choose whether to open it in another tab. LoopBadger scores and duels work only inside the arcade.

You can add a JPG, PNG or WebP cover up to 10 MB or shuffle the supplied artwork. The preview shows the center crop. The cover appears in the arcade. It leaves the uploaded game unchanged. Only share work that you have the right to publish.

The leaderboard counts distinct signed-in accounts that launched each game over the past seven days. For external games it counts signed-in visitors who open the link. Guests can play. Ties use likes, then the oldest game. On Discover, swipe up, scroll or use the arrow buttons to switch games. Play now starts the selected game. Swiping past a game does not count as a play. Copy game link opens that game for the next player to start when ready. Browse has search, the jam and the full catalog.

## Play a friend

Sign in, open a 1v1 game and choose Play a friend. Create a room and share its link or eight-character code. Your friend signs in and joins from the same game. The host starts the countdown.

You have 60 seconds to set your best score. Retry as often as the game allows. Studio players face the same obstacle sequence. Scores update every two seconds. Reopen the link to rejoin. If a guest leaves before the countdown, another can join. Rooms expire after ten minutes.

Creators can switch duels and leaderboards on separately before or after publishing. Studio enables both. HTML uploads default to both off unless the editor detects the scoring line. Guests can play solo and view the top ten. Sign in to save scores. Weekly records reset on Monday at 00:00 UTC. All-time records stay. Games report their own points, so keep competitions casual.

### Connect HTML scoring

Add this line when points change. Replace the last `score` with your variable.

```js
parent.postMessage({ type: "bitcade:score", score: score }, "*")
```

Send whole numbers from 0 to 999,999,999. Higher wins. Check Preview for your score before publishing. See [Orbit Skip](public/orbit-skip.html). Duels share scores and a timer. Each browser runs its own game.

## Test and contribute

```bash
npm run check
npm run build
npx playwright install chromium
npm test
```

Run `node test-collection.mjs` after building to check the category filters, creator credits, and database upgrade on local SQLite and Postgres. The upgrade adds game_categories and a one-time marker. It reuses matching listings and adds no creator accounts or release records. Older test fixtures use BITCADE_TEST_STARTERS=1 to keep the starter IDs unchanged. This setting has no effect on Vercel.

Run `node test-discovery.mjs` after building to check the feed, game sharing and creator flow against a temporary local database.

After building, run `node test-upload.mjs` for ZIP, cover, link and publish tests on SQLite. To exercise PostgreSQL and the isolated player locally, rebuild with `NEXT_PUBLIC_PLAYER_ORIGIN=https://bitcade-cartridge.vercel.app` and run `node test-upload.mjs --postgres`. It routes the two hostnames to local files and an isolated test server. This run needs Docker with the local `postgres:16-alpine` image and does not pull an image. Rebuild without that setting for the regular local tests.

Run `node test-multiplayer.mjs` to test a local two-browser HTML duel. Run `node test-multiplayer.mjs --postgres` for the Studio version using a disposable local PostgreSQL 16 database. The second command requires running Docker and a local `postgres:16-alpine` image. It does not pull an image. Add `--full` to play out the full clock. Both commands test an upgrade from the prior schema and use only test accounts.

The main arcade tests run a production server on port 3237 with a separate database under test-results. Set BITCADE_MODEL to include an actual local generation in the test. Run node art.mjs to regenerate the pixel art. Include a regression test for fixes and desktop and mobile screenshots for interface changes.

## Hosting

The default local installation stores its SQLite database in BITCADE_DATA. The hosted app uses a dedicated Postgres database with a pooled DATABASE_URL. To exercise the server adapter locally without external services, run `node test-postgres.mjs` after a local build. The test starts temporary Postgres on loopback port 5459. Avoid production data in tests.

On Vercel select Node 22, Next.js and a connection to an empty, dedicated Neon database. The first request initializes the tables. Configure a separate static site from the cartridge directory for uploaded games. Before deploying a fork, replace the app origin in cartridge/index.html and cartridge/vercel.json and set NEXT_PUBLIC_PLAYER_ORIGIN to your own separate HTTPS player origin at build time. The hosted player loads a single public HTML file inside a sandbox. Only play uploads you trust. Never enter personal data in the game frame.

Hosted HTML uploads require a configured player. The production deployment disables the local model. Self-hosters can run Studio without an AI key. Sample game code and artwork are in public and art.mjs. Do not include private data or credentials in your game.

## Account email

Email is optional. Enable it by configuring RESEND_API_KEY on the server and changing the sender in app/api/mail.ts to an address on a verified domain you control. Never put the key in source, browser code or a public environment variable. The production deployment sends only verification and password reset codes. A user can add their email from the profile later. Only a verified address can be used to log in or recover a password. A successful reset signs the player out everywhere.

Codes expire after ten minutes and allow five attempts. A second send to the same address for the same purpose must wait a minute. Each account gets up to three sends per purpose per UTC day. The app allows up to 70 verification emails and 80 total attempts per UTC day to leave room on a shared sender. Other apps may consume that allowance first. A provider outage or quota limit leaves handle signup and login available.

After a local build run `node test-launch.mjs --load` and `node test-launch.mjs --postgres --load`. These use an isolated test inbox and database on loopback. Neither sends real mail. Each starts 1,000 guest workflows together and checks the content of each response. The SQLite run fetches the HTML file for each start. Add `--cold` to include a new page-data request per player. The Postgres rehearsal loads a Studio game without a public file host. Build with NEXT_PUBLIC_PLAYER_ORIGIN set to exercise Postgres with real HTML files instead. These tests measure local launch capacity, not the production network or simultaneous browser rendering.

## License

The code and original starter art are MIT licensed. Uploaded games remain their creators' work. Third-party games, artwork and dependencies retain their own licenses. See the [software and font notices](public/notices.txt) and [cover credits](public/picks/credits.txt).

## Studio beta rehearsal

Use a fresh data directory for shared tests. After building, run the following from the project root.

```bash
BITCADE_BETA=1 BITCADE_DATA=data/beta npm start
```

This restricted rehearsal accepts Studio games and exported LoopBadger files. It disables local AI generation and HTML uploads and excludes existing HTML games from browsing, gameplay and rankings. Setting an HTTPS BITCADE_ORIGIN also enables beta mode. Use BITCADE_BETA=1 explicitly for local rehearsals. Keep the normal local arcade on a separate database.

Per minute, login limits are five signup attempts and twenty login attempts per source. Each signed-in account gets three publication attempts and twenty attempts each for posts, reports and likes. These limits suit small tests. They do not replace traffic controls at the hosting layer.

Run the beta test with a separate, automatically created test database.

```bash
BITCADE_BETA=1 npm test
```

### Moderating reports

A signed-in player can report a creator game or a discussion post. Review reports from the host using the same BITCADE_DATA directory as the server.

```bash
BITCADE_DATA=data/beta node moderate.mjs list
```

The queue groups reports by game and post. Treat all displayed titles and messages as untrusted player content. Use the game and post numbers from that list. Post zero means the whole creator game. For example, these commands hide and then restore thread 12 and its replies on game 7.

```bash
BITCADE_DATA=data/beta node moderate.mjs hide 7 12
BITCADE_DATA=data/beta node moderate.mjs restore 7 12
```

Moderation changes appear on the next page load. A previously requested public game file can stay on Vercel’s edge for up to ten seconds. Hiding preserves content. The dismiss command clears reports for that item without changing visibility. Check the queue regularly during a test.

### Operating the beta

The operator can run `node moderate.mjs list` or `node moderate.mjs metrics` against Postgres in an authorized environment with BITCADE_POSTGRES=1 and a server-side DATABASE_URL. The metrics report groups signup sources, visible publications and unique file uploaders. It excludes the starter account bitcade_jam and the reserved mail test account bitcade_mail_qa. No tracking pixel or third-party advertising cookie is required.

Before a larger rollout, test database recovery and staff the report queue. The catalog still returns all visible game metadata. Paginate it as the number of games grows. A play downloads the game once and the game loop stays on the device. Simultaneous public reads can share a database query. The uploaded file has a dedicated public route with a ten-second cache on Vercel. Personalized responses are never cached.
