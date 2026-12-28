import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { RecordKey, StoredRecord } from '@kg/core';
import type { CommitInput, CommitResult, KeyStore, RecordMeta, RecordStore } from '@kg/server';

export class SqliteRecordStore implements RecordStore {
  private readonly db: DatabaseSync;

  constructor(file: string) {
    mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS records (
        type TEXT NOT NULL, id TEXT NOT NULL, seq INTEGER NOT NULL UNIQUE, data TEXT NOT NULL,
        PRIMARY KEY (type, id)
      );
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS keys (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
    const init = this.db.prepare('INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)');
    init.run('seq', '0');
    init.run('epoch', randomUUID());
  }

  close(): void {
    this.db.close();
  }

  async readMeta(): Promise<RecordMeta> {
    return { seq: Number(this.meta('seq')), epoch: this.meta('epoch') };
  }

  async getRecords(keys: RecordKey[]): Promise<StoredRecord[]> {
    const find = this.db.prepare('SELECT data FROM records WHERE type = ? AND id = ?');
    return keys.flatMap((key) => {
      const row = find.get(key.type, key.id);
      return row ? [parse(row)] : [];
    });
  }

  async changesAfter(seq: number, limit: number): Promise<StoredRecord[]> {
    return this.db
      .prepare('SELECT data FROM records WHERE seq > ? ORDER BY seq LIMIT ?')
      .all(seq, Math.max(0, limit))
      .map(parse);
  }

  async commit({ expectedSeq, puts }: CommitInput): Promise<CommitResult> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      let seq = Number(this.meta('seq'));
      if (seq !== expectedSeq) {
        this.db.exec('ROLLBACK');
        return { ok: false, reason: 'conflict', seq };
      }
      const upsert = this.db.prepare(
        `INSERT INTO records (type, id, seq, data) VALUES (?, ?, ?, ?)
         ON CONFLICT (type, id) DO UPDATE SET seq = excluded.seq, data = excluded.data`,
      );
      for (const put of puts) {
        seq += 1;
        upsert.run(put.type, put.id, seq, JSON.stringify({ ...put, seq }));
      }
      this.db.prepare("UPDATE meta SET value = ? WHERE key = 'seq'").run(String(seq));
      this.db.exec('COMMIT');
      return { ok: true, seq };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  /** 放在同一个数据库里，和家庭数据分开的一张表 */
  readonly keys: KeyStore = {
    get: async (key) => {
      const row = this.db.prepare('SELECT value FROM keys WHERE key = ?').get(key);
      return row && String(row['value']);
    },
    put: async (key, value) => void this.db.prepare('INSERT INTO keys (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run(key, value),
    delete: async (key) => void this.db.prepare('DELETE FROM keys WHERE key = ?').run(key),
    list: async (prefix) =>
      this.db
        .prepare('SELECT key, value FROM keys WHERE substr(key, 1, ?) = ? ORDER BY key')
        .all(prefix.length, prefix)
        .map((row) => ({ key: String(row['key']), value: String(row['value']) })),
  };

  private meta(key: string): string {
    return String(this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key)?.['value']);
  }
}

function parse(row: Record<string, unknown>): StoredRecord {
  return JSON.parse(String(row['data'])) as StoredRecord;
}
