/** Rules and options, shared by the Legends title and the duel's menu. */
import { useState, type CSSProperties, type ReactNode } from 'react';
import { CardFace } from './Card';
import { Ic, Medal, artUrl, statesOf } from './Kit';
import { AccessRows } from '../../ui/AccessRows';
import { ChoiceRow, DemoFlash, DemoSound, DemoSpeed, SwitchRow } from '../../ui/Options';
import { TIERS, TIER_INFO } from '../ai/brain';
import { CARD, KEYWORDS, CARDS } from '../content/cards';
import { LEGENDS_HEROES, RULES } from '../core/types';
import { percent, type Rate } from '../collection/rates';
import { type LegendsSave, type Settings, type Speed, blankSave, parseProfile } from '../save/save';
import { MILESTONES, collected } from '../collection/economy';

type Chapter = 'goal' | 'turns' | 'cards' | 'champions' | 'keywords' | 'controls';
const CHAPTERS: { id: Chapter; label: string; icon: string }[] = [
  { id: 'goal', label: 'The goal', icon: 'goal' },
  { id: 'turns', label: 'Turns and attacks', icon: 'turns' },
  { id: 'cards', label: 'Cards', icon: 'card' },
  { id: 'champions', label: 'Champions', icon: 'champ' },
  { id: 'keywords', label: 'Keywords', icon: 'keywords' },
  { id: 'controls', label: 'Controls', icon: 'controls' },
];
const Pips = ({ n, on, className }: { n: number; on: number; className: string }) => (
  <span className={`pips ${className}`}>
    {Array.from({ length: n }, (_, i) => (
      <u key={i} className={i < on ? 'on' : ''} />
    ))}
  </span>
);
const KINDS_INFO: { card: string; name: string; text: ReactNode }[] = [
  { card: 'kai_champion', name: 'Champion', text: 'Your hero. One per deck. It stands in a slot and grows through its forms.' },
  { card: 'kai_beast', name: 'Familiar', text: 'The champion’s celestial companion. Fuses with it at the highest form.' },
  { card: 'kai_bulwark', name: 'Unit', text: <>Stands in one of your {RULES.slots} slots. Attacks and blocks.</> },
  { card: 'kai_cannon', name: 'Deliberate Technique', text: 'Played on your turn. The enemy can answer it.' },
  { card: 'kai_guard', name: 'Reactive Technique', text: 'Only answers an attack or another Technique.' },
  { card: 'kai_core', name: 'Relic', text: 'Equips one ally, one per unit, and stays with it.' },
  { card: 'kai_beacon', name: 'Fracture', text: 'Fills your single field slot and changes the whole table.' },
];
const KEY_ICON: Record<string, string> = {
  barrier: 'st_barrier',
  ward: 'st_ward',
  breach: 'st_breach',
  guard: 'st_guard',
  exhausted: 'st_tired',
  unshaken: 'ra_champion',
  brand: 'st_ash',
  trace: 'st_trace',
  oath: 'st_oath',
  weight: 'st_weight',
};
const Keys = ({ list }: { list: [keys: string[], does: string][] }) => (
  <dl className="keys">
    {list.map(([keys, does]) => (
      <div key={does}>
        <dt>
          {keys.map(k => (
            <kbd key={k}>{k}</kbd>
          ))}
        </dt>
        <dd>{does}</dd>
      </div>
    ))}
  </dl>
);
const SURGE = Array.from({ length: 16 }, (_, i) => ({ round: i + 1, hurt: Math.max(0, i + 2 - RULES.surge) }));

