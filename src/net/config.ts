/** Every address, port and waiting time the online modes share. Game-specific clocks live in each game's own protocol file. */

/** The official free Render server. Override at build time with VITE_KYNT_SERVER (must be wss://, or ws:// to loopback). */
export const DEFAULT_SERVER_URL: string = (import.meta.env?.VITE_KYNT_SERVER as string | undefined) || 'wss://kyntraze.onrender.com';
/** The port `npm run server` listens on unless PORT says otherwise. VITE_KYNT_LOCAL_PORT points a dev build at another one, as the browser tests do. */
export const LOCAL_SERVER_PORT = Number(import.meta.env?.VITE_KYNT_LOCAL_PORT) || 2567;
export const LOCAL_SERVER_URL = `ws://127.0.0.1:${LOCAL_SERVER_PORT}`;

/** Free hosts that put an idle server to sleep: the first connection has to wake it. */
const SLEEPING_HOSTS = ['onrender.com'];
export const serverSleeps = (url: string): boolean => {
  if (!URL.canParse(url)) return false;
  const { hostname } = new URL(url);
  return SLEEPING_HOSTS.some(h => hostname === h || hostname.endsWith(`.${h}`));
};

/** A sleeping free instance can need a minute or more to wake. */
export const CONNECT_TIMEOUT_MS = 120_000;
export const LINK = {
  /** ms one attempt may take against a server that does not sleep */ attemptMs: 12_000,
  /** a proxy may refuse the first sockets while the server wakes: keep trying this long, this often */ wakeForMs: 150_000,
  wakeRetryMs: 3_000,
  /** ms one attempt to get a seat back may take, and how often to try */ resumeAttemptMs: 8_000,
  resumeTries: 12,
  resumeFirstMs: 400,
  resumeMaxMs: 8_000,
  /** unanswered pings after which the connection counts as dead */ missedPings: 3,
} as const;
