/** Display form of a stored name: registry hero names are kept in capitals ("KAI"); prose and labels show them as proper names ("Kai"). Mixed-case input is returned unchanged. */
export const properName = (s: string): string => (s !== s.toUpperCase() ? s : s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()));
