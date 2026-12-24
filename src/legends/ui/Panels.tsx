/** Rules and options, shared by the Legends title and the duel's menu. */
import { useState, type ReactNode } from 'react';
import { CardFace } from './Card';
import { Ic, Medal, Seg, Switch } from './Kit';
import { TIERS, TIER_INFO } from '../ai/brain';
import { KEYWORDS } from '../content/cards';
import { RULES } from '../core/types';
import type { LegendsSave, Settings, Speed } from '../save/save';
import { MILESTONES, collected } from '../collection/economy';
import { CARDS } from '../content/cards';
import { blankSave, parseProfile } from '../save/save';

type Chapter = 'goal' | 'turns' | 'cards' | 'champions' | 'keywords' | 'controls';
const CHAPTERS: { id: Chapter; label: string; icon: string; sub: string }[] = [
  { id: 'goal', label: 'The goal', icon: 'goal', sub: 'Core, surge, energy' }, { id: 'turns', label: 'Turns & attacks', icon: 'turns', sub: 'How a round flows' }, { id: 'cards', label: 'Cards', icon: 'card', sub: 'Six kinds of card' },
  { id: 'champions', label: 'Champions', icon: 'champ', sub: 'Awakening and fusion' }, { id: 'keywords', label: 'Keywords', icon: 'keywords', sub: 'Every mark and shield' }, { id: 'controls', label: 'Controls', icon: 'controls', sub: 'Mouse, keys, pad' }];
const Pips = ({ n, on, cls = '' }: { n: number; on: number; cls?: string }) => <span className={`lgf-pips ${cls}`}>{Array.from({ length: n }, (_, i) => <u key={i} className={i < on ? 'on' : ''} style={{ '--i': i } as React.CSSProperties}/>)}</span>;
const Step = ({ n, title, text, tone = '' }: { n: number | string; title: string; text: ReactNode; tone?: string }) => <li className={`lgf-step ${tone}`}><i>{n}</i><b>{title}</b><p>{text}</p></li>;
const KINDS_INFO: { card: string; name: string; text: ReactNode }[] = [
  { card: 'kai_champion', name: 'Champion', text: <>Your hero. One per deck, stands in a slot and grows through its forms.</> }, { card: 'kai_beast', name: 'Familiar', text: <>The champion’s celestial companion. Fuses with it at the highest form.</> },
  { card: 'kai_bulwark', name: 'Unit', text: <>Stands in one of your {RULES.slots} slots. Attacks and blocks.</> }, { card: 'kai_cannon', name: 'Deliberate Technique', text: <>Played on your turn. The enemy can answer it.</> },
  { card: 'kai_guard', name: 'Reactive Technique', text: <>Only answers an attack or another Technique.</> }, { card: 'kai_core', name: 'Relic', text: <>Equips one ally, one per unit, and stays with it.</> }, { card: 'kai_beacon', name: 'Fracture', text: <>Fills your single field slot and changes the whole table.</> }];
