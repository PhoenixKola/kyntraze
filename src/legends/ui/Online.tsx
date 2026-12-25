/** Online friend duels: connect, host or join a table by its short code, pick a deck, ready up. The duel itself is the normal duel screen. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { toDeck } from '../collection/economy';
import { CARD } from '../content/cards';
import { ALL_DECKS, deckCards, deckProblem, type Deck } from '../content/decks';
import { lgCue } from '../presentation/audio';
import { LOCAL_SERVER_URL, serverSleeps } from '../../net/config';
import { checkServer, defaultServer, remember, savedName, savedServer } from '../net/client';
import { CLOCK_DEFAULT, LEGENDS_PATH } from '../net/protocol';
import { OnlineSession, readReceipt } from '../net/session';
import type { LegendsSave, Settings } from '../save/save';
import { heroNames } from './DeckChooser';
import { DeckBox } from './Library';
import { Page, Painting } from './Kit';

const OFFICIAL = defaultServer();
const ALPHA = /[^A-HJ-NP-Z2-9]/g;
const seconds = (ms: number) => `${Math.round(ms / 1000)} seconds`;

/** The cards of a deck, cheapest first. */
function Roster({ deck }: { deck: Deck }) {
  const rows = useMemo(() => {
    const n = new Map<string, number>();
    for (const id of deckCards(deck)) n.set(id, (n.get(id) ?? 0) + 1);
    return [...n].sort(([a], [b]) => CARD[a].cost - CARD[b].cost || CARD[a].name.localeCompare(CARD[b].name));
  }, [deck]);
  return (
    <ul className="lm-roster" aria-label={`${deck.name}: ${deckCards(deck).length} cards`} data-testid="lg-ol-roster">
      {rows.map(([id, n]) => (
        <li key={id} className={CARD[id].allegiance}>
          <i>{CARD[id].cost}</i>
          <span>{CARD[id].name}</span>
          {n > 1 && <b>×{n}</b>}
        </li>
      ))}
    </ul>
  );
}

