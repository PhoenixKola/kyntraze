/** The items dock: twelve inventory slots, selection by pointer, key or pad, and an equip preview that compares the selected unit's stats before and after with the real modifier maths. */
import { canEquip, locOf, modsOf, statsOf, type Match, type SeatState } from '../core/match';
import { RELIC, INVENTORY, SLOTS_PER_UNIT } from '../content/relics';
import { addMods, clampMods } from '../content/mods';
import { defOf } from '../content/units';
import { bestWearers } from '../core/fit';
import { Portrait } from './kit';
import { relicIcon } from './data';
import { relicFace } from './relicFace';

export function RelicIcon({ id, className = '' }: { id: string; className?: string }) {
  return <img className={`cv-relic ${className}`} src={relicIcon(id)} alt="" draggable={false} />;
}

/** The relic in your hand, and what it would do for the unit under it. */
export function RelicGhost({ m, at }: { m: Match; at: { inst: number; x: number; y: number; uid: number | null } }) {
  const s = m.seats[0],
    unit = at.uid !== null ? s.pieces[at.uid] : null,
    can = at.uid !== null ? canEquip(m, 0, at.inst, at.uid) : null,
    pv = at.uid !== null && can?.ok ? previewStats(m, s, at.uid, at.inst) : null;
  return (
    <div className="cv-ghost relic" style={{ left: at.x, top: at.y }} aria-hidden="true" data-on={can ? (can.ok ? 'yes' : 'no') : ''}>
      <RelicIcon id={RELIC[m.relics[at.inst]].id} />
      {unit && can && (
        <p data-testid="cv-ghost-note">
          <b>{defOf(unit.def).name}</b>
          {can.ok
            ? pv &&
              (['hp', 'atk', 'armor', 'resist'] as const).map(
                k =>
                  pv.after[k] !== pv.now[k] && (
                    <span key={k}>
                      {k.toUpperCase()} {pv.now[k]} → <i>{pv.after[k]}</i>
                    </span>
                  ),
              )
            : can.reason}
        </p>
      )}
    </div>
  );
}

/** stats of a piece with and without an extra relic (bench pieces carry no trait or doctrine modifiers) */
export function previewStats(m: Match, s: SeatState, uid: number, inst: number | null) {
  const p = s.pieces[uid],
    fielded = locOf(s, uid) && 'cell' in locOf(s, uid)!,
    base = fielded ? modsOf(m, s, uid) : p.gear.reduce((a, g) => addMods(a, RELIC[m.relics[g]].mods), {} as Parameters<typeof addMods>[0]);
  const now = statsOf(p.def, p.rank, clampMods(base)),
    after = inst === null ? now : statsOf(p.def, p.rank, clampMods(addMods(base, RELIC[m.relics[inst]].mods)));
  return { now, after };
}

export function ItemsPanel({
  m,
  s,
  sel,
  unit,
  onSel,
  onEquip,
  drag,
}: {
  m: Match;
  s: SeatState;
  sel: number | null;
  unit: number | null;
  onSel: (inst: number | null) => void;
  onEquip: (inst: number, uid: number) => void;
  drag: (e: React.PointerEvent, inst: number) => void;
}) {
  const r = sel !== null && s.inventory.includes(sel) ? RELIC[m.relics[sel]] : null,
    can = r && unit !== null ? canEquip(m, s.id, sel!, unit) : null,
    pv = r && unit !== null && s.pieces[unit] ? previewStats(m, s, unit, sel) : null;
  const face = r && relicFace(r.id),
    fits = r ? bestWearers(m, s.id, sel!) : [];
  if (!s.inventory.length) return null;
  return (
    <section className="cv-items" data-testid="cv-items">
      <h3>
        Relics
        <span>
          {s.inventory.length}/{INVENTORY}
        </span>
      </h3>
      <div className="cv-inv" role="group" aria-label="Relic inventory">
        {s.inventory.map((inst, i) => {
          const rl = RELIC[m.relics[inst]];
          return (
            <button
              key={i}
              type="button"
              className={`cv-isl has fam-${rl.family} ${inst === sel ? 'sel' : ''}`}
              data-testid={`cv-inv-${i}`}
              data-relic={rl.id}
              aria-pressed={inst === sel}
              aria-label={`${rl.name}: ${rl.text}${rl.rule ? ` ${rl.rule.text}` : ''}`}
              title={`${rl.name}: ${rl.text}`}
              onClick={() => onSel(inst === sel ? null : inst)}
              onPointerDown={e => drag(e, inst)}
            >
              <RelicIcon id={rl.id} />
            </button>
          );
        })}
      </div>
      {r ? (
        <div className="cv-eqprev" data-testid="cv-eqprev">
          <strong>{r.name}</strong>
          <p className="lead">
            <b>{face!.value}</b> {face!.is}
          </p>
          {(face!.note || face!.rule) && (
            <p className="cv-sub">
              {face!.note} {face!.rule}
            </p>
          )}
          {unit === null ? (
            <div className="cv-wearers">
              <small>{fits.length ? 'Best on' : 'Now choose a unit on the board or bench to equip it.'}</small>
              {fits.length > 0 && (
                <ul className="cv-fits" data-testid="cv-fits">
                  {fits.map(p => (
                    <li key={p.uid}>
                      <button
                        type="button"
                        onClick={() => onEquip(sel!, p.uid)}
                        title={`Equip ${defOf(p.def).name}`}
                        aria-label={`Equip ${defOf(p.def).name}`}
                        data-testid={`cv-fit-${p.uid}`}
                      >
                        <Portrait def={p.def} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <>
              <p className={`cv-eqres ${can?.ok ? 'ok' : 'bad'}`}>
                {can?.ok ? `${defOf(s.pieces[unit].def).name} can wear it.` : (can as { reason: string }).reason}
              </p>
              {pv && can?.ok && (
                <ul className="cv-delta">
                  {(['hp', 'atk', 'armor', 'resist'] as const).map(
                    k =>
                      pv.after[k] !== pv.now[k] && (
                        <li key={k}>
                          <span>{k.toUpperCase()}</span>
                          <b>{pv.now[k]}</b>→<b className="up">{pv.after[k]}</b>
                        </li>
                      ),
                  )}
                </ul>
              )}
              <button type="button" className="cv-link" disabled={!can?.ok} onClick={() => onEquip(sel!, unit)} data-testid="cv-equip">
                EQUIP
              </button>
            </>
          )}
        </div>
      ) : (
        <p className="cv-sub">Drag onto a unit. Each holds {SLOTS_PER_UNIT}.</p>
      )}
    </section>
  );
}
