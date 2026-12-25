import { useMemo, useState } from 'react';
import type { SaveV1 } from '../../sim/SaveSystem';
import { BOSS_RUSH_TRACKS, MASTERY_MODES, type BossRushTrack, type RunModeId } from '../../b22/plan';
import { MasteryCodex, MasteryRules } from './MasteryUi';
import { dailyChallenge, weeklyChallenge, untilReset, MODIFIER_BY_ID } from '../../b22/challenges';
import { ARENAS } from '../../content/arenas';
import { Cta, Frame } from './b29/Kit';
import '../modes.css';
import { ASSET_BASE } from '../assetBase';
import { isQaRoute, isUnlockAll as isUnlockAllRoute } from '../../sim/SaveSystem';
import { RIVAL_IDS, TIER_RULES, type RivalId, type Tier } from '../../nemesis/types';
import { RIVALS } from '../../nemesis/rivals';
import { RivalCodex } from '../../nemesis/ui/Codex';
import { FEATS, FEAT_INFO, crestsOf, loadNemesis, recordOf, veteranOpen } from '../../nemesis/ledger';

import { HERO_IDS, type HeroId } from '../../content/heroes';
export interface ModeChoice {
  id: RunModeId;
  track?: BossRushTrack;
  chapter?: 1 | 2 | 3;
  practice?: boolean;
  /** B22.6 local couch co-op: the partner's hero (undefined = solo) */ coop?: HeroId;
  /** B31B: the opt-in Living Fractures rule (Classic, Endless, Expedition, Odyssey) */ living?: boolean;
  /** B68: the opt-in Bond Arts rule (same modes as Living Fractures) */ bond?: boolean;
  /** B69: the opt-in Mastery Rules (Classic, Endless, Expedition, Odyssey, Rival Hunt) and the Mastery Dojo */ mastery?: boolean;
  dojo?: boolean;
  /** B55: the realm an Odyssey begins in */ entry?: 'gloam' | 'ashen';
  /** B67: the rival and difficulty of a Rival Hunt (practice = the training preview) */ rival?: RivalId;
  tier?: Tier;
}
interface Props {
  onOnline?: () => void;
  choice: ModeChoice;
  onChoose: (c: ModeChoice) => void;
  onBack: () => void;
  save: SaveV1;
  now?: number;
}
const fmt = (s: number) => `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;
const MODES: { id: RunModeId; title: string; name: string; blurb: string; length: string; ranked: string }[] = [
  {
    id: 'classic',
    title: 'Classic',
    name: 'CLASSIC',
    blurb: 'The original campaign: the Fracture Warden at 8:00, the Null Seraph at 15:00.',
    length: '15–18 min',
    ranked: 'Records · Marks · unlocks',
  },
  {
    id: 'endless',
    title: 'Endless',
    name: 'ENDLESS',
    blurb: 'Survive escalating five-minute cycles. Extract at a milestone or push on. Also offered after a Classic win.',
    length: 'open-ended',
    ranked: 'Own records · no Classic rewards repeated',
  },
  {
    id: 'fracture_expedition',
    title: 'Fracture Expedition',
    name: 'FRACTURE EXPEDITION',
    blurb: 'Three acts through Aetherfall Citadel or the Paradox Expanse: new enemies, hazards, relics and a realm boss.',
    length: '≈ 20 min',
    ranked: 'Own records · relic collection',
  },
  {
    id: 'odyssey',
    title: 'Fracture Odyssey',
    name: 'FRACTURE ODYSSEY',
    blurb:
      'One continuous journey through three realms to the Seam’s Heart. Your build, your relics and your choices travel with you. Hidden detours reward the curious.',
    length: '≈ 35–50 min',
    ranked: 'Unranked · own crests and one Marks grant',
  },
  {
    id: 'rival_hunt',
    title: 'Rival Hunt',
    name: 'RIVAL HUNT',
    blurb:
      'Duel one of three named rival warriors who study how you fight. Fixed arena, fixed rules, no add-ons: just you, a few seconds of warm-up and a rival with a companion and two transformations.',
    length: '≈ 4–7 min',
    ranked: 'Unranked · own record, crest and codex',
  },
  {
    id: 'boss_rush',
    title: 'Boss Rush',
    name: 'BOSS RUSH',
    blurb: 'Back-to-back bosses with a heal and a pick between fights. Choose a gauntlet.',
    length: '4–12 min',
    ranked: 'Own records · practice is unranked',
  },
  {
    id: 'daily_challenge',
    title: 'Daily Challenge',
    name: 'DAILY CHALLENGE',
    blurb: 'Same seed, arena and rules for everyone on the same UTC day.',
    length: '≈ 8 min',
    ranked: 'LOCAL record · not server-verified',
  },
  {
    id: 'weekly_challenge',
    title: 'Weekly Challenge',
    name: 'WEEKLY CHALLENGE',
    blurb: 'A longer seeded run with two modifiers, fixed for the UTC week.',
    length: '≈ 15 min',
    ranked: 'LOCAL record · not server-verified',
  },
  {
    id: 'vex_trial',
    title: 'Trial of the Oathbroken',
    name: 'TRIAL OF THE OATHBROKEN',
    blurb: "Vex's three-chapter story: the Broken Oath, the Fractured Accord, Judgment of the Exile.",
    length: '3 chapters',
    ranked: 'Unlocks Riftbound and Voidheart Exile',
  },
];
function RivalPick({
  choice,
  onChoose,
  nem,
  all,
}: {
  choice: ModeChoice;
  onChoose: (c: ModeChoice) => void;
  nem: ReturnType<typeof loadNemesis>;
  all: boolean;
}) {
  const [codex, setCodex] = useState(false),
    id = choice.rival ?? 'vaelor',
    tier = choice.tier ?? 'standard',
    rec = recordOf(nem, id),
    vet = veteranOpen(nem, id) || all,
    cr = crestsOf(nem, id);
  return (
    <div className="rv-pick" data-testid="rival-pick">
      <div className="rv-cards" role="radiogroup" aria-label="Rival">
        {RIVAL_IDS.map(i => {
          const x = RIVALS[i],
            on = i === id,
            c = crestsOf(nem, i);
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={on}
              className={`rv-card ${on ? 'on' : ''}`}
              data-testid={`rival-${i}`}
              style={
                {
                  '--rv-p': x.palette.primary,
                  '--rv-s': x.palette.secondary,
                  '--rv-a': x.palette.accent,
                  '--rv-g': x.palette.glow,
                } as React.CSSProperties
              }
              onClick={() =>
                onChoose({
                  ...choice,
                  rival: i,
                  tier: choice.tier === 'veteran' && !(veteranOpen(nem, i) || all) ? 'standard' : choice.tier,
                })
              }
            >
              <span className="rv-port">
                <img
                  src={`${ASSET_BASE}art/rivals/${i}/portrait.webp`}
                  alt=""
                  draggable={false}
                  onError={e => {
                    e.currentTarget.style.visibility = 'hidden';
                  }}
                />
              </span>
              <b>{x.name}</b>
              <small>{x.title}</small>
              {c.crest && (
                <i className="rv-medal" title="Veteran crest earned" aria-label="Veteran crest earned">
                  ★
                </i>
              )}
            </button>
          );
        })}
      </div>
      <div className="ms-optrow" role="radiogroup" aria-label="Difficulty">
        {(['standard', 'veteran'] as Tier[]).map(t => {
          const open = t === 'standard' || vet;
          return (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tier === t}
              disabled={!open}
              className={`ms-opt ${tier === t ? 'on' : ''}`}
              data-testid={`tier-${t}`}
              onClick={() => onChoose({ ...choice, tier: t })}
            >
              <b>{TIER_RULES[t].label}</b> {open ? '' : '(defeat on Standard first)'}
            </button>
          );
        })}
        <button type="button" className="ms-opt" data-testid="rival-codex-open" onClick={() => setCodex(true)}>
          Codex
        </button>
        <button
          type="button"
          className={`ms-opt ${choice.practice ? 'on' : ''}`}
          data-testid="rival-training"
          aria-pressed={!!choice.practice}
          onClick={() => onChoose({ ...choice, practice: !choice.practice })}
        >
          Training preview: {choice.practice ? 'on · unranked, no record' : 'off'}
        </button>
      </div>
      <p className="rv-tiernote" data-testid="tier-note">
        <b>{TIER_RULES[tier].label}:</b> {TIER_RULES[tier].blurb} Same health, damage and warnings on both difficulties.
      </p>
      <div className="rv-record" data-testid="rival-record">
        <span>
          Defeated <b>{rec.wins[0] + rec.wins[1]}</b>
        </span>
        <span>
          Best{' '}
          <b>
            {rec.best[0] || rec.best[1]
              ? `${Math.floor(Math.min(...[rec.best[0], rec.best[1]].filter(Boolean)) / 60)}:${String(Math.floor(Math.min(...[rec.best[0], rec.best[1]].filter(Boolean)) % 60)).padStart(2, '0')}`
              : '—'}
          </b>
        </span>
        {FEATS.map(f => (
          <span key={f} className={rec.feats[f] ? 'on' : ''} title={FEAT_INFO[f].rule}>
            {rec.feats[f] ? '◆' : '◇'} {FEAT_INFO[f].name}
          </span>
        ))}
        {cr.banner && <span className="on">◆ Banner</span>}
      </div>
      {codex && <RivalCodex id={id} nem={nem} all={all} onClose={() => setCodex(false)} />}
    </div>
  );
}
const LIVE: RunModeId[] = ['classic', 'endless', 'fracture_expedition', 'odyssey'];
const OPT_LABEL: Partial<Record<RunModeId, string>> = {
  classic: 'Run rules',
  endless: 'Run rules',
  fracture_expedition: 'Run rules',
  odyssey: 'Run rules',
  rival_hunt: 'Choose your rival',
  boss_rush: 'Gauntlet',
  daily_challenge: 'Today’s rules',
  weekly_challenge: 'This week’s rules',
  vex_trial: 'Chapter',
};
export function ModeSelect({ onOnline, choice, onChoose, onBack, save, now }: Props) {
  const [t] = useState(() => now ?? Date.now());
  const b22 = save.b22,
    daily = dailyChallenge(t),
    weekly = weeklyChallenge(t),
    done = b22?.story.done ?? [];
  const best = (id: RunModeId) => {
    let x = 0;
    for (const k of Object.keys(b22?.records ?? {})) if (k.startsWith(id + '|')) x = Math.max(x, b22!.records[k].bestScore);
    return x;
  };
  const chal = choice.id === 'daily_challenge' ? daily : choice.id === 'weekly_challenge' ? weekly : null;
  const cur = MODES.find(m => m.id === choice.id) ?? MODES[0],
    qa = isQaRoute(),
    pick = (id: RunModeId) =>
      onChoose({
        living: LIVE.includes(id) ? choice.living : undefined,
        bond: LIVE.includes(id) ? choice.bond : undefined,
        mastery: MASTERY_MODES.includes(id) ? choice.mastery : undefined,
        dojo: id === 'classic' ? choice.dojo : undefined,
        entry: id === 'odyssey' ? (choice.entry ?? 'gloam') : undefined,
        coop: id === 'vex_trial' || id === 'daily_challenge' || id === 'weekly_challenge' ? undefined : choice.coop,
        id,
        rival: id === 'rival_hunt' ? (choice.rival ?? 'vaelor') : undefined,
        tier: id === 'rival_hunt' ? (choice.tier ?? 'standard') : undefined,
        practice: id === 'rival_hunt' || id === 'boss_rush' ? choice.practice : undefined,
        track: id === 'boss_rush' ? (choice.track ?? 'initiation') : undefined,
        chapter: id === 'vex_trial' ? (choice.chapter ?? 1) : undefined,
      });
  const face = (h: HeroId) => (h === 'kai' ? `${ASSET_BASE}ui/kai-portrait-base.png` : `${ASSET_BASE}ui/heroes/${h}-portrait-base.webp`);
  const coopLocked = ['vex_trial', 'daily_challenge', 'weekly_challenge'].includes(choice.id) || !!choice.dojo;
  const [codex, setCodex] = useState(false);
  const party = choice.coop ? 'local' : 'solo',
    nem = useMemo(() => loadNemesis(), []),
    qaAll = qa || isUnlockAllRoute();
  const facts: [string, string][] = [
    ['Length', cur.length],
    ...(best(cur.id) > 0 ? ([['Your best', best(cur.id).toLocaleString('en-US')]] as [string, string][]) : []),
    ['Counts for', cur.ranked],
  ];
  return (
    <Frame
      testId="mode-select"
      eyebrow="Mission observatory"
      title="How does the fracture end?"
      onBack={onBack}
      className="ms"
      accent="#ffcf86"
      lit
      scene={
        <ModeScene key={`${cur.id}|${choice.rival ?? ''}|${choice.entry ?? ''}`} id={cur.id} rival={choice.rival} arena={chal?.arena} />
      }
      hints={[
        { key: 'CLICK', pad: 'A', label: 'SELECT' },
        { key: 'TAB', pad: 'D-PAD', label: 'NAVIGATE' },
        { key: 'ESC', pad: 'B', label: 'BACK' },
      ]}
    >
      <nav className="ms-list" role="radiogroup" aria-label="Mode">
        {MODES.map(m => {
          const on = choice.id === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={on}
              className={`ms-mode ${on ? 'on' : ''}`}
              data-testid={`mode-${m.id}`}
              data-pad-default={on ? '' : undefined}
              onClick={() => pick(m.id)}
            >
              <img src={`${ASSET_BASE}art/menu/mode-${m.id}.webp`} alt="" draggable={false} />
              <span className="ms-mode-t">
                <b>{m.title}</b>
                <small>{m.length}</small>
              </span>
            </button>
          );
        })}
      </nav>
      <div className="ms-main">
        <section className="ms-poster" aria-live="polite" key={cur.id}>
          <h3>{cur.title}</h3>
          <p className="ms-blurb">{cur.blurb}</p>
          <dl className="ms-facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="mode-detail ms-opts" data-testid="mode-detail" aria-label={OPT_LABEL[cur.id]}>
          <p className="ms-h">{OPT_LABEL[cur.id]}</p>
          {choice.id === 'odyssey' && (
            <div className="ms-optrow" role="group" aria-label="Starting realm">
              {(['gloam', 'ashen'] as const).map(e => (
                <button
                  key={e}
                  type="button"
                  className={`ms-opt ${(choice.entry ?? 'gloam') === e ? 'on' : ''}`}
                  data-testid={`odyssey-entry-${e}`}
                  onClick={() => onChoose({ ...choice, entry: e })}
                >
                  Begin in the {e === 'gloam' ? 'Gloam Circuit' : 'Ashen Reliquary'}
                </button>
              ))}
            </div>
          )}
          {choice.id === 'rival_hunt' && <RivalPick choice={choice} onChoose={onChoose} nem={nem} all={qaAll} />}
          <div className="ms-rules">
            {LIVE.includes(choice.id) && (
              <div className={`ms-living ${choice.living ? 'on' : ''}`}>
                <button
                  type="button"
                  className="ms-switch"
                  data-testid="living-toggle"
                  aria-pressed={!!choice.living}
                  onClick={() => onChoose({ ...choice, living: !choice.living })}
                >
                  <span className="ms-sw-track" aria-hidden="true">
                    <i />
                  </span>
                  <span className="ms-sw-copy">
                    <b>Living Fractures</b>
                    <small>{choice.living ? 'On · unranked' : 'Off · ranked'}</small>
                  </span>
                </button>
                <p className="ms-living-copy">
                  {choice.living ? (
                    <>
                      <b>World events join the fight:</b> rift portals, corrupted shrines, caches, roaming elites, relays and celestial
                      echoes. Ranked records are not touched.
                    </>
                  ) : (
                    <>
                      <b>The classic run,</b> exactly as always. Your ranked records count.
                    </>
                  )}
                </p>
              </div>
            )}
            {LIVE.includes(choice.id) && (
              <div className={`ms-living ${choice.bond ? 'on' : ''}`}>
                <button
                  type="button"
                  className="ms-switch"
                  data-testid="bond-toggle"
                  aria-pressed={!!choice.bond}
                  onClick={() => onChoose({ ...choice, bond: !choice.bond })}
                >
                  <span className="ms-sw-track" aria-hidden="true">
                    <i />
                  </span>
                  <span className="ms-sw-copy">
                    <b>Bond Arts</b>
                    <small>{choice.bond ? 'On · unranked' : 'Off · ranked'}</small>
                  </span>
                </button>
                <p className="ms-living-copy">
                  {choice.bond ? (
                    <>
                      <b>Companions may use their chosen Bond Art</b> (set in the Bond Sanctuary). One technique per fighter, fixed for the
                      run. Ranked records are not touched.
                    </>
                  ) : (
                    <>
                      <b>Companions fight as always.</b> Growth only changes how they look.
                    </>
                  )}
                </p>
              </div>
            )}
            {MASTERY_MODES.includes(choice.id) && (
              <MasteryRules
                on={!!choice.mastery && !choice.dojo}
                dojo={!!choice.dojo}
                onToggle={() => onChoose({ ...choice, mastery: !choice.mastery })}
                onCodex={() => setCodex(true)}
                onDojo={() =>
                  onChoose(choice.dojo ? { ...choice, dojo: undefined } : { id: 'classic', dojo: true, mastery: choice.mastery })
                }
              />
            )}
          </div>
          {codex && <MasteryCodex onClose={() => setCodex(false)} />}
          {choice.id === 'boss_rush' && (
            <div className="ms-optrow">
              {(Object.keys(BOSS_RUSH_TRACKS) as BossRushTrack[]).map(k => (
                <button
                  key={k}
                  type="button"
                  className={`ms-opt ${choice.track === k ? 'on' : ''}`}
                  data-testid={`track-${k}`}
                  onClick={() => onChoose({ ...choice, track: k })}
                >
                  {BOSS_RUSH_TRACKS[k].name} · {BOSS_RUSH_TRACKS[k].bosses.length} bosses
                </button>
              ))}
              <button
                type="button"
                className={`ms-opt ${choice.practice ? 'on' : ''}`}
                data-testid="practice-toggle"
                onClick={() => onChoose({ ...choice, practice: !choice.practice })}
              >
                Practice (unranked): {choice.practice ? 'on' : 'off'}
              </button>
            </div>
          )}
          {choice.id === 'vex_trial' && (
            <div className="ms-optrow">
              {([1, 2, 3] as const).map(c => {
                const open = qa || c === 1 || done.includes((c - 1) as 1 | 2);
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={!open}
                    className={`ms-opt ${choice.chapter === c ? 'on' : ''}`}
                    data-testid={`chapter-${c}`}
                    onClick={() => onChoose({ ...choice, chapter: c })}
                  >
                    {['I · The Broken Oath', 'II · The Fractured Accord', 'III · Judgment of the Exile'][c - 1]}{' '}
                    {done.includes(c) ? '(done)' : open ? '' : '(locked)'}
                  </button>
                );
              })}
              {qa && <small className="dim">QA route: all chapters open.</small>}
            </div>
          )}
          {chal && (
            <div className="mode-chal ms-chal" data-testid="challenge-preview">
              <b>{chal.id}</b> · {ARENAS[chal.arena].name} · {chal.hero ? `hero: ${chal.hero.toUpperCase()}` : 'any hero'} · resets in{' '}
              {fmt(untilReset(chal, t))} (UTC)
              <ul>
                {chal.modifiers.map(m => (
                  <li key={m}>
                    <b>{MODIFIER_BY_ID[m].name}</b>: {MODIFIER_BY_ID[m].rule} <em>{MODIFIER_BY_ID[m].upside}</em>
                  </li>
                ))}
              </ul>
              <p>
                {b22?.challenges[chal.id]
                  ? `Your local best: ${b22.challenges[chal.id].best.toLocaleString()} (${b22.challenges[chal.id].attempts} attempts)`
                  : 'No attempt yet.'}{' '}
                Local ranking only: scores are not verified without a server.
              </p>
            </div>
          )}
        </section>
      </div>
      <div className="ms-bar">
        <section className="ms-party" data-testid="coop-options" aria-label="Who is playing?">
          <div>
            <p>Who is playing?</p>
            <div className="ms-seg" role="radiogroup" aria-label="Players">
              <button
                type="button"
                role="radio"
                aria-checked={party === 'solo'}
                className={`ms-segb ${party === 'solo' ? 'on' : ''}`}
                data-testid="coop-off"
                onClick={() => onChoose({ ...choice, coop: undefined })}
              >
                Solo
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={party === 'local'}
                className={`ms-segb ${party === 'local' ? 'on' : ''}`}
                data-testid="coop-local"
                title={coopLocked ? 'This run is for one player' : 'Two players on one screen'}
                disabled={coopLocked}
                onClick={() => onChoose({ ...choice, coop: choice.coop ?? 'ren' })}
              >
                Local co-op
              </button>
              {onOnline && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={false}
                  className="ms-segb"
                  data-testid="coop-online"
                  title="Play with a friend online"
                  onClick={onOnline}
                >
                  Online co-op
                </button>
              )}
            </div>
          </div>
          {party === 'local' && !coopLocked && (
            <div className="ms-partner">
              <p>Player 2 plays as</p>
              <div className="ms-pheroes">
                {HERO_IDS.map(h => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={choice.coop === h}
                    aria-label={`Partner ${h}`}
                    className={`ms-ph ${choice.coop === h ? 'on' : ''}`}
                    data-testid={`coop-${h}`}
                    onClick={() => onChoose({ ...choice, coop: h })}
                  >
                    <img src={face(h)} alt="" draggable={false} />
                    <b>{h.charAt(0).toUpperCase() + h.slice(1)}</b>
                  </button>
                ))}
              </div>
            </div>
          )}
          {party === 'local' && !coopLocked && (
            <p className="ms-note">
              Player 1: WASD and mouse, or pad 1. Player 2: arrows, Enter to dash, and , . / ; for Q E R F, or pad 2. Fly: Ctrl, Right Ctrl.
            </p>
          )}
        </section>
        <div className="ms-go">
          <Cta
            onClick={onBack}
            testId="mode-confirm"
            sub={
              choice.dojo
                ? 'Mastery Dojo · practice'
                : `${cur.title}${choice.mastery ? ' · Mastery' : ''}${choice.coop ? ` · with ${choice.coop.charAt(0).toUpperCase() + choice.coop.slice(1)}` : ' · solo'}`
            }
          >
            Confirm
          </Cta>
        </div>
      </div>
    </Frame>
  );
}
/** the painting of each run: what waits there, already in the game's own art */
const SCENE: Partial<Record<RunModeId, string>> = {
  classic: 'art/chronicles/kai_1.webp',
  endless: 'art/chronicles/ren_2.webp',
  fracture_expedition: 'art/menu/arena-aetherfall.webp',
  odyssey: 'art/odyssey/key.webp',
  boss_rush: 'art/chronicles/finale.webp',
  vex_trial: 'art/forms/vex1-back.webp',
};
function ModeScene({ id, rival = 'vaelor', arena }: { id: RunModeId; rival?: RivalId; arena?: string }) {
  const src = id === 'rival_hunt' ? `art/rivals/${rival}/backdrop.webp` : (SCENE[id] ?? `art/menu/arena-${arena ?? 'gloam'}.webp`),
    fig = id === 'rival_hunt' ? `art/rivals/${rival}/keyart.webp` : id === 'vex_trial' ? 'art/forms/vex1-hero.webp' : null;
  return (
    <div className="ms-scene" style={{ backgroundImage: `url(${ASSET_BASE}${src})` }}>
      {fig && <img className={id === 'rival_hunt' ? 'key' : ''} src={`${ASSET_BASE}${fig}`} alt="" draggable={false} />}
    </div>
  );
}
