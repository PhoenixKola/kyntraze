/** Source text with every run of whitespace collapsed, so a check on what the code says never depends on how it is laid out. */
export const flat = (text: string) => text.replace(/\s+/g, ' ');
