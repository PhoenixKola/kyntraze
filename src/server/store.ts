/** Server-verified results only: a run is recorded because the SERVER simulated it, never because a client posted a number. Idempotent by run id (reconnects and restarts cannot double-record), paginated, rank-aware, privacy-minded (only the display names players chose; no IPs). JSON file persistence with atomic writes: simple, human-inspectable, backed up by copying one file. */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fault } from './guard';

export const RULES_VERSION = 1;
export interface Entry {
  runId: string;
  mode: string;
  arena: string;
  party: 1 | 2;
  names: string[];
  heroes: string[];
  won: boolean;
  seconds: number;
  kills: number;
  score: number;
  at: number;
  rules: number;
  verified: true;
}
export class Store {
  private entries: Entry[] = [];
  private ids = new Set<string>();
  constructor(
    private path: string | null = null,
    private readonly cap = 5000,
  ) {
    if (!path || !existsSync(path)) return;
    try {
      const raw = JSON.parse(readFileSync(path, 'utf8')) as { entries?: Entry[] };
      if (!Array.isArray(raw?.entries)) throw new Error('not a results file');
      for (const e of raw.entries)
        if (e && typeof e.runId === 'string' && !this.ids.has(e.runId)) {
          this.entries.push({ ...e, verified: true });
          this.ids.add(e.runId);
        }
    } catch (e) {
      // the board starts empty, but the next result would overwrite the only copy: keep the unreadable file beside it
      const aside = `${path}.corrupt-${Date.now()}`;
      try {
        copyFileSync(path, aside);
        fault(`results file unreadable, kept as ${aside}`, e);
      } catch (e2) {
        this.path = null;
        fault('results file unreadable and not copied: results are kept in memory only', e2);
      }
    }
  }
  private flush() {
    if (!this.path) return;
    try {
      mkdirSync(dirname(this.path), { recursive: true });
      const tmp = `${this.path}.tmp`;
      writeFileSync(tmp, JSON.stringify({ v: 1, entries: this.entries }));
      renameSync(tmp, this.path);
    } catch {
      /* disk problems never stop a running game */
    }
  }
  /** Returns the 1-based rank within (mode, party) by score, or null if the run id was already recorded or the full board had no room for it. */
  add(e: Omit<Entry, 'verified' | 'rules'>): number | null {
    if (this.ids.has(e.runId)) return null;
    const entry: Entry = { ...e, rules: RULES_VERSION, verified: true };
    this.entries.push(entry);
    this.ids.add(e.runId);
    if (this.entries.length > this.cap) {
      const drop = this.entries.sort((a, b) => b.score - a.score).splice(this.cap);
      for (const d of drop) this.ids.delete(d.runId);
    }
    this.flush();
    const at = this.board(e.mode, e.party).indexOf(entry);
    return at < 0 ? null : at + 1;
  }
  private board(mode: string, party: 1 | 2): Entry[] {
    return this.entries.filter(e => e.mode === mode && e.party === party).sort((a, b) => b.score - a.score || a.at - b.at);
  }
  list(mode: string, party: 1 | 2, limit = 20, offset = 0): Entry[] {
    const from = Math.max(0, offset);
    return this.board(mode, party).slice(from, from + Math.max(0, Math.min(100, limit)));
  }
  size() {
    return this.entries.length;
  }
}
