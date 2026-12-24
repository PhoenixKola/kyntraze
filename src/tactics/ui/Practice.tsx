/** The practice sandbox: every encounter in its realm, every form open at level 1, no rewards. */
import { useEffect, useState } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { ARENAS, ARENA_IDS, ENCOUNTERS, ENCOUNTER_IDS, ENEMIES } from '../content';
import type { TacticsSettings } from '../presentation/BattleController';
import type { TacticsSave } from '../save/save';
import { Options } from './Options';

const TIER = { normal: 'PATROL', elite: 'ELITE', mixed: 'WARBAND', boss: 'BOSS' } as const;
export function Practice({ save, training, resumable, onTraining, onSettings, onPick, onResume, onBack }: { save: TacticsSave; training: boolean; resumable: boolean; onTraining: (v: boolean) => void; onSettings: (s: TacticsSettings) => void; onPick: (id: string) => void; onResume: () => void; onBack: () => void }) {
  const [arena, setArena] = useState(0), [sel, setSel] = useState(0), look = ARENA_IDS[arena], here = ENCOUNTER_IDS.filter(id => ENCOUNTERS[id].arena === look);
  const toArena = (i: number) => { setArena((i + ARENA_IDS.length) % ARENA_IDS.length); setSel(0); };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'escape') onBack(); else if (e.target instanceof Element && e.target.closest('.kt-select')) return;
      else if (['arrowleft', 'a'].includes(k)) setSel(s => (s + here.length - 1) % here.length); else if (['arrowright', 'd'].includes(k)) setSel(s => (s + 1) % here.length); else if (['arrowup', 'w', 'q'].includes(k)) toArena(arena - 1); else if (['arrowdown', 's', 'e'].includes(k)) toArena(arena + 1); else if (k === 'enter' || k === ' ') onPick(here[sel]); else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  });
  const session = resumable ? save.session : null;
  return (
    <main className="tx-menu tx-hub tab-practice" data-testid="tx-menu">
      <div key={look} className="tx-menu-bg" aria-hidden="true" style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/${look}_bg.webp)` }} />
      <div className="tx-menu-shade" aria-hidden="true" />
      <header>
        <button type="button" className="tx-btn quiet" onClick={onBack} data-testid="tx-practice-back" data-pad-cancel>
          ← BACK
        </button>
        <div className="tx-title">
          <img src={`${ASSET_BASE}art/tactics/crest.webp`} alt="" draggable={false} />
          <div>
            <p>KYNTRAZE · FRACTURE TACTICS</p>
            <h1>PRACTICE</h1>
            <small>Nothing here changes your story save</small>
          </div>
        </div>
      </header>
      <div className="tx-realm">
        <nav className="tx-arenas" role="tablist" aria-label="Realms">
          {ARENA_IDS.map((id, i) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={arena === i}
              className={arena === i ? 'on' : ''}
              onClick={() => toArena(i)}
              data-testid={`tx-arena-${id}`}
            >
              <span style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/${id}_bg.webp)` }} aria-hidden="true" />
              <b>{ARENAS[id].name}</b>
              <small>
                {ENCOUNTER_IDS.filter(e => ENCOUNTERS[e].arena === id && save.records[e]?.wins).length} /{' '}
                {ENCOUNTER_IDS.filter(e => ENCOUNTERS[e].arena === id).length} won
              </small>
            </button>
          ))}
        </nav>
        <p className="tx-blurb">{ARENAS[look].blurb}</p>
        <section className="tx-cards" aria-label="Practice encounters">
          {here.map((id, i) => {
            const e = ENCOUNTERS[id],
              r = save.records[id],
              faces = [...new Set(e.sizes[2].enemies)].slice(0, 4);
            return (
              <button
                key={id}
                type="button"
                className={`tx-enc-card ${e.tier} ${sel === i ? 'on' : ''}`}
                onClick={() => {
                  setSel(i);
                  onPick(id);
                }}
                onMouseEnter={() => setSel(i)}
                data-testid={`tx-card-${id}`}
              >
                <span className="tx-enc-faces" aria-hidden="true">
                  {faces.map(f => (
                    <i key={f} style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/chip/${ENEMIES[f].art}.webp)` }} />
                  ))}
                </span>
                <u>{TIER[e.tier]}</u>
                <b>{e.name}</b>
                <small>
                  {e.boss
                    ? `${(ENEMIES[e.sizes[0].enemies[0]].phases?.length ?? 0) + 1} PHASES${ENEMIES[e.sizes[0].enemies[0]].parts ? ' · MULTI-PART' : ''}`
                    : faces.map(f => ENEMIES[f].name).join(' · ')}
                </small>
                <p>{e.text}</p>
                <em>{r ? `${r.wins} won · ${r.losses} lost${r.bestTurns ? ` · best ${r.bestTurns} turns` : ''}` : 'Not yet attempted'}</em>
              </button>
            );
          })}
        </section>
      </div>
      <aside className="tx-side">
        <h3>Battle options</h3>
        <Options explain={false} settings={save.settings} onSettings={onSettings} training={training} onTraining={onTraining} />
        {session && (
          <div className="tx-resume">
            <b>Practice battle in progress</b>
            <small>
              {ENCOUNTERS[session.encounter]?.name ?? 'Battle'}
              {session.training ? ' · training' : ''}
            </small>
            <button type="button" className="tx-btn primary" onClick={onResume} data-testid="tx-resume-battle">
              RESUME
            </button>
          </div>
        )}
        <p className="tx-hint">
          <kbd>↑↓</kbd> realm · <kbd>←→</kbd> battle · <kbd>Enter</kbd> pick party · <kbd>Esc</kbd> back. In battle: arrows, Enter, Esc; <kbd>Space</kbd> dodge,{' '}
          <kbd>F</kbd> parry.
        </p>
      </aside>
    </main>
  );
}
