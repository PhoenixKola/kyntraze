/** The Bond Sanctuary: inspect every companion, read the trials toward its next stage, choose which body it wears and which Bond Art it may use, and replay the growth ceremony. Used as the Celestial Sanctuary's shrine in the Living Nexus (`sanctuary`) and as a read-only shortcut from hero select and Rush setup (`readonly`). Growth is cosmetic; Bond Arts are an explicit, unranked Rush run rule. */
import { cssHex } from '../../core/format';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { activeRegistry } from '../../characters/resolve';
import { FAM_FORMS, famPalette } from '../../content/familiars';
import { BOND_RULES, MODE_CAPS, TRIALS, bondDefs, type BondStage, type TrialId } from '../model';
import { artsOfCompanion, type BondArtDef } from '../arts';
import {
  bondKey,
  bondOf,
  bondEarnsHere,
  effectiveArt,
  effectiveLook,
  effectiveStage,
  exportBond,
  importBond,
  resetBond,
  BOND_UNLOCK_KEY,
} from '../profile';
import { FamSprite, U, type Pose } from './FamSprite';
import { Ceremony } from './Ceremony';
import { useBond } from './useBond';
import './bonds.css';
import './bonds-detail.css';
import { properName } from '../../ui/text';
import { useScrollMore } from '../../ui/useScrollMore';

const ROMAN = ['I', 'II', 'III'];
const MODE_LABEL: Record<string, string> = {
  nexus: 'Nexus',
  rush: 'Rush',
  tactics: 'Tactics',
  legends: 'Legends',
  convergence: 'Convergence',
  beasts: 'Beasts',
  arena: 'Arena',
};
const formName = (h: { forms: readonly { name?: string }[] }, i: number) => h.forms[i]?.name ?? `Form ${i + 1}`;

