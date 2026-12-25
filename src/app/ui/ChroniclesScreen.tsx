import { useMemo, useState, type CSSProperties } from 'react';
import type { SaveV1 } from '../../sim/SaveSystem';
import { ARENAS } from '../../content/arenas';
import { HEROES } from '../../content/heroes';
import {
  ARC_HEROES,
  CHRONICLE_BY_ID,
  CHRONICLES,
  arcDone,
  chronicleDone,
  chronicleLock,
  sceneUnlocked,
  allArcsDone,
  type ChronicleId,
} from '../../b31/chronicles';
import type { StoryBeat } from '../../b22/story';
import { ASSET_BASE } from '../assetBase';
import { Frame, nice } from './b29/Kit';
import '../chronicles.css';

const ACC: Record<string, string> = { kai: '#ffab4a', ren: '#ff4a5c', sora: '#5eb6ff', vex: '#a982ff', astra: '#e8c06a', all: '#7fe6e0' };
export const chronicleArt = (art: string, thumb = false) =>
  `${ASSET_BASE}art/${art.startsWith('story_') ? 'b22' : 'chronicles'}/${art}${art.startsWith('story_') ? '.jpg' : thumb ? '_t.webp' : '.webp'}`;
interface Props {
  save: SaveV1;
  onBack: () => void;
  onBegin: (id: ChronicleId) => void;
  onScene: (beat: StoryBeat, id: ChronicleId, part: 'intro' | 'outro') => void;
}
/** Fracture Chronicles map: five hero arcs, the shared finale, objective previews, honest lock reasons, completion and scene replay. Reads the same save the missions write. */
export function ChroniclesScreen({ save, onBack, onBegin, onScene }: Props) {
  const b = useMemo(() => ({ chronicles: save.b22?.chronicles, story: { done: save.b22?.story?.done ?? [] } }), [save.b22]);
  const first = useMemo(
    () =>
      CHRONICLES.find(
        c => !chronicleDone(b, c.id) && chronicleLock(b, c.id) === null && (c.hero === (save.hero ?? 'kai') || c.hero === null),
      ) ??
      CHRONICLES.find(c => !chronicleDone(b, c.id) && chronicleLock(b, c.id) === null) ??
      CHRONICLES[0],
    [b, save.hero],
  );
  const [sel, setSel] = useState<ChronicleId>(first.id);
  const c = CHRONICLE_BY_ID[sel],
    lock = chronicleLock(b, sel),
    done = chronicleDone(b, sel),
    acc = ACC[c.hero ?? 'all'];
  const total = CHRONICLES.length,
    finished = CHRONICLES.filter(x => chronicleDone(b, x.id)).length;
  const card = (x: (typeof CHRONICLES)[number]) => {
    const l = chronicleLock(b, x.id),
      d = chronicleDone(b, x.id);
    return (
      <button
        key={x.id}
        type="button"
        className={`cn-node ${sel === x.id ? 'on' : ''} ${d ? 'done' : ''} ${l ? 'locked' : ''}`}
        style={{ '--c': ACC[x.hero ?? 'all'] } as CSSProperties}
        onClick={() => setSel(x.id)}
        onFocus={() => setSel(x.id)}
        aria-pressed={sel === x.id}
        aria-label={`${x.name}, ${d ? 'finished' : l ? 'sealed' : 'open'}`}
        data-testid={`chron-${x.id}`}
        data-state={d ? 'done' : l ? 'locked' : 'open'}
      >
        <img src={chronicleArt(x.art, true)} alt="" draggable={false} />
        <b>{x.name}</b>
        <i aria-hidden="true" />
      </button>
    );
  };
  return (
    <Frame
      testId="chronicles"
      className="cn"
      eyebrow="Fracture Chronicles"
      title="Five journeys, one Line"
      sub="Solo story missions. Unranked; each reward is paid once."
      lit
      onBack={onBack}
      scene={
        <div key={c.id} className="cn-scene">
          <img src={chronicleArt(c.art)} alt="" draggable={false} />
        </div>
      }
      right={
        <p className="cn-count">
          <b>{finished}</b> of {total} chapters{allArcsDone(b) && finished < total && <em>The finale is open</em>}
        </p>
      }
    >
      <div className="cn-map" role="group" aria-label="Chapters">
        {ARC_HEROES.map(h => (
          <div key={h} className="cn-row" style={{ '--c': ACC[h] } as CSSProperties}>
            <p className="cn-hero">
              <b>{nice(HEROES.find(x => x.id === h)!.name)}</b>
              <small>{arcDone(b, h)} of 3</small>
            </p>
            {CHRONICLES.filter(x => x.hero === h).map(card)}
          </div>
        ))}
        <div className="cn-row final" style={{ '--c': ACC.all } as CSSProperties}>
          <p className="cn-hero">
            <b>Finale</b>
            <small>{chronicleDone(b, 'finale') ? 'Finished' : 'All five'}</small>
          </p>
          {card(CHRONICLE_BY_ID.finale)}
        </div>
      </div>
      <aside
        className="cn-detail"
        style={{ '--c': acc } as CSSProperties}
        data-testid="chron-detail"
        aria-label="Chapter details"
        key={c.id}
      >
        <p className="cn-kick">
          {c.hero ? `${nice(c.hero)}, chapter ${c.n}` : 'The finale'} · {ARENAS[c.arena].name} · {c.length.replace('~', 'about ')}
        </p>
        <h3>{c.name}</h3>
        <p className="cn-obj">{c.objective}</p>
        <p className="cn-rules">{c.rules}</p>
        {lock ? (
          <p className="cn-lock" data-testid="chron-lock">
            {lock}
          </p>
        ) : done ? (
          <p className="cn-won">Finished. A replay pays no second reward.</p>
        ) : (
          c.marks > 0 && <p className="cn-won">First clear pays {c.marks} Marks</p>
        )}
        <div className="cn-actions">
          <button
            type="button"
            className="b29-cta"
            disabled={!!lock}
            onClick={() => onBegin(sel)}
            data-testid="chron-begin"
            data-pad-default
          >
            <b>{done ? 'Replay mission' : lock ? 'Sealed' : 'Begin mission'}</b>
          </button>
          {(['intro', 'outro'] as const).map(p => (
            <button
              key={p}
              type="button"
              className="b29-quiet"
              disabled={!sceneUnlocked(b, sel, p)}
              onClick={() => onScene(c[p], sel, p)}
              data-testid={`chron-scene-${p}`}
            >
              {p === 'intro' ? 'Opening scene' : 'Ending scene'}
            </button>
          ))}
        </div>
      </aside>
    </Frame>
  );
}
