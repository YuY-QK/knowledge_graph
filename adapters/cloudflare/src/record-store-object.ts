import { DurableObject } from 'cloudflare:workers';
import type { RecordKey, StoredRecord } from '@kg/core';
import { createApp, type CommitInput, type CommitResult, type RecordMeta, type RecordStore } from '@kg/server';
import { backupStoreClient } from './clients.ts';
import type { Env } from './env.ts';
import { keyStoreOf } from './key-store.ts';

/** 全家的数据放在这一个对象里；接口请求也在这里处理，不受 Worker 的计算时间限制 */
export class RecordStoreObject extends DurableObject<Env> implements RecordStore {
  private readonly app: ReturnType<typeof createApp>;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS records (
      type TEXT NOT NULL, id TEXT NOT NULL, seq INTEGER NOT NULL UNIQUE, data TEXT NOT NULL,
      PRIMARY KEY (type, id))`);
    sql.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    sql.exec("INSERT OR IGNORE INTO meta (key, value) VALUES ('seq', '0'), ('epoch', ?)", crypto.randomUUID());
    this.app = createApp({
      records: this,
      keys: keyStoreOf(sql),
      now: () => Date.now(),
      random: (bytes) => crypto.getRandomValues(new Uint8Array(bytes)),
      backups: backupStoreClient(env.BACKUPS),
      config: {
        get: (name) => {
          const value = (env as unknown as Record<string, unknown>)[name];
          return typeof value === 'string' ? value : undefined;
        },
      },
    });
  }

  override async fetch(request: Request): Promise<Response> {
    return this.app.fetch(request);
  }

  async readMeta(): Promise<RecordMeta> {
    return { seq: Number(this.meta('seq')), epoch: this.meta('epoch') };
  }

  async getRecords(keys: RecordKey[]): Promise<StoredRecord[]> {
    return keys.flatMap((key) =>
      this.query('SELECT data FROM records WHERE type = ? AND id = ?', key.type, key.id),
    );
  }

  async changesAfter(seq: number, limit: number): Promise<StoredRecord[]> {
    return this.query('SELECT data FROM records WHERE seq > ? ORDER BY seq LIMIT ?', seq, Math.max(0, limit));
  }

  async commit({ expectedSeq, puts }: CommitInput): Promise<CommitResult> {
    return this.ctx.storage.transactionSync((): CommitResult => {
      let seq = Number(this.meta('seq'));
      if (seq !== expectedSeq) return { ok: false, reason: 'conflict', seq };
      for (const put of puts) {
        seq += 1;
        this.ctx.storage.sql.exec(
          `INSERT INTO records (type, id, seq, data) VALUES (?, ?, ?, ?)
           ON CONFLICT (type, id) DO UPDATE SET seq = excluded.seq, data = excluded.data`,
          put.type,
          put.id,
          seq,
          JSON.stringify({ ...put, seq }),
        );
      }
      this.ctx.storage.sql.exec("UPDATE meta SET value = ? WHERE key = 'seq'", String(seq));
      return { ok: true, seq };
    });
  }

  private meta(key: string): string {
    return this.ctx.storage.sql.exec<{ value: string }>('SELECT value FROM meta WHERE key = ?', key).one().value;
  }

  private query(statement: string, ...bindings: (string | number)[]): StoredRecord[] {
    return this.ctx.storage.sql
      .exec<{ data: string }>(statement, ...bindings)
      .toArray()
      .map((row) => JSON.parse(row.data) as StoredRecord);
  }
}
