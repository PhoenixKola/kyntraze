/** Dialogue, battle result, evolution scene, shop, sanctuary and options. */
import { Num } from '../../ui/Num';
import { useEffect, useRef, useState } from 'react';
import { ITEM, ITEMS, SHOP_STOCK } from '../content/items';
import { MOVE } from '../content/moves';
import { SPECIES_BY_ID } from '../content/species';
import { addItem, type Journal, type Options } from '../core/progress';
import type { Outcome } from '../core/session';
import { MILESTONES } from '../content/campaign';
import { AFF_COLOR, Bar, Btn, Coin, CreatureImg, Modal, Painting, bArt, creatureUrl, evoSceneUrl, nameOf, paintingUrl, warmArt } from './kit';
import { maxHp, statsFor } from '../core/stats';
import { sfx } from '../presentation/audio';
import { restoreTeam } from '../core/progress';
import { frameStyle } from '../../bonds/cosmetic';
import type { Mentor } from './mentor';

export interface Line { who?: string; portrait?: string; text: string; /** P02: the hero's companion watching a legendary trial (viewer-local look) */ mentor?: Mentor }
export function Dialogue({ lines, onDone }: { lines: Line[]; onDone: () => void }) {
  const [i, setI] = useState(0), ref = useRef<HTMLDivElement>(null), l = lines[i];
  useEffect(() => { ref.current?.focus(); const k = (e: KeyboardEvent) => { if (['Enter', ' ', 'e', 'E'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); next(); } if (e.key === 'Escape') { e.stopPropagation(); onDone(); } }; window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true); });
  const next = () => { sfx('ui'); if (i + 1 >= lines.length) onDone(); else setI(i + 1); };
  if (!l) return null;
  return <div className="bs-dialogue" ref={ref} tabIndex={-1} role="dialog" aria-label="Conversation" data-testid="bs-dialogue" onClick={next}>
    {l.portrait && <img className="bs-dlg-portrait" src={SPECIES_BY_ID[l.portrait] ? creatureUrl(l.portrait) : bArt(`npc/${l.portrait}.webp`)} alt="" draggable={false} onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}/>}
    {l.mentor && <figure className="bs-dlg-mentor" data-testid="bs-dlg-mentor" data-stage={l.mentor.stage}><span className="bs-dlg-mentor-art" role="img" aria-label={l.mentor.name} style={{ ...frameStyle(l.mentor.url, l.mentor), aspectRatio: `${l.mentor.fw} / ${l.mentor.fh}` }}/><figcaption><b>{l.mentor.name}</b><small>{l.mentor.note}</small></figcaption></figure>}
    <div className={`bs-dlg-box ${l.portrait ? 'said' : ''}`} key={i}>{l.who && <b className="bs-dlg-who">{l.who}</b>}<p>{l.text}</p><span className="bs-dlg-more" aria-hidden>{i + 1 < lines.length ? '▼' : '✦'}</span></div>
  </div>;
}

