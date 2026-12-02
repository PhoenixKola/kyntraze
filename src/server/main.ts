import { startServer } from './index';
const port = Number(process.env.PORT) || 2567, origins = (process.env.KYNT_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);
/** Test-only clock overrides for the Legends friend-duel module (milliseconds, at least 1000). The shipped defaults are 30 s, 45 s opening hand and a 90 s reconnect grace. */
const ms = (name: string) => { const n = Number(process.env[name]); return Number.isFinite(n) && n >= 1000 ? n : undefined; };
const clock = { main: ms('KYNT_LG_MAIN_MS'), block: ms('KYNT_LG_BLOCK_MS'), mulligan: ms('KYNT_LG_MULL_MS'), grace: ms('KYNT_LG_GRACE_MS') };
const set = Object.fromEntries(Object.entries(clock).filter(([, v]) => v !== undefined));
startServer({ port, dataFile: process.env.KYNT_DATA ?? null, origins, maxRooms: Number(process.env.KYNT_MAX_ROOMS) || 100, legends: process.env.KYNT_LEGENDS === '0' ? false : { origins, trustProxy: process.env.KYNT_TRUST_PROXY === '1', clock: set, maxRooms: Number(process.env.KYNT_LG_MAX_ROOMS) || undefined } }).then(s => console.log(`kyntraze server listening on :${s.port} (ws; terminate TLS in a reverse proxy for wss) - Rush at /, Fracture Legends at /legends${process.env.KYNT_LEGENDS === '0' ? ' (disabled)' : ''}`));
