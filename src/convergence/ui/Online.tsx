/** Fracture Convergence online: connect, host or join a six-letter table, the celestial lobby with eight visible chairs, then the match itself. The server owns everything that matters; this file only asks it for things and shows what it answers, in plain words, with no browser alerts and no invented progress. */
import { isUnlockAll } from '../../core/profileStore';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { DIFFICULTIES, DIFFICULTY_INFO, type Difficulty } from '../core/ai';
import type { ArenaKey } from '../core/tournament';
import type { ArtTables } from '../presentation/art';
import type { Settings } from '../save/save';
import { ConvergenceNet, checkServer, defaultServer, remember, savedName, savedServer } from '../net/client';
import { cleanName, validCode, type RoomInfo } from '../net/protocol';
import { ARENA_INFO } from './Setup';
import { MatchScreen } from './MatchScreen';
import type { OnlineNote } from './EndScreen';
import { Btn, Seg, cvArt } from './kit';

const ARENA_LIST: ArenaKey[] = ['aether', 'gloam', 'ashen', 'paradox'];
const arenaShort: Record<ArenaKey, string> = { aether: 'Aetherfall', gloam: 'Gloam', ashen: 'Ashen', paradox: 'Paradox' };
const elapsedText = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`);
const slotArt = (i: number) => cvArt(`online/s${i}.webp`);

export function OnlineRoot({ art, settings, onSettings, onExit, onNote, arenaOpen, defaults }: { art: ArtTables; settings: Settings; onSettings: (s: Settings) => void; onExit: () => void; onNote: (n: OnlineNote) => boolean; arenaOpen: ArenaKey[]; defaults: { arena: ArenaKey; difficulty: Difficulty } }) {
  const [net, setNet] = useState<ConvergenceNet | null>(null), [, bump] = useReducer((n: number) => n + 1, 0), netRef = useRef<ConvergenceNet | null>(null); netRef.current = net;
  useEffect(() => net?.on(bump), [net]);
  useEffect(() => () => { netRef.current?.close(); }, []);
  const leave = useCallback(() => { netRef.current?.close(); setNet(null); }, []);
  if (net && net.room && net.room.state !== 'lobby') return <MatchScreen art={art} settings={settings} onSettings={onSettings} session={{ kind: 'online', net }} onExit={() => { leave(); onExit(); }} onNote={onNote} onLobby={() => { /* the room message already moved the table back to the lobby */ }}/>;
  if (net && net.room) return <Lobby net={net} arenaOpen={arenaOpen} onLeave={() => { net.leave(); leave(); }}/>;
  return <Connect defaults={defaults} onBack={onExit} setNet={setNet} net={net} arenaOpen={arenaOpen}/>;
}

/* ---------------------------------------------------------------------------------------- connect */
function Connect({ defaults, onBack, net, setNet, arenaOpen }: { defaults: { arena: ArenaKey; difficulty: Difficulty }; onBack: () => void; net: ConvergenceNet | null; setNet: (n: ConvergenceNet | null) => void; arenaOpen: ArenaKey[] }) {
  const [name, setName] = useState(savedName() || 'Conductor'), [code, setCode] = useState(''), [server, setServer] = useState(savedServer()), [adv, setAdv] = useState(false), [arena, setArena] = useState<ArenaKey>(arenaOpen.includes(defaults.arena) ? defaults.arena : arenaOpen[0] ?? 'aether'), [diff, setDiff] = useState<Difficulty>(defaults.difficulty);
  const [problem, setProblem] = useState<string | null>(null), [busy, setBusy] = useState<null | 'host' | 'join'>(null), [secs, setSecs] = useState(0), last = useRef<null | 'host' | 'join'>(null), [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => net?.on(bump), [net]);
  useEffect(() => { if (!busy) return; const t0 = Date.now(), id = setInterval(() => setSecs(Math.floor((Date.now() - t0) / 1000)), 500); return () => clearInterval(id); }, [busy]);
  const codeOk = validCode(code.trim().toUpperCase()), cleaned = cleanName(name);
  const run = async (kind: 'host' | 'join') => {
    setProblem(null); last.current = kind; if (!cleaned) { setProblem('Enter a display name first.'); return; }
    if (kind === 'join' && !codeOk) { setProblem('A table code is six letters and numbers, like K7M2QX.'); return; }
    const chk = checkServer(server); if (!chk.ok) { setProblem(chk.why); setAdv(true); return; }
    remember(chk.url, cleaned); net?.close(); const n = new ConvergenceNet(chk.url, cleaned); setNet(n); setBusy(kind); setSecs(0);
    try { await n.connect(); } catch { setBusy(null); setProblem(n.error ?? 'Could not reach the server.'); setNet(null); return; }
    if (kind === 'host') n.create(arena, diff); else n.join(code.trim().toUpperCase());
    // a refusal arrives as an error frame (no table, locked, full, started); a success moves the screen on by itself
    setTimeout(() => setBusy(b => (b === kind ? null : b)), 600);
  };
  useEffect(() => { if (net?.error && !busy && !net.room) setProblem(net.error); }, [net?.seq, busy, net?.room, net?.error]);
  const cancel = () => { net?.close(); setNet(null); setBusy(null); setProblem(null); };
  const connecting = !!busy && (!net || net.link !== 'open' || !net.room) && !(net?.error && net.link === 'open');
  const err = problem ?? (net && !net.room ? net.error : null);
  return <main className="cv-online cv-ol-connect" data-testid="cv-ol-connect" aria-label="Online tournament">
    <div className="cv-menu-art" style={{ backgroundImage: `url(${cvArt('home/online.webp')})` }} aria-hidden="true"/><div className="cv-menu-shade" aria-hidden="true"/>
    <header className="cv-acad-top"><Btn v="quiet" onClick={onBack} data-pad-cancel data-testid="cv-ol-back">‹ BACK</Btn><div><p className="cv-eyebrow"><i/>ONLINE</p><h1>PLAY WITH FRIENDS</h1></div>{isUnlockAll() && <p className="cv-chip warn cv-home-unlock" data-testid="cv-ol-unlock">UNLOCK-ALL TEST SAVE · cosmetics only · no online advantage</p>}</header>
    <div className="cv-ol-grid">
      <section className="cv-ol-card host" aria-labelledby="cv-ol-host-h"><span className="cv-ol-tag">YOU HOST</span><h2 id="cv-ol-host-h">HOST A TABLE</h2>
        <p className="cv-sub">Open a private table, share the six-letter code and start when everyone is ready. AI conductors fill the empty chairs, so two players are enough.</p>
        <div className="cv-ol-pick"><span id="cv-ol-diff">AI STRENGTH</span><Seg label="AI strength" value={diff} onChange={setDiff} options={DIFFICULTIES.map(d => ({ v: d, label: DIFFICULTY_INFO[d].name }))}/></div>
        <div className="cv-ol-pick"><span>ARENA</span><Seg label="Arena" value={arena} onChange={setArena} options={ARENA_LIST.filter(a => arenaOpen.includes(a)).map(a => ({ v: a, label: arenaShort[a] }))}/></div>
        <Btn v="primary" onClick={() => run('host')} why={busy ? 'Connecting…' : undefined} data-testid="cv-ol-host" data-pad-default>CREATE TABLE<small>{ARENA_INFO[arena].name} · AI {DIFFICULTY_INFO[diff].name}</small></Btn></section>
      <section className="cv-ol-card join" aria-labelledby="cv-ol-join-h"><span className="cv-ol-tag">A FRIEND HOSTS</span><h2 id="cv-ol-join-h">JOIN A TABLE</h2>
        <p className="cv-sub">Type the six-letter code your friend shares. A table that has started cannot be joined.</p>
        <label className="cv-ol-field"><span>TABLE CODE</span><input value={code} onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="K7M2QX" inputMode="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={6} aria-invalid={code.length > 0 && !codeOk} data-testid="cv-ol-code" onKeyDown={e => { if (e.key === 'Enter' && codeOk && !busy) void run('join'); }}/></label>
        <Btn v="primary" onClick={() => run('join')} why={busy ? 'Connecting…' : !codeOk ? 'Enter the six-letter code.' : undefined} data-testid="cv-ol-join">JOIN TABLE</Btn></section>
      <aside className="cv-ol-side" aria-label="Your name and server"><label className="cv-ol-field"><span>YOUR NAME</span><input value={name} onChange={e => setName(e.target.value.slice(0, 20))} maxLength={20} autoComplete="nickname" data-testid="cv-ol-name"/></label>
        <p className="cv-sub">Friends see this name. No account, no chat, no ranking: results stay a private note on this device.</p>
        <button type="button" className="cv-advtoggle" aria-expanded={adv} onClick={() => setAdv(v => !v)} data-testid="cv-ol-adv">{adv ? '▾' : '▸'} SERVER</button>
        {adv && <label className="cv-ol-field"><span>SERVER ADDRESS</span><input value={server} onChange={e => setServer(e.target.value)} spellCheck={false} aria-invalid={!checkServer(server).ok} data-testid="cv-ol-server"/><small>{checkServer(server).ok ? 'Public servers must use wss://. ws:// works only for this computer or your home network.' : (checkServer(server) as { why: string }).why}</small><button type="button" className="cv-linkbtn" onClick={() => setServer(defaultServer())}>Use the default address</button></label>}</aside>
    </div>
    {connecting && <div className="cv-ol-status" role="status" aria-live="polite" data-testid="cv-ol-connecting"><i className="cv-spin" aria-hidden="true"/><span><b>{net?.waking || secs > 6 ? 'Waking the server…' : 'Connecting…'}</b><small>{net?.waking || secs > 6 ? 'A free server sleeps when idle and can need up to two minutes to wake. Nothing is wrong yet.' : 'Reaching the server.'} · {elapsedText(secs)}</small></span><Btn v="quiet" onClick={cancel} data-testid="cv-ol-cancel">CANCEL</Btn></div>}
    {err && !connecting && <div className="cv-ol-error" role="alert" data-testid="cv-ol-error"><span><b>Could not connect</b><small>{err}</small></span>{last.current && <Btn v="primary" onClick={() => run(last.current!)} data-testid="cv-ol-retry">TRY AGAIN</Btn>}<Btn v="quiet" onClick={() => { setProblem(null); net?.close(); setNet(null); }}>DISMISS</Btn></div>}
  </main>;
}

/* ---------------------------------------------------------------------------------------- lobby */
function Lobby({ net, arenaOpen, onLeave }: { net: ConvergenceNet; arenaOpen: ArenaKey[]; onLeave: () => void }) {
  const room = net.room as RoomInfo, you = room.slots[room.you], host = room.you === room.host, [copied, setCopied] = useState(false), [confirm, setConfirm] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(room.code); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { setCopied(false); } };
  const humans = room.slots.filter(s => s.kind === 'human'), on = humans.filter(s => s.connected), waiting = on.filter(s => !s.host && !s.ready).length;
  const why = !host ? undefined : on.length < 2 ? 'Waiting for at least one more player to join.' : waiting ? `Waiting for ${waiting} player${waiting > 1 ? 's' : ''} to be ready.` : net.link !== 'open' ? 'Reconnecting to the server…' : undefined;
  const link = net.link === 'open' ? `CONNECTED${net.rtt ? ` · ${net.rtt} ms` : ''}` : net.link === 'reconnecting' ? 'RECONNECTING…' : net.link.toUpperCase();
  return (
    <main className="cv-online cv-ol-lobby" data-testid="cv-ol-lobby" aria-label="Online table lobby">
      <div className="cv-ol-chamber" style={{ backgroundImage: `url(${cvArt('online/lobby.webp')})` }} aria-hidden="true" />
      <div className="cv-ol-shade" aria-hidden="true" />
      <header className="cv-ol-top">
        <Btn v="quiet" onClick={() => (humans.length > 1 || host ? setConfirm(true) : onLeave())} data-pad-cancel data-testid="cv-ol-leave">
          ‹ LEAVE TABLE
        </Btn>
        <div className="cv-ol-title">
          <p className="cv-eyebrow">
            <i />
            {host ? 'YOU ARE THE HOST' : 'JOINED A TABLE'}
          </p>
          <h1>THE CONVERGENCE TABLE</h1>
        </div>
        <span className={`cv-ol-link ${net.link}`} data-testid="cv-ol-link" role="status">
          {link}
        </span>
      </header>
      <section className="cv-ol-seats" aria-label="Eight chairs">
        <ol>
          {room.slots.map((s, i) => (
            <li
              key={i}
              className={`${s.kind} ${s.connected ? '' : 'off'} ${i === room.you ? 'me' : ''} ${s.host ? 'host' : ''} ${s.kind === 'human' && (s.ready || s.host) ? 'ready' : ''}`}
              data-testid={`cv-ol-slot-${i}`}
              data-kind={s.kind}
              style={{ ['--i' as string]: i }}
            >
              <span className="sigil" style={{ backgroundImage: `url(${slotArt(i)})` }} aria-hidden="true" />
              <span className="nm">
                <b>{s.kind === 'human' ? (i === room.you ? `${s.name} (you)` : s.name) : 'AI Conductor'}</b>
                <small>
                  {s.kind === 'bot'
                    ? `AI · ${DIFFICULTY_INFO[room.difficulty].name}`
                    : !s.connected
                      ? 'Reconnecting…'
                      : s.host
                        ? 'HOST'
                        : s.ready
                          ? 'READY'
                          : 'NOT READY'}
                </small>
              </span>
            </li>
          ))}
        </ol>
      </section>
      <aside className="cv-ol-panel" aria-label="Table settings">
        <div className="cv-ol-code">
          <small>TABLE CODE</small>
          <b data-testid="cv-ol-room-code" aria-label={`Table code ${room.code.split('').join(' ')}`}>
            {room.code}
          </b>
          <Btn v="secondary" onClick={copy} data-testid="cv-ol-copy">
            {copied ? 'COPIED' : 'COPY CODE'}
          </Btn>
        </div>
        <dl className="cv-ol-facts">
          <div>
            <dt>PLAYERS</dt>
            <dd>
              {humans.length} of 8 · {8 - humans.length} AI
            </dd>
          </div>
          <div>
            <dt>ARENA</dt>
            <dd>{ARENA_INFO[room.arena].name}</dd>
          </div>
          <div>
            <dt>AI STRENGTH</dt>
            <dd>{DIFFICULTY_INFO[room.difficulty].name}</dd>
          </div>
        </dl>
        {host && (
          <div className="cv-ol-cfg">
            <Seg
              label="Arena"
              value={room.arena}
              onChange={a => net.config(a, room.difficulty)}
              options={ARENA_LIST.filter(a => arenaOpen.includes(a)).map(a => ({ v: a, label: arenaShort[a] }))}
            />
            <Seg
              label="AI strength"
              value={room.difficulty}
              onChange={d => net.config(room.arena, d)}
              options={DIFFICULTIES.map(d => ({ v: d, label: DIFFICULTY_INFO[d].name }))}
            />
          </div>
        )}
        {host ? (
          <Btn v="primary" className="cv-ol-go" onClick={() => net.start()} why={why} data-testid="cv-ol-start" data-pad-default>
            START TOURNAMENT<small>{room.canStart ? `${on.length} players · ${8 - on.length} AI` : 'not ready yet'}</small>
          </Btn>
        ) : (
          <Btn
            v={you.ready ? 'secondary' : 'primary'}
            className="cv-ol-go"
            onClick={() => net.ready(!you.ready)}
            data-testid="cv-ol-ready"
            data-pad-default
            aria-pressed={you.ready}
          >
            {you.ready ? 'READY · tap to cancel' : "I'M READY"}
            <small>{you.ready ? 'waiting for the host to start' : 'tell the host when you are set'}</small>
          </Btn>
        )}
        <p className="cv-sub">
          {host
            ? 'Share the code. Anyone who joins before you start gets a chair; nobody can join once it begins.'
            : 'The host starts the tournament. If the host leaves, the next player takes over.'}
        </p>
        {net.error && (
          <p className="cv-ol-inline" role="alert" data-testid="cv-ol-lobby-error">
            {net.error}
          </p>
        )}
      </aside>
      {confirm && (
        <div className="cv-scrim" data-pad-root="">
          <section className="cv-modal" role="dialog" aria-modal="true" aria-label="Leave this table">
            <h2>LEAVE THIS TABLE?</h2>
            <p className="cv-lede">
              {host
                ? 'You are the host. Leaving passes the table to the next player.'
                : 'You will leave the table. Use the code to join again before it starts.'}
            </p>
            <div className="cv-modal-actions">
              <Btn v="danger" onClick={onLeave} data-testid="cv-ol-leave-yes">
                LEAVE
              </Btn>
              <Btn v="primary" onClick={() => setConfirm(false)} data-pad-default data-pad-cancel>
                STAY
              </Btn>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

