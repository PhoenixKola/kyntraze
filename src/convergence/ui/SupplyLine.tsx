import type { Supply } from '../core/supply';

/** How many copies of a unit are known to be taken, in words and as a bar. */
export function SupplyLine({ s }: { s: Supply }) {
  const left = s.total - s.mine - s.rivals;
  return (
    <div className="cv-supply" data-testid="cv-supply">
      <p>
        <b>{left}</b> of {s.total} copies may still come
        {s.rivals > 0 && `. ${s.seats === 1 ? 'One rival fields' : `${s.seats} rivals field`} ${s.rivals}`}
        {s.mine > 0 && `. You hold ${s.mine}`}.
      </p>
      <span aria-hidden="true">
        {s.mine > 0 && <i className="mine" style={{ flexGrow: s.mine }} />}
        {s.rivals > 0 && <i className="rivals" style={{ flexGrow: s.rivals }} />}
        {left > 0 && <i style={{ flexGrow: left }} />}
      </span>
    </div>
  );
}
