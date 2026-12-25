import { useCallback, useMemo } from 'react';
import { SPECIES_BY_ID } from '../../content/species';
import { evolve } from '../../core/progress';
import type { Journey } from './useJourney';
/** An evolution is saved when it is confirmed; the ceremony only plays it out. */
export function useEvolution({ journey }: { journey: Journey }) {
  const { evo, journal, edit, setEvo, evoDone } = journey;
  // ---------- evolution
  // the evolution is saved the moment the player confirms; the ceremony only plays it out, so leaving or reloading mid-scene keeps it
  // biome-ignore lint/correctness/useExhaustiveDependencies: the pair is fixed when the evolution opens; saving it must not change the scene
  const evoPair = useMemo(() => {
    const c = evo && journal ? [...journal.team, ...journal.storage].find(x => x.uid === evo) : undefined;
    const to = c && SPECIES_BY_ID[c.species].to;
    return c && to ? { from: c.species, to, level: c.level, name: c.nick } : null;
  }, [evo]);
  const onEvoCommit = useCallback(() => {
    const uid = evo,
      from = evoPair?.from;
    edit(j => {
      const c = [...j.team, ...j.storage].find(x => x.uid === uid);
      if (c && c.species === from) evolve(j, c);
    });
  }, [evo, evoPair, edit]);
  const onEvoChoice = useCallback(
    (go: boolean) => {
      const uid = evo!;
      setEvo(null);
      if (!go)
        edit(j => {
          const c = [...j.team, ...j.storage].find(x => x.uid === uid);
          if (c) c.deferred = true;
        });
      const next = evoDone.current;
      window.setTimeout(next, 300);
    },
    [evo, edit, setEvo, evoDone],
  );
  return { evoPair, onEvoCommit, onEvoChoice };
}
export type Evolving = ReturnType<typeof useEvolution>;