const KEY_ICON: Record<string, string> = { barrier: 'st_barrier', ward: 'st_ward', breach: 'st_breach', guard: 'st_guard', exhausted: 'st_tired', brand: 'st_ash', trace: 'st_trace', oath: 'st_oath', weight: 'st_weight' };
const Key = ({ k }: { k: string }) => <kbd>{k}</kbd>;
/** The field guide: a chapter rail on the left and an illustrated page on the right, one chapter at a time. */
export function Rules() {
  const [ch, setCh] = useState<Chapter>('goal'), cur = CHAPTERS.find(c => c.id === ch)!;
  return (
    <div className="lg-rules lgf-rules" data-testid="lg-rules">
      <nav className="lgf-rail" role="tablist" aria-label="Rules chapters">
        {CHAPTERS.map((c, i) => (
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
            <span>
              <b>{c.label}</b>
              <small>{c.sub}</small>
            </span>
            <em>{i + 1}</em>
          </button>
        ))}
      </nav>
      <div className="lgf-page lgp-scroll" key={ch}>
        <header className="lgf-page-head">
          <Medal n={cur.icon} size="lg" />
          <div>
            <small>
              CHAPTER {CHAPTERS.indexOf(cur) + 1} OF {CHAPTERS.length}
            </small>
            <h2>{cur.label}</h2>
          </div>
        </header>
        {ch === 'goal' && (
          <>
            <section className="lgf-hero-duel">
              <div className="side you">
                <span className="core">{RULES.core}</span>
                <b>YOUR CORE</b>
              </div>
              <div className="vs">
                <i className="beam" />
                <b>BREAK THE OTHER CORE</b>
                <small>from {RULES.core} to 0</small>
              </div>
              <div className="side them">
                <span className="core">0</span>
                <b>THEIR CORE</b>
              </div>
            </section>
            <section className="lgf-cols three">
              <article className="lgf-card win">
                <h3>Win</h3>
                <p>
                  Bring the opposing Core to 0. If both fall together, the Core that is <b>less broken</b> wins.
                </p>
              </article>
              <article className="lgf-card draw">
                <h3>Draw</h3>
                <p>An exact tie, or reaching round {RULES.rounds} with both Cores standing.</p>
              </article>
              <article className="lgf-card lose">
                <h3>Deck-out</h3>
                <p>Needing to draw from an empty deck loses the duel.</p>
              </article>
            </section>
            <section className="lgf-card wide">
              <h3>
                Fracture Surge <small>from round {RULES.surge}</small>
              </h3>
              <p>
                The table fractures: at the start of each round both Cores take damage, 1 in round {RULES.surge} and 1 more every round after. Stalling cannot
                win.
              </p>
              <div className="lgf-surge" aria-hidden="true">
                {Array.from({ length: 16 }, (_, i) => {
                  const r = i + 1,
                    d = r >= RULES.surge ? r - RULES.surge + 1 : 0;
                  return (
                    <span key={r} className={d ? 'hot' : ''} style={{ '--h': d ? 0.22 + d * 0.13 : 0.12, '--i': i } as React.CSSProperties}>
                      <u />
                      <small>{r}</small>
                      {d > 0 && <b>{d}</b>}
                    </span>
                  );
                })}
              </div>
            </section>
            <section className="lgf-card wide">
              <h3>
                Energy <small>grows by 1 each round, up to {RULES.energyMax}</small>
              </h3>
              <p>
                Unspent energy, up to {RULES.reserveMax}, is banked as <b>reserve</b>. Reserve pays only for Techniques and is spent first.
              </p>
              <div className="lgf-energy-row">
                <Pips n={RULES.energyMax} on={7} cls="en" />
                <i>+</i>
                <Pips n={RULES.reserveMax} on={2} cls="rs" />
              </div>
            </section>
          </>
        )}
        {ch === 'turns' && (
          <>
            <ol className="lgf-flow">
              <Step
                n={1}
                title="Draw"
                text={
                  <>
                    Each new round you draw 1 card (hand limit {RULES.handMax}). One player holds the <b>attack token</b>; it alternates.
                  </>
                }
              />
              <Step n={2} title="Take turns" text="Play one card, attack, or pass, then it is the other player’s turn." tone="gold" />
              <Step n={3} title="Answer" text="Both sides may answer an attack with Reactive Techniques." tone="vio" />
              <Step n={4} title="Resolve" text="Two passes in a row end the round. Answers resolve newest first." tone="ember" />
            </ol>
            <section className="lgf-cols two">
              <article className="lgf-card">
                <h3>Attacking</h3>
                <p>
                  The token holder sends 1 to {RULES.slots} ready units, once per round. The defender may give each attacker one ready blocker. Attackers and
                  blockers strike at the same moment; unblocked attackers hit the Core. A lane stays blocked even if its blocker leaves.
                </p>
                <div className="lgf-lanes" aria-hidden="true">
                  <span>
                    <i />
                    <u />
                    <i className="b" />
                  </span>
                  <span>
                    <i />
                    <u className="open" />
                    <em>CORE</em>
                  </span>
                  <span>
                    <i />
                    <u />
                    <i className="b" />
                  </span>
                </div>
              </article>
              <article className="lgf-card">
                <h3>Techniques</h3>
                <div className="lgf-vs2">
                  <div>
                    <CardFace card="kai_lance" />
                    <b>Deliberate</b>
                    <small>Played on your turn. Can be answered.</small>
                  </div>
                  <div>
                    <CardFace card="kai_guard" />
                    <b>Reactive</b>
                    <small>Only answers an attack or another Technique.</small>
                  </div>
                </div>
                <p>A Technique whose targets are gone does nothing. Your champion and familiar always lie within the first {RULES.call} cards you will see.</p>
              </article>
            </section>
          </>
        )}
        {ch === 'cards' && (
          <>
            <section className="lgf-kinds">
              {KINDS_INFO.map((k, i) => (
                <article key={k.name} className="lgf-kind" style={{ '--i': i } as React.CSSProperties}>
                  <CardFace card={k.card} />
                  <b>{k.name}</b>
                  <p>{k.text}</p>
                </article>
              ))}
            </section>
            <section className="lgf-card wide">
              <h3>Building a deck</h3>
              <p>
                Decks have {RULES.deck} cards, at most {RULES.copies} of each and exactly one champion. Choose one or two allegiances; neutral cards fit
                anywhere.
              </p>
            </section>
          </>
        )}
        {ch === 'champions' && (
          <>
            <section className="lgf-card wide">
              <h3>
                Awakening <small>a main action</small>
              </h3>
              <p>
                When the current stage’s conditions are met (both players can see them), <b>awakening</b> costs normal energy. It keeps damage, exhaustion,
                relic and slot, heals nothing, and cannot skip a stage. A champion that leaves the table loses all of it.
              </p>
              <div className="lgf-ladder" aria-hidden="true">
                {['Base', 'Awakened', 'Ascended', 'Apex'].map((n, i) => (
                  <span key={n} style={{ '--i': i } as React.CSSProperties}>
                    <i>{i + 1}</i>
                    <b>{n}</b>
                  </span>
                ))}
              </div>
            </section>
            <section className="lgf-card wide">
              <h3>
                Fusion <small>{RULES.fusion} energy, once per duel</small>
              </h3>
              <p>
                A champion at its highest form may fuse with its own living familiar. The familiar leaves the table and its slot is held. The Overdrive lasts
                until the end of the next round; the familiar returns Exhausted. If the champion falls while fused, the familiar is lost with it.
              </p>
              <div className="lgf-fuse" aria-hidden="true">
                <span>CHAMPION</span>
                <i>+</i>
                <span>FAMILIAR</span>
                <i>=</i>
                <span className="od">OVERDRIVE</span>
              </div>
            </section>
          </>
        )}
        {ch === 'keywords' && (
          <section className="lgf-keys">
            {Object.entries(KEYWORDS).map(([id, k], i) => (
              <article key={k.name} style={{ '--i': i } as React.CSSProperties}>
                {KEY_ICON[id] && <Ic n={KEY_ICON[id]} />}
                <div>
                  <b>{k.name}</b>
                  <p>{k.text}</p>
                </div>
              </article>
            ))}
          </section>
        )}
        {ch === 'controls' && (
          <section className="lgf-cols three">
            <article className="lgf-card">
              <h3>Mouse</h3>
              <p>Click a card, then its slot or target, then confirm. Hover any card or unit to read it.</p>
            </article>
            <article className="lgf-card">
              <h3>Keyboard</h3>
              <ul className="lgf-keylist">
                <li>
                  <span>
                    <Key k="1" />–<Key k="8" />
                  </span>
                  pick a hand card
                </li>
                <li>
                  <Key k="Tab" />
                  move between choices
                </li>
                <li>
                  <Key k="Enter" />
                  confirm
                </li>
                <li>
                  <Key k="Esc" />
                  cancel or menu
                </li>
              </ul>
            </article>
            <article className="lgf-card">
              <h3>Quick keys</h3>
              <ul className="lgf-keylist">
                <li>
                  <Key k="A" />
                  attack
                </li>
                <li>
                  <Key k="W" />
                  awaken
                </li>
                <li>
                  <Key k="F" />
                  fuse
                </li>
                <li>
                  <Key k="P" />
                  pass
                </li>
                <li>
                  <Key k="S" />
                  skip an animation
                </li>
              </ul>
            </article>
          </section>
        )}
      </div>
    </div>
  );
}

