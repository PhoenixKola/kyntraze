/** Online friend duels: connect, host or join a table by its short code, pick a deck, ready up. The duel itself is the normal duel screen. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { toDeck } from '../collection/economy';
import { ART } from '../content/artList';
import { CARD } from '../content/cards';
import { ALL_DECKS, deckCards, deckProblem, type Deck } from '../content/decks';
import { lgCue } from '../presentation/audio';
import { checkServer, defaultServer, remember, savedName, savedServer } from '../net/client';
import { CLOCK_DEFAULT } from '../net/protocol';
import { OnlineSession, readReceipt } from '../net/session';
import type { LegendsSave, Settings } from '../save/save';
import { artUrl } from './Card';
import { Medal } from './Kit';
import '../online.css';

const OFFICIAL = defaultServer();
const ALPHA = /[^A-HJ-NP-Z2-9]/g;
const seconds = (ms: number) => `${Math.round(ms / 1000)} seconds`;

/** Cards of a deck as "2 × Kai Lancer", most expensive last. */
function Roster({ deck }: { deck: Deck }) {
  const rows = useMemo(() => { const n = new Map<string, number>(); for (const id of deckCards(deck)) n.set(id, (n.get(id) ?? 0) + 1); return [...n].sort(([a], [b]) => CARD[a].cost - CARD[b].cost || CARD[a].name.localeCompare(CARD[b].name)); }, [deck]);
  return <ul className="lg-ol-roster" aria-label={`${deck.name}: ${deckCards(deck).length} cards`} data-testid="lg-ol-roster">{rows.map(([id, n]) => <li key={id} className={CARD[id].allegiance}><i>{CARD[id].cost}</i><span>{CARD[id].name}</span><b>{n > 1 ? `×${n}` : ''}</b></li>)}</ul>;
}