export function BattleResult({ outcome, title, lead, onClose }: { lead?: string; outcome: Outcome; title: string; onClose: () => void }) {
  const levels = outcome.growth.filter(g => g.k === 'level'), learns = outcome.growth.filter(g => g.k === 'learn');
  const v = outcome.blackout ? 'lose' : outcome.fled ? 'flee' : outcome.won ? 'win' : 'lose', head = outcome.blackout ? 'You blacked out' : outcome.fled ? 'You got away' : outcome.won ? 'Victory' : 'Defeat';
  return (
    <Modal
      title={head}
      variant={v}
      wide
      art={lead && <Painting id={outcome.bound?.species ?? lead} />}
      kicker={outcome.won ? 'Battle won' : outcome.fled ? 'Escaped' : 'Battle lost'}
      onClose={onClose}
      actions={
        <Btn v="primary" onClick={onClose} data-pad-default data-testid="result-continue">
          Continue
        </Btn>
      }
    >
      {outcome.blackout && (
        <p className="bs-result-text">
          Your team was overwhelmed. You are carried back to the Haven sanctuary and healed. A tenth of your coins is lost in the scramble.
        </p>
      )}
      {outcome.fled && <p className="bs-result-text">You slipped away from {title} without a scratch.</p>}
      {!outcome.won && !outcome.fled && !outcome.blackout && <p className="bs-result-text">{title} proved too strong this time. Heal up and try again.</p>}
      {outcome.won && (
        <>
          <p className="bs-result-text">
            You won against <b>{title}</b>.
          </p>
          <div className="bs-reward-row">
            <span className="bs-reward">
              <small>Experience</small>
              <b>+<Num value={outcome.xp} from={0} /> XP</b>
            </span>
            <span className="bs-reward">
              <small>Coins</small>
              <b>
                <Coin n={outcome.coins} from={0} />
              </b>
            </span>
          </div>
          {outcome.bound && (
            <p className="bs-result-bound">
              <CreatureImg id={outcome.bound.species} className="mini" />
              <span>
                <small>New companion</small>
                <b>{nameOf(outcome.bound)}</b>{' '}
                {outcome.boundWhere === 'team'
                  ? 'joined your team!'
                  : outcome.boundWhere === 'storage'
                    ? 'was sent to storage.'
                    : 'could not be kept: everything is full.'}
              </span>
            </p>
          )}
          {(levels.length > 0 || learns.length > 0) && (
            <ul className="bs-result-list">
              {levels.map((g, k) =>
                g.k === 'level' ? (
                  <li key={`l${k}`}>
                    {uidSpecies[g.uid] && <CreatureImg id={uidSpecies[g.uid]} className="mini" />}
                    <span>
                      {nameOfUid(g.uid)} reached <b>Lv {g.level}</b>
                    </span>
                    <span className="up">▲</span>
                  </li>
                ) : null,
              )}
              {learns.map((g, k) =>
                g.k === 'learn' ? (
                  <li key={`n${k}`}>
                    {uidSpecies[g.uid] && <CreatureImg id={uidSpecies[g.uid]} className="mini" />}
                    <span>
                      {nameOfUid(g.uid)} learned <b>{MOVE[g.move].name}</b>
                      {g.equipped ? '' : ' (kept in the Party screen)'}
                    </span>
                    <span className="up">✦</span>
                  </li>
                ) : null,
              )}
            </ul>
          )}
          {outcome.newMilestones.length > 0 && (
            <div className="bs-ms-new">
              {outcome.newMilestones.map(id => (
                <span key={id} className="bs-badge">
                  ✦ {MILESTONES.find(m => m.id === id)?.name}
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
let uidNames: Record<string, string> = {}, uidSpecies: Record<string, string> = {};
export const setUidNames = (j: Journal) => { uidNames = Object.fromEntries([...j.team, ...j.storage].map(c => [c.uid, nameOf(c)])); uidSpecies = Object.fromEntries([...j.team, ...j.storage].map(c => [c.uid, c.species])); };
const nameOfUid = (u: string) => uidNames[u] ?? 'A creature';

const STATS5 = [['hp', 'Health'], ['pow', 'Power'], ['grd', 'Guard'], ['spi', 'Spirit'], ['spd', 'Speed']] as const;
export function EvolutionScene({ from, to, level, nick, still, onCommit, onDone }: { from: string; to: string; level: number; nick?: string; still?: boolean; onCommit: () => void; onDone: (go: boolean) => void }) {
  // ask, then a ceremony: the creature gathers light, its outline flickers between the two forms faster and faster, a burst, and the new form's painting fills the screen
  const [stage, setStage] = useState<'ask' | 'charge' | 'morph' | 'burst' | 'done'>('ask'), timers = useRef<number[]>([]), over = useRef(false), A = SPECIES_BY_ID[from], B = SPECIES_BY_ID[to], a5 = statsFor(A, level), b5 = statsFor(B, level);
  useEffect(() => { warmArt([paintingUrl(to), evoSceneUrl(B.aff)]); return () => timers.current.forEach(t => window.clearTimeout(t)); }, [to, B.aff]);
  const at = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)); }, end = () => { if (over.current) return; over.current = true; onDone(true); };
  const go = () => {
    if (stage !== 'ask') return; onCommit(); sfx('evolve');
    if (still) { setStage('burst'); at(500, () => setStage('done')); at(6000, end); return; }
    setStage('charge'); at(1300, () => setStage('morph')); at(3000, () => { setStage('burst'); sfx('level'); }); at(3420, () => setStage('done')); at(10400, end);
  };
  const showTo = stage === 'burst' || stage === 'done';
  return (
    <div className={`bs-evo stage-${stage} ${still ? 'still' : ''}`} role="dialog" aria-label="Evolution" data-testid="bs-evo" data-stage={stage} style={{ ['--evo' as string]: AFF_COLOR[B.aff] }}>
      <img className="bs-evo-bg" src={evoSceneUrl(B.aff)} alt="" draggable={false} />
      <CreatureImg id={to} className="bs-evo-loom" />
      <div className="bs-evo-stage" aria-hidden>
        <span className="bs-evo-beam" />
        {(stage === 'charge' || stage === 'morph') && Array.from({ length: 18 }, (_, i) => <i key={i} style={{ ['--a' as string]: `${i * 20 + (i % 3) * 7}deg`, ['--r' as string]: `${46 + (i % 4) * 9}vh`, animationDelay: `${(i % 6) * 0.13}s` }} />)}
        {!showTo && <CreatureImg id={from} className="evo-from" />}
        {stage === 'morph' && <CreatureImg id={to} className="evo-to" />}
      </div>
      {showTo && (
        <div className="bs-evo-art">
          <img src={paintingUrl(to) ?? creatureUrl(to)} alt={B.name} draggable={false} />
        </div>
      )}
      {stage === 'burst' && <div className="bs-evo-flash" aria-hidden />}
      <div className={`bs-evo-box ${stage === 'done' ? 'fin' : ''}`}>
        {stage === 'ask' ? (
          <>
            <p className="bs-evo-kicker">Evolution</p>
            <h2>{nick || A.name} is ready to evolve</h2>
            <p>Something greater is stirring. You can also wait and evolve later from the Party screen.</p>
            <div className="bs-row-end">
              <Btn onClick={() => onDone(false)} data-testid="evo-wait">
                Not yet
              </Btn>
              <Btn v="primary" onClick={go} data-pad-default data-testid="evo-go">
                Evolve
              </Btn>
            </div>
          </>
        ) : stage === 'done' ? (
          <>
            <p className="bs-evo-kicker">{nick || A.name} became</p>
            <h2 role="status">{B.name}</h2>
            <p className="bs-evo-blurb">{B.blurb}</p>
            <ul className="bs-evo-stats">
              {STATS5.map(([k, n], i) => (
                <li key={k} style={{ animationDelay: `${0.5 + i * 0.09}s` }}>
                  <span>{n}</span>
                  <b>
                    <Num value={b5[k]} from={a5[k]} />
                  </b>
                  <em>+{b5[k] - a5[k]}</em>
                </li>
              ))}
            </ul>
            <Btn v="primary" onClick={end} data-pad-default data-testid="evo-close">
              Continue
            </Btn>
          </>
        ) : (
          <h2 role="status">{nick || A.name} is evolving…</h2>
        )}
      </div>
    </div>
  );
}

export function Shop({ journal, edit, onClose }: { journal: Journal; edit: (fn: (j: Journal) => void) => void; onClose: () => void }) {
  const [tab, setTab] = useState<'buy' | 'sell'>('buy');
  const buy = (id: string) => edit(j => { const p = ITEM[id].price; if (j.coins >= p) { j.coins -= p; addItem(j, id, 1); sfx('ui'); } });
  const sell = (id: string) => edit(j => { if ((j.items[id] ?? 0) > 0) { j.items[id]--; if (j.items[id] <= 0) delete j.items[id]; j.coins += Math.floor(ITEM[id].price / 2); sfx('ui'); } });
  const sellable = ITEMS.filter(i => (journal.items[i.id] ?? 0) > 0 && i.price > 0);
  return (
    <Modal
      title="Brindle’s Supplies"
      kicker="Haven market"
      variant="shop"
      wide
      art={<img src={bArt('npc/shopkeeper.webp')} alt="" draggable={false} />}
      onClose={onClose}
      actions={
        <>
          <Coin n={journal.coins} />
          <Btn onClick={onClose} data-pad-cancel data-testid="shop-close">
            Leave
          </Btn>
        </>
      }
    >
      <div className="bs-tabs mini" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'buy'} className={tab === 'buy' ? 'on' : ''} onClick={() => setTab('buy')}>
          Buy
        </button>
        <button type="button" role="tab" aria-selected={tab === 'sell'} className={tab === 'sell' ? 'on' : ''} onClick={() => setTab('sell')}>
          Sell
        </button>
      </div>
      <ul className="bs-shop" data-testid="shop-list">
        {(tab === 'buy' ? SHOP_STOCK.map(id => ITEM[id]) : sellable).map(it => (
          <li key={it.id}>
            <span className="bs-shop-ico">
              <img
                src={bArt(`ui/item_${it.id}.webp`)}
                alt=""
                draggable={false}
                onError={e => {
                  (e.target as HTMLImageElement).style.visibility = 'hidden';
                }}
              />
            </span>
            <span className="bs-shop-t">
              <b>{it.name}</b>
              <small>{it.text}</small>
            </span>
            <em className="bs-shop-own" title="You own">
              Owned <b>{journal.items[it.id] ?? 0}</b>
            </em>
            {tab === 'buy' ? (
              <Btn v="primary" onClick={() => buy(it.id)} why={journal.coins < it.price ? 'Not enough coins.' : undefined} data-testid={`buy-${it.id}`}>
                <Coin n={it.price} />
              </Btn>
            ) : (
              <Btn onClick={() => sell(it.id)} data-testid={`sell-${it.id}`}>
                Sell <Coin n={Math.floor(it.price / 2)} />
              </Btn>
            )}
          </li>
        ))}
        {tab === 'sell' && !sellable.length && <p className="bs-note">Nothing to sell.</p>}
      </ul>
    </Modal>
  );
}

export function Sanctuary({ journal, edit, onClose }: { journal: Journal; edit: (fn: (j: Journal) => void) => void; onClose: () => void }) {
  const [rested, setRested] = useState(false); const hurt = [...journal.team, ...journal.storage].filter(c => c.hp < maxHp(c)).length;
  return <Modal title="Haven Sanctuary" kicker="Healer Ysolde" variant="sanct" wide art={<img src={bArt('npc/healer_ysolde.webp')} alt="" draggable={false}/>} onClose={onClose} actions={<Btn onClick={onClose} data-pad-cancel data-testid="sanct-close">Leave</Btn>}>
    <p>Healer Ysolde greets you. “Rest here. Everyone heals, and nobody is ever charged for it.”</p>
    <ul className="bs-sanct-team" aria-label="Team health">{journal.team.map(c => <li key={c.uid} className={c.hp <= 0 ? 'down' : ''}><CreatureImg id={c.species} className="mini"/><b>{nameOf(c)}</b><Bar value={c.hp} max={maxHp(c)} kind="hp" label={`${nameOf(c)} health`}/><small>{c.hp}/{maxHp(c)}</small></li>)}</ul>
    <div className="bs-sanct"><Btn v="primary" onClick={() => { edit(j => { restoreTeam(j); }); sfx('heal'); setRested(true); }} data-pad-default data-testid="sanct-rest">Rest your whole roster<small>{hurt ? `${hurt} ${hurt === 1 ? 'creature needs' : 'creatures need'} healing · ` : ''}Restores health and refreshes Bond treats</small></Btn></div>
    {rested && <p className="bs-sanct-ok" role="status" data-testid="sanct-done">Ysolde's light settles over your roster. Everyone is at full health, and Bond treats can be shared again.</p>}
  </Modal>;
}

export function OptionsPanel({ options, onChange, onClose, onExport, onImport, onReset, unlockAll }: { options: Options; onChange: (o: Options) => void; onClose: () => void; onExport: () => void; onImport: (t: string) => boolean; onReset: () => void; unlockAll: boolean }) {
  const [msg, setMsg] = useState(''), [confirm, setConfirm] = useState(false), file = useRef<HTMLInputElement>(null); const set = <K extends keyof Options>(k: K, v: Options[K]) => onChange({ ...options, [k]: v });
  return (
    <Modal
      title="Options"
      wide
      onClose={onClose}
      actions={
        <Btn v="primary" onClick={onClose} data-pad-default data-testid="options-close">
          Done
        </Btn>
      }
    >
      <div className="bs-opts">
        <label>
          <span>Music</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={options.music}
            onChange={e => set('music', Number(e.target.value))}
            aria-label="Music volume"
          />
        </label>
        <label>
          <span>Effects</span>
          <input type="range" min={0} max={1} step={0.05} value={options.sfx} onChange={e => set('sfx', Number(e.target.value))} aria-label="Effects volume" />
        </label>
        <label className="chk">
          <input type="checkbox" checked={options.reducedMotion} onChange={e => set('reducedMotion', e.target.checked)} />
          <span>
            Reduced motion<small>Shorter, calmer animations and no bobbing</small>
          </span>
        </label>
        <label className="chk">
          <input type="checkbox" checked={options.highContrast} onChange={e => set('highContrast', e.target.checked)} />
          <span>
            High contrast<small>Stronger borders and darker text panels</small>
          </span>
        </label>
        <label className="chk">
          <input type="checkbox" checked={options.textSize === 'large'} onChange={e => set('textSize', e.target.checked ? 'large' : 'normal')} />
          <span>Large text</span>
        </label>
        <label className="chk">
          <input type="checkbox" checked={options.battleSpeed === 2} onChange={e => set('battleSpeed', e.target.checked ? 2 : 1)} />
          <span>Fast battle animations</span>
        </label>
        <label className="chk">
          <input type="checkbox" checked={options.battleHints} onChange={e => set('battleHints', e.target.checked)} />
          <span>
            Battle hints<small>Show advantage tags on techniques</small>
          </span>
        </label>
        <div className="bs-opts-save">
          <h4>Journal data{unlockAll ? ' (test journal)' : ''}</h4>
          <div className="bs-row">
            <Btn onClick={onExport}>Export</Btn>
            <Btn onClick={() => file.current?.click()}>Import</Btn>
            <Btn v="danger" onClick={() => setConfirm(true)}>
              Erase journal
            </Btn>
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async e => {
                const f = e.target.files?.[0];
                if (f) setMsg(onImport(await f.text()) ? 'Journal imported.' : 'That file is not a valid Fracture Beasts journal.');
                e.target.value = '';
              }}
            />
          </div>
          {msg && (
            <p className="bs-note" role="status">
              {msg}
            </p>
          )}
        </div>
      </div>
      {confirm && (
        <Modal
          title="Erase this journal?"
          onClose={() => setConfirm(false)}
          actions={
            <>
              <Btn onClick={() => setConfirm(false)} data-pad-default>
                Keep
              </Btn>
              <Btn
                v="danger"
                onClick={() => {
                  onReset();
                  setConfirm(false);
                }}
                data-testid="erase-confirm"
              >
                Erase for good
              </Btn>
            </>
          }
        >
          <p>Every creature and all progress in this journal will be deleted.</p>
        </Modal>
      )}
    </Modal>
  );
}
