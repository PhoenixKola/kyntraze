import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PartySelect } from '../../tactics/ui/PartySelect';
import { blankProfile } from '../../tactics/progression/profile';

vi.mock('phaser', () => ({
  default: { Filters: { Controller: class {} }, BlendModes: { ADD: 1 }, TintModes: { ADD: 1, MULTIPLY: 0 }, WEBGL: 2 },
}));

const html = (party: string[], down: string[]) => {
  const profile = blankProfile();
  for (const h of down) profile.heroes[h].ko = true;
  return renderToStaticMarkup(
    createElement(PartySelect, {
      encounter: 'patrol',
      initial: party,
      profile,
      joined: ['kai', 'ren', 'sora'],
      onBack: () => undefined,
      onBegin: () => undefined,
    }),
  );
};

describe('party select: wounds carry between fights', () => {
  it('names a downed hero in the picked party before the battle begins', () => {
    expect(html(['kai', 'ren'], ['kai'])).toContain('Kai is down and will start the fight fallen: rest at a rest point first.');
    expect(html(['kai', 'ren', 'sora'], ['kai', 'sora'])).toMatch(/(Kai and Sora|Sora and Kai) are down and will start the fight fallen/);
  });
  it('says nothing when the picked party is standing, or a downed hero sits out', () => {
    expect(html(['kai', 'ren'], [])).not.toContain('tx-party-note');
    expect(html(['ren'], ['kai'])).not.toContain('tx-party-note');
  });
});
