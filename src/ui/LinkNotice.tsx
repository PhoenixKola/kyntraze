import { useSyncExternalStore } from 'react';
import type { LinkSource } from '../net/link';
import './linkNotice.css';

/** The connection during an online match, the same in every game: a small pill while it comes back (`pill`, for games without their own), and a way out once it is gone for good. */
export function LinkNotice({ net, pill, onLeave }: { net: LinkSource; pill?: boolean; onLeave: () => void }) {
  useSyncExternalStore(
    f => net.on(f),
    () => net.seq,
  );
  if (net.link === 'reconnecting')
    return pill ? (
      <p className="kz-link" role="status" data-testid="link-pill">
        <i aria-hidden="true" />
        Reconnecting. Your seat is held for a short while.
      </p>
    ) : null;
  if (net.link !== 'closed') return null;
  return (
    <div className="kz-scrim kz-link-lost">
      <section role="alertdialog" aria-modal="true" aria-labelledby="kz-link-title" data-testid="link-lost">
        <h2 id="kz-link-title">Connection lost</h2>
        <p>{net.error ?? 'The connection to the server was lost.'}</p>
        <button type="button" className="kz-b" onClick={onLeave} data-pad-default data-testid="link-leave" ref={b => b?.focus()}>
          Back to the lobby
        </button>
      </section>
    </div>
  );
}
