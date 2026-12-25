import { installProcessGuard } from './guard';
import { LOCAL_SERVER_PORT } from '../net/config';
import { startServer } from './index';
installProcessGuard();
const port = Number(process.env.PORT) || LOCAL_SERVER_PORT,
  origins = (process.env.KYNT_ORIGINS ?? '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
/** Test-only clock overrides for the Legends friend-duel module (milliseconds, at least 1000). The shipped defaults are 30 s, 45 s opening hand and a 90 s reconnect grace. */
const ms = (name: string) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= 1000 ? n : undefined;
};
const clock = {
  main: ms('KYNT_LG_MAIN_MS'),
  block: ms('KYNT_LG_BLOCK_MS'),
  mulligan: ms('KYNT_LG_MULL_MS'),
  grace: ms('KYNT_LG_GRACE_MS'),
};
const set = Object.fromEntries(Object.entries(clock).filter(([, v]) => v !== undefined));
/** Test-only Convergence clock overrides (milliseconds). Shipped defaults: 45 s first prep, 30 s prep, 90 s reconnect grace. */
const cvClock = Object.fromEntries(
  Object.entries({
    prepFirst: ms('KYNT_CV_PREP_FIRST_MS'),
    prep: ms('KYNT_CV_PREP_MS'),
    grace: ms('KYNT_CV_GRACE_MS'),
    results: ms('KYNT_CV_RESULTS_MS'),
    settle: ms('KYNT_CV_SETTLE_MS'),
  }).filter(([, v]) => v !== undefined),
);
const trustProxy = process.env.KYNT_TRUST_PROXY === '1';
startServer({
  port,
  arena: process.env.KYNT_ARENA === '0' ? false : { origins, trustProxy, maxRooms: Number(process.env.KYNT_AR_MAX_ROOMS) || undefined },
  dataFile: process.env.KYNT_DATA ?? null,
  origins,
  trustProxy,
  maxRooms: Number(process.env.KYNT_MAX_ROOMS) || 100,
  maxConns: Number(process.env.KYNT_MAX_CONNS) || undefined,
  beasts: process.env.KYNT_BEASTS === '0' ? false : { origins, trustProxy },
  convergence:
    process.env.KYNT_CONVERGENCE === '0'
      ? false
      : {
          origins,
          trustProxy,
          clock: cvClock,
          maxRooms: Number(process.env.KYNT_CV_MAX_ROOMS) || undefined,
          maxConns: Number(process.env.KYNT_CV_MAX_CONNS) || undefined,
        },
  legends:
    process.env.KYNT_LEGENDS === '0'
      ? false
      : {
          origins,
          trustProxy: process.env.KYNT_TRUST_PROXY === '1',
          clock: set,
          maxRooms: Number(process.env.KYNT_LG_MAX_ROOMS) || undefined,
        },
}).then(
  s => {
    console.log(
      `kyntraze server listening on :${s.port} (ws; terminate TLS in a reverse proxy for wss) - Rush at /, Fracture Legends at /legends${process.env.KYNT_LEGENDS === '0' ? ' (disabled)' : ''}`,
    );
    let stopping = false;
    const stop = () => {
      if (stopping) return;
      stopping = true;
      s.shutdown('The server is restarting for an update. Open a new game in a minute.');
      setTimeout(() => process.exit(0), 1000); // time for the goodbye to leave the machine
    };
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
  },
  e => {
    console.error(`kyntraze server could not start on port ${port}: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  },
);
