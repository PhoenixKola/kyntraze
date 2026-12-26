const PARTS = 'Shard|walker Line|weaver Cone|keeper Ring|keeper Oath|keeper Chrono|phage';
const SOFT = new Map(PARTS.split(' ').map(p => [p.replace('|', ''), p.replace('|', '\u00ad')]));
/** a unit name that may break inside its long word where the stylesheet allows it (`hyphens: manual`, the smallest shop card) */
export const softName = (name: string) => SOFT.get(name) ?? name;
