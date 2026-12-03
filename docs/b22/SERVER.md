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
Env: `PORT` (2567), `KYNT_DATA` (path of the results JSON, e.g. `/data/results.json`), `KYNT_ORIGINS` (comma list of allowed browser origins), `KYNT_MAX_ROOMS` (100). Node >= 20.19 (22 tested). Health: `GET /health`. Boards: `GET /leaderboard?mode=classic&party=2&limit=20&offset=0`.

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
`KYNT_DATA` is one JSON file written atomically (tmp + rename). Back it up by copying it. Retention: capped at 5000 entries (lowest scores evicted). Results are recorded once per run id (reconnects and restarts cannot double-record).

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

Known limits: one server process (rooms are memory only and vanish on restart), no spectators, no matchmaking beyond a shared code, no text or voice chat, and the free-tier sleep caveats above apply. Not load-tested beyond the unit and two-browser tests.

