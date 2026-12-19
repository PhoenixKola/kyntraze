/** Online private rooms: server badge, create/join, seat grid with teams, hero conflicts, host settings and a clear start reason. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { HEROES } from '../content/kits';
import { ARENAS } from '../content/progression';
import { HERO_IDS, MODE_SIZE, type HeroId } from '../core/types';
import { ArenaNet, checkServer, getNet, officialServer, remember, savedName, savedServer, setNet } from '../net/client';
import { DURATIONS, maxHumans, type RoomCfg, type RoomInfo, type ServerMsg } from '../net/protocol';
import { NetSession } from '../net/session';
import { KeyboardMouse } from '../presentation/input';
import type { MatchCtx, ModeApi } from './api';
import { Back, Btn, Chip, Segmented, Tabs, Toggle, arArt, fmtClock, portrait } from './kit';

const LINK_TEXT: Record<string, string> = { idle: 'Not connected', connecting: 'Connecting…', open: 'Connected', reconnecting: 'Reconnecting…', closed: 'Disconnected' };
const httpOf = (ws: string) => ws.replace(/^ws(s?):/, 'http$1:').replace(/\/arena\/?$/, '/arena/health');

function useNet(net: ArenaNet | null) { return useSyncExternalStore(f => (net ? net.on(f) : () => undefined), () => (net ? `${net.link}|${net.error}|${JSON.stringify(net.room)}|${Math.round(net.rtt / 10)}` : 'none')); }

export function OnlineStatus({ net }: { net: ArenaNet }) {
  useNet(net); const room = net.room; if (!room) return null;
  return (
    <section className="ar-card ar-onl-status" aria-label="Room status">
      <h3>Room {room.code}</h3>
      <ul>
        {room.players.filter(Boolean).map((p, i) => (
          <li key={i}>
            <b>{p!.name}</b>
            <Chip tone={p!.connected ? 'ok' : 'bad'}>{p!.connected ? (p!.ready || p!.host ? 'Ready for a rematch' : 'In room') : 'Away'}</Chip>
          </li>
        ))}
      </ul>
      <p className="ar-dim ar-small">The host can start the next match once everyone is ready. Leave the room from the lobby.</p>
    </section>
  );
}

export default function OnlineScreen({ api }: { api: ModeApi }) {
  const [useCustom, setUseCustom] = useState(() => { try { return savedServer() !== officialServer(); } catch { return false; } });
  const [url, setUrl] = useState(() => savedServer()), [name, setName] = useState(() => savedName() || api.profile.setup.clubName.slice(0, 16)), [tab, setTab] = useState<'create' | 'join'>('create'), [code, setCode] = useState(''), [local, setLocal] = useState<string | null>(null);
  const [net, setNetState] = useState<ArenaNet | null>(getNet()), [copied, setCopied] = useState(false), [health, setHealth] = useState<string>('…'), [waking, setWaking] = useState(false);
  const room = (useNet(net), net?.room ?? null), link = net?.link ?? 'idle', started = useRef(false);
  const target = useCustom ? url : officialServer(), valid = useMemo(() => checkServer(target), [target]);
  useEffect(() => {
    if (!valid.ok) { setHealth('Invalid address'); return; } const ac = new AbortController(); setHealth('Checking…');
    fetch(httpOf(valid.url), { signal: ac.signal, cache: 'no-store' })
      .then(r => r.json())
      .then((j: { ok?: boolean; rooms?: number; enabled?: boolean }) =>
        setHealth(j.enabled === false ? 'Switched off' : `Online · ${j.rooms ?? 0} room${j.rooms === 1 ? '' : 's'}`),
      )
      .catch(() => setHealth(/onrender\.com/.test(valid.url) ? 'Asleep or unreachable. Connecting wakes it (up to 2 minutes).' : 'Unreachable'));
    return () => ac.abort();
  }, [valid]);

  const begin = (m: Extract<ServerMsg, { t: 'start' }>, n: ArenaNet) => {
    const ctx: MatchCtx = { id: `${n.room?.code ?? 'room'}-${m.match}`, kind: 'private', back: 'online', teams: [{ name: 'Team A', crest: 0 }, { name: 'Team B', crest: 3 }], rematchLabel: 'Back to lobby', extra: <OnlineStatus net={n}/> };
    const dev = new KeyboardMouse(document.querySelector<HTMLElement>('.ar-root') ?? document.body, () => api.getProfile().settings.bindings, () => undefined);
    started.current = true; api.attach(new NetSession(n, m, dev, api.audio, { replays: api.getProfile().settings.replays }), ctx);
  };
  useEffect(() => { if (net) net.handlers = { onStart: m => begin(m, net), onSnap: () => undefined, onEnd: () => undefined }; return () => { if (net && !started.current && net.handlers) net.handlers = null; }; }); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = async (then: (n: ArenaNet) => void) => {
    if (!valid.ok) return; const nm = name.trim(); if (!nm) { setLocal('Pick a display name first.'); return; } setLocal(null); remember(valid.url, nm);
    let n = getNet(); if (!n || n.link === 'closed' || n.link === 'idle') { n?.close(); n = new ArenaNet(valid.url, nm); setNet(n); setNetState(n); }
    if (n.link !== 'open') { setWaking(/onrender\.com/.test(valid.url)); try { await n.connect(); } catch { setWaking(false); return; } setWaking(false); }
    then(n);
  };
  const leaveRoom = () => { net?.leave(); };
  const disconnect = () => { net?.close(); setNet(null); setNetState(null); };
  const cancel = () => { net?.close(); setNet(null); setNetState(null); setWaking(false); };

  const me = room?.players[room.seat] ?? null, isHost = !!room && !!me?.host, cfg = room?.cfg;
  const copy = async () => { if (!room) return; try { await navigator.clipboard.writeText(room.code); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { setLocal('Copy failed. Read the code aloud instead.'); } };

  return (
    <main className="ar-screen ar-online" data-testid="ar-online">
      <div className="ar-cup-art" style={{ backgroundImage: `url(${arArt('home/online.webp')})` }} aria-hidden />
      <header className="ar-top">
        <Back
          onClick={() => {
            if (!room) api.onBack();
            else leaveRoom();
          }}
          label={room ? 'Leave room' : 'Back'}
        />
        <h2>Online · Private Rooms</h2>
        <Chip tone={link === 'open' ? 'ok' : ''}>
          {LINK_TEXT[link]}
          {net && link === 'open' ? ` · ${Math.round(net.rtt)} ms` : ''}
        </Chip>
      </header>
      {!room && (
        <div className="ar-onl-grid">
          <section className="ar-card" aria-label="Server">
            <h3>Server</h3>
            <div className="ar-badge" data-testid="ar-server-badge" data-state={link}>
              <i aria-hidden />
              <span>
                <b>{useCustom ? 'Custom server' : 'Official KYNTRAZE server'}</b>
                <small>{useCustom ? (valid.ok ? valid.url : valid.why) : officialServer()}</small>
              </span>
              <em>{health}</em>
            </div>
            <Toggle
              on={useCustom}
              onChange={setUseCustom}
              label="Use a custom server"
              hint="For friends hosting their own copy or testing on a home network."
            />
            {useCustom && (
              <label className="ar-field">
                <span>Server address</span>
                <input
                  value={url}
                  onChange={e => setUrl(e.target.value)}
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={!valid.ok}
                  data-testid="ar-server-url"
                  placeholder="wss://your-server/arena"
                />
                {!valid.ok && (
                  <small className="warn" role="alert">
                    {valid.why}
                  </small>
                )}
              </label>
            )}
            <p className="ar-dim ar-small">
              Private friends only: no public lobby, no matchmaking. The free official server may need up to two minutes to wake.
            </p>
          </section>
          <section className="ar-card" aria-label="Room">
            <h3>Your name</h3>
            <label className="ar-field">
              <span className="sr">Display name</span>
              <input
                value={name}
                onChange={e => setName(e.target.value.replace(/[<>&"'`\\]/g, '').slice(0, 16))}
                maxLength={16}
                data-testid="ar-name"
                placeholder="Display name"
                autoComplete="off"
              />
            </label>
            <Tabs
              label="Room action"
              value={tab}
              onChange={setTab}
              tabs={[
                { v: 'create', label: 'Create room' },
                { v: 'join', label: 'Join room' },
              ]}
            />
            {tab === 'create' ? (
              <>
                <p className="ar-dim">Create a room, share the six-letter code and pick the format together. Two to six players, bots fill the empty seats.</p>
                <Btn
                  kind="primary"
                  className="ar-start"
                  disabled={!valid.ok || waking || link === 'connecting'}
                  onClick={() => connect(n => n.create())}
                  data-testid="ar-create"
                >
                  Create room
                </Btn>
              </>
            ) : (
              <>
                <label className="ar-field">
                  <span>Room code</span>
                  <input
                    value={code}
                    onChange={e =>
                      setCode(
                        e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9]/g, '')
                          .slice(0, 6),
                      )
                    }
                    maxLength={6}
                    className="ar-code-in"
                    data-testid="ar-code"
                    placeholder="ABC123"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
                <Btn
                  kind="primary"
                  className="ar-start"
                  disabled={!valid.ok || code.length !== 6 || waking || link === 'connecting'}
                  onClick={() => connect(n => n.join(code))}
                  data-testid="ar-join"
                >
                  Join room
                </Btn>
              </>
            )}
            {(waking || link === 'connecting' || link === 'reconnecting') && (
              <div className="ar-wake" role="status">
                <div className="ar-spinner" />
                <span>{waking ? 'Waking the server. This can take up to two minutes.' : LINK_TEXT[link]}</span>
                <Btn kind="quiet" onClick={cancel} data-testid="ar-cancel">
                  Cancel
                </Btn>
              </div>
            )}
            {(net?.error || local) && (
              <p className="ar-error" role="alert" data-testid="ar-error">
                {local ?? net?.error}
              </p>
            )}
            {link === 'closed' && net && <Btn onClick={() => connect(n => (tab === 'create' ? n.create() : n.join(code)))}>Retry connection</Btn>}
            <Btn kind="quiet" onClick={api.onBack} data-testid="ar-offline">
              Play offline instead
            </Btn>
          </section>
        </div>
      )}
      {room && cfg && (
        <Lobby
          net={net!}
          room={room}
          cfg={cfg}
          isHost={isHost}
          copy={copy}
          copied={copied}
          onLeave={leaveRoom}
          onDisconnect={disconnect}
          setNameErr={setLocal}
          err={local}
        />
      )}
    </main>
  );
}

function Lobby({ net, room, cfg, isHost, copy, copied, onLeave, onDisconnect, err, setNameErr }: { net: ArenaNet; room: RoomInfo; cfg: RoomCfg; isHost: boolean; copy: () => void; copied: boolean; onLeave: () => void; onDisconnect: () => void; err: string | null; setNameErr: (s: string | null) => void }) {
  const n = MODE_SIZE[cfg.mode], me = room.players[room.seat]!, humans = room.players.map((p, i) => [p, i] as const).filter(([p]) => !!p) as [NonNullable<(typeof room.players)[number]>, number][];
  const team = (t: 0 | 1) => humans.filter(([p]) => p.team === t), taken = (h: HeroId) => team(me.team).some(([p, i]) => p.hero === h && i !== room.seat);
  const connected = humans.filter(([p]) => p.connected), waitingFor = humans.filter(([p, i]) => i !== room.seat && !p.host && !p.ready).map(([p]) => p.name);
  const reason = connected.length < 2 ? 'Waiting for at least one friend to join.' : waitingFor.length ? `Waiting for ${waitingFor.join(', ')} to ready up.` : team(0).length > n || team(1).length > n ? 'A team has too many players for this format.' : null;
  const set = (p: Partial<RoomCfg>) => { setNameErr(null); net.setCfg({ ...cfg, ...p }); };
  const seatCard = (t: 0 | 1, i: number) => {
    const e = team(t)[i];
    if (!e)
      return (
        <li key={i} className="ar-seat empty" data-t={t}>
          <i>Bot</i>
          <span>
            <b>Bot fills this seat</b>
            <small>{cfg.difficulty}</small>
          </span>
        </li>
      );
    const [p, slot] = e;
    return (
      <li key={i} className="ar-seat" data-t={t} data-me={slot === room.seat ? 1 : 0} data-conn={p.connected ? 1 : 0}>
        <img src={portrait(p.hero)} alt="" width={44} height={44} />
        <span>
          <b>
            {p.name}
            {slot === room.seat ? ' (you)' : ''}
          </b>
          <small>
            {HEROES[p.hero].name} · {HEROES[p.hero].role}
          </small>
        </span>
        {p.host && <Chip tone="gold">Host</Chip>}
        <Chip tone={!p.connected ? 'bad' : p.ready || p.host ? 'ok' : ''}>{!p.connected ? 'Away' : p.host || p.ready ? 'Ready' : 'Not ready'}</Chip>
      </li>
    );
  };
  return (
    <div className="ar-onl-grid lobby" data-testid="ar-lobby">
      <section className="ar-card">
        <div className="ar-code-row">
          <div>
            <small className="ar-kicker">ROOM CODE</small>
            <b className="ar-code" data-testid="ar-room-code" aria-label={`Room code ${room.code.split('').join(' ')}`}>
              {room.code}
            </b>
          </div>
          <Btn onClick={copy} data-testid="ar-copy">
            {copied ? 'Copied' : 'Copy code'}
          </Btn>
        </div>
        <div className="ar-teams">
          {([0, 1] as const).map(t => (
            <div key={t} className="ar-team-col" data-t={t}>
              <h3>
                Team {t === 0 ? 'A' : 'B'}{' '}
                <small>
                  {team(t).length} / {n}
                </small>
              </h3>
              <ul>{[...Array(n)].map((_, i) => seatCard(t, i))}</ul>
              {me.team !== t && (
                <Btn kind="quiet" disabled={team(t).length >= n} onClick={() => net.setTeam(t)} data-testid={`ar-team-${t}`}>
                  {team(t).length >= n ? 'Team full' : `Join Team ${t === 0 ? 'A' : 'B'}`}
                </Btn>
              )}
            </div>
          ))}
        </div>
        <p className="ar-dim ar-small">
          Rooms hold up to {maxHumans(cfg.mode)} players for {cfg.mode}. Two humans on the same team play co-op against bots.
        </p>
      </section>
      <section className="ar-card">
        <h3>Your hero</h3>
        <div className="ar-hrow">
          {HERO_IDS.map(h => (
            <button
              key={h}
              type="button"
              className={`ar-hcard small ${me.hero === h ? 'on' : ''}`}
              style={{ '--hc': HEROES[h].accent } as React.CSSProperties}
              disabled={taken(h)}
              aria-pressed={me.hero === h}
              onClick={() => net.setHero(h)}
              data-testid={`ar-ohero-${h}`}
            >
              <img src={portrait(h)} alt="" />
              <span>
                <b>{HEROES[h].name}</b>
                <small>{taken(h) ? 'Taken' : HEROES[h].role}</small>
              </span>
            </button>
          ))}
        </div>
        <h3>Match settings {!isHost && <small>host controls these</small>}</h3>
        <div className="ar-set">
          <Segmented
            label="Format"
            value={cfg.mode}
            onChange={v => set({ mode: v })}
            options={(['1v1', '2v2', '3v3'] as const).map(v => ({ v, label: v, disabled: !isHost }))}
          />
          <Segmented
            label="Duration"
            value={cfg.duration}
            onChange={v => set({ duration: v })}
            options={DURATIONS.map(v => ({ v, label: fmtClock(v), disabled: !isHost }))}
          />
          <Segmented
            label="Goal limit"
            value={cfg.goalLimit}
            onChange={v => set({ goalLimit: v })}
            options={[0, 3, 5].map(v => ({ v, label: v ? `First to ${v}` : 'No limit', disabled: !isHost }))}
          />
          <Segmented
            label="Bot level"
            value={cfg.difficulty}
            onChange={v => set({ difficulty: v })}
            options={(['initiate', 'adept', 'ascendant'] as const).map(v => ({ v, label: v[0].toUpperCase() + v.slice(1), disabled: !isHost }))}
          />
          <Segmented
            label="Stadium"
            value={cfg.arena}
            onChange={v => set({ arena: v })}
            options={ARENAS.map(a => ({ v: a.id as string, label: a.name.split(' ')[0], disabled: !isHost }))}
          />
        </div>
        {isHost ? (
          <>
            <Btn kind="primary" className="ar-start" disabled={!!reason} onClick={() => net.start()} data-testid="ar-start-online">
              Start match
            </Btn>
            {reason && (
              <p className="ar-dim" data-testid="ar-start-reason">
                {reason}
              </p>
            )}
          </>
        ) : (
          <>
            <Btn kind={me.ready ? 'secondary' : 'primary'} className="ar-start" onClick={() => net.setReady(!me.ready)} data-testid="ar-ready">
              {me.ready ? 'Not ready' : 'Ready'}
            </Btn>
            <p className="ar-dim">{me.ready ? 'Waiting for the host to start.' : 'Press Ready when your hero is set.'}</p>
          </>
        )}
        {(err || net.error) && (
          <p className="ar-error" role="alert" data-testid="ar-error">
            {err ?? net.error}
          </p>
        )}
        {net.link !== 'open' && (
          <p className="ar-dim" role="status">
            {LINK_TEXT[net.link]} · you keep your seat for about a minute.
          </p>
        )}
        <div className="ar-row">
          <Btn kind="quiet" onClick={onLeave} data-testid="ar-leave">
            Leave room
          </Btn>
          <Btn kind="quiet" onClick={onDisconnect}>
            Disconnect
          </Btn>
        </div>
      </section>
    </div>
  );
}
