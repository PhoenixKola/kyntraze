# Self-hosting the KYNTRAZE co-op server

The owner runs the official server on a free Render Web Service: `wss://kyntraze.onrender.com` (root WebSocket endpoint, `/health` for the health check; the HTTP root returns 404 on purpose). It is the default in the Online lobby and in the desktop app (`src/net/defaultServer.ts`, override with `VITE_KYNT_SERVER`).
Render settings: build `npm ci --include=dev && npx esbuild src/server/main.ts --bundle --platform=node --format=esm --outfile=dist-server/server.mjs`, start `node dist-server/server.mjs`, health check `/health`, `NODE_VERSION=22`, `KYNT_MAX_ROOMS=5`, `ELECTRON_SKIP_BINARY_DOWNLOAD=1`.
Free-tier caveats: the instance sleeps when idle and can take a minute or more to wake (the lobby says so and waits up to 2 minutes); without `KYNT_DATA` and a persistent disk the leaderboard is lost on every restart. Neither affects co-op itself. Set `KYNT_ORIGINS` to the exact Vercel origin (and the desktop origin if you restrict it) rather than a wildcard.

## Run locally (development)
```
npx vite-node src/server/main.ts          # ws://127.0.0.1:2567
curl http://127.0.0.1:2567/health
```
In the game: Mode Select -> ONLINE CO-OP -> server `ws://127.0.0.1:2567` (plain ws is accepted for loopback only).

## Build for deployment
```
npx esbuild src/server/main.ts --bundle --platform=node --format=esm --outfile=dist-server/server.mjs
node dist-server/server.mjs
```
Env: `PORT` (2567), `KYNT_DATA` (path of the results JSON, e.g. `/data/results.json`), `KYNT_ORIGINS` (comma list of allowed browser origins), `KYNT_MAX_ROOMS` (100), `KYNT_MAX_CONNS` (400), `KYNT_TRUST_PROXY=1` behind a proxy such as Render (the Rush endpoint, like every other mode, caps connections per address at 10, closes a socket that sends no hello within 10 s, locks an address out of joining for 2 minutes after 6 wrong codes in a minute, and closes a lobby nobody has spoken in for 15 minutes). Node >= 20.19 (22 tested). Health: `GET /health`. Boards: `GET /leaderboard?mode=classic&party=2&limit=20&offset=0`.

## TLS / wss (required in production)
The server speaks plain WebSocket. Put it behind a TLS-terminating reverse proxy and publish `wss://`. Caddy example:
```
play.example.com {
  reverse_proxy 127.0.0.1:2567
}
```
nginx: `proxy_pass http://127.0.0.1:2567; proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade"; proxy_read_timeout 3600s;`

## Security model
Clients send input and choices only (`src/net/protocol.ts`: strict parser, 2 KB cap, numeric ranges, enums). Damage, health, XP, offers, results and RNG are server-side. Per-socket rate limit (140 msg/s, burst 200). Reconnect tokens are random 24-byte values bound to a slot. Wrong protocol version is refused with "Update required". No secrets ship in the client. Logs contain no IPs or emails; the leaderboard stores only the display names players typed.

## Storage / backup
`KYNT_DATA` is one JSON file written atomically (tmp + rename). Back it up by copying it. Retention: capped at 5000 entries (lowest scores evicted). If the file cannot be read at start (cut off or hand-edited badly), the server first copies it to `<path>.corrupt-<time>` and then starts an empty board; if even the copy fails, it leaves the file alone and keeps results in memory only. Results are recorded once per run id (reconnects and restarts cannot double-record).

## Stopping and restarting
On SIGTERM or SIGINT (what Render sends on a redeploy) every player in every game is told "The server is restarting for an update", then the process ends a second later. Running games are lost: rooms live in memory. If the port is already taken the process prints why and exits with code 1.

## Desktop (Electron)
The packaged app allows exactly one configured server: set it in the Online lobby (stored in `userData/b22-net.json`) or via `KYNT_SERVER_URL`. Only `wss://host` (or `ws://` to loopback) is accepted; CSP `connect-src` and the request filter are widened for that single origin and nothing else. Offline solo play requests no network.

## Fracture Legends online duels (B51)
**On the official Render server:** Legends is served by the same service, at `wss://kyntraze.onrender.com/legends`, and it is the default server in the Legends online lobby. After pushing, let Render redeploy, and set the environment variable `KYNT_TRUST_PROXY=1` there (Render sits behind a proxy; without it every player looks like one address and the per-address connection cap and join-code lockout would apply to everyone together). `KYNT_ORIGINS` is shared with Rush: if you restrict origins, list the page that hosts the game. The free instance sleeps, so the first connection can take up to two minutes; the lobby says so and waits.

The same process also serves one-against-one friend duels for Fracture Legends at the `/legends` path. Rush keeps every other path.
```
npm run server                                  # or: npx vite-node src/server/main.ts
curl http://127.0.0.1:2567/legends/health
```
In the game: Fracture Legends -> ONLINE FRIEND DUELS -> server `ws://127.0.0.1:2567/legends` (plain ws only to loopback or a private address; anything public must be `wss://`). One player hosts a table and shares the 6-character code, the other joins with it. Both must run the same game version (the server compares a content hash of protocol, rules and card ids and refuses a mismatch).

