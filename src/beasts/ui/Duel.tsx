/** Friend Duel: pick a normalised level-25 team, then duel a friend through a private table code, or practise against the AI. Server-authoritative; nothing here touches the campaign save. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Journal, Options } from '../core/progress';
import { defaultRules, newBattle, type BattleState, type Command, type Ev } from '../core/battle';
import { SPECIES_BY_ID } from '../content/species';
import { LinkNotice } from '../../ui/LinkNotice';
import { BeastsNet, Mailbox, checkServer, remember, savedName, savedServer } from '../net/client';
import { DUEL_LEVEL } from '../core/stats';
import { defaultMoves, duelSpecies, fightersFor, teamProblem, type TeamEntry } from '../net/protocol';
import { hash32 } from '../core/rng';
import { AffIcon, AFF_NAME, CreatureImg, bArt } from './kit';
import { End } from './End';
import { Act, Page, Ribbons, affVar, walk } from './Page';
import { ROLE_SAY } from './words';
import { Battle } from './Battle';
import type { BattleNet } from './battle/shared';

const PRESET: string[] = ['cinderling', 'dewfin', 'mossprig', 'zephyrlet'];
type Mode = 'online' | 'practice';
interface Live {
  state: BattleState;
  key: number;
  mail: Mailbox<{ state: BattleState; events: Ev[] }> | null;
  names: [string, string];
  net: BeastsNet | null;
}

export function Duel({ journal, first, onExit }: { journal: Journal | null; first: Options; onExit: () => void }) {
  const options = journal?.options ?? first;
  const pool = useMemo(() => {
    const all = duelSpecies();
    const own = journal ? all.filter(s => journal.owned[s.id]) : [];
    return own.length ? own : all.filter(s => s.stage === 1 && s.rarity !== 'legend');
  }, [journal]);
  const [mode, setMode] = useState<Mode>('online'),
    [picked, setPicked] = useState<string[]>(() => PRESET.filter(id => SPECIES_BY_ID[id]).slice(0, 4));
  const [live, setLive] = useState<Live | null>(null),
    [outcome, setOutcome] = useState<null | { won: boolean | null; why: string }>(null),
    [skill, setSkill] = useState<1 | 2 | 3>(2);
  const [name, setName] = useState(() => journal?.keeper.name || savedName() || 'Keeper'),
    [server, setServer] = useState(savedServer),
    [code, setCode] = useState(''),
    [, tick] = useState(0),
    [serverOpen, setServerOpen] = useState(false),
    [localErr, setLocalErr] = useState('');
  const netRef = useRef<BeastsNet | null>(null),
    keyRef = useRef(1);
  const team: TeamEntry[] = useMemo(() => picked.map(id => ({ species: id, moves: defaultMoves(id) })), [picked]);
  const problem = teamProblem(team);
  useEffect(
    () => () => {
      netRef.current?.close();
    },
    [],
  );
  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p.slice(0, 3), id]));

  const connect = async () => {
    setLocalErr('');
    const chk = checkServer(server);
    if (!chk.ok) {
      setLocalErr(chk.why);
      return;
    }
    netRef.current?.close();
    const net = new BeastsNet(chk.url, name.trim() || 'Keeper');
    netRef.current = net;
    net.on(() => tick(n => n + 1));
    net.duel = {
      onStart: m => {
        const mail = new Mailbox<{ state: BattleState; events: Ev[] }>();
        setOutcome(null);
        setLive({ state: m.state, key: ++keyRef.current, mail, names: m.names, net });
      },
      onUpdate: m => {
        setLive(l => {
          l?.mail?.push({ state: m.state, events: m.events });
          return l;
        });
      },
    };
    try {
      await net.connect();
      remember(chk.url, name.trim() || 'Keeper');
    } catch {
      /* the error text is on the net object */
    }
  };
  const startPractice = () => {
    const seed = Date.now() >>> 0 || 7,
      all = duelSpecies().filter(s => s.rarity !== 'legend'),
      foeIds: string[] = [];
    for (let i = 0; foeIds.length < Math.min(4, picked.length) && i < 60; i++) {
      const s = all[hash32(seed, i, 3) % all.length];
      if (!foeIds.includes(s.id)) foeIds.push(s.id);
    }
    const side = (n: string, ids: string[], tag: string) => ({
      name: n,
      fighters: fightersFor(
        ids.map(id => ({ species: id, moves: defaultMoves(id) })),
        tag,
      ),
      items: {},
      kind: 'duel' as const,
      skill: 0,
    });
    const foe = { ...side('Practice Rival', foeIds, 'p'), kind: 'trainer' as const, skill };
    setOutcome(null);
    setLive({
      state: newBattle(
        side(name || 'You', picked, 'm'),
        foe,
        defaultRules({ itemLimit: 0, maxTurns: 40, size: 2, timing: options.timing }),
        seed,
      ),
      key: ++keyRef.current,
      mail: null,
      names: [name, 'Practice Rival'],
      net: null,
    });
  };
  const net = live?.net ?? netRef.current;
  const roomCode = net?.room?.code,
    hasTeam = net?.room ? !!net.room.players[net.room.seat]?.team : false,
    ready = !!net?.room?.players[net.room.seat]?.ready;
  // the table always knows the team you see; choosing again waits until you are not ready
  // biome-ignore lint/correctness/useExhaustiveDependencies: sends when the table or the team changes; becoming ready must not send it again
  useEffect(() => {
    if (roomCode && !problem && !(hasTeam && ready)) net?.send({ t: 'team', team });
  }, [roomCode, hasTeam, team]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: one battle link per duel
  const battleNet = useMemo<BattleNet | undefined>(
    () =>
      live?.net && live.mail
        ? {
            sendCmd: (turn: number, cmd: Command[]) => live.net!.send({ t: 'cmd', turn, cmd: cmd as never }),
            sendReplace: (turn: number, idx: number) => live.net!.send({ t: 'replace', turn, idx }),
            next: () => live.mail!.next(),
            get deadline() {
              return live.net!.deadline;
            },
            get link() {
              return live.net!.link;
            },
          }
        : undefined,
    [live?.key],
  );

  const finish = (s: BattleState) => {
    const r = s.result;
    setOutcome({
      won: !r || r.winner === 'draw' ? null : r.winner === 0,
      why:
        r?.reason === 'forfeit'
          ? 'The other player left the duel.'
          : r?.reason === 'timeout' && r.winner !== 'draw'
            ? 'A player ran out of time away from the table.'
            : r?.reason === 'timeout'
              ? `The turn limit was reached with creatures standing on both sides.`
              : r?.reason === 'defeat'
                ? 'Every creature on one side fainted.'
                : 'The turn limit was reached.',
    });
  };
  const back = () => {
    if (net) net.leave();
    setLive(null);
    setOutcome(null);
  };

  if (live && !outcome)
    return (
      <>
        <Battle
          key={live.key}
          start={live.state}
          mood="meadow"
          options={options}
          title={`${live.names[0]} vs ${live.names[1]}`}
          seed={live.state.rng}
          canBind={false}
          onDone={finish}
          net={battleNet}
        />
        {live.net && <LinkNotice net={live.net} onLeave={back} />}
      </>
    );
  const room = net?.room ?? null,
    me = room ? room.players[room.seat] : null,
    foe = room ? room.players[room.seat === 0 ? 1 : 0] : null,
    busy = net?.link === 'connecting' || net?.link === 'reconnecting',
    fault = localErr || net?.error;
  const why = problem ? 'Choose at least one creature.' : undefined;
  return (
    <Page
      testId="bs-duel"
      title="Friend Duel"
      sub={`Every creature fights at level ${DUEL_LEVEL}. Your journey is never touched.`}
      scene={bArt('bg/meadow.webp')}
      onBack={() => {
        net?.close();
        onExit();
      }}
      backId="duel-back"
      className="bm-duel"
      right={
        <Ribbons
          label="Who you duel"
          value={mode}
          onChange={setMode}
          tabs={[
            { v: 'online', label: 'A friend', testId: 'duel-tab-online' },
            { v: 'practice', label: 'Practice', testId: 'duel-tab-practice' },
          ]}
        />
      }
    >
      <ol className="bm-four" aria-label="Your team, first to fight on the right">
        {[0, 1, 2, 3].map(i => {
          const id = picked[i];
          return (
            <li key={i} style={{ '--i': i } as CSSProperties}>
              {id ? (
                <button type="button" disabled={ready} onClick={() => toggle(id)} aria-label={`Remove ${SPECIES_BY_ID[id].name}`}>
                  <CreatureImg key={id} id={id} scale />
                  <span>
                    <b>{SPECIES_BY_ID[id].name}</b>
                    <small>{i > 1 ? 'In reserve' : 'Fights first'}</small>
                  </span>
                </button>
              ) : (
                <span className="none">Free place</span>
              )}
            </li>
          );
        })}
      </ol>
      <section className="bm-paper bm-terms" key={mode === 'practice' ? 'p' : room ? 'r' : net?.link === 'open' ? 'o' : 'c'}>
        {mode === 'practice' ? (
          <>
            <h2>Practice duel</h2>
            <p>Two against two, with two more in reserve. The computer leads the other side.</p>
            <div className="bm-skill" role="radiogroup" aria-label="Rival skill" onKeyDown={walk}>
              {([1, 2, 3] as const).map(n => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={skill === n}
                  className={skill === n ? 'on' : ''}
                  onClick={() => setSkill(n)}
                >
                  <b>{['Gentle', 'Steady', 'Sharp'][n - 1]}</b>
                  <small>{['Forgives mistakes', 'Balanced and sensible', 'Reads your weak side'][n - 1]}</small>
                </button>
              ))}
            </div>
            <Act main big onClick={startPractice} data-testid="duel-practice-start" why={why}>
              Start the duel
            </Act>
          </>
        ) : !room ? (
          <>
            {net?.link !== 'open' ? (
              <>
                <h2>Duel a friend</h2>
                <p>Two creatures of each side fight at once, two more wait. One of you opens a table and shares its code.</p>
                <label className="bm-name">
                  <span>Your name</span>
                  <input
                    value={name}
                    maxLength={16}
                    onChange={e => setName(e.target.value)}
                    aria-label="Your duel name"
                    data-testid="duel-name"
                  />
                </label>
                {serverOpen && (
                  <label className="bm-name">
                    <span>Server</span>
                    <input value={server} onChange={e => setServer(e.target.value)} aria-label="Server address" data-testid="duel-server" />
                  </label>
                )}
                <Act main big onClick={connect} disabled={net?.link === 'connecting'} data-testid="duel-connect" why={why}>
                  {busy ? 'Connecting…' : 'Connect'}
                </Act>
                <p className="fine">
                  {busy ? (
                    'A sleeping server can take a minute or two to wake.'
                  ) : (
                    <button type="button" className="bm-link" onClick={() => setServerOpen(o => !o)} aria-expanded={serverOpen}>
                      {serverOpen ? 'Hide server address' : 'Server address'}
                    </button>
                  )}
                </p>
              </>
            ) : (
              <>
                <h2>You are connected</h2>
                <Act main big onClick={() => net!.create()} data-testid="duel-create">
                  Open a table
                </Act>
                <p>You get a code of six letters to share.</p>
                <form
                  className="bm-join"
                  onSubmit={e => {
                    e.preventDefault();
                    if (code.length === 6) net!.join(code);
                  }}
                >
                  <label className="bm-name">
                    <span>Or enter your friend’s code</span>
                    <input
                      value={code}
                      maxLength={6}
                      placeholder="······"
                      onChange={e => setCode(e.target.value.toUpperCase())}
                      aria-label="Table code"
                      autoComplete="off"
                      spellCheck={false}
                      data-testid="duel-code"
                    />
                  </label>
                  <Act type="submit" data-testid="duel-join" why={code.length === 6 ? undefined : 'Six letters.'}>
                    Join
                  </Act>
                </form>
              </>
            )}
            {fault && (
              <p className="fault" role="alert" data-testid="duel-error">
                {fault}
              </p>
            )}
          </>
        ) : (
          <>
            <h2>{foe ? 'Your friend is here' : 'Share this code'}</h2>
            <div role="group" className="bm-code" data-testid="duel-room-code" aria-label={`Table code ${room.code}`}>
              {room.code.split('').map((c, i) => (
                <span key={i} style={{ '--i': i } as CSSProperties}>
                  {c}
                </span>
              ))}
            </div>
            <ul className="bm-pair" data-testid="duel-players">
              {[me, foe].map((p, i) => (
                <li key={i} className={p?.ready ? 'ready' : ''}>
                  {p ? (
                    <>
                      <b>
                        {p.name}
                        {i === 0 && <small> (you)</small>}
                      </b>
                      <em>{!p.connected ? 'Away…' : p.ready ? 'Ready' : p.team ? 'Choosing…' : 'No team yet'}</em>
                    </>
                  ) : (
                    <b className="wait">Waiting for a friend…</b>
                  )}
                </li>
              ))}
            </ul>
            <Act
              main
              big
              onClick={() => net!.send({ t: 'ready', ready: !me?.ready })}
              why={!me?.team ? 'Choose a team first.' : !foe ? 'Waiting for a friend.' : undefined}
              data-testid="duel-ready"
            >
              {me?.ready ? 'Change my team' : 'Ready'}
            </Act>
            <p className="fine">
              <button type="button" className="bm-link" onClick={() => net!.leave()} data-testid="duel-leave">
                Leave the table
              </button>
            </p>
            {net?.error && (
              <p className="fault" role="alert">
                {net.error}
              </p>
            )}
          </>
        )}
      </section>
      <section className="bm-shelf" aria-label="Choose your team">
        <header>
          <h2>Your team</h2>
          <p>
            {ready
              ? 'You are ready. Change your team first to choose again.'
              : journal
                ? 'Choose up to four. With a full team, the next one takes the last place.'
                : 'Begin a journey and every creature you bind can fight here too.'}
          </p>
          <b>{picked.length} of 4</b>
        </header>
        <div data-testid="duel-pick" onKeyDown={walk}>
          {pool.map(s => {
            const n = picked.indexOf(s.id);
            return (
              <button
                key={s.id}
                type="button"
                className={n >= 0 ? 'on' : ''}
                style={affVar(s.id)}
                aria-pressed={n >= 0}
                disabled={ready}
                aria-label={s.name}
                title={`${s.name}: ${AFF_NAME[s.aff]}, ${ROLE_SAY[s.role]}`}
                onClick={() => toggle(s.id)}
                data-testid={`duel-species-${s.id}`}
              >
                <AffIcon a={s.aff} size={16} />
                <CreatureImg id={s.id} />
                <small>{s.name.replace(/,.*| Echo$/, '')}</small>
                {n >= 0 && <em>{n + 1}</em>}
              </button>
            );
          })}
        </div>
      </section>
      {outcome && (
        <End
          tone={outcome.won === null ? 'draw' : outcome.won ? 'win' : 'lose'}
          word={outcome.won === null ? 'Draw' : outcome.won ? 'Victory' : 'Defeat'}
          lead={picked[0]}
          onClose={back}
          say={
            <>
              {live && (
                <b>
                  {live.names[0]} against {live.names[1]}.{' '}
                </b>
              )}
              {outcome.why}
            </>
          }
          actions={
            <>
              <Act main big onClick={back} data-pad-default="" data-testid="duel-result-close">
                {mode === 'online' ? 'Back to the table' : 'Done'}
              </Act>
              {mode === 'online' && net && (
                <Act
                  big
                  onClick={() => {
                    setLive(null);
                    setOutcome(null);
                    net.send({ t: 'ready', ready: true });
                  }}
                  data-testid="duel-rematch"
                >
                  Rematch
                </Act>
              )}
            </>
          }
        >
          <p className="fine">Friend duels never change your journey.</p>
        </End>
      )}{' '}
    </Page>
  );
}
