import { useState, useSyncExternalStore } from 'react';
import { onSaveHealth, savesFailing } from '../core/saveSlot';

/** Said once, above any game: the browser refuses to keep the save (private window, storage blocked or full). Play goes on; it leaves by itself when a save works again. */
export function SaveNotice() {
  const failing = useSyncExternalStore(onSaveHealth, savesFailing),
    [read, setRead] = useState(false);
  if (!failing || read) return null;
  return (
    <aside className="kz-save" role="status" data-testid="save-notice">
      <p>
        <b>Your progress is not being saved.</b> This browser refuses to keep it, so it is gone when you close the page. A private window or
        a full disk can cause this.
      </p>
      <button type="button" onClick={() => setRead(true)} data-testid="save-notice-close">
        Got it
      </button>
    </aside>
  );
}