Environment (all optional): `KYNT_LEGENDS=0` turns Legends off, `KYNT_ORIGINS` (shared with Rush; with none set any browser origin is accepted, exactly like Rush co-op on the same service, so the official site connects; a list is exact and replaces that; clients with no Origin header, such as scripts, are allowed), `KYNT_TRUST_PROXY=1` reads the client address from `X-Forwarded-For` when behind your own proxy, `KYNT_LG_MAX_ROOMS`. `KYNT_LG_MAIN_MS`, `KYNT_LG_BLOCK_MS`, `KYNT_LG_MULL_MS`, `KYNT_LG_GRACE_MS` (at least 1000) exist only so tests can shorten the clock.

What the server owns: the match (the deterministic engine), both shuffles (crypto randomness), the clock and every result. A client sends typed intents with a request id and the revision it saw; the seat comes from the connection, never from the message. A stale, duplicate, illegal or out-of-turn intent is rejected and changes nothing. Each seat only ever receives its own view: the opponent's hand, deck order and draw or burn identities are never in a frame (the tests scan raw frames for this).

Clock: 30 s per decision (45 s for the opening hand). A timeout passes, declines to block or keeps the hand; it never plays a card. Three timeouts in a row forfeit (`timeout`). A dropped connection pauses the clock for up to 90 s, once per seat; both seats gone past that cancels the duel with no winner (`abandoned`). Leaving mid-duel forfeits (`left`).

Limits: frames above 8 KB are refused, one token bucket per connection, a per-address connection cap, a per-address lockout after repeated wrong join codes, a maximum number of rooms, a hello timeout, a room reaper and expiring opaque reconnect tokens. Results are a local, unranked note on each client; there is no account, ranking, chat or storage on the server.

Known limits: one server process (rooms are memory only and vanish on restart, see "Stopping and restarting"), no spectators, no matchmaking beyond a shared code, no text or voice chat, and the free-tier sleep caveats above apply. Not load-tested beyond the unit and two-browser tests.


## Fracture Convergence online tables (B60)

The same process serves private tables of up to eight players for Fracture Convergence at `/convergence` (Rush keeps `/`, Legends keeps `/legends`). The official default is `wss://kyntraze.onrender.com/convergence`; locally it is `ws://127.0.0.1:2567/convergence`. **Production is not verified by this batch:** after pushing, redeploy the Render service (Manual Deploy -> Deploy latest commit), wait for it to wake, then check `https://kyntraze.onrender.com/convergence/health` shows `"enabled":true` and a `hash` equal to the one printed by a local `curl http://127.0.0.1:2567/convergence/health`.

```
npm run server
curl http://127.0.0.1:2567/convergence/health
```

Environment (all optional): `KYNT_CONVERGENCE=0` keeps the path but answers every client with a plain "switched off" error. `KYNT_CV_MAX_ROOMS` (default 40) and `KYNT_CV_MAX_CONNS` (default 400) are separate from Rush and Legends. `KYNT_ORIGINS` and `KYNT_TRUST_PROXY=1` are shared with the other modes: behind Render's proxy set `KYNT_TRUST_PROXY=1` so per-address caps and lockouts use `X-Forwarded-For`; never set it on a server that is reachable directly. Test-only clock overrides (each at least 1000 ms): `KYNT_CV_PREP_FIRST_MS`, `KYNT_CV_PREP_MS`, `KYNT_CV_GRACE_MS`, `KYNT_CV_RESULTS_MS`, `KYNT_CV_SETTLE_MS`. Do not set them in production. TLS is terminated by the proxy, exactly as for the other modes.

What the server owns: the seed, the shared unit pool, every shop, the clocks, the bots and the results. A client sends typed intents (buy, sell, place, equip, reroll, level, lock, choose, ready) with a request id and the revision it saw; the server validates each against the live state and replies per seat. Nobody receives another player's shop, bench, Aether or the seed. The handshake carries a content hash of the rules, AI, tournament format and the whole content pool: two builds that disagree cannot sit at one table. Battles are replayed on each client and checked against the server's hash.

Clocks: 45 s for the first planning phase, 30 s afterwards, fights capped at 33 s, results 6 s. Two empty planning phases in a row, or a connection that stays gone longer than 90 s, hand the seat to a bot; a returning player resumes at the next planning phase. Leaving gives the seat to a bot for good. When every human is gone for two minutes the table is abandoned. Reconnect tokens rotate on each resume and live ten minutes after the connection drops.

Friend results: a finished table gives each player a match id and an HMAC receipt, saved on that device as a private, unranked note. There is no leaderboard, no badge or unlock progress and no cloud save from friend tables, and `?unlock=all` uses its own save and gives no online advantage.

Limits and known risks: one server process, so rooms live in memory and vanish on restart (players see a plain "table closed" message); no spectators, chat or matchmaking beyond a shared code; frames above 1 KB are refused; one token bucket per connection; a per-address connection cap and a code-guess lockout; a hello timeout. The 32-bit match seed is never sent, but it could in principle be brute-forced offline by a determined player who has captured several full fights, so this is a friendly-table design, not a ranked-play design. Measured load (4 tables, 14 humans, 23 rounds each) is in `docs/project/B60-metrics.json`: server CPU about 42% of wall time on one core, tick p95 about 1 ms, peak memory 153 MB, largest frame 15 KB.
