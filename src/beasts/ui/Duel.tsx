/** Friend Duel: pick a normalised level-25 team, then duel a friend through a private table code, or practise against the AI. Server-authoritative; nothing here touches the campaign save. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { defaultOptions, type Journal } from '../core/progress';
import { defaultRules, newBattle, type BattleState, type Command, type Ev } from '../core/battle';
import { SPECIES_BY_ID } from '../content/species';
import { BeastsNet, Mailbox, checkServer, remember, savedName, savedServer } from '../net/client';
import { DUEL_LEVEL } from '../core/stats';
import { defaultMoves, duelSpecies, fightersFor, teamProblem, type TeamEntry } from '../net/protocol';
import { hash32 } from '../core/rng';
import { AffChip, Btn, CreatureImg, Icon, MenuBtn, Modal, Panel, bArt } from './kit';
import { Battle, type BattleNet } from './Battle';

const PRESET: string[] = ['cinderling', 'dewfin', 'mossprig', 'zephyrlet'];
type Mode = 'online' | 'practice';
interface Live { state: BattleState; key: number; mail: Mailbox<{ state: BattleState; events: Ev[] }> | null; names: [string, string]; net: BeastsNet | null }

export function Duel({ journal, onExit }: { journal: Journal | null; onExit: () => void }) {
  const pool = useMemo(() => { const all = duelSpecies(); const own = journal ? all.filter(s => journal.owned[s.id]) : []; return own.length ? own : all.filter(s => s.stage === 1 && s.rarity !== 'legend'); }, [journal]);
  const [mode, setMode] = useState<Mode>('online'), [picked, setPicked] = useState<string[]>(() => PRESET.filter(id => SPECIES_BY_ID[id]).slice(0, 4));
  const [live, setLive] = useState<Live | null>(null), [outcome, setOutcome] = useState<null | { won: boolean | null; why: string }>(null), [skill, setSkill] = useState<1 | 2 | 3>(2);
  const [name, setName] = useState(() => journal?.keeper.name || savedName() || 'Keeper'), [server, setServer] = useState(savedServer), [code, setCode] = useState(''), [, tick] = useState(0), [serverOpen, setServerOpen] = useState(false), [localErr, setLocalErr] = useState('');
  const netRef = useRef<BeastsNet | null>(null), keyRef = useRef(1);
  const team: TeamEntry[] = useMemo(() => picked.map(id => ({ species: id, moves: defaultMoves(id) })), [picked]);
  const problem = teamProblem(team);
  useEffect(() => () => { netRef.current?.close(); }, []);
  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : p.length < 4 ? [...p, id] : p));

  const connect = async () => {
    setLocalErr(''); const chk = checkServer(server); if (!chk.ok) { setLocalErr(chk.why); return; }
    netRef.current?.close(); const net = new BeastsNet(chk.url, name.trim() || 'Keeper'); netRef.current = net; net.on(() => tick(n => n + 1));
    net.duel = {
      onStart: m => { const mail = new Mailbox<{ state: BattleState; events: Ev[] }>(); setOutcome(null); setLive({ state: m.state, key: ++keyRef.current, mail, names: m.names, net }); },
      onUpdate: m => { setLive(l => { l?.mail?.push({ state: m.state, events: m.events }); return l; }); },
    };
    try { await net.connect(); remember(chk.url, name.trim() || 'Keeper'); } catch { /* the error text is on the net object */ }
  };
  const startPractice = () => {
    const seed = (Date.now() >>> 0) || 7, all = duelSpecies().filter(s => s.rarity !== 'legend'), foeIds: string[] = [];
    for (let i = 0; foeIds.length < Math.min(4, picked.length) && i < 60; i++) { const s = all[hash32(seed, i, 3) % all.length]; if (!foeIds.includes(s.id)) foeIds.push(s.id); }
    const side = (n: string, ids: string[], tag: string) => ({ name: n, fighters: fightersFor(ids.map(id => ({ species: id, moves: defaultMoves(id) })), tag), items: {}, kind: 'duel' as const, skill: 0 });
    const foe = { ...side('Practice Rival', foeIds, 'p'), kind: 'trainer' as const, skill };
    setOutcome(null); setLive({ state: newBattle(side(name || 'You', picked, 'm'), foe, defaultRules({ itemLimit: 0, maxTurns: 40 }), seed), key: ++keyRef.current, mail: null, names: [name, 'Practice Rival'], net: null });
  };
  const net = live?.net ?? netRef.current;
  const roomCode = net?.room?.code, hasTeam = net?.room ? net.room.players[net.room.seat]?.team : false;
  useEffect(() => { if (roomCode && !hasTeam && !problem) net?.send({ t: 'team', team }); }, [roomCode, hasTeam]); // eslint-disable-line react-hooks/exhaustive-deps
  const battleNet = useMemo<BattleNet | undefined>(
    () =>
      live?.net && live.mail
        ? {
            sendCmd: (turn: number, cmd: Command) => live.net!.send({ t: 'cmd', turn, cmd: cmd as never }),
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
  ); // eslint-disable-line react-hooks/exhaustive-deps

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
  const back = () => { if (net) net.leave(); setLive(null); setOutcome(null); };

  if (live && !outcome) return <Battle key={live.key} start={live.state} mood="meadow" options={journal?.options ?? defaultOptions()} title={`${live.names[0]} vs ${live.names[1]}`} seed={live.state.rng} canBind={false} onDone={finish} net={battleNet}/>;
  const room = net?.room ?? null, me = room ? room.players[room.seat] : null, foe = room ? room.players[room.seat === 0 ? 1 : 0] : null;
  const picker = (
    <Panel className="bs-duel-team" title={`Your team · level ${DUEL_LEVEL}`} right={<span className="bj-pill">{picked.length} / 4 chosen</span>}>
      <div className="bs-duel-slots" aria-label="Team order">
        {[0, 1, 2, 3].map(i => {
          const id = picked[i];
          return (
            <button
              key={i}
              type="button"
              className={`bs-duel-slot ${id ? 'full' : ''}`}
              onClick={() => id && toggle(id)}
              aria-label={id ? `Remove ${SPECIES_BY_ID[id].name}` : `Empty slot ${i + 1}`}
            >
              <i>{i + 1}</i>
              {id ? (
                <>
                  <CreatureImg id={id} className="mini" />
                  <small>{SPECIES_BY_ID[id].name}</small>
                </>
              ) : (
                <small>Empty</small>
              )}
            </button>
          );
        })}
      </div>
      <p className="bs-note">
        Every creature fights at level {DUEL_LEVEL} with normalised stats, so only your choices matter.{' '}
        {journal ? 'You can bring any species you have bound.' : 'Begin a journey to unlock more species; these are the starter roster.'}
      </p>
      <div className="bs-duel-pick" data-testid="duel-pick">
        {pool.map(s => (
          <button
            key={s.id}
            type="button"
            className={`bs-duel-card ${picked.includes(s.id) ? 'on' : ''}`}
            aria-pressed={picked.includes(s.id)}
            onClick={() => toggle(s.id)}
            data-testid={`duel-species-${s.id}`}
          >
            <CreatureImg id={s.id} className="mini" />
            <b>{s.name}</b>
            <AffChip a={s.aff} />
            {picked.includes(s.id) && <i className="bs-duel-n">{picked.indexOf(s.id) + 1}</i>}
          </button>
        ))}
      </div>
      {problem && (
        <p className="bs-note" role="alert">
          {problem}
        </p>
      )}
    </Panel>
  );

  return (
    <main className="bs-duel" data-testid="bs-duel">
      <img className="bj-room" src={bArt('key/title.webp')} alt="" draggable={false} />
      <header className="bj-head">
        <div className="bj-title">
          <span className="bj-seal">
            <Icon n="swords" size={26} />
          </span>
          <span>
            <small>Private · normalised · no rewards</small>
            <h2>Friend Duel</h2>
          </span>
        </div>
        <Btn
          v="quiet"
          onClick={() => {
            net?.close();
            onExit();
          }}
          data-pad-cancel
          data-testid="duel-back"
        >
          <Icon n="back" size={16} /> Back
        </Btn>
      </header>
      <div className="bs-duel-grid">
        <div className="bs-duel-left">
          <div className="bs-tabs mini bs-duel-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'online'}
              className={mode === 'online' ? 'on' : ''}
              onClick={() => setMode('online')}
              data-testid="duel-tab-online"
            >
              Online friend
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'practice'}
              className={mode === 'practice' ? 'on' : ''}
              onClick={() => setMode('practice')}
              data-testid="duel-tab-practice"
            >
              Practice vs AI
            </button>
          </div>
          {mode === 'practice' ? (
            <Panel title="Practice duel" className="bs-duel-panel">
              <p className="bs-lead">Duel a computer-led keeper on the same normalised rules. Nothing is saved and nothing is earned.</p>
              <div className="bs-skills" role="radiogroup" aria-label="Rival skill">
                {([1, 2, 3] as const).map(n => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={skill === n}
                    className={`bs-skill ${skill === n ? 'on' : ''}`}
                    onClick={() => setSkill(n)}
                  >
                    <b>{['Gentle', 'Steady', 'Sharp'][n - 1]}</b>
                    <small>{['Plays loosely and forgives mistakes', 'A balanced, sensible rival', 'Reads type matchups and punishes errors'][n - 1]}</small>
                  </button>
                ))}
              </div>
              <MenuBtn
                v="primary"
                icon="swords"
                label="Start practice duel"
                hint={problem ?? `${picked.length} creatures at level ${DUEL_LEVEL}`}
                onClick={() => {
                  if (!problem) startPractice();
                }}
                data-testid="duel-practice-start"
                disabled={!!problem}
              />
            </Panel>
          ) : !room ? (
            <Panel title="Online table" className="bs-duel-panel">
              <label className="bs-field-l">
                Your name
                <input
                  className="bs-input"
                  value={name}
                  maxLength={16}
                  onChange={e => setName(e.target.value)}
                  aria-label="Your duel name"
                  data-testid="duel-name"
                />
              </label>
              <button type="button" className="bs-linkbtn" onClick={() => setServerOpen(o => !o)} aria-expanded={serverOpen}>
                {serverOpen ? 'Hide server address' : 'Server address'}
              </button>
              {serverOpen && (
                <label className="bs-field-l">
                  Server
                  <input className="bs-input" value={server} onChange={e => setServer(e.target.value)} aria-label="Server address" data-testid="duel-server" />
                </label>
              )}
              {net?.link !== 'open' ? (
                <MenuBtn
                  v="primary"
                  icon="swords"
                  label={net?.link === 'connecting' || net?.link === 'reconnecting' ? 'Connecting…' : 'Connect'}
                  hint={problem ?? 'Opens a private table'}
                  onClick={connect}
                  disabled={!!problem || net?.link === 'connecting'}
                  data-testid="duel-connect"
                />
              ) : (
                <div className="bs-duel-lobby-btns">
                  <MenuBtn
                    v="primary"
                    icon="compass"
                    label="Create a table"
                    hint="You get a six-letter code to share"
                    onClick={() => net!.create()}
                    data-testid="duel-create"
                  />
                  <div className="bs-or">
                    <span>or join a friend</span>
                  </div>
                  <div className="bs-join">
                    <input
                      className="bs-input"
                      value={code}
                      placeholder="CODE"
                      maxLength={6}
                      onChange={e => setCode(e.target.value.toUpperCase())}
                      aria-label="Table code"
                      data-testid="duel-code"
                    />
                    <Btn onClick={() => net!.join(code)} why={code.length === 6 ? undefined : 'Enter the six-letter code.'} data-testid="duel-join">
                      Join
                    </Btn>
                  </div>
                </div>
              )}
              {(localErr || net?.error) && (
                <p className="bs-note bs-err" role="alert" data-testid="duel-error">
                  {localErr || net?.error}
                </p>
              )}
              <p className="bs-note">Free servers sleep: the first connection can take up to a minute or two to wake.</p>
            </Panel>
          ) : (
            <Panel
              title={`Table ${room.code}`}
              className="bs-duel-panel"
              right={
                <Btn
                  v="quiet"
                  onClick={() => {
                    net!.leave();
                  }}
                  data-testid="duel-leave"
                >
                  Leave
                </Btn>
              }
            >
              <p className="bs-note">Share this code with your friend. Both players pick a team and press Ready.</p>
              <div className="bs-duel-code" data-testid="duel-room-code" aria-label={`Table code ${room.code}`}>
                {room.code.split('').map((c, i) => (
                  <span key={i}>{c}</span>
                ))}
              </div>
              <ul className="bs-duel-players">
                {[me, foe].map((p, i) => (
                  <li key={i} className={p?.ready ? 'ready' : ''}>
                    {p ? (
                      <>
                        <b>{i === 0 ? `${p.name} (you)` : p.name}</b>
                        <small>{!p.connected ? 'Away…' : p.ready ? 'Ready' : p.team ? 'Choosing…' : 'No team yet'}</small>
                      </>
                    ) : (
                      <small>Waiting for a friend to join…</small>
                    )}
                  </li>
                ))}
              </ul>
              <div className="bs-row">
                <Btn onClick={() => net!.send({ t: 'team', team })} why={problem ?? undefined} data-testid="duel-send-team">
                  Lock this team
                </Btn>
                <Btn
                  v="primary"
                  onClick={() => net!.send({ t: 'ready', ready: !me?.ready })}
                  why={!me?.team ? 'Lock your team first.' : !foe ? 'Waiting for a friend.' : undefined}
                  data-testid="duel-ready"
                >
                  {me?.ready ? 'Not ready' : 'Ready'}
                </Btn>
              </div>
              {net?.error && (
                <p className="bs-note bs-err" role="alert">
                  {net.error}
                </p>
              )}
            </Panel>
          )}
        </div>
        {picker}
      </div>
      {outcome && (
        <Modal
          title={outcome.won === null ? 'Draw' : outcome.won ? 'Victory' : 'Defeat'}
          onClose={back}
          actions={
            <>
              {mode === 'online' && net && (
                <Btn
                  onClick={() => {
                    setLive(null);
                    setOutcome(null);
                    net.send({ t: 'ready', ready: true });
                  }}
                  data-testid="duel-rematch"
                >
                  Rematch
                </Btn>
              )}
              <Btn v="primary" onClick={back} data-pad-default data-testid="duel-result-close">
                {mode === 'online' ? 'Back to the table' : 'Done'}
              </Btn>
            </>
          }
        >
          <p>{outcome.why}</p>
          <p className="bs-note">Friend duels never change your journey.</p>
        </Modal>
      )}
    </main>
  );
}
