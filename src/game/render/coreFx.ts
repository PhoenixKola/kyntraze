/** Rush adapter over the shared accent descriptors (src/presentation/accents.ts, data in each character package): core-ability element sets in
 *  public/art/fx/p03/<folder>/, drawn additively. A hero without authored accents resolves to an empty folder name, so every renderer's texture check draws nothing. */
import { coreFxFiles as files, coreFxFolder as folder, coreFxNames } from '../../presentation/accents';

export const coreFxFiles = files;
export const coreFxFolder = (hero: string, form: number): string => folder(hero, form) ?? `core-${hero}`;
export const coreNames = coreFxNames;