export function Online({ save, everything: _everything, session, onSession, onBack, settings }: { save: LegendsSave; everything: boolean; session: OnlineSession | null; onSession: (s: OnlineSession | null) => void; onBack: () => void; settings: () => Settings }) {
  const sub = useMemo(() => ({ subscribe: (f: () => void) => session?.on(f) ?? (() => undefined), get: () => session?.version ?? 0 }), [session]);
  useSyncExternalStore(sub.subscribe, sub.get);
  const [url, setUrl] = useState(savedServer), [name, setName] = useState(() => savedName() || 'Duelist'), [code, setCode] = useState(''), [local, setLocal] = useState(''), [copied, setCopied] = useState(false), [how, setHow] = useState(false), [custom, setCustom] = useState(false), [receipt, setReceipt] = useState(readReceipt);
  const decks = useMemo(() => [...save.decks.map(toDeck), ...ALL_DECKS].map(d => ({ d, why: deckProblem(deckCards(d)) })), [save.decks]);
  const [pick, setPick] = useState<string>(() => decks.find(x => x.d.id === save.deck && !x.why)?.d.id ?? decks.find(x => !x.why)!.d.id);
  const deck = decks.find(x => x.d.id === pick)?.d ?? null, net = session?.net ?? null, room = net?.room ?? null, link = net?.link ?? 'idle', root = useRef<HTMLElement>(null);
  const official = url === OFFICIAL && !custom && !/^wss?:\/\/(127\.0\.0\.1|localhost)/.test(OFFICIAL);
  const error = local || net?.error || '';
  useEffect(() => { if (error) lgCue('ui_error'); }, [error]);
  useEffect(() => { root.current?.querySelector<HTMLElement>('[data-pad-default]')?.focus(); }, [room?.code, link === 'open']);
  const connect = (after: (s: OnlineSession) => void) => {
    setLocal(''); const ok = checkServer(url); if (!ok.ok) { setLocal(ok.why); return; } const clean = name.trim() || 'Duelist'; remember(ok.url, clean);
    let s = session; if (!s || link === 'closed' || s.net.error) { s?.close(); s = new OnlineSession(ok.url, clean, settings, setReceipt); onSession(s); }
    if (deck) s.deck = deck; if (s.net.link === 'open') { after(s); return; }
    s.net.connect().then(() => { if (deck) s!.deck = deck; after(s!); }, () => undefined);
  };
  const leave = () => { session?.leave(); setCode(''); };
  const disconnect = () => { session?.close(); onSession(null); };
  const exit = () => { disconnect(); onBack(); };
  const copy = () => { if (!room) return; const done = () => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }; if (navigator.clipboard?.writeText) navigator.clipboard.writeText(room.code).then(done, () => setLocal('Copy failed. Select the code and copy it by hand.')); else setLocal('Copy is not available here. Select the code and copy it by hand.'); };
  const bg = ART.has('lobby_bg') ? 'lobby_bg' : ART.has('key_title') ? 'key_title' : null;
  const mine = room?.players[room.seat] ?? null, foe = room?.players[room.seat === 0 ? 1 : 0] ?? null, state = room?.state ?? 'lobby';
  const sent = room && mine?.deck, needDeck = !!room && !sent && !!deck && link === 'open';
  useEffect(() => { if (needDeck && session && deck) { session.deck = deck; session.net.setDeck(deckCards(deck)); } }, [needDeck, session, deck, room?.state, room?.code]);
  const readyBlock = !deck || !room || !foe, label = link === 'open' ? `Connected${net && net.rtt ? ` · ${net.rtt} ms` : ''}` : link === 'reconnecting' ? 'Reconnecting…' : link === 'connecting' ? 'Connecting…' : link === 'closed' && session ? 'Disconnected' : 'Not connected';

  return (
    <main ref={root} className="lg-online" data-testid="lg-online">
      <div className={`lg-online-bg ${bg ? '' : 'plain'}`} aria-hidden="true" style={bg ? { backgroundImage: `url(${artUrl(bg)})` } : undefined} />
      <header>
        <button type="button" className="lg-btn" onClick={exit} data-testid="lg-online-back" data-pad-cancel>
          ← LEGENDS
        </button>
        <div className="ttl">
          <small>FRACTURE LEGENDS</small>
          <h1>ONLINE FRIEND DUELS</h1>
        </div>
        <p className={`lg-ol-link ${link}`} role="status" data-testid="lg-ol-link">
          <i aria-hidden="true" />
          {label}
        </p>
      </header>
      <div className="lg-online-body">
        <section className="lg-ol-card" aria-label="Table">
          {!room ? (
            <>
              <h2>
                <Medal n="server" size="sm" />
                Find a table
              </h2>
              <ol className="lgf-steps">
                <li>
                  <i>1</i>
                  <div className="body">
                    <label>
                      Your name
                      <input value={name} maxLength={20} onChange={e => setName(e.target.value)} data-testid="lg-ol-name" autoComplete="off" />
                    </label>
                    {official ? (
                      <p className="lg-ol-official" data-testid="lg-ol-official">
                        <Medal n="server" size="sm" />
                        <span>
                          Official server <b>{OFFICIAL.replace(/^wss?:\/\//, '').replace(/\/legends$/, '')}</b>
                        </span>{' '}
                        <button type="button" className="lg-ol-how" onClick={() => setCustom(true)} data-testid="lg-ol-custom">
                          Use a custom server
                        </button>
                      </p>
                    ) : (
                      <label>
                        Server
                        <input
                          value={url}
                          onChange={e => setUrl(e.target.value)}
                          spellCheck={false}
                          inputMode="url"
                          data-testid="lg-ol-server"
                          aria-describedby="lg-ol-server-help"
                        />
                      </label>
                    )}
                    {link === 'connecting' && /onrender\.com/.test(url) && (
                      <small role="status" data-testid="lg-ol-wake" className="wake">
                        <i className="spin" aria-hidden="true" />
                        Free hosting sleeps when idle. Waking the server can take up to two minutes; keep this screen open.
                      </small>
                    )}
                    {!official && (
                      <small id="lg-ol-server-help">
                        Hosting yourself? Run <code>npm run server</code>, then use <code>ws://127.0.0.1:2567/legends</code>. A public server must be{' '}
                        <code>wss://</code>.{' '}
                        <button
                          type="button"
                          className="lg-ol-how"
                          onClick={() => {
                            setUrl(OFFICIAL);
                            setCustom(false);
                          }}
                        >
                          Use the official server
                        </button>
                      </small>
                    )}
                  </div>
                </li>
                <li>
                  <i>2</i>
                  <div className="body doors">
                    <div className="door host">
                      <Medal n="host" size="lg" />
                      <b>Host a table</b>
                      <small>Get a code and share it</small>
                      <button
                        type="button"
                        className="lg-btn primary"
                        disabled={!deck || link === 'connecting'}
                        onClick={() => connect(s => s.net.create())}
                        data-testid="lg-ol-host"
                        data-pad-default
                      >
                        {link === 'connecting' ? 'CONNECTING…' : 'HOST A TABLE'}
                      </button>
                    </div>
                    <div className="or" aria-hidden="true">
                      <span>or</span>
                    </div>
                    <form
                      className="door join"
                      onSubmit={e => {
                        e.preventDefault();
                        if (code.length === 6) connect(s => s.net.join(code));
                      }}
                    >
                      <Medal n="join" size="lg" />
                      <b>Join a friend</b>
                      <small>Type their six letters</small>
                      <input
                        className="code"
                        value={code}
                        maxLength={6}
                        placeholder="CODE"
                        aria-label="Table code"
                        onChange={e => setCode(e.target.value.toUpperCase().replace(ALPHA, ''))}
                        data-testid="lg-ol-code"
                        autoComplete="off"
                        spellCheck={false}
                      />
                      <button type="submit" className="lg-btn" disabled={code.length !== 6 || !deck || link === 'connecting'} data-testid="lg-ol-join">
                        JOIN
                      </button>
                    </form>
                  </div>
                </li>
              </ol>
            </>
          ) : (
            <>
              <h2>{state === 'over' ? 'Rematch table' : 'Your table'}</h2>
              <div className="lg-ol-code" aria-label={`Table code ${room.code.split('').join(' ')}`}>
                <span data-testid="lg-ol-room-code">{room.code}</span>
                <button type="button" className="lg-btn" onClick={copy} data-testid="lg-ol-copy">
                  {copied ? 'COPIED' : 'COPY CODE'}
                </button>
              </div>
              <small>Give your friend this code{url !== savedServer() ? '' : ''}. They must use the same server and the same version of the game.</small>
              <ul className="lg-ol-seats" aria-label="Players">
                {([mine, foe] as const).map((p, i) => (
                  <li
                    key={i}
                    className={`${i === 0 ? 'you' : 'them'} ${p ? (p.connected ? '' : 'away') : 'empty'}`}
                    data-testid={i === 0 ? 'lg-ol-you' : 'lg-ol-foe'}
                  >
                    <b>
                      {p ? p.name : 'Waiting for a friend…'}
                      {i === 0 && p ? ' (you)' : ''}
                    </b>
                    <small>
                      {!p
                        ? 'Share the code above'
                        : !p.connected
                          ? 'Connection lost. Their seat is held for a while.'
                          : p.ready
                            ? 'READY'
                            : p.deck
                              ? 'Deck chosen'
                              : 'Choosing a deck'}
                    </small>
                  </li>
                ))}
              </ul>
              <div className="lg-ol-row">
                <button
                  type="button"
                  className={`lg-btn ${mine?.ready ? '' : 'primary'}`}
                  disabled={readyBlock || link !== 'open'}
                  onClick={() => session!.net.ready(!mine?.ready)}
                  data-testid="lg-ol-ready"
                  data-pad-default
                >
                  {mine?.ready
                    ? foe?.ready
                      ? 'STARTING…'
                      : 'WAITING FOR YOUR FRIEND · CANCEL'
                    : foe
                      ? state === 'over'
                        ? 'REMATCH'
                        : 'READY'
                      : 'READY (NEEDS A FRIEND)'}
                </button>
                <button type="button" className="lg-btn danger" onClick={leave} data-testid="lg-ol-leave">
                  LEAVE TABLE
                </button>
              </div>
            </>
          )}
          {error && (
            <p className="lg-ol-error" role="alert" data-testid="lg-ol-error">
              {error}
            </p>
          )}
          <button type="button" className="lg-ol-how" aria-expanded={how} onClick={() => setHow(h => !h)} data-testid="lg-ol-how">
            {how ? '▾' : '▸'} How online duels work
          </button>
          {how && (
            <ul className="lg-ol-help" data-testid="lg-ol-help">
              <li>Every move is checked by the server; it also shuffles the decks and keeps the clock.</li>
              <li>
                You have {seconds(CLOCK_DEFAULT.main)} for each decision ({seconds(CLOCK_DEFAULT.mulligan)} for the opening hand). When time runs out the server
                passes, declines to block or keeps your hand. It never plays a card for you.
              </li>
              <li>{CLOCK_DEFAULT.strikes} missed decisions in a row forfeit the duel. Any move you choose yourself resets the count.</li>
              <li>
                If your connection drops, the clock pauses for up to {seconds(CLOCK_DEFAULT.grace)} (once per duel) and the game rejoins you automatically.
              </li>
              <li>Friend duels are unranked. They pay no Echo Shards and change no collection, and the record on this screen is only a local note.</li>
            </ul>
          )}
        </section>
        <section className="lg-ol-card decks" aria-label="Deck">
          <h2>
            <Medal n="deck" size="sm" />
            Your deck
          </h2>
          <div className="lg-ol-decks" role="radiogroup" aria-label="Deck for online duels">
            {decks.map(({ d, why }) => (
              <button
                key={d.id}
                type="button"
                role="radio"
                aria-checked={pick === d.id}
                disabled={!!why}
                className={`lg-ol-deck ${pick === d.id ? 'on' : ''}`}
                onClick={() => {
                  setPick(d.id);
                  if (session) session.pickDeck(d);
                }}
                data-testid={`lg-ol-deck-${d.id}`}
                title={why ?? d.blurb}
              >
                <img className="th" src={artUrl(`cards/${d.champion}`)} alt="" draggable={false} />
                <span>
                  <b>{d.name}</b>
                  <small>{why ?? d.heroes.map(h => h.toUpperCase()).join(' + ')}</small>
                </span>
              </button>
            ))}
          </div>
          {deck && (
            <>
              <p className="lg-ol-legal" data-testid="lg-ol-legal">
                <b>{deckCards(deck).length}/30</b> · legal for online play · any card is allowed, you do not need to own it
              </p>
              <Roster deck={deck} />
            </>
          )}
        </section>
      </div>
      <footer>
        <span data-testid="lg-ol-receipt">
          Friend-duel record (this device only, unranked): {receipt.wins} won · {receipt.losses} lost · {receipt.draws} drawn
        </span>
      </footer>
    </main>
  );
}
