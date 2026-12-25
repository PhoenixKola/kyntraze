/** Fracture Convergence online: connect, host or join a six-letter table, the celestial lobby with eight visible chairs, then the match itself. The server owns everything that matters; this file only asks it for things and shows what it answers, in plain words, with no browser alerts and no invented progress. */
import { Ask } from '../../ui/Frame';
import { isUnlockAll } from '../../core/profileStore';
import { useCallback, useEffect, useReducer, useRef, useState, type CSSProperties } from 'react';
import { DIFFICULTIES, DIFFICULTY_INFO, type Difficulty } from '../core/ai';
import type { ArenaKey } from '../core/tournament';
import type { ArtTables } from '../presentation/art';
import type { Settings } from '../save/save';
import { ConvergenceNet, checkServer, defaultServer, remember, savedName, savedServer } from '../net/client';
import { cleanName, validCode, type RoomInfo } from '../net/protocol';
import { ARENA_INFO } from './Setup';
import { MatchScreen } from './MatchScreen';
import type { OnlineNote } from './EndScreen';
import { cvArt } from './kit';
import { Act, BackBtn, Page, Pick, bg } from './Page';

const ARENA_LIST: ArenaKey[] = ['aether', 'gloam', 'ashen', 'paradox'];
const arenaShort: Record<ArenaKey, string> = { aether: 'Aetherfall', gloam: 'Gloam', ashen: 'Ashen', paradox: 'Paradox' };
const elapsedText = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`);
const slotArt = (i: number) => cvArt(`online/s${i}.webp`);

export function OnlineRoot({
  art,
  settings,
  onSettings,
  onExit,
  onNote,
  arenaOpen,
  defaults,
}: {
  art: ArtTables;
  settings: Settings;
  onSettings: (s: Settings) => void;
  onExit: () => void;
  onNote: (n: OnlineNote) => boolean;
  arenaOpen: ArenaKey[];
  defaults: { arena: ArenaKey; difficulty: Difficulty };
}) {
  const [net, setNet] = useState<ConvergenceNet | null>(null),
    [, bump] = useReducer((n: number) => n + 1, 0),
    netRef = useRef<ConvergenceNet | null>(null);
  netRef.current = net;
  useEffect(() => net?.on(bump), [net]);
  useEffect(
    () => () => {
      netRef.current?.close();
    },
    [],
  );
  const leave = useCallback(() => {
    netRef.current?.close();
    setNet(null);
  }, []);
  if (net && net.room && net.room.state !== 'lobby')
    return (
      <MatchScreen
        art={art}
        settings={settings}
        onSettings={onSettings}
        session={{ kind: 'online', net }}
        onExit={() => {
          leave();
          onExit();
        }}
        onNote={onNote}
        onLobby={() => {
          /* the room message already moved the table back to the lobby */
        }}
      />
    );
  if (net && net.room)
    return (
      <Lobby
        net={net}
        arenaOpen={arenaOpen}
        onLeave={() => {
          net.leave();
          leave();
        }}
      />
    );
  return <Connect defaults={defaults} onBack={onExit} setNet={setNet} net={net} arenaOpen={arenaOpen} />;
}

/* ---------------------------------------------------------------------------------------- connect */
function Connect({
  defaults,
  onBack,
  net,
  setNet,
  arenaOpen,
}: {
  defaults: { arena: ArenaKey; difficulty: Difficulty };
  onBack: () => void;
  net: ConvergenceNet | null;
  setNet: (n: ConvergenceNet | null) => void;
  arenaOpen: ArenaKey[];
}) {
  const [name, setName] = useState(savedName() || 'Conductor'),
    [code, setCode] = useState(''),
    [server, setServer] = useState(savedServer()),
    [adv, setAdv] = useState(false),
    [arena, setArena] = useState<ArenaKey>(arenaOpen.includes(defaults.arena) ? defaults.arena : (arenaOpen[0] ?? 'aether')),
    [diff, setDiff] = useState<Difficulty>(defaults.difficulty);
  const [problem, setProblem] = useState<string | null>(null),
    [busy, setBusy] = useState<null | 'host' | 'join'>(null),
    [secs, setSecs] = useState(0),
    last = useRef<null | 'host' | 'join'>(null),
    [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => net?.on(bump), [net]);
  useEffect(() => {
    if (!busy) return;
    const t0 = Date.now(),
      id = setInterval(() => setSecs(Math.floor((Date.now() - t0) / 1000)), 500);
    return () => clearInterval(id);
  }, [busy]);
  const codeOk = validCode(code.trim().toUpperCase()),
    cleaned = cleanName(name);
  const run = async (kind: 'host' | 'join') => {
    setProblem(null);
    last.current = kind;
    if (!cleaned) {
      setProblem('Enter a display name first.');
      return;
    }
    if (kind === 'join' && !codeOk) {
      setProblem('A table code is six letters and numbers, like K7M2QX.');
      return;
    }
    const chk = checkServer(server);
    if (!chk.ok) {
      setProblem(chk.why);
      setAdv(true);
      return;
    }
    remember(chk.url, cleaned);
    net?.close();
    const n = new ConvergenceNet(chk.url, cleaned);
    setNet(n);
    setBusy(kind);
    setSecs(0);
    try {
      await n.connect();
    } catch {
      setBusy(null);
      setProblem(n.error ?? 'Could not reach the server.');
      setNet(null);
      return;
    }
    if (kind === 'host') n.create(arena, diff);
    else n.join(code.trim().toUpperCase());
    // a refusal arrives as an error frame (no table, locked, full, started); a success moves the screen on by itself
    setTimeout(() => setBusy(b => (b === kind ? null : b)), 600);
  };
  useEffect(() => {
    if (net?.error && !busy && !net.room) setProblem(net.error);
  }, [net?.seq, busy, net?.room, net?.error]);
  const cancel = () => {
    net?.close();
    setNet(null);
    setBusy(null);
    setProblem(null);
  };
  const connecting = !!busy && (!net || net.link !== 'open' || !net.room) && !(net?.error && net.link === 'open');
  const err = problem ?? (net && !net.room ? net.error : null);
  return (
    <Page
      testId="cv-ol-connect"
      label="Online tournament"
      className="cm-online"
      title="Play with friends"
      sub="Two to eight players at one private table. AI conductors take the empty chairs."
      scene={cvArt('home/online.webp')}
      onBack={onBack}
      backId="cv-ol-back"
      right={
        <label className="cm-name">
          <span>You play as</span>
          <input
            value={name}
            onChange={e => setName(e.target.value.slice(0, 20))}
            maxLength={20}
            autoComplete="nickname"
            data-testid="cv-ol-name"
          />
        </label>
      }
    >
      <div className="cm-isles">
        <section aria-labelledby="cv-ol-host-h">
          <h2 id="cv-ol-host-h">Host a table</h2>
          <p>You get a six-letter code to share, and you decide when it starts.</p>
          <div className="ask">
            <b>AI strength</b>
            <Pick
              label="AI strength"
              value={diff}
              onChange={setDiff}
              options={DIFFICULTIES.map(d => ({ v: d, label: DIFFICULTY_INFO[d].name }))}
            />
          </div>
          <div className="ask">
            <b>Arena</b>
            <Pick
              label="Arena"
              value={arena}
              onChange={setArena}
              options={ARENA_LIST.filter(a => arenaOpen.includes(a)).map(a => ({ v: a, label: arenaShort[a] }))}
            />
          </div>
          <Act main big onClick={() => run('host')} why={busy ? 'Connecting…' : undefined} data-testid="cv-ol-host" data-pad-default>
            Create table
          </Act>
        </section>
        <section aria-labelledby="cv-ol-join-h">
          <h2 id="cv-ol-join-h">Join a table</h2>
          <p>Type the code your friend shares. A table that has started cannot be joined.</p>
          <label className="code">
            <span className="cv-sr">Table code</span>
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
              placeholder="K7M2QX"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={6}
              aria-invalid={code.length > 0 && !codeOk}
              data-testid="cv-ol-code"
              onKeyDown={e => {
                if (e.key === 'Enter' && codeOk && !busy) void run('join');
              }}
            />
            <span className="slots" aria-hidden="true">
              {Array.from({ length: 6 }, (_, i) => (
                <i key={i} className={code[i] ? 'has' : i === code.length ? 'next' : ''}>
                  {code[i] ?? ''}
                </i>
              ))}
            </span>
          </label>
          <Act
            main
            big
            onClick={() => run('join')}
            why={busy ? 'Connecting…' : !codeOk ? 'Enter the six-letter code.' : undefined}
            data-testid="cv-ol-join"
          >
            Join table
          </Act>
        </section>
      </div>
      <footer className="cm-server">
        <p>
          No account, no chat, no ranking. Results stay a private note on this device.
          {isUnlockAll() && <span data-testid="cv-ol-unlock"> Unlock-all test save: looks only, no advantage online.</span>}
        </p>
        <button type="button" className="cm-fold" aria-expanded={adv} onClick={() => setAdv(v => !v)} data-testid="cv-ol-adv">
          Server address
        </button>
        {adv && (
          <label className="cm-input">
            <input
              value={server}
              onChange={e => setServer(e.target.value)}
              spellCheck={false}
              aria-label="Server address"
              aria-invalid={!checkServer(server).ok}
              data-testid="cv-ol-server"
            />
            <small>
              {checkServer(server).ok
                ? 'Public servers must use wss://. ws:// works only for this computer or your home network.'
                : (checkServer(server) as { why: string }).why}{' '}
              <button type="button" onClick={() => setServer(defaultServer())}>
                Use the default
              </button>
            </small>
          </label>
        )}
      </footer>
      {connecting && (
        <div className="cm-link" role="status" aria-live="polite" data-testid="cv-ol-connecting">
          <i className="cv-spin" aria-hidden="true" />
          <p>
            <b>{net?.waking || secs > 6 ? 'Waking the server…' : 'Connecting…'}</b>
            {net?.waking || secs > 6
              ? 'A free server sleeps when idle and can need up to two minutes to wake. Nothing is wrong yet.'
              : 'Reaching the server.'}{' '}
            {elapsedText(secs)}
          </p>
          <Act onClick={cancel} data-testid="cv-ol-cancel">
            Cancel
          </Act>
        </div>
      )}
      {err && !connecting && (
        <div className="cm-link bad" role="alert" data-testid="cv-ol-error">
          <p>
            <b>Could not connect</b>
            {err}
          </p>
          {last.current && (
            <Act main onClick={() => run(last.current!)} data-testid="cv-ol-retry">
              Try again
            </Act>
          )}
          <Act
            onClick={() => {
              setProblem(null);
              net?.close();
              setNet(null);
            }}
          >
            Dismiss
          </Act>
        </div>
      )}
    </Page>
  );
}

/* ---------------------------------------------------------------------------------------- lobby */
function Lobby({ net, arenaOpen, onLeave }: { net: ConvergenceNet; arenaOpen: ArenaKey[]; onLeave: () => void }) {
  const room = net.room as RoomInfo,
    you = room.slots[room.you],
    host = room.you === room.host,
    [copied, setCopied] = useState(false),
    [confirm, setConfirm] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  const humans = room.slots.filter(s => s.kind === 'human'),
    on = humans.filter(s => s.connected),
    waiting = on.filter(s => !s.host && !s.ready).length;
  const why = !host
    ? undefined
    : on.length < 2
      ? 'Waiting for at least one more player to join.'
      : waiting
        ? `Waiting for ${waiting} player${waiting > 1 ? 's' : ''} to be ready.`
        : net.link !== 'open'
          ? 'Reconnecting to the server…'
          : undefined;
  const link =
    net.link === 'open'
      ? `Connected${net.rtt ? `, ${net.rtt} ms` : ''}`
      : net.link === 'reconnecting'
        ? 'Reconnecting…'
        : net.link === 'connecting'
          ? 'Connecting…'
          : 'Connection lost';
  const state = (s: RoomInfo['slots'][number]) =>
    s.kind === 'bot'
      ? DIFFICULTY_INFO[room.difficulty].name
      : !s.connected
        ? 'Reconnecting…'
        : s.host
          ? 'Host'
          : s.ready
            ? 'Ready'
            : 'Not ready';
  return (
    <main className="cm cm-lobby" data-testid="cv-ol-lobby" aria-label="Online table lobby">
      <div className="cm-bg" style={bg(cvArt('online/lobby.webp'))} aria-hidden="true" />
      <header className="cm-head">
        <BackBtn onClick={() => (humans.length > 1 || host ? setConfirm(true) : onLeave())} label="Leave table" testId="cv-ol-leave" />
        <div className="cm-ttl">
          <h1>The Convergence table</h1>
          <p>
            {host
              ? 'Anyone with the code gets a chair until you start.'
              : 'The host starts the tournament. If the host leaves, the next player takes over.'}
          </p>
        </div>
        <div className="cm-right">
          <span className={`cm-ping ${net.link}`} data-testid="cv-ol-link" role="status">
            {link}
          </span>
        </div>
      </header>
      <ol className="cm-chairs" aria-label="Eight chairs">
        {room.slots.map((s, i) => (
          <li
            key={i}
            className={`${s.kind} ${s.connected ? '' : 'off'} ${i === room.you ? 'me' : ''} ${s.host ? 'host' : ''} ${s.kind === 'human' && (s.ready || s.host) ? 'ready' : ''}`}
            data-testid={`cv-ol-slot-${i}`}
            data-kind={s.kind}
            style={{ '--i': i } as CSSProperties}
          >
            <img src={slotArt(i)} alt="" />
            <span>
              <b>{s.kind === 'human' ? (i === room.you ? `${s.name} (you)` : s.name) : 'AI conductor'}</b>
              <small>{state(s)}</small>
            </span>
          </li>
        ))}
      </ol>
      <aside className="cm-table" aria-label="Table settings">
        <div className="code">
          <small>Table code</small>
          <b data-testid="cv-ol-room-code" aria-label={`Table code ${room.code.split('').join(' ')}`}>
            {room.code}
          </b>
          <Act onClick={copy} data-testid="cv-ol-copy">
            {copied ? 'Copied' : 'Copy'}
          </Act>
        </div>
        {host ? (
          <div className="cfg">
            <Pick
              label="Arena"
              value={room.arena}
              onChange={a => net.config(a, room.difficulty)}
              options={ARENA_LIST.filter(a => arenaOpen.includes(a)).map(a => ({ v: a, label: arenaShort[a] }))}
            />
            <Pick
              label="AI strength"
              value={room.difficulty}
              onChange={d => net.config(room.arena, d)}
              options={DIFFICULTIES.map(d => ({ v: d, label: DIFFICULTY_INFO[d].name }))}
            />
          </div>
        ) : (
          <p className="cfg">
            <b>{ARENA_INFO[room.arena].name}</b>AI strength: {DIFFICULTY_INFO[room.difficulty].name}
          </p>
        )}
        <div className="go">
          {net.error && (
            <p role="alert" data-testid="cv-ol-lobby-error">
              {net.error}
            </p>
          )}
          {host ? (
            <>
              <Act main big onClick={() => net.start()} why={why} data-testid="cv-ol-start" data-pad-default>
                Start tournament
              </Act>
              <small>{why ?? `${on.length} players and ${8 - on.length} AI`}</small>
            </>
          ) : (
            <>
              <Act
                main={!you.ready}
                big
                onClick={() => net.ready(!you.ready)}
                data-testid="cv-ol-ready"
                data-pad-default
                aria-pressed={you.ready}
              >
                {you.ready ? 'You are ready' : 'I am ready'}
              </Act>
              <small>{you.ready ? 'Waiting for the host. Press again to wait.' : 'Tell the host when you are set.'}</small>
            </>
          )}
        </div>
      </aside>
      {confirm && (
        <Ask title="Leave this table?" yes="Leave" no="Stay" yesTestId="cv-ol-leave-yes" onYes={onLeave} onNo={() => setConfirm(false)}>
          {host
            ? 'You are the host. Leaving passes the table to the next player.'
            : 'Use the code to join again before the tournament starts.'}
        </Ask>
      )}
    </main>
  );
}