export function BondSanctuary({
  mode = 'sanctuary',
  hero: focusHero,
  reduced = false,
  onClose,
}: {
  mode?: 'sanctuary' | 'readonly';
  hero?: string;
  reduced?: boolean;
  onClose: () => void;
}) {
  const defs = useMemo(() => bondDefs(), []),
    [p, upd] = useBond(),
    start = Math.max(
      0,
      defs.findIndex(d => d.hero === focusHero),
    ),
    [sel, setSel] = useState(start);
  const def = defs[sel],
    hdef = activeRegistry().require(def.hero),
    id = def.companion,
    cb = bondOf(p, id),
    owned = effectiveStage(p, id),
    look = effectiveLook(p, id),
    art = effectiveArt(p, id);
  const info = useRef<HTMLDivElement>(null),
    body = useRef<HTMLDivElement>(null);
  useScrollMore(info, [sel]);
  useScrollMore(body, [sel]);
  const [pv, setPv] = useState<BondStage>(look),
    [form, setForm] = useState(0),
    [pose, setPose] = useState<Pose>('idle'),
    [fuse, setFuse] = useState(false),
    [ceremony, setCeremony] = useState<2 | 3 | null>(null),
    [note, setNote] = useState(''),
    [data, setData] = useState(false),
    [txt, setTxt] = useState('');
  const poseT = useRef(0),
    forms = FAM_FORMS[def.hero] ?? 1,
    pal = famPalette(def.hero, form),
    ac = cssHex(pal.accent),
    arts = artsOfCompanion(id),
    unlockAll = bondKey() === BOND_UNLOCK_KEY,
    earns = bondEarnsHere(),
    ro = mode === 'readonly';
  // biome-ignore lint/correctness/useExhaustiveDependencies: resets when another companion is picked, not when the profile changes
  useEffect(() => {
    setPv(effectiveLook(p, id));
    setForm(0);
    setPose('idle');
    setFuse(false);
    setNote('');
  }, [sel]);
  const act = (po: Pose, line: string) => {
    setPose(po);
    setNote(line);
    window.clearTimeout(poseT.current);
    poseT.current = window.setTimeout(() => {
      setPose('idle');
    }, 2200);
  };
  useEffect(() => () => window.clearTimeout(poseT.current), []);
  const key = (e: KeyboardEvent) => {
    if (ceremony) return;
    const t = e.target as HTMLElement;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !/^(TEXTAREA|INPUT)$/.test(t.tagName)) {
      e.preventDefault();
      setSel(s => (s + (e.key === 'ArrowRight' ? 1 : defs.length - 1)) % defs.length);
    } else if (e.key === 'Tab') {
      const f = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]),textarea,[tabindex="0"]')];
      if (!f.length) return;
      const a = f[0],
        b = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault();
        b.focus();
      } else if (!e.shiftKey && document.activeElement === b) {
        e.preventDefault();
        a.focus();
      }
    }
  };
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    root.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    return () => prev?.focus?.({ preventScroll: true });
  }, []);
  const trialRow = (t: TrialId) => {
    const done = !!cb.trials[t] || unlockAll,
      prog =
        t === 'C'
          ? `${Math.min(cb.counters.merges, BOND_RULES.merges)}/${BOND_RULES.merges}`
          : t === 'F'
            ? `${Math.min(cb.foes.length, BOND_RULES.rivals)}/${BOND_RULES.rivals}`
            : '';
    return (
      <li key={t} className={done ? 'done' : ''}>
        <i aria-hidden="true">{done ? '✓' : t}</i>
        <span>
          <b>{TRIALS[t].title}</b>
          <small>{TRIALS[t].hint}</small>
        </span>
        {prog && !done && <em>{prog}</em>}
        <span className="bd-sr">{done ? 'Completed' : 'Not yet'}</span>
      </li>
    );
  };
  const tier = (n: 2 | 3) => (n === 2 ? BOND_RULES.tier2 : BOND_RULES.tier3),
    got = (n: 2 | 3) => (unlockAll ? BOND_RULES.need : Math.min(BOND_RULES.need, tier(n).filter(t => cb.trials[t]).length));
  const wear = (s: BondStage) => {
    upd(x => ({ ...x, c: { ...x.c, [id]: { ...bondOf(x, id), look: s } } }));
    setNote(s === 1 ? 'Back to the original look.' : `${def.stages[s - 1].title} is now how it appears.`);
  };
  const pickArt = (a: BondArtDef | null) => {
    upd(x => ({ ...x, c: { ...x.c, [id]: { ...bondOf(x, id), art: a?.id ?? null } } }));
    setNote(a ? `${a.name} is ready for Bond Arts runs.` : 'The original assist will be used.');
  };
  const finishCeremony = () => {
    const s = ceremony;
    setCeremony(null);
    if (!s) return;
    upd(x => ({ ...x, c: { ...x.c, [id]: { ...bondOf(x, id), look: s, ceremony: { ...bondOf(x, id).ceremony, [s]: true } } } }));
    setPv(s);
    act('happy', def.voice.happy);
  };
  const pending: (2 | 3) | null = owned >= 3 && !cb.ceremony[3] ? 3 : owned >= 2 && !cb.ceremony[2] ? 2 : null;
  return (
    <div
      className="bd-scrim"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-pad-root
    >
      <section
        ref={root}
        className={`bd ${ro ? 'ro' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Bond Sanctuary"
        style={{ '--ac': ac } as CSSProperties}
        onKeyDown={key}
        data-testid="bond-sanctuary"
      >
        <header className="bd-head">
          <div>
            <small>{ro ? 'Celestial Bonds' : 'Celestial Sanctuary'}</small>
            <h2>Bond Sanctuary</h2>
          </div>
          {unlockAll && <span className="bd-tag">Preview store · nothing here is earned</span>}
          <button
            type="button"
            className="bd-x"
            onClick={onClose}
            aria-label="Close"
            title="Close (Esc)"
            data-pad-cancel
            data-testid="bond-close"
            data-autofocus
          >
            ✕
          </button>
        </header>
        <nav className="bd-pick" role="radiogroup" aria-label="Companion">
          {defs.map((d, i) => {
            const h = activeRegistry().require(d.hero),
              st = effectiveLook(p, d.companion),
              on = i === sel;
            return (
              <button
                key={d.companion}
                type="button"
                role="radio"
                aria-label={`${d.stages[effectiveStage(p, d.companion) - 1].title}, ${properName(h.name)}'s companion`}
                aria-checked={on}
                tabIndex={on ? 0 : -1}
                className={on ? 'on' : ''}
                onClick={() => setSel(i)}
                data-testid={`bond-pick-${d.companion}`}
                style={{ '--ac': cssHex(famPalette(d.hero, 0).accent) } as CSSProperties}
              >
                <FamSprite companion={d.companion} hero={d.hero} stage={st} form={0} width={74} reduced />
                <b>{d.stages[effectiveStage(p, d.companion) - 1].title}</b>
                <em>
                  {properName(h.name)}'s companion · Stage{'\u00a0'}
                  {ROMAN[effectiveStage(p, d.companion) - 1]}
                </em>
              </button>
            );
          })}
        </nav>
        <div className="bd-body" ref={body} data-testid="bond-body">
          <div className="bd-stagebox">
            <div className="bd-view" style={{ backgroundImage: `url(${U('art/nexus/beasts.webp')})` }}>
              <div className="bd-glow" aria-hidden="true" />
              {fuse && pv >= 2 && <img className="bd-armor" src={U(`art/fam/spirit_${id}_s${pv}_armor.webp`)} alt="" draggable={false} />}
              <FamSprite
                companion={id}
                hero={def.hero}
                stage={pv}
                form={form}
                pose={fuse ? 'idle' : pose}
                width={pv === 3 ? 360 : pv === 2 ? 330 : 270}
                fit={0.8}
                reduced={reduced}
                ground
                className={`bd-main ${fuse ? 'fused' : ''}`}
              />
              {pv > owned && <span className="bd-preview">Preview · not yet earned</span>}
              {fuse && pv >= 2 && (
                <span className="bd-fusenote" data-testid="bond-fuse-note">
                  Fusion look · a temporary battle look while fused, not a growth stage
                </span>
              )}
            </div>
            <p className="bd-line" role="status" aria-live="polite">
              {note || def.voice.greet}
            </p>
            <div className="bd-acts" role="group" aria-label="Interact">
              <button type="button" className="bd-btn" onClick={() => act('greet', def.voice.greet)} data-testid="bond-greet">
                <i className="bd-ic" aria-hidden="true">
                  &#128075;
                </i>
                Greet
              </button>
              <button type="button" className="bd-btn" onClick={() => act('happy', def.voice.happy)}>
                <i className="bd-ic" aria-hidden="true">
                  &#10024;
                </i>
                Cheer
              </button>
              <button type="button" className="bd-btn" onClick={() => act('rest', def.voice.rest)}>
                <i className="bd-ic" aria-hidden="true">
                  &#9790;
                </i>
                Rest
              </button>
              <button
                type="button"
                className={`bd-btn ${fuse ? 'on' : ''}`}
                aria-pressed={fuse}
                disabled={pv < 2}
                onClick={() => setFuse(f => !f)}
                data-testid="bond-fuse"
                title={pv < 2 ? 'Stage II and III have their own spirit armour' : 'Preview the Overdrive fusion look'}
              >
                <i className="bd-ic" aria-hidden="true">
                  &#9670;
                </i>
                Fusion look
              </button>
            </div>
          </div>
          <div className="bd-info" ref={info} data-testid="bond-info">
            <div className="bd-title">
              <small>
                {properName(hdef.name)}'s companion · {hdef.companion.name}
              </small>
              <h3>{def.stages[pv - 1].title}</h3>
              <p>{def.stages[pv - 1].blurb}</p>
            </div>
            <div className="bd-tabs" role="tablist" aria-label="Growth stage">
              {([1, 2, 3] as BondStage[]).map(s => (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={pv === s}
                  className={`${pv === s ? 'on' : ''} ${s > owned ? 'lock' : ''}`}
                  onClick={() => setPv(s)}
                  data-testid={`bond-stage-${s}`}
                >
                  <b>{ROMAN[s - 1]}</b>
                  <small>{s <= owned ? (look === s ? 'In use' : 'Owned') : 'Locked'}</small>
                </button>
              ))}
            </div>
            <div className="bd-tabs forms" role="tablist" aria-label="Hero form colours">
              <span>
                Hero form <em>(colours only, not growth)</em>
              </span>
              {Array.from({ length: forms }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={form === i}
                  className={form === i ? 'on' : ''}
                  onClick={() => setForm(i)}
                >
                  {formName(hdef, i)}
                </button>
              ))}
            </div>
            {!ro && (
              <div className="bd-choose">
                {pv <= owned ? (
                  <button
                    type="button"
                    className="bd-btn primary"
                    disabled={look === pv && !pending}
                    onClick={() => wear(pv)}
                    data-testid="bond-wear"
                  >
                    {look === pv ? 'Currently worn' : `Wear ${def.stages[pv - 1].title}`}
                  </button>
                ) : (
                  <span className="bd-lockmsg">Earn it first: finish {BOND_RULES.need} trials below.</span>
                )}
                {pending && (
                  <button type="button" className="bd-btn glow" onClick={() => setCeremony(pending)} data-testid="bond-ceremony">
                    Begin the Stage {ROMAN[pending - 1]} growth ceremony
                  </button>
                )}
                {!pending && owned >= 2 && pv >= 2 && pv <= owned && (
                  <button type="button" className="bd-btn quiet" onClick={() => setCeremony(pv as 2 | 3)}>
                    Replay ceremony
                  </button>
                )}
                {(look !== 1 || art) && (
                  <button
                    type="button"
                    className="bd-btn quiet"
                    onClick={() => {
                      wear(1);
                      pickArt(null);
                    }}
                    data-testid="bond-reset"
                  >
                    Reset to original
                  </button>
                )}
              </div>
            )}
            <div className="bd-trials">
              <h4>Trials</h4>
              <div>
                <span className="bd-tier">
                  Stage II · {got(2)}/{BOND_RULES.need} of 3
                </span>
                <ul>{BOND_RULES.tier2.map(trialRow)}</ul>
              </div>
              <div>
                <span className="bd-tier">
                  Stage III · {got(3)}/{BOND_RULES.need} of 3{owned < 2 ? ' · needs Stage II' : ''}
                </span>
                <ul>{BOND_RULES.tier3.map(trialRow)}</ul>
              </div>
              <p className="bd-fine">
                {earns
                  ? 'Trials are earned in normal Rush runs (not practice, and not online). Progress is saved on this device.'
                  : 'This store never earns trials.'}
              </p>
            </div>
            <div className="bd-arts">
              <h4>
                Bond Arts <em>optional · unranked</em>
              </h4>
              <div className="bd-artrow" role="radiogroup" aria-label="Bond Art">
                <button
                  type="button"
                  role="radio"
                  aria-checked={!art}
                  className={`bd-art ${!art ? 'on' : ''}`}
                  disabled={ro}
                  onClick={() => pickArt(null)}
                >
                  <span className="bd-ic none" aria-hidden="true">
                    ∅
                  </span>
                  <b>Original assist</b>
                  <small>The companion fights as always.</small>
                </button>
                {arts.map(a => {
                  const ok = a.stage <= owned;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      role="radio"
                      aria-checked={art === a.id}
                      className={`bd-art ${art === a.id ? 'on' : ''}`}
                      disabled={ro || !ok}
                      onClick={() => pickArt(a)}
                      data-testid={`bond-art-${a.id}`}
                    >
                      <img className="bd-ic" src={U(`art/bonds/art_${a.id}.webp`)} alt="" draggable={false} />
                      <b>{a.name}</b>
                      <small>{ok ? a.blurb : `Unlocks at Stage ${ROMAN[a.stage - 1]}`}</small>
                    </button>
                  );
                })}
              </div>
              <p className="bd-fine">
                Switch on <b>Bond Arts</b> when you set up a Classic, Endless, Expedition or Odyssey run. The choice is fixed for that run,
                never ranked, and ignored online.
              </p>
            </div>
            <div className="bd-modes">
              <h4>Where it shows</h4>
              <ul>
                {(Object.keys(MODE_CAPS) as (keyof typeof MODE_CAPS)[]).map(m => {
                  const c = MODE_CAPS[m];
                  return (
                    <li key={m} title={c.note} className={c.cosmeticInPlay ? 'in' : 'gal'} data-testid={`bd-mode-${m}`}>
                      <b>{MODE_LABEL[m]}</b>
                      <small>
                        {c.cosmeticInPlay
                          ? `${c.where}${c.bondArts ? ' · Bond Arts' : ''}${c.viewerLocal ? ' · your screen only' : ''}`
                          : 'Gallery only'}
                      </small>
                    </li>
                  );
                })}
              </ul>
            </div>
            {!ro && (
              <div className="bd-data">
                <button type="button" className="bd-btn quiet" aria-expanded={data} onClick={() => setData(d => !d)}>
                  Bond data
                </button>
                {data && (
                  <div className="bd-datapanel">
                    <textarea
                      aria-label="Bond profile data"
                      value={txt}
                      onChange={e => setTxt(e.target.value)}
                      placeholder="Export copies your profile here; paste another profile to merge it (the larger progress wins)."
                      rows={3}
                    />
                    <div>
                      <button type="button" className="bd-btn" onClick={() => setTxt(exportBond(p))}>
                        Export
                      </button>
                      <button
                        type="button"
                        className="bd-btn"
                        disabled={!txt.trim()}
                        onClick={() => {
                          const r = importBond(p, txt);
                          if (r.ok) {
                            upd(() => r.profile);
                            setNote('Bond data merged.');
                          } else setNote('That text is not a bond profile.');
                        }}
                      >
                        Import
                      </button>
                      <button
                        type="button"
                        className="bd-btn danger"
                        onClick={() => {
                          if (window.confirm('Reset every bond on this device? This cannot be undone.')) {
                            upd(() => resetBond());
                            setNote('Bonds reset.');
                          }
                        }}
                      >
                        Reset all
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        {ceremony && <Ceremony companion={id} hero={def.hero} stage={ceremony} form={form} reduced={reduced} onDone={finishCeremony} />}
      </section>
    </div>
  );
}