const PAGES: Record<Chapter, () => ReactNode> = {
  goal: () => (
    <>
      <div className="versus">
        <span className="core you">
          <b>{RULES.core}</b>
          <small>Your Core</small>
        </span>
        <p>
          Break the other Core<small>from {RULES.core} to 0</small>
        </p>
        <span className="core them">
          <b>0</b>
          <small>Their Core</small>
        </span>
      </div>
      <div className="cols three">
        <section>
          <h3>Win</h3>
          <p>
            Bring the opposing Core to 0. If both fall together, the Core that is <b>less broken</b> wins.
          </p>
        </section>
        <section>
          <h3>Draw</h3>
          <p>An exact tie, or reaching round {RULES.rounds} with both Cores standing.</p>
        </section>
        <section>
          <h3>Deck-out</h3>
          <p>Needing to draw from an empty deck loses the duel.</p>
        </section>
      </div>
      <div className="cols two">
        <section>
          <h3>Fracture Surge, from round {RULES.surge}</h3>
          <p>
            The table fractures: at the start of each round both Cores take damage, 1 in round {RULES.surge} and 1 more every round after.
            Stalling cannot win.
          </p>
          <div className="surge" aria-hidden="true">
            {SURGE.map(r => (
              <span key={r.round} className={r.hurt ? 'hot' : ''} style={{ '--h': r.hurt / 9 } as CSSProperties}>
                <b>{r.hurt || ''}</b>
                <u />
                <small>{r.round}</small>
              </span>
            ))}
          </div>
        </section>
        <section>
          <h3>Energy</h3>
          <p>
            Grows by 1 each round, up to {RULES.energyMax}. Unspent energy, up to {RULES.reserveMax}, is banked as <b>reserve</b>. Reserve
            pays only for Techniques and is spent first.
          </p>
          <div className="wallet" aria-hidden="true">
            <Pips n={RULES.energyMax} on={7} className="energy" />
            <Pips n={RULES.reserveMax} on={2} className="kept" />
          </div>
        </section>
      </div>
    </>
  ),
  turns: () => (
    <>
      <ol className="flow">
        <li>
          <h3>Draw</h3>
          <p>
            Each new round you draw 1 card (hand limit {RULES.handMax}). One player holds the <b>attack token</b>; it alternates.
          </p>
        </li>
        <li>
          <h3>Take turns</h3>
          <p>Play one card, attack, or pass, then it is the other player’s turn.</p>
        </li>
        <li>
          <h3>Answer</h3>
          <p>Both sides may answer an attack with Reactive Techniques.</p>
        </li>
        <li>
          <h3>Resolve</h3>
          <p>Two passes in a row end the round. Answers resolve newest first.</p>
        </li>
      </ol>
      <div className="cols two">
        <section>
          <h3>Attacking</h3>
          <p>
            The token holder sends 1 to {RULES.slots} ready units, once per round. The defender may give each attacker one ready blocker.
            Attackers and blockers strike at the same moment; unblocked attackers hit the Core. A lane stays blocked even if its blocker
            leaves.
          </p>
          <div className="lanes" aria-hidden="true">
            {(['kai_bulwark', 'kai_champion', 'kai_beast'] as const).map((c, i) => (
              <span key={c} className={i === 1 ? 'open' : ''}>
                <CardFace card={c} />
                <i />
                {i === 1 ? <b>Core</b> : <CardFace card={i ? 'ren_champion' : 'ren_beast'} />}
              </span>
            ))}
          </div>
        </section>
        <section>
          <h3>Techniques</h3>
          <p>
            A Technique whose targets are gone does nothing. Your champion and familiar always lie within the first {RULES.call} cards you
            will see.
          </p>
          <div className="pair">
            <figure>
              <CardFace card="kai_lance" />
              <figcaption>
                <b>Deliberate</b> Played on your turn. Can be answered.
              </figcaption>
            </figure>
            <figure>
              <CardFace card="kai_guard" />
              <figcaption>
                <b>Reactive</b> Only answers an attack or another Technique.
              </figcaption>
            </figure>
          </div>
        </section>
      </div>
    </>
  ),
  cards: () => (
    <>
      <div className="kinds">
        {KINDS_INFO.map((k, i) => (
          <figure key={k.name} style={{ '--i': i } as CSSProperties}>
            <CardFace card={k.card} />
            <figcaption>
              <b>{k.name}</b>
              {k.text}
            </figcaption>
          </figure>
        ))}
      </div>
      <section>
        <h3>Building a deck</h3>
        <p>
          Decks have {RULES.deckMin} to {RULES.deck} cards, up to {RULES.copies} of each (familiars {RULES.familiars}) and at least one
          champion. Choose one or two allegiances; neutral cards fit anywhere. While your champion is in play, its other copies in your hand
          become its own Technique and return to your deck once used. From round {RULES.late} on, both sides draw 2 cards each round.
        </p>
      </section>
    </>
  ),
  champions: () => (
    <>
      <ol className="climb" aria-label="The forms of Kai">
        {[...statesOf('kai')].map((id, i, all) => (
          <li key={id} className={i === all.length - 1 ? 'top' : ''} style={{ '--i': i } as CSSProperties}>
            <img src={artUrl(`cards/${id}`)} alt="" draggable={false} />
            <b>{CARD[id].name}</b>
            <small>{i === 0 ? 'Summoned' : i === all.length - 1 ? 'Fusion' : `Form ${i}`}</small>
          </li>
        ))}
      </ol>
      <div className="cols two">
        <section>
          <h3>Awakening</h3>
          <p>
            When the current stage’s conditions are met (both players can see them), <b>awakening</b> is a main action and costs normal
            energy. It keeps damage, exhaustion, relic and slot, heals nothing, and cannot skip a stage. A champion that leaves the table
            loses those, but it comes back in the highest form it reached in this duel. In its last form it is <b>Unshaken</b>: it gains
            Ward, and the other side cannot exhaust it.
          </p>
        </section>
        <section>
          <h3>Fusion, {RULES.fusion} energy, once per duel</h3>
          <p>
            A champion at its highest form may fuse with its own living familiar. The familiar leaves the table and its slot is held. The
            Overdrive lasts for the rest of that round and {RULES.overdrive} more; the familiar returns Exhausted. If the champion falls
            while fused, the familiar is lost with it.
          </p>
        </section>
      </div>
    </>
  ),
  keywords: () => (
    <div className="words">
      {Object.entries(KEYWORDS).map(([id, k]) => (
        <section key={k.name}>
          {KEY_ICON[id] ? <Ic n={KEY_ICON[id]} /> : <i aria-hidden="true" />}
          <div>
            <h3>{k.name}</h3>
            <p>{k.text}</p>
          </div>
        </section>
      ))}
    </div>
  ),
  controls: () => (
    <div className="cols three">
      <section>
        <h3>Mouse</h3>
        <p>
          Click a card, then its slot or target, then confirm. Hover any card or unit to read it, or click a unit, a field or a card in a
          list to open it in full.
        </p>
      </section>
      <section>
        <h3>Keyboard</h3>
        <Keys
          list={[
            [['1', '8'], 'pick a hand card, 1 to 8'],
            [['Tab'], 'move between choices'],
            [['Enter'], 'confirm'],
            [['Esc'], 'cancel or menu'],
          ]}
        />
      </section>
      <section>
        <h3>Quick keys</h3>
        <Keys
          list={[
            [['A'], 'attack'],
            [['W'], 'awaken'],
            [['F'], 'fuse'],
            [['P'], 'pass'],
            [['O'], 'see the outcome'],
            [['U'], 'take a move back'],
            [['D'], 'decks and used cards'],
            [['S'], 'skip an animation'],
          ]}
        />
      </section>
    </div>
  ),
};
/** The field guide: chapters on the left, one illustrated page at a time on the right. */
export function Rules() {
  const [ch, setCh] = useState<Chapter>('goal');
  return (
    <div className="lm-guide" data-testid="lg-rules">
      <nav role="tablist" aria-label="Rules chapters" aria-orientation="vertical">
        {CHAPTERS.map(c => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={ch === c.id}
            className={ch === c.id ? 'on' : ''}
            onClick={() => setCh(c.id)}
            data-testid={`lg-rules-tab-${c.id}`}
            {...(ch === c.id ? { 'data-pad-default': true } : {})}
          >
            <Medal n={c.icon} />
            {c.label}
          </button>
        ))}
      </nav>
      <div className={`leaf ${ch}`} key={ch} role="tabpanel" aria-label={CHAPTERS.find(c => c.id === ch)!.label}>
        {PAGES[ch]()}
      </div>
    </div>
  );
}

