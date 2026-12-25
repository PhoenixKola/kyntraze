/** Fault containment for the game server: one broken room, message or request is logged and closed on its own, and every other match keeps running. */
export const faults = { count: 0, last: '' };
const seen = new Map<string, number>();
/** Logs a fault once per distinct place per minute, so a fault that repeats every tick cannot flood the log. */
export function fault(where: string, e: unknown): void {
  faults.count++;
  const text = e instanceof Error ? (e.stack ?? e.message) : String(e),
    key = `${where}:${text.slice(0, 200)}`,
    t = Date.now();
  faults.last = where;
  if (t - (seen.get(key) ?? -1e9) < 60_000) return;
  if (seen.size > 200) seen.clear();
  seen.set(key, t);
  console.error(`[fault] ${where}: ${text}`);
}
/** Runs `fn`; on a throw the fault is reported and `onFault` (itself contained) cleans up. Returns whether it ran clean. */
export function guard(where: string, fn: () => void, onFault?: () => void): boolean {
  try {
    fn();
    return true;
  } catch (e) {
    fault(where, e);
    if (onFault) {
      try {
        onFault();
      } catch (e2) {
        fault(`${where} cleanup`, e2);
      }
    }
    return false;
  }
}
export const ROOM_FAULT = 'Something broke in this match, so the server closed it. Open a new one to play on.';
/** Last resort, installed by the real server only: an error nothing else caught is logged and survived, unless they keep coming (the process is then beyond trust and exits for the host to restart). */
export function installProcessGuard(limit = 20, windowMs = 60_000, exit: (code: number) => void = c => process.exit(c)): () => void {
  let times: number[] = [];
  const on = (kind: string) => (e: unknown) => {
    fault(kind, e);
    const t = Date.now();
    times = [...times.filter(x => t - x < windowMs), t];
    if (times.length > limit) {
      console.error(`[fault] ${times.length} uncaught errors in ${windowMs / 1000} s: exiting`);
      exit(1);
    }
  };
  const a = on('uncaught exception'),
    b = on('unhandled rejection');
  process.on('uncaughtException', a);
  process.on('unhandledRejection', b);
  return () => {
    process.off('uncaughtException', a);
    process.off('unhandledRejection', b);
  };
}
