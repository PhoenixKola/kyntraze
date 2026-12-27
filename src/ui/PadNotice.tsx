import { useEffect, useState } from 'react';
import { usePadLost } from './padLost';

/** Says why the game just paused. Leaves when a controller is back or after a while. */
export function PadNotice({ connected }: { connected: boolean }) {
  const [on, setOn] = useState(false);
  usePadLost(() => setOn(true));
  useEffect(() => {
    if (connected) setOn(false);
  }, [connected]);
  useEffect(() => {
    if (!on) return;
    const t = window.setTimeout(() => setOn(false), 12_000);
    return () => window.clearTimeout(t);
  }, [on]);
  if (!on) return null;
  return (
    <aside className="kz-save pad" role="status" data-testid="pad-notice">
      <p>
        <b>Controller disconnected.</b> Connect it again, or carry on with the keyboard.
      </p>
    </aside>
  );
}