const SPEEDS: { value: Speed; label: string; hint: string; glyph: string }[] = [{ value: 'normal', label: 'Normal', hint: 'Full presentation', glyph: '›' }, { value: 'fast', label: 'Fast', hint: 'About twice as quick', glyph: '››' }, { value: 'instant', label: 'Instant', hint: 'Results only', glyph: '›››' }];
const VOLS = [{ value: 'full' as const, label: 'Full', glyph: '▂▄▆' }, { value: 'half' as const, label: 'Half', glyph: '▂▄' }, { value: 'low' as const, label: 'Low', glyph: '▂' }];
const GEMS: Record<string, string> = { initiate: '◆', adept: '◆◆', ascendant: '◆◆◆' };
/** Settings: three sections. `section` shows one big section (the Options page); without it all three stack (the in-duel dialog). */
export function LegendsOptions({ settings, onSettings, section }: { settings: Settings; onSettings: (s: Settings) => void; section?: 'pace' | 'sound' | 'play' }) {
  const sw = (key: 'reduced' | 'sound' | 'autoPass' | 'coach', label: string, note: string, icon: string) => <Switch icon={icon} label={label} note={note} checked={settings[key]} onChange={v => onSettings({ ...settings, [key]: v })} testId={`lg-opt-${key}`}/>;
  const show = (s: string) => !section || section === s;
  const head = (icon: string, title: string, sub: string) => <header className="lgf-sec-head"><Medal n={icon} size="lg"/><div><h3>{title}</h3><small>{sub}</small></div></header>;
  return <div className={`lg-options lgf-options ${section ? 'one' : ''}`}>
    {show('pace') && <section className="lg-panel lgf-sec">{head('speed', 'Pace', 'How quickly a duel plays out')}
      <Seg label="Animation speed" value={settings.speed} onChange={speed => onSettings({ ...settings, speed })} testId="lg-opt-speed" options={SPEEDS}/>
      {sw('reduced', 'Reduced flashes and camera shake', 'Calmer effects, same information', 'calm')}</section>}
    {show('sound') && <section className="lg-panel lgf-sec">{head('sound', 'Sound', 'Effects inside a duel')}
      {sw('sound', 'Duel sound effects', 'Hits, draws and announcements', 'sound')}
      <Seg label="Duel effect volume" value={settings.volume} onChange={volume => onSettings({ ...settings, volume })} testId="lg-opt-volume" options={VOLS} note="Music and overall volume follow the main Settings screen."/></section>}
    {show('play') && <section className="lg-panel lgf-sec">{head('play', 'Play', 'Help and opponent')}
      {sw('autoPass', 'Auto-pass', 'Pass for me when passing is the only possible answer', 'pass')}
      {sw('coach', 'Coach hints', 'One short tip when a choice matters', 'coach')}
      <Seg label="Opponent difficulty" value={settings.tier} onChange={tier => onSettings({ ...settings, tier })} testId="lg-opt-tier" options={TIERS.map(t => ({ value: t, label: TIER_INFO[t].name, glyph: GEMS[t] }))} note={TIER_INFO[settings.tier].blurb}/></section>}
  </div>;
}

