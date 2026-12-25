// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startServer } from '../../server/index';
import { PRODUCTION } from '../../characters/catalog';
import { createRegistry } from '../../characters/registry';
import { provideRegistry } from '../../characters/resolve';
import { characterFingerprint } from '../../characters/fingerprint';
import { fixtureHero } from './fixtures';
import { parseClient as rushParse } from '../../net/protocol';
import { parseClient as arenaParse, ARENA_PATH, ARENA_PROTOCOL, contentHash as arenaHash } from '../../arena/net/protocol';
import { CV_PATH, CV_PROTOCOL, contentHash as cvHash } from '../../convergence/net/protocol';
import { LEGENDS_PATH, LEGENDS_PROTOCOL, contentHash as lgHash } from '../../legends/net/protocol';
import { BEASTS_PATH, BEASTS_PROTOCOL, contentHash as bsHash } from '../../beasts/net/protocol';

let srv: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => {
  srv = await startServer({ port: 0 });
});
afterAll(() => {
  srv.close();
});
const published = { ...fixtureHero, status: 'published' as const };
/** the content hash a client would present if its build knew the synthetic hero (a genuinely different roster, not a made-up string) */
const withFixture = <T>(f: () => T): T => {
  const undo = provideRegistry(createRegistry([...PRODUCTION, published]) as never);
  try {
    return f();
  } finally {
    undo();
  }
};

function talk(path: string, msg: object): Promise<{ t: string; code?: string }> {
  return new Promise((res, rej) => {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}${path}`),
      tm = setTimeout(() => rej(new Error('no reply')), 4000);
    ws.onopen = () => ws.send(JSON.stringify(msg));
    ws.onmessage = e => {
      const m = JSON.parse(String(e.data));
      if (m.t === 'welcome' || m.t === 'error') {
        clearTimeout(tm);
        ws.close();
        res(m);
      }
    };
  });
}
const MODES = [
  { name: 'legends', path: LEGENDS_PATH, v: LEGENDS_PROTOCOL, hash: lgHash },
  { name: 'convergence', path: CV_PATH, v: CV_PROTOCOL, hash: cvHash },
  { name: 'arena', path: ARENA_PATH, v: ARENA_PROTOCOL, hash: arenaHash },
  { name: 'beasts', path: BEASTS_PATH, v: BEASTS_PROTOCOL, hash: bsHash },
];
describe('B64.1 online negotiation against a real server', () => {
  for (const m of MODES)
    it(`${m.name}: a client whose roster includes an unknown identity is refused with a content error; the matching build is welcomed`, async () => {
      const mine = m.hash(),
        theirs = withFixture(m.hash);
      expect(theirs).not.toBe(mine);
      expect(m.hash()).toBe(mine); // the injection is undone, the production hash is stable
      const bad = await talk(m.path, { t: 'hello', v: m.v, name: 'Forger', hash: theirs });
      expect(bad).toMatchObject({ t: 'error', code: 'content' });
      const ok = await talk(m.path, { t: 'hello', v: m.v, name: 'Honest', hash: mine });
      expect(ok.t).toBe('welcome');
    });
  it('the fingerprint is order independent, identical for equal content, and changes with roster or handler identity', () => {
    const a = createRegistry([...PRODUCTION]),
      b = createRegistry([...PRODUCTION].reverse());
    for (const mode of ['rush', 'legends', 'convergence', 'beasts', 'arena'] as const)
      expect(characterFingerprint(mode, a)).toBe(characterFingerprint(mode, b));
    expect(characterFingerprint('legends', createRegistry([...PRODUCTION, published]))).not.toBe(characterFingerprint('legends', a));
    expect(characterFingerprint('legends', createRegistry([...PRODUCTION, { ...published, status: 'test-only' as const }]))).toBe(
      characterFingerprint('legends', a),
    ); // unpublished content never changes the negotiated identity
  });
  it('Rush: forged, draft, fixture, prototype-key, case-variant and non-string hero ids are rejected by the authoritative parser before any room is touched', () => {
    for (const hero of ['fixture-hero', '__proto__', 'constructor', 'KAI', 'Kai ', '', 'toString', 7, null, { id: 'kai' }, ['kai']]) {
      expect(rushParse(JSON.stringify({ t: 'create', hero, mode: 'classic', arena: 'gloam' }))).toBeNull();
      expect(rushParse(JSON.stringify({ t: 'join', code: 'ABCD', hero }))).toBeNull();
      expect(rushParse(JSON.stringify({ t: 'ready', ready: true, hero }))).toBeNull();
    }
    expect(rushParse(JSON.stringify({ t: 'create', hero: 'ren', mode: 'classic', arena: 'gloam' }))).not.toBeNull();
  });
  it('Rush over a real socket: a forged hero in create is answered with an error and creates no room', async () => {
    const before = ((await (await fetch(`http://127.0.0.1:${srv.port}/health`)).json()) as { rooms: number }).rooms;
    const r = await new Promise<{ t: string; code?: string }>((res, rej) => {
      const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`),
        tm = setTimeout(() => rej(new Error('no reply')), 4000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'create', hero: 'fixture-hero', mode: 'classic', arena: 'gloam' }));
      ws.onmessage = e => {
        const m = JSON.parse(String(e.data));
        if (m.t === 'error') {
          clearTimeout(tm);
          ws.close();
          res(m);
        }
      };
    });
    expect(r.t).toBe('error');
    expect(((await (await fetch(`http://127.0.0.1:${srv.port}/health`)).json()) as { rooms: number }).rooms).toBe(before);
  });
  it('Arena: the hero-select message accepts only a published sports kit', () => {
    expect(arenaParse(JSON.stringify({ t: 'hero', hero: 'fixture-hero' }))).toBeNull();
    expect(arenaParse(JSON.stringify({ t: 'hero', hero: '__proto__' }))).toBeNull();
    expect(arenaParse(JSON.stringify({ t: 'hero', hero: 'sora' }))).not.toBeNull();
  });
});
