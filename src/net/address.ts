/** The server address a game remembers: its own storage keys and path, one shared set of rules for what counts as a safe address. */
import { browserKV } from '../core/profileStore';
import { DEFAULT_SERVER_URL, LOCAL_SERVER_URL } from './config';

export type AddressCheck = { ok: true; url: string } | { ok: false; why: string };
const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'],
  PRIVATE_NETWORK = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/;

const servedLocally = () => {
  const at = globalThis.location;
  return !!at && /^https?:$/.test(at.protocol) && LOOPBACK.includes(at.hostname);
};
/** Accepted only as wss://, or ws:// to this machine or a private network; a missing path becomes the game's own. */
export function checkAddress(raw: string, path: string): AddressCheck {
  if (!URL.canParse(raw.trim())) return { ok: false, why: `That is not a web address. Try wss://your-server${path}` };
  const u = new URL(raw.trim());
  if (u.protocol !== 'wss:' && u.protocol !== 'ws:')
    return { ok: false, why: 'Use a wss:// address (or ws:// for this computer or your home network).' };
  if (u.protocol === 'ws:' && !LOOPBACK.includes(u.hostname) && !PRIVATE_NETWORK.test(u.hostname))
    return { ok: false, why: 'A public server must use wss:// so the connection is encrypted.' };
  if (u.username || u.password) return { ok: false, why: 'Do not put a password in the address.' };
  if (u.pathname === '/' || u.pathname === '') u.pathname = path;
  u.hash = '';
  return { ok: true, url: u.toString() };
}
export function serverAddress(game: string, path: string) {
  const serverKey = `kyntraze-${game}-server`,
    nameKey = `kyntraze-${game}-name`,
    kv = browserKV();
  const officialServer = () => `${DEFAULT_SERVER_URL.replace(/\/+$/, '')}${path}`;
  /** this machine's own server while developing, otherwise the official one */
  const defaultServer = () => (servedLocally() ? `${LOCAL_SERVER_URL}${path}` : officialServer());
  return {
    officialServer,
    defaultServer,
    savedServer: (): string => kv.getItem(serverKey) || defaultServer(),
    savedName: (): string => kv.getItem(nameKey) ?? '',
    remember(url: string, name: string) {
      try {
        kv.setItem(serverKey, url);
        kv.setItem(nameKey, name);
      } catch {
        /* storage blocked: kept for this visit only */
      }
    },
    checkServer: (raw: string): AddressCheck => checkAddress(raw, path),
  };
}