export function Online({
  save,
  everything: _everything,
  session,
  onSession,
  onBack,
  settings,
}: {
  save: LegendsSave;
  everything: boolean;
  session: OnlineSession | null;
  onSession: (s: OnlineSession | null) => void;
  onBack: () => void;
  settings: () => Settings;
}) {
  const sub = useMemo(
    () => ({ subscribe: (f: () => void) => session?.on(f) ?? (() => undefined), get: () => session?.version ?? 0 }),
    [session],
  );
  useSyncExternalStore(sub.subscribe, sub.get);
  const [url, setUrl] = useState(savedServer),
    [name, setName] = useState(() => savedName() || 'Duelist'),
    [code, setCode] = useState(''),
    [local, setLocal] = useState(''),
    [copied, setCopied] = useState(false),
    [how, setHow] = useState(false),
    [custom, setCustom] = useState(false),
    [receipt, setReceipt] = useState(readReceipt),
    [list, setList] = useState(false);
  const decks = useMemo(() => [...save.decks.map(toDeck), ...ALL_DECKS].map(d => ({ d, why: deckProblem(deckCards(d)) })), [save.decks]);
  const [pick, setPick] = useState<string>(() => decks.find(x => x.d.id === save.deck && !x.why)?.d.id ?? decks.find(x => !x.why)!.d.id);
  const deck = decks.find(x => x.d.id === pick)?.d ?? null,
    net = session?.net ?? null,
    room = net?.room ?? null,
    link = net?.link ?? 'idle',
    root = useRef<HTMLDivElement>(null);
  const official = url === OFFICIAL && !custom && !/^wss?:\/\/(127\.0\.0\.1|localhost)/.test(OFFICIAL);
  const error = local || net?.error || '';
  useEffect(() => {
    if (error) lgCue('ui_error');
  }, [error]);
  useEffect(() => {
    root.current?.querySelector<HTMLElement>('[data-pad-default]')?.focus();
  }, [room?.code, link === 'open']);
  const connect = (after: (s: OnlineSession) => void) => {
    setLocal('');
    const ok = checkServer(url);
    if (!ok.ok) {
      setLocal(ok.why);
      return;
    }
    const clean = name.trim() || 'Duelist';
    remember(ok.url, clean);
    let s = session;
    if (!s || link === 'closed' || s.net.error) {
      s?.close();
      s = new OnlineSession(ok.url, clean, settings, setReceipt);
      onSession(s);
    }
    if (deck) s.deck = deck;
    if (s.net.link === 'open') {
      after(s);
      return;
    }
    s.net.connect().then(
      () => {
        if (deck) s!.deck = deck;
        after(s!);
      },
      () => undefined,
    );
  };
  const leave = () => {
    session?.leave();
    setCode('');
  };
  const disconnect = () => {
    session?.close();
    onSession(null);
  };
  const exit = () => {
    disconnect();
    onBack();
  };
  const copy = () => {
    if (!room) return;
    const done = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    };
    if (navigator.clipboard?.writeText)
      navigator.clipboard.writeText(room.code).then(done, () => setLocal('Copy failed. Select the code and copy it by hand.'));
    else setLocal('Copy is not available here. Select the code and copy it by hand.');
  };
  const mine = room?.players[room.seat] ?? null,
    foe = room?.players[room.seat === 0 ? 1 : 0] ?? null,
    state = room?.state ?? 'lobby';
  const sent = room && mine?.deck,
    needDeck = !!room && !sent && !!deck && link === 'open';
  useEffect(() => {
    if (needDeck && session && deck) {
      session.deck = deck;
      session.net.setDeck(deckCards(deck));
    }
  }, [needDeck, session, deck, room?.state, room?.code]);
  const readyBlock = !deck || !room || !foe,
    label =
      link === 'open'
        ? `Connected${net?.rtt ? ` · ${net.rtt} ms` : ''}`
        : link === 'reconnecting'
          ? 'Reconnecting…'
          : link === 'connecting'
            ? 'Connecting…'
            : link === 'closed' && session
              ? 'Disconnected'
              : 'Not connected';

  const seat = (p: typeof mine, you: boolean) => (
    <section
      className={`seat ${you ? 'you' : 'them'} ${p ? (p.connected ? '' : 'away') : 'free'} ${p?.ready ? 'ready' : ''}`}
      data-testid={you ? 'lg-ol-you' : 'lg-ol-foe'}
    >
      {you && deck && <Painting hero={deck.heroes[0]} />}
      {!you && <span className="veil" aria-hidden="true" />}
      <div>
        <b>
          {p ? p.name : 'Waiting for a friend…'}
          {you && p ? ' (you)' : ''}
        </b>
        <small>
          {!p
            ? 'Share the code to fill this seat'
            : !p.connected
              ? 'Connection lost. Their seat is held for a while.'
              : p.ready
                ? 'READY'
                : p.deck
                  ? 'Deck chosen'
                  : 'Choosing a deck'}
        </small>
      </div>
    </section>
  );
  return (
    <Page
      testId="lg-online"
      title="Online duels"
      onBack={exit}
      backTestId="lg-online-back"
      art="lobby_bg"
      className={`lm-online ${room ? 'seated' : ''}`}
      right={
        <p className={`lm-link ${link}`} role="status" data-testid="lg-ol-link">
          <i aria-hidden="true" />
          {label}
        </p>
      }
      foot={
        <p data-testid="lg-ol-receipt">
          Friend duels on this device: {receipt.wins} won, {receipt.losses} lost, {receipt.draws} drawn. Never ranked.
        </p>
      }
    >
      <div className="table" ref={root}>
        {!room ? (
          <>
            <div className="doors">
              <section className="host">
                <h2>Host a table</h2>
                <p>You get a code of six letters. Send it to your friend.</p>
                <button
                  type="button"
                  className="kz-b primary"
                  disabled={!deck || link === 'connecting'}
                  onClick={() => connect(s => s.net.create())}
                  data-testid="lg-ol-host"
                  data-pad-default
                >
                  {link === 'connecting' ? 'Connecting…' : 'Host a table'}
                </button>
              </section>
              <form
                className="join"
                onSubmit={e => {
                  e.preventDefault();
                  if (code.length === 6) connect(s => s.net.join(code));
                }}
              >
                <h2>Join a friend</h2>
                <p>Type the six letters they sent you.</p>
                <div className="lm-codein">
                  <input
                    value={code}
                    maxLength={6}
                    aria-label="Table code"
                    onChange={e => setCode(e.target.value.toUpperCase().replace(ALPHA, ''))}
                    data-testid="lg-ol-code"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  {Array.from({ length: 6 }, (_, i) => (
                    <i key={i} className={i === code.length ? 'at' : ''} aria-hidden="true">
                      {code[i] ?? ''}
                    </i>
                  ))}
                </div>
                <button
                  type="submit"
                  className="kz-b"
                  disabled={code.length !== 6 || !deck || link === 'connecting'}
                  data-testid="lg-ol-join"
                >
                  Join the table
                </button>
              </form>
            </div>
            <div className="who">
              <label>
                Your name
                <input value={name} maxLength={20} onChange={e => setName(e.target.value)} data-testid="lg-ol-name" autoComplete="off" />
              </label>
              {official ? (
                <p data-testid="lg-ol-official">
                  Official server{' '}
                  <button type="button" className="lm-word" onClick={() => setCustom(true)} data-testid="lg-ol-custom">
                    Use another server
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
              {!official && (
                <small id="lg-ol-server-help">
                  To host yourself, run <code>npm run server</code> and use <code>{`${LOCAL_SERVER_URL}${LEGENDS_PATH}`}</code>. A public
                  server must be <code>wss://</code>.{' '}
                  <button
                    type="button"
                    className="lm-word"
                    onClick={() => {
                      setUrl(OFFICIAL);
                      setCustom(false);
                    }}
                  >
                    Use the official server
                  </button>
                </small>
              )}
              {link === 'connecting' && serverSleeps(url) && (
                <small role="status" data-testid="lg-ol-wake" className="wake">
                  The free server sleeps when nobody plays. Waking it can take two minutes; keep this screen open.
                </small>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="seats">
              {seat(mine, true)}
              <div className="between">
                <small>{state === 'over' ? 'Rematch table' : 'Table code'}</small>
                <strong role="img" data-testid="lg-ol-room-code" aria-label={`Table code ${room.code.split('').join(' ')}`}>
                  {room.code}
                </strong>
                <button type="button" className="kz-b" onClick={copy} data-testid="lg-ol-copy">
                  {copied ? 'Copied' : 'Copy the code'}
                </button>
              </div>
              {seat(foe, false)}
            </div>
            <div className="acts">
              <button
                type="button"
                className={`kz-b ${mine?.ready ? '' : 'primary'}`}
                disabled={readyBlock || link !== 'open'}
                onClick={() => session!.net.ready(!mine?.ready)}
                data-testid="lg-ol-ready"
                data-pad-default
              >
                {mine?.ready
                  ? foe?.ready
                    ? 'Starting…'
                    : 'Waiting for your friend. Cancel'
                  : foe
                    ? state === 'over'
                      ? 'Rematch'
                      : 'I am ready'
                    : 'Ready (needs a friend)'}
              </button>
              <button type="button" className="kz-b danger" onClick={leave} data-testid="lg-ol-leave">
                Leave the table
              </button>
            </div>
          </>
        )}
        {error && (
          <p className="oops" role="alert" data-testid="lg-ol-error">
            {error}
          </p>
        )}
        <button type="button" className="lm-word how" aria-expanded={how} onClick={() => setHow(h => !h)} data-testid="lg-ol-how">
          How online duels work
        </button>
        {how && (
          <ul className="rules" data-testid="lg-ol-help">
            <li>Every move is checked by the server; it also shuffles the decks and keeps the clock.</li>
            <li>
              You have {seconds(CLOCK_DEFAULT.main)} for each decision ({seconds(CLOCK_DEFAULT.mulligan)} for the opening hand). When time
              runs out the server passes, declines to block or keeps your hand. It never plays a card for you.
            </li>
            <li>{CLOCK_DEFAULT.strikes} missed decisions in a row forfeit the duel. Any move you choose yourself resets the count.</li>
            <li>
              If your connection drops, the clock pauses for up to {seconds(CLOCK_DEFAULT.grace)} (once per duel) and the game rejoins you
              automatically.
            </li>
            <li>Friend duels are unranked. They pay no Echo Shards and change no collection.</li>
          </ul>
        )}
      </div>
      <section className="bring" aria-label="Deck">
        <header>
          <h2>Your deck</h2>
          {deck && (
            <p data-testid="lg-ol-legal">
              <b>{deckCards(deck).length}/30</b> cards. Any card is allowed here, owned or not.{' '}
              <button type="button" className="lm-word" aria-expanded={list} onClick={() => setList(v => !v)} data-testid="lg-ol-cards">
                {list ? 'Show the decks' : 'See its cards'}
              </button>
            </p>
          )}
        </header>
        {list && deck ? (
          <Roster deck={deck} />
        ) : (
          <div className="lm-boxes" role="radiogroup" aria-label="Deck for online duels">
            {decks.map(({ d, why }) => (
              <button
                key={d.id}
                type="button"
                role="radio"
                aria-checked={pick === d.id}
                disabled={!!why}
                className={`lm-box pick ${pick === d.id ? 'on' : ''} ${why ? 'locked' : ''}`}
                onClick={() => {
                  setPick(d.id);
                  if (session) session.pickDeck(d);
                }}
                data-testid={`lg-ol-deck-${d.id}`}
                title={why ?? d.blurb}
              >
                <DeckBox champion={d.champion} hero={d.heroes[0]} name={d.name} line={why ?? heroNames(d)} />
              </button>
            ))}
          </div>
        )}
      </section>
    </Page>
  );
}
