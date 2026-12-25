import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';

const START_MS = 90_000;
async function freePort(): Promise<number> {
  const probe = createServer().listen(0);
  await once(probe, 'listening');
  const { port } = probe.address() as AddressInfo;
  probe.close();
  await once(probe, 'close');
  return port;
}

export type GameServer = { port: number; stop: () => void };
/** The game server from the current code, on a port nobody else has, so a leftover server from an earlier run can never answer for it. */
export async function startGameServer(env: Record<string, string> = {}): Promise<GameServer> {
  const port = await freePort();
  // node itself instead of npx: the process we stop is the server, not a shell around it
  const child = spawn(process.execPath, ['node_modules/vite-node/dist/cli.mjs', 'src/server/main.ts'], {
    env: { ...process.env, ...env, PORT: String(port) },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  const stop = () => {
    process.off('exit', stop);
    child.kill();
  };
  process.once('exit', stop);
  let said = '';
  child.stderr.on('data', d => {
    said = (said + String(d)).slice(-2000);
  });
  for (const until = Date.now() + START_MS; Date.now() < until && child.exitCode === null; ) {
    const up = await fetch(`http://127.0.0.1:${port}/health`).catch(() => null);
    if (up?.ok) return { port, stop };
    await new Promise(r => setTimeout(r, 250));
  }
  stop();
  throw new Error(`the game server did not start on port ${port}\n${said}`);
}