const SPEEDS = [
  { value: 'normal', label: 'Normal', hint: 'The full presentation.' },
  { value: 'fast', label: 'Fast', hint: 'About twice as quick.' },
  { value: 'instant', label: 'Instant', hint: 'Results only.' },
] as const satisfies readonly { value: Speed; label: string; hint: string }[];
const VOLS = [
    { value: 'full', label: 'Full' },
    { value: 'half', label: 'Half' },
    { value: 'low', label: 'Low' },
  ] as const,
  LOUD = { full: 1, half: 0.5, low: 0.22 },
  RATE = { normal: 1, fast: 2, instant: 6 };
/** The settings themselves, in the title's options and in the duel's menu alike. */
export function LegendsOptions({ settings, onSettings }: { settings: Settings; onSettings: (s: Settings) => void }) {
  const set = (p: Partial<Settings>) => onSettings({ ...settings, ...p });
  return (
    <>
      <h4>Pace</h4>
      <ChoiceRow
        label="Animation speed"
        note="How quickly a duel plays out."
        value={settings.speed}
        onChange={speed => set({ speed })}
        testId="lg-opt-speed"
        options={SPEEDS}
        show={<DemoSpeed rate={RATE[settings.speed]} />}
      />
      <SwitchRow
        label="Reduced flashes and camera shake"
        note="Calmer effects, the same information."
        on={settings.reduced}
        onChange={reduced => set({ reduced })}
        testId="lg-opt-reduced"
        show={<DemoFlash calm={settings.reduced} />}
      />
      <h4>Sound</h4>
      <SwitchRow
        label="Duel sound effects"
        note="Hits, draws and announcements."
        on={settings.sound}
        onChange={sound => set({ sound })}
        testId="lg-opt-sound"
        show={<DemoSound level={LOUD[settings.volume]} off={!settings.sound} />}
      />
      <ChoiceRow
        label="Duel effect volume"
        note="Music and overall volume follow the main Settings screen."
        value={settings.volume}
        onChange={volume => set({ volume })}
        testId="lg-opt-volume"
        options={VOLS}
        show={<DemoSound level={LOUD[settings.volume]} off={!settings.sound} />}
      />
      <h4>Play</h4>
      <ChoiceRow
        label="Opponent difficulty"
        note={TIER_INFO[settings.tier].blurb}
        value={settings.tier}
        onChange={tier => set({ tier })}
        testId="lg-opt-tier"
        options={TIERS.map(t => ({ value: t, label: TIER_INFO[t].name }))}
      />
      <SwitchRow
        label="Auto-pass"
        note="Passes for you when passing is the only possible answer."
        on={settings.autoPass}
        onChange={autoPass => set({ autoPass })}
        testId="lg-opt-autoPass"
      />
      <SwitchRow
        label="Coach hints"
        note="One short tip when a choice matters."
        on={settings.coach}
        onChange={coach => set({ coach })}
        testId="lg-opt-coach"
      />
      <AccessRows />
    </>
  );
}