/** The Legends profile: your record and collection at a glance, plus export, import and reset. Rush and Tactics are never touched. */
export function Profile({ save, onSave }: { save: LegendsSave; onSave: (s: LegendsSave) => void }) {
  const [text, setText] = useState(''), [said, setSaid] = useState(''), [sure, setSure] = useState(false);
  const r = save.record, games = r.wins + r.losses + r.draws, rate = games ? Math.round((r.wins / games) * 100) : 0;
  const stat = (icon: string, label: string, value: ReactNode, sub?: string) => <article className="lgf-stat"><Medal n={icon}/><div><small>{label}</small><b>{value}</b>{sub && <em>{sub}</em>}</div></article>;
  return <div className="lg-profile lgf-profile" data-testid="lg-profile">
    <section className="lgf-stats">
      <h3>Your Legends</h3>
      <div className="lgf-record"><div className="ring" style={{ '--p': rate } as React.CSSProperties}><b>{rate}%</b><small>WIN RATE</small></div>
        <dl><div><dt>Wins</dt><dd className="w">{r.wins}</dd></div><div><dt>Losses</dt><dd className="l">{r.losses}</dd></div><div><dt>Draws</dt><dd>{r.draws}</dd></div></dl></div>
      <div className="lgf-statgrid">
        {stat('milestone', 'Milestones', `${save.claimed.length}/${MILESTONES.length}`)}
        {stat('deck', 'Your decks', save.decks.length)}
        {stat('server', 'Echo Shards', save.shards)}
        {stat('card', 'Cards collected', `${collected(save, false)}/${CARDS.length}`)}</div></section>
    <section className="lgf-backup"><h3>Backup &amp; reset</h3><small>Only your Legends progress. Rush and Tactics are never touched.</small>
      <textarea rows={4} value={text} onChange={e => setText(e.target.value)} placeholder="Export fills this box. To import, paste a profile here." aria-label="Profile data" data-testid="lg-profile-text"/>
      <div className="lgf-acts">
        <button type="button" className="lg-btn" onClick={() => { setText(JSON.stringify(save)); setSaid('Select the text and copy it somewhere safe.'); }} data-testid="lg-profile-export"><Medal n="export" size="sm"/>EXPORT</button>
        <button type="button" className="lg-btn" disabled={!text.trim()} onClick={() => { const p = parseProfile(text); if (p.ok) onSave(p.save); setSaid(p.ok ? 'Profile imported.' : p.why); }} data-testid="lg-profile-import"><Medal n="import" size="sm"/>IMPORT</button></div>
      <div className="lgf-danger"><div><b>Reset Legends</b><small>Erases decks, shards, record and adventure progress.</small></div>
        <button type="button" className="lg-btn danger" onClick={() => { if (!sure) { setSure(true); return; } onSave(blankSave()); setSure(false); setSaid('Legends progress has been reset.'); }} data-testid="lg-profile-reset"><Medal n="reset" size="sm"/>{sure ? 'CONFIRM: ERASE' : 'RESET'}</button></div>
      {said && <small role="status" className="lgf-said" data-testid="lg-profile-said">{said}</small>}</section>
  </div>;
}
