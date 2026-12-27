/** The practice sandbox: every encounter in its realm, every form open at level 1, no rewards. */
import { useEffect, useState } from 'react';
import { ARENAS, ARENA_IDS, ENCOUNTERS, ENCOUNTER_IDS, ENEMIES } from '../content';
import { drillMoves, type DrillMove } from '../core/drill';
import type { TacticsSettings } from '../presentation/BattleController';
import type { TacticsSave } from '../save/save';
import { Fight, Page, bg, realmScene } from './Kit';
import { Options } from './Options';

export function Practice({
  save,
  training,
  resumable,
  onTraining,
  onSettings,
  onPick,
  onDrill,
  onResume,
  onBack,
}: {
  save: TacticsSave;
  training: boolean;
  resumable: boolean;
  onTraining: (v: boolean) => void;
  onSettings: (s: TacticsSettings) => void;
  onPick: (id: string) => void;
  onDrill: (id: string, move: DrillMove) => void;
  onResume: () => void;
  onBack: () => void;
}) {
  const [arena, setArena] = useState(0),
    [sel, setSel] = useState(0),
    look = ARENA_IDS[arena],
    here = ENCOUNTER_IDS.filter(id => ENCOUNTERS[id].arena === look);
  const moves = drillMoves(here[sel]);
  const toArena = (i: number) => {
    setArena((i + ARENA_IDS.length) % ARENA_IDS.length);
    setSel(0);
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'escape') onBack();
      else if (e.target instanceof Element && e.target.closest('.kt-select')) return;
      else if (['arrowleft', 'a'].includes(k)) setSel(s => (s + here.length - 1) % here.length);
      else if (['arrowright', 'd'].includes(k)) setSel(s => (s + 1) % here.length);
      else if (['arrowup', 'w', 'q'].includes(k)) toArena(arena - 1);
      else if (['arrowdown', 's', 'e'].includes(k)) toArena(arena + 1);
      else if (k === 'enter' || k === ' ') onPick(here[sel]);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });
  const session = resumable ? save.session : null,
    wins = (a: string) => ENCOUNTER_IDS.filter(e => ENCOUNTERS[e].arena === a && save.records[e]?.wins).length;
  return (
    <Page
      testId="tx-menu"
      title="Training ground"
      sub="Any fight, every form open, no rewards. Your story is not touched."
      onBack={onBack}
      backTestId="tx-practice-back"
      scene={realmScene(look)}
      className="tm-train"
      right={
        session && (
          <button type="button" className="kz-b primary" onClick={onResume} data-testid="tx-resume-battle">
            Resume {ENCOUNTERS[session.encounter]?.name ?? 'the battle'}
          </button>
        )
      }
      foot={
        <p className="keys">
          <kbd>↑↓</kbd> realm <kbd>←→</kbd> fight <kbd>Enter</kbd> choose the party
        </p>
      }
    >
      <nav className="tm-realms" role="tablist" aria-label="Realms">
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
            <span className="pic" style={bg(realmScene(id))} aria-hidden="true" />
            <b>{ARENAS[id].name}</b>
            <small>
              {wins(id)} of {ENCOUNTER_IDS.filter(e => ENCOUNTERS[e].arena === id).length} won
            </small>
          </button>
        ))}
      </nav>
      <section className="tm-fights" key={look} aria-label="Practice encounters">
        {here.map((id, i) => {
          const e = ENCOUNTERS[id],
            r = save.records[id],
            lead = ENEMIES[e.sizes[0].enemies[0]];
          return (
            <Fight
              key={id}
              id={id}
              name={e.name}
              on={sel === i}
              onPick={() => {
                setSel(i);
                onPick(id);
              }}
              onHover={() => setSel(i)}
              testId={`tx-card-${id}`}
              level={e.boss ? `${(lead.phases?.length ?? 0) + 1} phases` : undefined}
              line={
                <span>{r ? `${r.wins} won, ${r.losses} lost${r.bestTurns ? `, best in ${r.bestTurns} turns` : ''}` : 'Not tried yet'}</span>
              }
              extra={sel === i && <span className="tale">{e.text}</span>}
            />
          );
        })}
      </section>
      <aside>
        {moves.length > 0 && (
          <button type="button" className="kz-b tm-drill" onClick={() => onDrill(here[sel], moves[0])} data-testid="tx-drill">
            <b>Timing trainer</b>
            <small>Dodge and parry {ENEMIES[moves[0].foe].name}, one attack over and over.</small>
          </button>
        )}
        <h2>How you train</h2>
        <Options explain={false} settings={save.settings} onSettings={onSettings} training={training} onTraining={onTraining} />
      </aside>
    </Page>
  );
}
