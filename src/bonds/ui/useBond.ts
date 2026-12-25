import { useCallback, useRef, useState } from 'react';
import { loadBond, saveBond, type BondProfile } from '../profile';
/** the bond profile as React state: every change is saved at once (with its backup) and survives reload */
export function useBond(): [BondProfile, (f: (p: BondProfile) => BondProfile) => void] {
  const [p, set] = useState<BondProfile>(() => loadBond()),
    ref = useRef(p);
  ref.current = p;
  const upd = useCallback((f: (p: BondProfile) => BondProfile) => {
    const n = f(ref.current);
    ref.current = n;
    set(n);
    saveBond(n);
  }, []);
  return [p, upd];
}
