/** Paged combat report opened from a result: damage, support, the awakening and fusion timeline, and why a round was lost. Everything shown comes from core/report.ts. */
import { useMemo, useState, type CSSProperties } from 'react';
import type { BattleResult } from '../core/battle/shared';
import { buildReport, type ReportUnit, type UnitLine } from '../core/report';
import { Btn, Portrait } from './kit';
import { Act, PageTabs, Slice } from './Page';
import { Modal } from './Trial';

type Page = 'damage' | 'support' | 'awaken' | 'why';
const num = (n: number) => n.toLocaleString('en-US');
function Bars({ lines, pick, empty }: { lines: UnitLine[]; pick: (l: UnitLine) => number; empty: string }) {
  const rows = lines.filter(l => pick(l) > 0).sort((a, b) => pick(b) - pick(a)),
    max = Math.max(1, ...rows.map(pick));
  if (!rows.length) return <p className="none">{empty}</p>;
  return (
    <ul className="bars">
      {rows.map((l, i) => (
        <li
          key={l.uid}
          className={`${l.side === 0 ? 'near' : 'far'} ${l.diedAt !== null ? 'ko' : ''}`}
          style={{ '--v': pick(l) / max, '--i': i } as CSSProperties}
        >
          <Portrait def={l.def} />
          <span>
            {l.name}
            {l.diedAt !== null && <em>fell</em>}
          </span>
          <u aria-hidden="true" />
          <b>{num(pick(l))}</b>
        </li>
      ))}
    </ul>
  );
}
export function ReportButton({
  r,
  units,
  you = 0,
  menu = false,
}: {
  r: BattleResult;
  units: readonly ReportUnit[];
  you?: 0 | 1 /** on a menu page instead of in the match HUD */;
  menu?: boolean;
}) {
  const [open, setOpen] = useState(false),
    show = () => setOpen(true);
  return (
    <>
      {menu ? (
        <Act onClick={show} data-testid="cv-report-open">
          Full report
        </Act>
      ) : (
        <Btn v="quiet" onClick={show} data-testid="cv-report-open">
          FULL REPORT
        </Btn>
      )}
      {open && <ReportModal r={r} units={units} you={you} onClose={() => setOpen(false)} />}
    </>
  );
}
function ReportModal({ r, units, you, onClose }: { r: BattleResult; units: readonly ReportUnit[]; you: 0 | 1; onClose: () => void }) {
  const rep = useMemo(() => buildReport(r, units, you), [r, units, you]),
    [page, setPage] = useState<Page>('damage');
  const best = (
    [
      [rep.topDamage, (l: UnitLine) => l.dealt, 'damage'],
      [rep.topShield, (l: UnitLine) => l.shielded, 'shielded'],
      [rep.topHeal, (l: UnitLine) => l.healed, 'healed'],
    ] as const
  ).flatMap(([l, v, what]) => (l ? [{ l, text: `${num(v(l))} ${what}` }] : []));
  return (
    <Modal
      title="Combat report"
      sub={`A fight of ${rep.seconds.toFixed(1)} seconds.`}
      size="xl"
      onClose={onClose}
      closeTestId="cv-report-close"
    >
      <div className="cm cm-rep" data-testid="cv-report">
        {best.length > 0 && (
          <div role="group" className="cm-slices" aria-label="Best of the fight">
            {best.map((b, i) => (
              <Slice key={i} def={b.l.def} i={i} note={b.text} />
            ))}
          </div>
        )}
        <PageTabs<Page>
          label="Report pages"
          value={page}
          onChange={setPage}
          tabs={[
            { v: 'damage', label: 'Damage' },
            { v: 'support', label: 'Support' },
            { v: 'awaken', label: 'Moments', n: rep.timeline.length },
            { v: 'why', label: 'Why' },
          ]}
        />
        <div className="page" role="tabpanel" key={page} aria-labelledby={`cv-tab-${page}`} tabIndex={0}>
          {page === 'damage' && <Bars lines={rep.lines} pick={l => l.dealt} empty="No damage was dealt." />}
          {page === 'support' && (
            <>
              <h3>Shielding</h3>
              <Bars lines={rep.lines} pick={l => l.shielded} empty="Nothing was shielded." />
              <h3>Healing</h3>
              <Bars lines={rep.lines} pick={l => l.healed} empty="Nothing was healed." />
            </>
          )}
          {page === 'awaken' &&
            (rep.timeline.length ? (
              <ol className="time" data-testid="cv-report-timeline">
                {rep.timeline.map((t, i) => (
                  <li key={i} className={`${t.kind} ${t.side === 0 ? 'near' : 'far'}`}>
                    <time>{(t.tick / 20).toFixed(1)} s</time>
                    <b>{t.text}</b>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="none">No awakening or fusion happened, and nobody fell.</p>
            ))}
          {page === 'why' &&
            (rep.why.length ? (
              <ul className="why">
                {rep.why.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            ) : (
              <p className="none">
                {r.winner === you
                  ? 'You won this fight, so there is nothing to explain.'
                  : 'There is no loser to explain: the fight was a draw.'}
              </p>
            ))}
        </div>
      </div>
    </Modal>
  );
}
