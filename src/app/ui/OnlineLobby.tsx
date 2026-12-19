import { useEffect, useState } from 'react';
import { NetClient } from '../../net/RemoteSimulation';
import type { HeroId } from '../../content/heroes';
import { HERO_BY_ID, HERO_IDS } from '../../content/heroes';
import { safeServerUrl } from '../../b22/save';
import type { WireBond } from '../../net/protocol';
import { ROOM_MODES, ROOM_MODE_INFO, defaultArena, roomAllows, roomLabel, type RoomMode } from '../../net/roomRules';
import { RIVALS } from '../../nemesis/rivals';
import { RIVAL_IDS, TIERS, type RivalId, type Tier } from '../../nemesis/types';
import { bondOfHero } from '../../bonds/model';
import { artOf, artsOfCompanion } from '../../bonds/arts';
import { effectiveStage, loadBond } from '../../bonds/profile';
import { lookOf, artFor } from '../../bonds/runtime';
import { Card, Chip, Cta, Frame, Panel } from './b29/Kit';
import { HeroSprite } from './HeroSprite';
import { DEFAULT_SERVER_URL } from '../../net/defaultServer';

interface Props { notice?: string; savedUrl: string; savedName: string; hero: HeroId; /** P02: an open connection whose room is back in the lobby (a rematch) */ initialNet?: NetClient | null; onSaveServer: (url: string, name: string) => void; onStart: (net: NetClient, seed: number) => void; onBack: () => void }
const STAGE_NAME = ['I', 'II', 'III'];
/** what this player brings by default: the look and art chosen in the local sanctuary (the server re-validates both) */
const localBond = (hero: HeroId): WireBond => ({ look: lookOf(hero), art: artFor(hero) });
/** a stage the local profile has not earned is a temporary online loan: usable in this room, never granted */
const earned = (hero: HeroId) => { const d = bondOfHero(hero); return d ? effectiveStage(loadBond(), d.companion) : 1; };
/** Online co-op lobby: server address (wss:// only; ws:// to localhost for development), a display name, create / join by room code, hero and companion pick, ready. Nothing is sent until you press CONNECT; solo play never touches the network. */
export function OnlineLobby({ notice, savedUrl, savedName, hero, initialNet, onSaveServer, onStart, onBack }: Props) {
  const [url, setUrl] = useState(savedUrl || DEFAULT_SERVER_URL), [name, setName] = useState(savedName || 'Runner'), [code, setCode] = useState(''), [mode, setMode] = useState<RoomMode>('classic'), [lf, setLf] = useState(false), [ma, setMa] = useState(false), [ba, setBa] = useState(false), [entry, setEntry] = useState<'gloam' | 'ashen'>('gloam'), [h, setH] = useState<HeroId>(hero);
  const [rival, setRival] = useState<RivalId>('vaelor'), [tier, setTier] = useState<Tier>('standard');
  const [net, setNet] = useState<NetClient | null>(initialNet ?? null), [, tick] = useState(0), [busy, setBusy] = useState(false), [fail, setFail] = useState(''), [adv, setAdv] = useState(false);
  const ok = safeServerUrl(url);
  useEffect(() => { if (!net) return; const off = net.on(() => tick(n => n + 1)); return off; }, [net]);
  useEffect(() => { if (net?.room?.state === 'running' && net.status === 'connected') onStart(net, 0); }, [net, net?.room?.state, net?.status, onStart]);
  const connect = async () => {
    if (!ok) return; setBusy(true); onSaveServer(ok, name);
    try { const w = window as unknown as { kyntrazeNet?: { setServer: (u: string) => Promise<{ ok: boolean }> } }; if (w.kyntrazeNet) { await w.kyntrazeNet.setServer(ok); } } catch { /* desktop allowlist is best-effort here */ }
    const c = new NetClient(ok, name); try { await c.connect(); setNet(c); setFail(''); } catch { c.close(); setFail(c.error ?? 'Could not reach the server'); } setBusy(false);
  };
  const room = net?.room, leave = () => { net?.close(); onBack(); }, me = room?.players[room.you], official = url === DEFAULT_SERVER_URL && !adv;
  const allow = (r: 'lf' | 'ma' | 'ba') => roomAllows(mode, r);
  const heroPick = (cur: HeroId, pick: (x: HeroId) => void, label: string, testPrefix?: string) => (
    <div className="lb-heroes" style={{ '--n': HERO_IDS.length } as React.CSSProperties} role="group" aria-label={label}>
      {HERO_IDS.map(x => (
        <Card key={x} on={cur === x} accent={HERO_BY_ID[x].accent} onClick={() => pick(x)} testId={testPrefix ? `${testPrefix}-${x}` : undefined}>
          <b>{x.toUpperCase()}</b>
        </Card>
      ))}
    </div>
  );
  const stage = !net ? 'CONNECT' : !room ? 'CHOOSE' : 'ROOM';
  const them = room ? room.players.find((_, i) => i !== room.you) : undefined;
  const bondLine = (who: { hero: HeroId; bond?: WireBond }) => { const d = bondOfHero(who.hero), b = who.bond; if (!d || !b) return ''; const a = artOf(b.art); return ` · ${d.stages[b.look - 1].title}${a ? ` · ${a.name}` : ''}`; };
  const station = (side: 'l' | 'r', who: { name: string; hero: HeroId; ready?: boolean; connected?: boolean; bond?: WireBond; grace?: number } | null, label: string) => <div className={`lb-station ${side} ${who ? '' : 'empty'}`} style={who ? { '--c': HERO_BY_ID[who.hero].accent } as React.CSSProperties : undefined} data-testid={`station-${side}`}>
    {who ? <HeroSprite hero={who.hero} k={1.35} flip={side === 'r'}/> : <span className="lb-ghost" aria-hidden="true"/>}
    <span className="lb-plate"><b>{who ? who.name : 'Open seat'}</b><small>{who ? `${HERO_BY_ID[who.hero].name}${room ? (who.connected === false ? ` · reconnecting (${who.grace ?? 0} s)` : who.ready ? ' · ready' : ' · getting ready') : ''}${room ? bondLine(who) : ''}` : label}</small></span></div>;
  const mine = me ? { name: me.name, hero: me.hero, ready: me.ready, connected: me.connected, bond: me.bond } : { name: name || 'You', hero: h };
  const create = () => net?.send({ t: 'create', hero: h, mode, arena: defaultArena(mode, entry), bond: localBond(h), ...(lf && allow('lf') ? { lf: true } : {}), ...(ma && allow('ma') ? { ma: true } : {}), ...(ba && allow('ba') ? { ba: true } : {}), ...(mode === 'rival_hunt' ? { rival, tier } : {}) });
  const setBond = (b: WireBond, hero = me?.hero ?? h) => net?.send({ t: 'ready', ready: false, hero, bond: b });
  const bondPick = () => {
    if (!room || !me || me.ready) return null; const d = bondOfHero(me.hero); if (!d) return null; const b = me.bond ?? { look: 1, art: null }, own = earned(me.hero), arts = artsOfCompanion(d.companion);
    return (
      <div className="lb-bond" data-testid="room-bond">
        <div className="ms-optrow" role="radiogroup" aria-label="Companion look">
          {([1, 2, 3] as const).map(st => (
            <button
              key={st}
              type="button"
              role="radio"
              aria-checked={b.look === st}
              className={`ms-opt ${b.look === st ? 'on' : ''}`}
              data-testid={`room-look-${st}`}
              onClick={() => setBond({ look: st, art: b.art })}
            >
              {d.stages[st - 1].title} · Stage {STAGE_NAME[st - 1]}
              {st > own ? ' · online loan' : ''}
            </button>
          ))}
        </div>
        {room.ba && (
          <div className="ms-optrow" role="radiogroup" aria-label="Bond Art">
            <button
              type="button"
              role="radio"
              aria-checked={!b.art}
              className={`ms-opt ${!b.art ? 'on' : ''}`}
              data-testid="room-art-none"
              onClick={() => setBond({ look: b.look, art: null })}
            >
              Original assist
            </button>
            {arts.map(a => (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={b.art === a.id}
                className={`ms-opt ${b.art === a.id ? 'on' : ''}`}
                data-testid={`room-art-${a.id}`}
                title={a.blurb}
                onClick={() => setBond({ look: b.look, art: a.id })}
              >
                {a.name} · Stage {STAGE_NAME[a.stage - 1]}
                {a.stage > own ? ' · online loan' : ''}
              </button>
            ))}
          </div>
        )}
        <p className="lb-note">
          {room.ba ? 'Each companion technique replaces its ordinary assist. ' : ''}Looks are cosmetic. A stage you have not earned is lent for this room only;
          nothing online is added to your profile.
        </p>
      </div>
    );
  };
  const status = net && (net.status === 'reconnecting' ? <p className="lb-note lb-wait" role="status" data-testid="lobby-reconnecting"><i className="lb-spin" aria-hidden="true"/>Connection lost. Getting your seat back ({Math.max(0, Math.ceil((net.resumeUntil - Date.now()) / 1000))} s)…</p>
    : net.status === 'failed' ? <p className="lb-note err" role="alert" data-testid="lobby-failed"><b>Disconnected.</b> {net.failure ?? 'The connection was lost.'} <button type="button" className="text-button" onClick={() => { setNet(null); setFail(''); }} data-testid="lobby-reconnect-fresh">Connect again</button></p> : null);
  return (
    <Frame
      testId="online-lobby"
      className="b29-lobby"
      eyebrow="ONLINE CO-OP · ALLIANCE CHAMBER"
      title={room ? `Room ${room.code}` : 'Fight together'}
      sub={room ? 'Share the code, pick your runner, then ready up.' : 'Team up with a friend over the internet.'}
      onBack={leave}
      bg="art/menu/alliance.webp"
      lit
      right={
        <>
          <Chip tone={stage === 'ROOM' ? 'gold' : 'teal'}>
            {stage === 'CONNECT' ? 'Step 1 · Say hello' : stage === 'CHOOSE' ? 'Step 2 · Host or join' : 'Step 3 · Ready up'}
          </Chip>
          {net && net.rtt > 0 && <Chip tone="mute">{net.rtt} ms</Chip>}
        </>
      }
      hints={[
        { key: 'ENTER', pad: 'A', label: 'SELECT' },
        { key: 'TAB', pad: 'D-PAD', label: 'NAVIGATE' },
        { key: 'ESC', pad: 'B', label: 'BACK' },
      ]}
    >
      {station('l', stage === 'CONNECT' || stage === 'CHOOSE' ? { name: name || 'You', hero: h } : mine, 'You')}
      <div className="lb-center">
        {!net && (
          <Panel title="Welcome to the alliance" className="lb-card">
            {notice && (
              <p className="lb-note warn" role="status" data-testid="lobby-notice">
                {notice}
              </p>
            )}
            <p className="lb-lead">Two runners, one fight. Choose a name and we will find the room for you to host or join.</p>
            <label className="lb-field">
              Your name
              <input value={name} maxLength={24} onChange={e => setName(e.target.value.replace(/[^\w .-]/g, ''))} data-testid="player-name" />
            </label>
            {busy && (
              <p className="lb-note lb-wait" data-testid="waking">
                <i className="lb-spin" aria-hidden="true" />
                Reaching the alliance. If the server was asleep this can take a minute or more.
              </p>
            )}
            {fail && !busy && (
              <p className="lb-note err" role="alert" data-testid="net-error">
                <b>We could not connect.</b> {fail}. Check your internet and try again.
              </p>
            )}
            <Cta onClick={() => void connect()} disabled={!ok || busy} testId="connect" sub={busy ? 'One moment' : 'Connect to the alliance'}>
              {busy ? 'CONNECTING…' : fail ? 'TRY AGAIN' : 'FIND A PARTNER'}
            </Cta>
            <details className="lb-adv" open={!official}>
              <summary>Advanced: server</summary>
              {official ? (
                <p className="lb-note" data-testid="official-server">
                  Using the official server ({DEFAULT_SERVER_URL.replace(/^wss?:\/\//, '')}).{' '}
                  <button type="button" className="text-button" onClick={() => setAdv(true)}>
                    Use a custom server
                  </button>
                </p>
              ) : (
                <label className="lb-field">
                  Server address
                  <input
                    value={url}
                    onChange={e => setUrl(e.target.value)}
                    placeholder="wss://your-server.example"
                    data-testid="server-url"
                    spellCheck={false}
                  />
                </label>
              )}
              <p className="lb-note">
                {ok
                  ? `Connects to ${ok}. Only your inputs and choices are sent; the server runs the fight and records verified results.`
                  : 'Enter a wss:// address (ws://127.0.0.1 works for a local test server).'}
              </p>
            </details>
          </Panel>
        )}
        {net && !room && (
          <Panel title="Pick your runner, then host or join" className="lb-card">
            {status}
            {net.error && net.status !== 'failed' && (
              <p className="lb-note err" role="alert" data-testid="net-error">
                {net.error}
              </p>
            )}
            {heroPick(h, setH, 'Hero')}
            <div className="lb-split">
              <div className="lb-half">
                <h4>Host a game</h4>
                <div className="lb-modes" role="group" aria-label="Mode">
                  {ROOM_MODES.map(m => (
                    <Card key={m} on={mode === m} onClick={() => setMode(m)} testId={`lobby-mode-${m}`}>
                      <b>{ROOM_MODE_INFO[m].label}</b>
                    </Card>
                  ))}
                </div>
                {mode === 'odyssey' && (
                  <div className="ms-optrow" role="group" aria-label="Starting realm">
                    {(['gloam', 'ashen'] as const).map(e => (
                      <button
                        key={e}
                        type="button"
                        className={`ms-opt ${entry === e ? 'on' : ''}`}
                        data-testid={`lobby-entry-${e}`}
                        onClick={() => setEntry(e)}
                      >
                        {e === 'gloam' ? 'Begin in the Gloam Circuit' : 'Begin in the Ashen Reliquary'}
                      </button>
                    ))}
                  </div>
                )}
                {mode === 'rival_hunt' && (
                  <>
                    <div className="ms-optrow" role="radiogroup" aria-label="Rival">
                      {RIVAL_IDS.map(r => (
                        <button
                          key={r}
                          type="button"
                          role="radio"
                          aria-checked={rival === r}
                          className={`ms-opt ${rival === r ? 'on' : ''}`}
                          data-testid={`lobby-rival-${r}`}
                          onClick={() => setRival(r)}
                        >
                          {RIVALS[r].name}
                        </button>
                      ))}
                    </div>
                    <div className="ms-optrow" role="radiogroup" aria-label="Difficulty">
                      {TIERS.map(t => (
                        <button
                          key={t}
                          type="button"
                          role="radio"
                          aria-checked={tier === t}
                          className={`ms-opt ${tier === t ? 'on' : ''}`}
                          data-testid={`lobby-tier-${t}`}
                          onClick={() => setTier(t)}
                        >
                          {t === 'standard' ? 'Standard' : 'Veteran (exhibition)'}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {allow('lf') && (
                  <button type="button" className={`ms-opt ${lf ? 'on' : ''}`} data-testid="lobby-living" aria-pressed={lf} onClick={() => setLf(!lf)}>
                    Living Fractures: {lf ? 'on' : 'off'}
                  </button>
                )}
                {allow('ba') && (
                  <button type="button" className={`ms-opt ${ba ? 'on' : ''}`} data-testid="lobby-bond" aria-pressed={ba} onClick={() => setBa(!ba)}>
                    Bond Arts: {ba ? 'on' : 'off'}
                  </button>
                )}
                {allow('ma') && (
                  <button type="button" className={`ms-opt ${ma ? 'on' : ''}`} data-testid="lobby-mastery" aria-pressed={ma} onClick={() => setMa(!ma)}>
                    Mastery Rules: {ma ? 'on' : 'off'}
                  </button>
                )}
                <p className="lb-note" data-testid="lobby-rules">
                  {roomLabel({ mode, lf: lf && allow('lf'), ma: ma && allow('ma'), ba: ba && allow('ba'), ...(mode === 'rival_hunt' ? { rival, tier } : {}) })}.{' '}
                  {ROOM_MODE_INFO[mode].blurb}
                  {(lf && allow('lf')) || (ma && allow('ma')) || (ba && allow('ba')) ? ' Any rule here makes the room unranked.' : ''}
                </p>
                <Cta onClick={create} testId="create-room" sub="Get a room code">
                  HOST A GAME
                </Cta>
              </div>
              <div className="lb-half">
                <h4>Join a friend</h4>
                <label className="lb-field">
                  Room code
                  <input
                    className="lb-code"
                    value={code}
                    maxLength={5}
                    onChange={e => setCode(e.target.value.toUpperCase())}
                    placeholder="· · · · ·"
                    data-testid="room-code"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
                <p className="lb-note">{code.length < 5 ? 'Enter the five-character code your friend shares.' : 'Ready to join.'}</p>
                <Cta
                  onClick={() => net.send({ t: 'join', code, hero: h, bond: localBond(h) })}
                  testId="join-room"
                  disabled={code.length < 5}
                  sub={code.length < 5 ? `${5 - code.length} more characters` : 'Enter the room'}
                  pad={false}
                >
                  JOIN
                </Cta>
              </div>
            </div>
          </Panel>
        )}
        {net && room && (
          <Panel title="Your alliance" className="lb-card" data-testid="room-view">
            {status}
            <div className="lb-roomcode">
              <small>Room code</small>
              <b>{room.code}</b>
              <button type="button" className="text-button" onClick={() => void navigator.clipboard?.writeText(room.code)} data-testid="copy-code">
                Copy
              </button>
            </div>
            <p className="lb-note" data-testid="room-rules">
              <b>{room.label ?? roomLabel(room)}</b> · {room.ranked ? 'ranked' : 'unranked exhibition: no unlocks, crests or permanent rewards'} ·{' '}
              {room.players.length < 2
                ? 'Waiting for your partner to join with the code.'
                : them?.connected === false
                  ? 'Your partner is reconnecting.'
                  : them?.ready
                    ? 'Your partner is ready.'
                    : 'Your partner is getting ready.'}
            </p>
            {!me?.ready && (
              <div className="lb-heroes" style={{ '--n': HERO_IDS.length } as React.CSSProperties} role="group" aria-label="Your hero">
                {HERO_IDS.map(x => (
                  <Card
                    key={x}
                    on={me?.hero === x}
                    accent={HERO_BY_ID[x].accent}
                    onClick={() => {
                      setH(x);
                      setBond(localBond(x), x);
                    }}
                    testId={`room-hero-${x}`}
                  >
                    <b>{HERO_BY_ID[x].name}</b>
                  </Card>
                ))}
              </div>
            )}
            {bondPick()}
            <Cta
              onClick={() => net.send({ t: 'ready', ready: !me?.ready })}
              testId="ready"
              disabled={net.status !== 'connected'}
              sub={me?.ready ? 'Press to cancel' : room.players.length < 2 ? 'You can ready up while you wait' : 'Lock in your runner'}
            >
              {me?.ready ? 'NOT READY' : 'READY'}
            </Cta>
          </Panel>
        )}
      </div>
      {station(
        'r',
        room && them ? { name: them.name, hero: them.hero, ready: them.ready, connected: them.connected, bond: them.bond, grace: them.grace } : null,
        room ? 'Waiting for a partner' : 'Your partner will stand here',
      )}
    </Frame>
  );
}
