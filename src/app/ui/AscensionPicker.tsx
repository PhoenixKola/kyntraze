import { useEffect, useState, type CSSProperties } from 'react';
import '../evolve.css';
import type { AscCard, AscView } from '../../bridge/ascView';
import { ASSET_BASE } from '../assetBase';
import { branchArt, relicArt } from '../../b22/artIcons';
import { activeRegistry, crestPath } from '../../characters/resolve';

const SCENES = new Set([
  'seismic_impact',
  'pressure_wave',
  'prism_conductor',
  'burning_wake',
  'starfall_bloom',
  'twin_nova',
  'relentless_chain',
  'crimson_guardbreak',
  'bloodline_relay',
  'meteor_collision',
  'red_comet_rain',
  'crimson_crater',
  'needle_spiral',
  'stormline_array',
  'piercing_meridian',
  'celestial_prism',
  'starfield_array',
  'celestial_collapse',
  'reversal_guard',
  'mirror_counter',
  'shadow_riposte',
  'eclipse_shift',
  'marked_detonation',
  'severance_judgment',
  'gravity_lens',
  'crushing_pressure',
  'binary_orbit',
  'tidal_flare',
  'deep_well',
  'shattering_collapse',
]);
const heroAccent = (hero: string) => activeRegistry().forms(hero)[0]?.accent ?? '#e9c27a';
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
const useNumberKeys = (n: number, pick: (i: number) => void) =>
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const k = Number(e.key);
      if (!e.repeat && k >= 1 && k <= n) {
        e.preventDefault();
        pick(k - 1);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [n, pick]);

/** Ascension branch choice: one skill splits into two mutually exclusive paths. Each path shows an illustration of its real mechanic,
 *  the gain and the trade-off verbatim from the branch data and, where authored, what it does while transformed. Keys 1 / 2, click or pad. */
