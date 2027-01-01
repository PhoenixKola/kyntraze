/** Dialogue, evolution scene and options. */
import { Num } from '../../ui/Num';
import { Ask } from '../../ui/Frame';
import { AccessRows, useAccess } from '../../ui/AccessRows';
import {
  ActRow,
  ChoiceRow,
  DemoFlash,
  DemoSound,
  DemoSpeed,
  DemoText,
  OptionsScreen,
  SliderRow,
  SwitchRow,
  type OptionTab,
} from '../../ui/Options';
import { useEffect, useRef, useState } from 'react';
import { SPECIES_BY_ID } from '../content/species';
import type { Options } from '../core/progress';
import { AFF_COLOR, Btn, CreatureImg, bArt, creatureUrl, evoSceneUrl, paintingUrl, warmArt } from './kit';
import { statsFor } from '../core/stats';
import { sfx } from '../presentation/audio';
import { frameStyle } from '../../bonds/cosmetic';
import type { Mentor } from './mentor';

export interface Line {
  who?: string;
  portrait?: string;
  text: string /** P02: the hero's companion watching a legendary trial (viewer-local look) */;
  mentor?: Mentor;
}
export function Dialogue({ lines, onDone }: { lines: Line[]; onDone: () => void }) {
  const [i, setI] = useState(0),
    ref = useRef<HTMLDivElement>(null),
    l = lines[i];
  useEffect(() => {
    ref.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (['Enter', ' ', 'e', 'E'].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        next();
      }
      if (e.key === 'Escape') {
        e.stopPropagation();
        onDone();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });
  const next = () => {
    sfx('ui');
    if (i + 1 >= lines.length) onDone();
    else setI(i + 1);
  };
  if (!l) return null;
  return (
    <div className="bs-dialogue" ref={ref} tabIndex={-1} role="dialog" aria-label="Conversation" data-testid="bs-dialogue" onClick={next}>
      {l.portrait && (
        <img
          className="bs-dlg-portrait"
          src={SPECIES_BY_ID[l.portrait] ? creatureUrl(l.portrait) : bArt(`npc/${l.portrait}.webp`)}
          alt=""
          draggable={false}
          onError={e => {
            (e.target as HTMLImageElement).style.display = 'none';
          }}
        />
      )}
      {l.mentor && (
        <figure className="bs-dlg-mentor" data-testid="bs-dlg-mentor" data-stage={l.mentor.stage}>
          <span
            className="bs-dlg-mentor-art"
            role="img"
            aria-label={l.mentor.name}
            style={{ ...frameStyle(l.mentor.url, l.mentor), aspectRatio: `${l.mentor.fw} / ${l.mentor.fh}` }}
          />
          <figcaption>
            <b>{l.mentor.name}</b>
            <small>{l.mentor.note}</small>
          </figcaption>
        </figure>
      )}
      <div className={`bs-dlg-box ${l.portrait ? 'said' : ''}`} key={i}>
        {l.who && <b className="bs-dlg-who">{l.who}</b>}
        <p>{l.text}</p>
        <span className="bs-dlg-more" aria-hidden>
          {i + 1 < lines.length ? '▼' : '✦'}
        </span>
      </div>
    </div>
  );
}

const STATS5 = [
  ['hp', 'Health'],
  ['pow', 'Power'],
  ['grd', 'Guard'],
  ['spi', 'Spirit'],
  ['spd', 'Speed'],
] as const;
export function EvolutionScene({
  from,
  to,
  level,
  nick,
  rare,
  still,
  onCommit,
  onDone,
}: {
  from: string;
  to: string;
  level: number;
  nick?: string;
  rare?: boolean;
  still?: boolean;
  onCommit: () => void;
  onDone: (go: boolean) => void;
}) {
  // ask, then a ceremony: the creature gathers light, its outline flickers between the two forms faster and faster, a burst, and the new form's painting fills the screen
  const [stage, setStage] = useState<'ask' | 'charge' | 'morph' | 'burst' | 'done'>('ask'),
    timers = useRef<number[]>([]),
    over = useRef(false),
    A = SPECIES_BY_ID[from],
    B = SPECIES_BY_ID[to],
    a5 = statsFor(A, level),
    b5 = statsFor(B, level);
  useEffect(() => {
    warmArt([paintingUrl(to), evoSceneUrl(B.aff)]);
    return () => timers.current.forEach(t => window.clearTimeout(t));
  }, [to, B.aff]);
  const at = (ms: number, fn: () => void) => {
      timers.current.push(window.setTimeout(fn, ms));
    },
    end = () => {
      if (over.current) return;
      over.current = true;
      onDone(true);
    };
  const go = () => {
    if (stage !== 'ask') return;
    onCommit();
    sfx('evolve');
    if (still) {
      setStage('burst');
      at(500, () => setStage('done'));
      at(6000, end);
      return;
    }
    setStage('charge');
    at(1300, () => setStage('morph'));
    at(3000, () => {
      setStage('burst');
      sfx('level');
    });
    at(3420, () => setStage('done'));
    at(10400, end);
  };
  const showTo = stage === 'burst' || stage === 'done';
  return (
    <div
      className={`bs-evo stage-${stage} ${still ? 'still' : ''}`}
      role="dialog"
      aria-label="Evolution"
      data-testid="bs-evo"
      data-stage={stage}
      style={{ ['--evo' as string]: AFF_COLOR[B.aff] }}
    >
      <img className="bs-evo-bg" src={evoSceneUrl(B.aff)} alt="" draggable={false} />
      <CreatureImg id={to} rare={rare} className="bs-evo-loom" />
      <div className="bs-evo-stage" aria-hidden>
        <span className="bs-evo-beam" />
        {(stage === 'charge' || stage === 'morph') &&
          Array.from({ length: 18 }, (_, i) => (
            <i
              key={i}
              style={{
                ['--a' as string]: `${i * 20 + (i % 3) * 7}deg`,
                ['--r' as string]: `${46 + (i % 4) * 9}vh`,
                animationDelay: `${(i % 6) * 0.13}s`,
              }}
            />
          ))}
        {!showTo && <CreatureImg id={from} rare={rare} className="evo-from" />}
        {stage === 'morph' && <CreatureImg id={to} rare={rare} className="evo-to" />}
      </div>
      {showTo && (
        <div className="bs-evo-art">
          {rare ? (
            <CreatureImg id={to} rare className="evo-rare" />
          ) : (
            <img src={paintingUrl(to) ?? creatureUrl(to)} alt={B.name} draggable={false} />
          )}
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

type OptTab = 'sound' | 'battle' | 'display' | 'journal';
const OPT_TABS: readonly OptionTab<OptTab>[] = [
  { id: 'sound', label: 'Sound' },
  { id: 'battle', label: 'Battles' },
  { id: 'display', label: 'Display' },
  { id: 'journal', label: 'Journal data' },
];
export function OptionsPanel({
  options: o,
  onChange,
  onClose,
  onExport,
  onImport,
  onReset,
  unlockAll,
}: {
  options: Options;
  onChange: (o: Options) => void;
  onClose: () => void;
  /** absent while there is no journal yet */ onExport?: () => void;
  onImport: (t: string) => boolean;
  onReset?: () => void;
  unlockAll: boolean;
}) {
  const [tab, setTab] = useState<OptTab>('sound'),
    [msg, setMsg] = useState(''),
    [confirm, setConfirm] = useState(false),
    file = useRef<HTMLInputElement>(null),
    large = useAccess().largeText || o.textSize === 'large';
  const set = <K extends keyof Options>(k: K, v: Options[K]) => onChange({ ...o, [k]: v });
  return (
    <>
      <OptionsScreen<OptTab>
        kicker="Fracture Beasts"
        tabs={OPT_TABS}
        tab={tab}
        onTab={setTab}
        onClose={onClose}
        testId="bs-optpage"
        doneTestId="options-close"
      >
        {tab === 'sound' && (
          <>
            <SliderRow
              label="Music"
              note="The songs of Haven, the wilds and the battles."
              value={o.music}
              onChange={v => set('music', v)}
              show={<DemoSound level={o.music} />}
            />
            <SliderRow
              label="Effects"
              note="Techniques, footsteps, seals and the interface."
              value={o.sfx}
              onChange={v => set('sfx', v)}
              show={<DemoSound level={o.sfx} />}
            />
          </>
        )}
        {tab === 'battle' && (
          <>
            <ChoiceRow<1 | 2>
              label="Battle speed"
              note="How fast techniques play out. The outcome is the same."
              value={o.battleSpeed}
              onChange={v => set('battleSpeed', v)}
              options={[
                { value: 1, label: 'Normal' },
                { value: 2, label: 'Fast' },
              ]}
              show={<DemoSpeed rate={o.battleSpeed} />}
            />
            <SwitchRow
              label="Timed presses"
              note="Press when a blow lands to strike harder, block or dodge. Switched off, every press counts as a good one."
              on={o.timing === 'on'}
              onChange={v => set('timing', v ? 'on' : 'auto')}
            />
            <SwitchRow
              label="Battle hints"
              note="Marks techniques that are strong or weak against the foe."
              on={o.battleHints}
              onChange={v => set('battleHints', v)}
            />
          </>
        )}
        {tab === 'display' && (
          <>
            <SwitchRow
              label="Reduced motion"
              note="Shorter, calmer animations and no bobbing."
              on={o.reducedMotion}
              onChange={v => set('reducedMotion', v)}
              show={<DemoFlash calm={o.reducedMotion} />}
            />
            <SwitchRow
              label="High contrast"
              note="Stronger borders and darker panels behind text."
              on={o.highContrast}
              onChange={v => set('highContrast', v)}
              show={<DemoText large={large} strong={o.highContrast} />}
            />
            <AccessRows own={o.textSize === 'large'} onOwn={() => set('textSize', 'normal')} />
          </>
        )}
        {tab === 'journal' && (
          <>
            {onExport && (
              <ActRow
                label="Back up"
                note={`Downloads this journal${unlockAll ? ' (the test journal)' : ''} as a file.`}
                action="Export"
                onClick={onExport}
              />
            )}
            <ActRow
              label="Restore"
              note={onReset ? 'Replaces this journal with a backup file, after checking it.' : 'Brings back a journal from a backup file.'}
              action="Import"
              onClick={() => file.current?.click()}
            />
            {onReset && (
              <ActRow
                label="Start over"
                note="Deletes every creature and all progress in this journal."
                action="Erase"
                danger
                onClick={() => setConfirm(true)}
              />
            )}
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
            {msg && (
              <p className="bs-optmsg" role="status">
                {msg}
              </p>
            )}
          </>
        )}
      </OptionsScreen>
      {confirm && (
        <Ask
          title="Erase this journal?"
          yes="Erase it"
          no="Keep it"
          yesTestId="erase-confirm"
          onNo={() => setConfirm(false)}
          onYes={() => {
            onReset?.();
            setConfirm(false);
          }}
        >
          Every creature and all progress in this journal will be deleted. This cannot be undone.
        </Ask>
      )}
    </>
  );
}
