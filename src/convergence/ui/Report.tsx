/** Paged combat report opened from a result: damage, support, the awakening and fusion timeline, and why a round was lost. Everything shown comes from core/report.ts. */
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BattleResult } from '../core/battle';
import { buildReport, type ReportUnit, type UnitLine } from '../core/report';
import { Btn, Portrait, Tabs } from './kit';
import { Modal } from './Trial';

type Page = 'damage' | 'support' | 'awaken' | 'why';
const GLYPH = { form: '◆', fusion: '✦', return: '↩', out: '⊘', death: '✕' } as const;
function Bars({ lines, pick, empty }: { lines: UnitLine[]; pick: (l: UnitLine) => number; empty: string }) {
  const rows = lines.filter(l => pick(l) > 0).sort((a, b) => pick(b) - pick(a)), max = Math.max(1, ...rows.map(pick));
  if (!rows.length) return <p className="cv-note">{empty}</p>;
  return <ul className="cv-rep-bars">{rows.map(l => <li key={l.uid} className={`${l.side === 0 ? 'near' : 'far'} ${l.diedAt !== null ? 'ko' : ''}`}><Portrait def={l.def}/><span className="n">{l.name}{l.diedAt !== null && <em> fell</em>}</span><i className="bar"><u style={{ width: `${pick(l) / max * 100}%` }}/></i><b>{pick(l)}</b></li>)}</ul>;
}
export function ReportButton({ r, units, you = 0 }: { r: BattleResult; units: readonly ReportUnit[]; you?: 0 | 1 }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  /** the modal lives at the screen root: the dock and result card clip or transform fixed children */
  return <><Btn v="quiet" onClick={e => setHost((e.currentTarget.closest('main') as HTMLElement | null) ?? document.body)} data-testid="cv-report-open">FULL REPORT</Btn>{host && createPortal(<ReportModal r={r} units={units} you={you} onClose={() => setHost(null)}/>, host)}</>;
}
function ReportModal({ r, units, you, onClose }: { r: BattleResult; units: readonly ReportUnit[]; you: 0 | 1; onClose: () => void }) {
  const rep = useMemo(() => buildReport(r, units, you), [r, units, you]), [page, setPage] = useState<Page>('damage');
  const hl = (l: UnitLine | null, v: (l: UnitLine) => number, what: string) => l ? <div className="cv-rep-top"><Portrait def={l.def}/><div><small>{what}</small><b>{l.name}</b></div><strong>{v(l)}</strong></div> : <div className="cv-rep-top none"><small>{what}</small><b>None</b></div>;
  return (
    <Modal title="COMBAT REPORT" wide onClose={onClose}>
      <div className="cv-rep" data-testid="cv-report">
        <div className="cv-rep-tops">
          {hl(rep.topDamage, l => l.dealt, 'TOP DAMAGE')}
          {hl(rep.topShield, l => l.shielded, 'TOP SHIELDING')}
          {hl(rep.topHeal, l => l.healed, 'TOP HEALING')}
        </div>
        <Tabs<Page>
          label="Report pages"
          value={page}
          onChange={setPage}
          tabs={[
            { v: 'damage', label: 'DAMAGE' },
            { v: 'support', label: 'SUPPORT' },
            { v: 'awaken', label: `AWAKENINGS ${rep.timeline.filter(t => t.kind !== 'death').length}` },
            { v: 'why', label: 'WHY' },
          ]}
        />
        <div className="cv-rep-page" role="tabpanel">
          {page === 'damage' && (
            <>
              <Bars lines={rep.lines} pick={l => l.dealt} empty="No damage was dealt." />
              <p className="cv-note">Damage dealt by each unit over {rep.seconds.toFixed(1)} s.</p>
            </>
          )}
          {page === 'support' && (
            <>
              <h4>SHIELDING</h4>
              <Bars lines={rep.lines} pick={l => l.shielded} empty="Nothing was shielded." />
              <h4>HEALING</h4>
              <Bars lines={rep.lines} pick={l => l.healed} empty="Nothing was healed." />
            </>
          )}
          {page === 'awaken' &&
            (rep.timeline.length ? (
              <ol className="cv-rep-time" data-testid="cv-report-timeline">
                {rep.timeline.map((t, i) => (
                  <li key={i} className={`${t.kind} ${t.side === 0 ? 'near' : 'far'}`}>
                    <time>{(t.tick / 20).toFixed(1)} s</time>
                    <i aria-hidden="true">{GLYPH[t.kind]}</i>
                    <span>{t.text}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="cv-note">No awakening or fusion happened, and nobody fell.</p>
            ))}
          {page === 'why' &&
            (rep.why.length ? (
              <ul className="cv-rep-why">
                {rep.why.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            ) : (
              <p className="cv-note">
                {r.winner === you ? 'You won this fight, so there is nothing to explain.' : 'There is no loser to explain: the fight was a draw.'}
              </p>
            ))}
        </div>
      </div>
      <div className="cv-modal-actions">
        <Btn v="primary" onClick={onClose} data-pad-default data-testid="cv-report-close">
          CLOSE
        </Btn>
      </div>
    </Modal>
  );
}
