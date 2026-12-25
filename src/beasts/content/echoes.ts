/** Beasts-local adapter: the legendary echo species and trial each canonical companion is linked to. The echo is a related creature with its own species, stats and rules, never the player's Rush companion and never a human hero in a creature slot. A character with no entry simply has no echo yet. */
import { activeRegistry } from '../../characters/resolve';
import { SPECIES_BY_ID } from './species';
export interface EchoLink {
  companion: string;
  species: string;
  trial: string;
}
export const ECHO_LINKS: EchoLink[] = [
  { companion: 'dragon', species: 'solar_wyrmling_echo', trial: 'trial_solar' },
  { companion: 'fox', species: 'ember_kit_echo', trial: 'trial_mirage' },
  { companion: 'phoenix', species: 'dawn_fledgling_echo', trial: 'trial_dawn' },
  { companion: 'guardian', species: 'abyssal_warden_echo', trial: 'trial_warden' },
  { companion: 'orvath', species: 'orvath_echo', trial: 'trial_weight' },
];
/** echo species of a hero's companion, or undefined */
export const echoOfHero = (hero: string): EchoLink | undefined => {
  const c = activeRegistry().get(hero)?.companion.id;
  return ECHO_LINKS.find(l => l.companion === c);
};
/** heroes whose echo is a real, collectible species (checked against the catalogue) */
export const echoHeroes = (): string[] =>
  activeRegistry()
    .forMode('beasts')
    .filter(c => {
      const l = echoOfHero(c.id);
      return !!l && !!SPECIES_BY_ID[l.species];
    })
    .map(c => c.id);