/** The Legends profile: your record and collection at a glance, plus export, import and reset. Rush and Tactics are never touched. */
const RateRow = ({ name, rate }: { name: string; rate: Rate }) => (
  <p style={{ '--p': percent(rate) / 100 } as CSSProperties}>
    <span>{name}</span>
    <b>{percent(rate)}%</b>
    <small>
      {rate.won} of {rate.played} won
    </small>
    <i aria-hidden="true" />
  </p>
);
export function Profile({ save, onSave }: { save: LegendsSave; onSave: (s: LegendsSave) => void }) {
  const [text, setText] = useState(''),
    [said, setSaid] = useState(''),
    [sure, setSure] = useState(false);
  const r = save.record,
    games = r.wins + r.losses + r.draws,
    rate = games ? Math.round((r.wins / games) * 100) : 0;
  const decks = Object.entries(save.rates.decks).reverse().slice(0, 6);
  const facts: [string, ReactNode][] = [
    ['Wins', r.wins],
    ['Losses', r.losses],
    ['Draws', r.draws],
    ['Echo Shards', save.shards],
    ['Cards collected', `${collected(save, false)} of ${CARDS.length}`],
    ['Your decks', save.decks.length],
    ['Milestones', `${save.claimed.length} of ${MILESTONES.length}`],
  ];
  return (
    <div className="lm-profile" data-testid="lg-profile">
      <section className="rate">
        <div style={{ '--p': rate / 100 } as CSSProperties}>
          <b>{rate}%</b>
          <small>{games ? `won, ${games} ${games === 1 ? 'duel' : 'duels'}` : 'no duels yet'}</small>
        </div>
        <dl>
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      {decks.length > 0 && (
        <section className="rates" data-testid="lg-rates">
          <div>
            <h3>By deck</h3>
            {decks.map(([id, d]) => (
              <RateRow key={id} name={d.name} rate={d} />
            ))}
          </div>
          <div>
            <h3>Against each champion</h3>
            {LEGENDS_HEROES.flatMap(h => {
              const d = save.rates.foes[h];
              return d ? [<RateRow key={h} name={CARD[`${h}_champion`]?.name ?? h} rate={d} />] : [];
            })}
          </div>
        </section>
      )}
      <section className="keep">
        <h3>Backup</h3>
        <p>Only your Legends progress. The other games are never touched.</p>
        <textarea
          rows={4}
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Export fills this box. To import, paste a profile here."
          aria-label="Profile data"
          data-testid="lg-profile-text"
        />
        <div className="acts">
          <button
            type="button"
            className="kz-b"
            onClick={() => {
              setText(JSON.stringify(save));
              setSaid('Select the text and copy it somewhere safe.');
            }}
            data-testid="lg-profile-export"
          >
            Export
          </button>
          <button
            type="button"
            className="kz-b"
            disabled={!text.trim()}
            onClick={() => {
              const p = parseProfile(text);
              if (p.ok) onSave(p.save);
              setSaid(p.ok ? 'Profile imported.' : p.why);
            }}
            data-testid="lg-profile-import"
          >
            Import
          </button>
          {said && (
            <small role="status" data-testid="lg-profile-said">
              {said}
            </small>
          )}
        </div>
      </section>
      <section className="wipe">
        <p>
          <b>Reset Legends</b> Erases decks, shards, record and adventure progress.
        </p>
        <button
          type="button"
          className="kz-b danger"
          onClick={() => {
            if (!sure) {
              setSure(true);
              return;
            }
            onSave(blankSave());
            setSure(false);
            setSaid('Legends progress has been reset.');
          }}
          data-testid="lg-profile-reset"
        >
          {sure ? 'Confirm: erase' : 'Reset'}
        </button>
      </section>
    </div>
  );
}
