/** The chapter map: the sanctuary and every realm, what is still sealed, where the party stands and where the story points. */
import { useEffect, useRef, type CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { moveFocus } from '../../app/ui/useControllerNav';
import { AREAS } from '../campaign/areas';
import { AREA_IDS, STEPS, TRIALS, type AreaId } from '../campaign/steps';
import { CHAPTERS } from '../campaign/story';
import { areaOpen, objective, type CampaignState } from '../campaign/state';
import type { Profile } from '../progression/profile';
import { usePad } from './usePad';
import { CloseX } from '../../ui/Frame';

const SPOT: Record<AreaId, [number, number]> = {
  nexus: [50, 52],
  gloam: [19, 72],
  ashen: [80, 74],
  aetherfall: [20, 27],
  paradox: [79, 27],
  seam: [50, 14],
};
export function WorldMap({
  campaign,
  profile,
  onTravel,
  onClose,
}: {
  campaign: CampaignState;
  profile: Profile;
  onTravel: (a: AreaId) => void;
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    goal = objective(campaign, profile).area;
  const press = (k: string) => {
    const key = k.toLowerCase();
    if (key === 'escape') {
      onClose();
      return true;
    }
    const dir = (
      { arrowup: 'UP', w: 'UP', arrowdown: 'DOWN', s: 'DOWN', arrowleft: 'LEFT', a: 'LEFT', arrowright: 'RIGHT', d: 'RIGHT' } as const
    )[key as 'w'];
    if (dir && root.current) {
      moveFocus(root.current, dir);
      return true;
    }
    return false;
  };
  const ref = useRef(press);
  ref.current = press;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (ref.current(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, []);
  usePad(k => {
    if (k === 'Enter' || k === ' ') (document.activeElement as HTMLElement | null)?.click();
    else ref.current(k);
  }, 'Escape');
  useEffect(() => {
    root.current?.querySelector<HTMLButtonElement>(`[data-area="${goal === campaign.area ? campaign.area : goal}"]`)?.focus();
  }, [goal, campaign.area]);
  const progress = (a: AreaId) => {
    const list = [
      ...STEPS.flatMap(s => (s.kind === 'battle' && s.area === a ? [s.encounter] : [])),
      ...TRIALS.filter(t => t.area === a).map(t => t.encounter),
    ];
    return [list.filter(e => profile.cleared[e]).length, list.length];
  };
  return (
    <div className="tx-overlay tm tm-world" data-testid="tx-worldmap" role="dialog" aria-label="World map" ref={root}>
      <div className="tm-bg" aria-hidden="true" style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/maps/world.webp)` }} />
      <header>
        <h1>The world</h1>
        <p>{AREAS[campaign.area].name} is where you stand.</p>
      </header>
      <CloseX onClick={onClose} testId="tx-map-close" />
      {AREA_IDS.map((a, i) => {
        const open = areaOpen(campaign, a),
          chapter = CHAPTERS.find(c => c.area === a),
          here = campaign.area === a,
          [x, y] = SPOT[a],
          [won, all] = progress(a);
        return (
          <button
            key={a}
            type="button"
            data-area={a}
            disabled={!open}
            className={`tx-node ${here ? 'here' : ''} ${goal === a ? 'goal' : ''}`}
            style={{ left: `${x}%`, top: `${y}%`, '--i': i } as CSSProperties}
            onClick={() => (here ? onClose() : onTravel(a))}
            data-testid={`tx-area-${a}`}
          >
            {goal === a && open && <i className="flag">The story leads here</i>}
            <b>{open ? AREAS[a].name : 'Sealed'}</b>
            <small>
              {!open ? 'The story has not reached it' : here ? 'You are here' : chapter ? `Chapter ${chapter.n}` : 'Rest, trade and read'}
            </small>
            {open && all > 0 && (
              <span role="img" className="pips" aria-label={`${won} of ${all} fights won`}>
                {Array.from({ length: all }, (_, k) => (
                  <u key={k} className={k < won ? 'on' : ''} />
                ))}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
