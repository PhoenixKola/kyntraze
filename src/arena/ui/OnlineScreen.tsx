/** Online private rooms: two doors in (create or join by code), then both teams standing in the tunnel until the host starts. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { HEROES } from '../content/kits';
import { ARENAS } from '../content/progression';
import { HERO_IDS, MODE_SIZE, type HeroId } from '../core/types';
import { ArenaNet, checkServer, getNet, officialServer, remember, savedName, savedServer, setNet } from '../net/client';
import { DURATIONS, maxHumans, type RoomCfg, type RoomInfo, type ServerMsg } from '../net/protocol';
import { NetSession } from '../net/session';
import { KeyboardMouse } from '../presentation/input';
import type { MatchCtx, ModeApi } from './api';
import { Sheet } from '../../ui/Frame';
import { Faces, Figure, Page, Pick, tint } from './Page';
import { DIFFICULTY } from '../core/bot';
import { arArt, fmtClock } from './kit';
import { useEscapeBack } from '../../ui/useEscapeBack';

const LINK_TEXT: Record<string, string> = {
  idle: 'Not connected',
  connecting: 'Connecting…',
  open: 'Connected',
  reconnecting: 'Reconnecting…',
  closed: 'Disconnected',
};
const httpOf = (ws: string) => ws.replace(/^ws(s?):/, 'http$1:').replace(/\/arena\/?$/, '/arena/health');

function useNet(net: ArenaNet | null) {
  return useSyncExternalStore(
    f => (net ? net.on(f) : () => undefined),
    () => (net ? `${net.link}|${net.error}|${JSON.stringify(net.room)}|${Math.round(net.rtt / 10)}` : 'none'),
  );
}

function OnlineStatus({ net }: { net: ArenaNet }) {
  useNet(net);
  const room = net.room;
  if (!room) return null;
  return (
    <section className="am am-rest" aria-label="Room status">
      <h3>Room {room.code}</h3>
      <ul>
        {room.players
          .filter(p => !!p)
          .map((p, i) => (
            <li key={i} className={p.connected ? (p.ready || p.host ? 'ok' : '') : 'away'}>
              <b>{p.name}</b>
              <span>{p.connected ? (p.ready || p.host ? 'Ready for another' : 'In the room') : 'Away'}</span>
            </li>
          ))}
      </ul>
      <p>The host starts the next match once everyone is ready.</p>
    </section>
  );
}

export default function OnlineScreen({ api }: { api: ModeApi }) {
  const [useCustom, setUseCustom] = useState(() => {
    try {
      return savedServer() !== officialServer();
    } catch {
      return false;
    }
  });
  const [url, setUrl] = useState(() => savedServer()),
    [name, setName] = useState(() => savedName() || api.profile.setup.clubName.slice(0, 16)),
    [last, setLast] = useState<'create' | 'join'>('create'),
    [code, setCode] = useState(''),
    [local, setLocal] = useState<string | null>(null);
  const [net, setNetState] = useState<ArenaNet | null>(getNet()),
    [copied, setCopied] = useState(false),
    [health, setHealth] = useState<string>('…'),
    [waking, setWaking] = useState(false);
  const room = (useNet(net), net?.room ?? null),
    link = net?.link ?? 'idle',
    started = useRef(false);
  const target = useCustom ? url : officialServer(),
    valid = useMemo(() => checkServer(target), [target]);
  useEffect(() => {
    if (!valid.ok) {
      setHealth('Invalid address');
      return;
    }
    const ac = new AbortController();
    setHealth('Checking…');
    fetch(httpOf(valid.url), { signal: ac.signal, cache: 'no-store' })
      .then(r => r.json())
      .then((j: { ok?: boolean; rooms?: number; enabled?: boolean }) =>
        setHealth(j.enabled === false ? 'Switched off' : `Online · ${j.rooms ?? 0} room${j.rooms === 1 ? '' : 's'}`),
      )
      .catch(() =>
        setHealth(/onrender\.com/.test(valid.url) ? 'Asleep or unreachable. Connecting wakes it (up to 2 minutes).' : 'Unreachable'),
      );
    return () => ac.abort();
  }, [valid]);

  const begin = (m: Extract<ServerMsg, { t: 'start' }>, n: ArenaNet) => {
    const ctx: MatchCtx = {
      id: `${n.room?.code ?? 'room'}-${m.match}`,
      kind: 'private',
      back: 'online',
      teams: [
        { name: 'Team A', crest: 0 },
        { name: 'Team B', crest: 3 },
      ],
      rematchLabel: 'Back to lobby',
      extra: <OnlineStatus net={n} />,
    };
    const dev = new KeyboardMouse(
      document.querySelector<HTMLElement>('.ar-root') ?? document.body,
      () => api.getProfile().settings.bindings,
      () => undefined,
    );
    started.current = true;
    api.attach(new NetSession(n, m, dev, api.audio, { replays: api.getProfile().settings.replays }), ctx);
  };
  useEffect(() => {
    if (net) net.handlers = { onStart: m => begin(m, net), onSnap: () => undefined, onEnd: () => undefined };
    return () => {
      if (net && !started.current && net.handlers) net.handlers = null;
    };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = async (then: (n: ArenaNet) => void) => {
    if (!valid.ok) return;
    const nm = name.trim();
    if (!nm) {
      setLocal('Pick a display name first.');
      return;
    }
    setLocal(null);
    remember(valid.url, nm);
    let n = getNet();
    if (!n || n.link === 'closed' || n.link === 'idle') {
      n?.close();
      n = new ArenaNet(valid.url, nm);
      setNet(n);
      setNetState(n);
    }
    if (n.link !== 'open') {
      setWaking(/onrender\.com/.test(valid.url));
      try {
        await n.connect();
      } catch {
        setWaking(false);
        return;
      }
      setWaking(false);
    }
    then(n);
  };
  const leaveRoom = () => {
    net?.leave();
  };
  const disconnect = () => {
    net?.close();
    setNet(null);
    setNetState(null);
  };
  const cancel = () => {
    net?.close();
    setNet(null);
    setNetState(null);
    setWaking(false);
  };

  const me = room?.players[room.seat] ?? null,
    isHost = !!room && !!me?.host,
    cfg = room?.cfg;
  const copy = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setLocal('Copy failed. Read the code aloud instead.');
    }
  };

  useEscapeBack(!room && !waking, api.onBack);
  const busy = waking || link === 'connecting' || link === 'reconnecting',
    blocked = !valid.ok || waking || link === 'connecting';
  const open = (how: 'create' | 'join') => {
    setLast(how);
    void connect(n => (how === 'create' ? n.create() : n.join(code)));
  };
  const wire = (
    <p className={`am-wire ${link}`}>
      <i aria-hidden="true" />
      {LINK_TEXT[link]}
      {net && link === 'open' ? `, ${Math.round(net.rtt)} ms` : ''}
    </p>
  );

  if (room && cfg)
    return (
      <Lobby
        net={net!}
        room={room}
        cfg={cfg}
        isHost={isHost}
        wire={wire}
        copy={copy}
        copied={copied}
        onLeave={leaveRoom}
        onDisconnect={disconnect}
        setNameErr={setLocal}
        err={local}
      />
    );
  return (
    <Page
      testId="ar-online"
      title="Online"
      sub="Private rooms for two to six friends"
      scene={arArt('home/online.webp')}
      onBack={api.onBack}
      className="am-online"
      right={wire}
    >
      <div className="am-body">
        <label className="am-name">
          <span>Play as</span>
          <input
            value={name}
            onChange={e => setName(e.target.value.replace(/[<>&"'`\\]/g, '').slice(0, 16))}
            maxLength={16}
            data-testid="ar-name"
            placeholder="Your name"
            autoComplete="off"
            aria-label="Display name"
          />
        </label>
        <div className="am-doors">
          <section className="open">
            <h2>Open a room</h2>
            <p>You get a six-letter code to share, and you choose the format. Bots take the empty places.</p>
            <button type="button" className="kz-b primary am-go" disabled={blocked} onClick={() => open('create')} data-testid="ar-create">
              Create the room
            </button>
          </section>
          <section className="join">
            <h2>Join a friend</h2>
            <label className="am-code">
              <span>Type their code</span>
              <span className="cells" aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => (
                  <i key={i} className={i === code.length ? 'at' : code[i] ? 'on' : ''}>
                    {code[i] ?? ''}
                  </i>
                ))}
              </span>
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
                onKeyDown={e => {
                  if (e.key === 'Enter' && code.length === 6 && !blocked) open('join');
                }}
                data-testid="ar-code"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <button
              type="button"
              className="kz-b primary am-go"
              disabled={blocked || code.length !== 6}
              onClick={() => open('join')}
              data-testid="ar-join"
            >
              Join the room
            </button>
          </section>
        </div>
        {busy ? (
          <div className="am-news" role="status">
            <i className="spin" aria-hidden="true" />
            <span>{waking ? 'Waking the server. This can take up to two minutes.' : LINK_TEXT[link]}</span>
            <button type="button" className="kz-b" onClick={cancel} data-testid="ar-cancel">
              Cancel
            </button>
          </div>
        ) : (
          (net?.error || local) && (
            <div className="am-news am-bad">
              <p role="alert" data-testid="ar-error">
                {local ?? net?.error}
              </p>
              {link === 'closed' && net && (
                <button type="button" className="kz-b" disabled={last === 'join' && code.length !== 6} onClick={() => open(last)}>
                  Try again
                </button>
              )}
              <button type="button" className="kz-b" onClick={api.onBack} data-testid="ar-offline">
                Play offline instead
              </button>
            </div>
          )
        )}
        <section className="am-server" aria-label="Server">
          <div data-testid="ar-server-badge" data-state={link}>
            <b>{useCustom ? 'Your own server' : 'Official server'}</b>
            <span>{health}</span>
            <small>{useCustom ? (valid.ok ? valid.url : valid.why) : 'Free to use. It may need up to two minutes to wake.'}</small>
          </div>
          {useCustom && (
            <label>
              <span>Address</span>
              <input
                value={url}
                onChange={e => setUrl(e.target.value)}
                spellCheck={false}
                autoComplete="off"
                aria-invalid={!valid.ok}
                data-testid="ar-server-url"
                placeholder="wss://your-server/arena"
              />
            </label>
          )}
          <button
            type="button"
            className="kz-b"
            role="switch"
            aria-checked={useCustom}
            aria-label="Use a custom server"
            onClick={() => setUseCustom(!useCustom)}
          >
            {useCustom ? 'Use the official server' : 'Use another server'}
          </button>
        </section>
      </div>
    </Page>
  );
}

const LEVELS = (['initiate', 'adept', 'ascendant'] as const).map(v => ({ v, label: DIFFICULTY[v].name })),
  limitText = (n: number) => (n ? `First to ${n}` : 'No goal limit');
interface LobbyProps {
  net: ArenaNet;
  room: RoomInfo;
  cfg: RoomCfg;
  isHost: boolean;
  wire: React.ReactNode;
  copy: () => void;
  copied: boolean;
  onLeave: () => void;
  onDisconnect: () => void;
  err: string | null;
  setNameErr: (s: string | null) => void;
}
function Lobby({ net, room, cfg, isHost, wire, copy, copied, onLeave, onDisconnect, err, setNameErr }: LobbyProps) {
  const [rules, setRules] = useState(false);
  const n = MODE_SIZE[cfg.mode],
    me = room.players[room.seat]!,
    humans = room.players.map((p, i) => [p, i] as const).filter(([p]) => !!p) as [NonNullable<(typeof room.players)[number]>, number][];
  const team = (t: 0 | 1) => humans.filter(([p]) => p.team === t),
    taken = (h: HeroId) => team(me.team).some(([p, i]) => p.hero === h && i !== room.seat);
  const connected = humans.filter(([p]) => p.connected),
    waitingFor = humans.filter(([p, i]) => i !== room.seat && !p.host && !p.ready).map(([p]) => p.name);
  const reason =
    connected.length < 2
      ? 'Waiting for at least one friend to join.'
      : waitingFor.length
        ? `Waiting for ${waitingFor.join(', ')} to ready up.`
        : team(0).length > n || team(1).length > n
          ? 'A team has too many players for this format.'
          : null;
  const set = (p: Partial<RoomCfg>) => {
      setNameErr(null);
      net.setCfg({ ...cfg, ...p });
    },
    field = ARENAS.find(a => a.id === cfg.arena) ?? ARENAS[0];
  const seat = (t: 0 | 1, i: number) => {
    const e = team(t)[i],
      at = { '--i': i } as CSSProperties;
    if (!e)
      return (
        <li key={i} className="bot" style={at}>
          <Figure h={HERO_IDS[(i * 2 + 1 + t) % HERO_IDS.length]} />
          <div>
            <b>Bot</b>
            <small>{DIFFICULTY[cfg.difficulty].name}</small>
          </div>
        </li>
      );
    const [p, slot] = e,
      ok = p.ready || p.host;
    return (
      <li
        key={i}
        className={`${slot === room.seat ? 'me' : ''} ${p.connected ? '' : 'away'} ${ok ? 'ok' : ''}`}
        style={{ ...tint(p.hero), ...at }}
      >
        <Figure h={p.hero} />
        <div>
          <b>{p.name}</b>
          <small>
            {HEROES[p.hero].name}
            {slot === room.seat ? ', you' : ''}
          </small>
          <u>{!p.connected ? 'Away' : p.host ? 'Host' : p.ready ? 'Ready' : 'Not ready'}</u>
        </div>
      </li>
    );
  };
  const side = (t: 0 | 1) => (
    <section className={`am-team t${t}`} data-n={n}>
      <header>
        <h2>Team {t ? 'B' : 'A'}</h2>
        {me.team !== t && (
          <button type="button" className="kz-b" disabled={team(t).length >= n} onClick={() => net.setTeam(t)} data-testid={`ar-team-${t}`}>
            {team(t).length >= n ? 'This side is full' : 'Switch to this side'}
          </button>
        )}
      </header>
      <ul>{Array.from({ length: n }, (_, i) => seat(t, i))}</ul>
    </section>
  );
  return (
    <Page
      testId="ar-online"
      title="The tunnel"
      sub={isHost ? 'You host this room' : `Hosted by ${humans.find(([p]) => p.host)?.[0].name ?? 'a friend'}`}
      scene={arArt(`stad/${field.id}.webp`)}
      onBack={onLeave}
      backLabel="Leave room"
      className="am-lobby"
      right={
        <>
          {wire}
          <button type="button" className="kz-b" onClick={onDisconnect}>
            Disconnect
          </button>
        </>
      }
      middle={
        <div className="am-roomcode">
          <small>Room code</small>
          <b data-testid="ar-room-code" aria-label={`Room code ${room.code.split('').join(' ')}`}>
            {room.code}
          </b>
          <button type="button" className="kz-b" onClick={copy} data-testid="ar-copy">
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      }
    >
      <div className="am-tunnel" data-testid="ar-lobby">
        {side(0)}
        <i className="vs" aria-hidden="true">
          VS
        </i>
        {side(1)}
      </div>
      <footer className="am-dugout">
        <Faces label="Your athlete" value={me.hero} onPick={h => net.setHero(h)} testId="ar-ohero" off={taken} />
        <div className="deal">
          <b>
            {cfg.mode}, {fmtClock(cfg.duration)}
          </b>
          <span>
            {limitText(cfg.goalLimit)}. {field.name}. {DIFFICULTY[cfg.difficulty].name} bots
          </span>
          {isHost && (
            <button type="button" className="kz-b" onClick={() => setRules(true)} data-testid="ar-rules">
              Change the match
            </button>
          )}
        </div>
        <div className="go">
          {isHost ? (
            <button
              type="button"
              className="kz-b primary am-go"
              disabled={!!reason}
              onClick={() => net.start()}
              data-testid="ar-start-online"
            >
              Start the match
            </button>
          ) : (
            <button
              type="button"
              className={`kz-b am-go ${me.ready ? '' : 'primary'}`}
              onClick={() => net.setReady(!me.ready)}
              data-testid="ar-ready"
            >
              {me.ready ? 'Not ready after all' : 'Ready'}
            </button>
          )}
          {err || net.error ? (
            <p className="am-bad" role="alert" data-testid="ar-error">
              {err ?? net.error}
            </p>
          ) : net.link !== 'open' ? (
            <p role="status">{LINK_TEXT[net.link]}. Your place is kept for about a minute.</p>
          ) : isHost ? (
            <p data-testid="ar-start-reason">{reason ?? 'Everyone is ready.'}</p>
          ) : (
            <p>{me.ready ? 'Waiting for the host to start.' : 'Press Ready when your athlete is set.'}</p>
          )}
        </div>
      </footer>
      {rules && (
        <Sheet
          title="The match"
          kicker={`Room ${room.code}`}
          sub={`Up to ${maxHumans(cfg.mode)} players in ${cfg.mode}. Two friends on one side play together against bots.`}
          size="l"
          onClose={() => setRules(false)}
          className="am am-rules"
          testId="ar-rules-sheet"
          actions={
            <button type="button" className="kz-b primary" onClick={() => setRules(false)}>
              Done
            </button>
          }
        >
          <h3>Format</h3>
          <Pick
            label="Format"
            value={cfg.mode}
            onChange={v => set({ mode: v })}
            options={(['1v1', '2v2', '3v3'] as const).map(v => ({ v, label: v }))}
          />
          <h3>Match clock</h3>
          <Pick
            label="Duration"
            value={cfg.duration}
            onChange={v => set({ duration: v })}
            options={DURATIONS.map(v => ({ v, label: fmtClock(v) }))}
          />
          <h3>Goal limit</h3>
          <Pick
            label="Goal limit"
            value={cfg.goalLimit}
            onChange={v => set({ goalLimit: v })}
            options={[0, 3, 5].map(v => ({ v, label: limitText(v) }))}
          />
          <h3>Bots</h3>
          <Pick label="Bot level" value={cfg.difficulty} onChange={v => set({ difficulty: v })} options={LEVELS} />
          <h3>Stadium</h3>
          <div className="am-stads" role="radiogroup" aria-label="Stadium">
            {ARENAS.map(a => (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={cfg.arena === a.id}
                className={cfg.arena === a.id ? 'on' : ''}
                style={{ backgroundImage: `url(${arArt(`stad/${a.id}.webp`)})` }}
                onClick={() => set({ arena: a.id })}
              >
                <b>{a.name}</b>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </Page>
  );
}