function Evolve({
  hero,
  skill,
  keyLabel,
  cards,
  onPick,
}: {
  hero: string;
  skill: string;
  keyLabel: string | null;
  cards: AscCard[];
  onPick: (id: string) => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const pick = (i: number) => {
    const c = cards[i];
    if (!c || chosen) return;
    setChosen(c.id);
    onPick(c.id);
  };
  useNumberKeys(cards.length, pick);
  return (
    <div className="overlay lu ev" data-testid="asc-picker" data-hero={hero} style={{ '--c': heroAccent(hero) } as CSSProperties}>
      <section className="lu-in" role="dialog" aria-modal="true" aria-labelledby="asc-title">
        <header className="lu-head">
          <p className="lu-kick">Ascension</p>
          <h2 id="asc-title">
            <img
              src={`${ASSET_BASE}${crestPath(hero)}`}
              alt=""
              draggable={false}
              onError={e => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <span>Evolve {skill}</span>
            {keyLabel && <kbd>{keyLabel}</kbd>}
          </h2>
        </header>
        <div className="ev-paths" role="group" aria-label="Paths">
          {cards.map((c, i) => (
            <button
              key={c.id}
              type="button"
              className={`ev-path ${chosen === c.id ? 'chosen' : chosen ? 'sealed' : ''}`}
              style={{ '--i': i } as CSSProperties}
              onClick={() => pick(i)}
              data-testid={`asc-${c.id}`}
              data-pad-default={i === 0 ? '' : undefined}
              aria-label={`${i + 1}: ${c.name}`}
            >
              <span className="ev-num" aria-hidden="true">
                {i + 1}
              </span>
              <span className={`ev-scene ${SCENES.has(c.id) ? '' : 'icon'}`} aria-hidden="true">
                {SCENES.has(c.id) ? (
                  <img src={`${ASSET_BASE}ui/branches/${c.id}.webp`} alt="" draggable={false} />
                ) : (
                  <img
                    className="ev-icon"
                    src={`${ASSET_BASE}art/b22/${branchArt(c.id)}.png`}
                    alt=""
                    draggable={false}
                    onError={e => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                )}
              </span>
              <span className="ev-body">
                <span className="ev-title">
                  <strong>{c.name}</strong>
                </span>
                <span className="ev-row gain">
                  <em>You gain</em>
                  <span>{c.gain}</span>
                </span>
                <span className="ev-row cost">
                  <em>You give up</em>
                  <span>{c.cost}</span>
                </span>
                {c.note && (
                  <span className="ev-row form">
                    <em>While transformed</em>
                    <span>{c.note}</span>
                  </span>
                )}
                <span className="ev-cta">Take this path</span>
              </span>
            </button>
          ))}
        </div>
        <p className="ev-foot">One path for this run; the other closes. Your saved progress is not touched.</p>
      </section>
    </div>
  );
}

/** Realm relics: a single claim (not an exclusive branch); each relic keeps its own accent and art disc. */
function Relics({ cards, onPick }: { cards: AscCard[]; onPick: (id: string) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const pick = (i: number) => {
    const c = cards[i];
    if (!c || chosen) return;
    setChosen(c.id);
    onPick(c.id);
  };
  useNumberKeys(cards.length, pick);
  return (
    <div className="overlay lu ev" data-testid="asc-picker" style={{ '--c': '#9fe6e0' } as CSSProperties}>
      <section className="lu-in" role="dialog" aria-modal="true" aria-labelledby="asc-title">
        <header className="lu-head">
          <p className="lu-kick">Expedition</p>
          <h2 id="asc-title">Claim a relic</h2>
        </header>
        <div className="ev-paths three" role="group" aria-label="Relics">
          {cards.map((c, i) => (
            <button
              key={c.id}
              type="button"
              className={`ev-path ${chosen === c.id ? 'chosen' : chosen ? 'sealed' : ''}`}
              style={{ '--i': i, '--c': c.accent ?? '#9fe6e0' } as CSSProperties}
              onClick={() => pick(i)}
              data-testid={`asc-${c.id}`}
              data-pad-default={i === 0 ? '' : undefined}
              aria-label={`${i + 1}: ${c.name}`}
            >
              <span className="ev-num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="ev-scene icon" aria-hidden="true">
                <img
                  className="ev-icon"
                  src={`${ASSET_BASE}art/b22/${relicArt(c.id)}.png`}
                  alt=""
                  draggable={false}
                  onError={e => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </span>
              <span className="ev-body">
                <span className="ev-title">
                  <strong>{c.name}</strong>
                  <small className="ev-tag">{sentence(c.sub)}</small>
                </span>
                {c.lines.map((l, k) => (
                  <span key={k} className="ev-row">
                    <span>{l}</span>
                  </span>
                ))}
                <span className="ev-cta">Claim</span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

/** The end of an endless cycle: bank the run or stake it on a harder one. */
function Extract({ cycle, onExtract, onPushOn }: { cycle: number; onExtract: () => void; onPushOn: () => void }) {
  const ways = [
    {
      id: 'extract-now',
      name: 'Extract',
      c: '#f0c46a',
      art: 'vault',
      run: onExtract,
      tag: 'The run is a success',
      text: 'Leave now. Everything you earned is banked.',
      go: 'Leave with it',
    },
    {
      id: 'push-on',
      name: 'Push on',
      c: '#ff5a5a',
      art: 'mode-endless',
      run: onPushOn,
      tag: `Cycle ${cycle + 1}`,
      text: 'Stay for a harder cycle: new enemy mixes, faster hazards and another boss.',
      go: 'Stay',
    },
  ];
  useNumberKeys(2, i => ways[i].run());
  return (
    <div className="overlay lu ev" data-testid="extract-screen">
      <section className="lu-in" role="dialog" aria-modal="true" aria-labelledby="ex-title">
        <header className="lu-head">
          <p className="lu-kick">Endless, cycle {cycle} survived</p>
          <h2 id="ex-title">Extract or push on?</h2>
        </header>
        <div className="ev-paths" role="group" aria-label="Your choice">
          {ways.map((w, i) => (
            <button
              key={w.id}
              type="button"
              className="ev-path"
              style={{ '--i': i, '--c': w.c } as CSSProperties}
              onClick={w.run}
              data-testid={w.id}
              data-pad-default={i === 0 ? '' : undefined}
            >
              <span className="ev-num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="ev-scene" aria-hidden="true">
                <img src={`${ASSET_BASE}art/menu/${w.art}.webp`} alt="" draggable={false} />
              </span>
              <span className="ev-body">
                <span className="ev-title">
                  <strong>{w.name}</strong>
                  <small className="ev-tag">{w.tag}</small>
                </span>
                <span className="ev-row">
                  <span>{w.text}</span>
                </span>
                <span className="ev-cta">{w.go}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

interface Props {
  branchKey?: string | null;
  asc: AscView;
  onBranch: (id: string) => void;
  onRelic: (id: string) => void;
  onExtract: () => void;
  onPushOn: () => void;
}
export function AscensionPicker({ branchKey, asc, onBranch, onRelic, onExtract, onPushOn }: Props) {
  if (asc.branch)
    return (
      <Evolve hero={asc.branch.hero} skill={asc.branch.skill} keyLabel={branchKey ?? null} cards={asc.branch.cards} onPick={onBranch} />
    );
  if (asc.relics) return <Relics cards={asc.relics} onPick={onRelic} />;
  if (asc.extract) return <Extract cycle={asc.extract.cycle} onExtract={onExtract} onPushOn={onPushOn} />;
  return null;
}
