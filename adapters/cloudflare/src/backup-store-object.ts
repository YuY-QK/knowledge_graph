import { DurableObject } from 'cloudflare:workers';
import { assertBackupName, type BackupStore } from '@kg/server';
import type { Env } from './env.ts';

// SQLite 单行有大小上限，内容按字节切成小于 1 MB 的块
const CHUNK_BYTES = 900_000;

/** 备份和正在用的数据分开，放在单独的对象里 */
export class BackupStoreObject extends DurableObject<Env> implements BackupStore {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS backups (name TEXT PRIMARY KEY)');
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS chunks (
      name TEXT NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (name, part))`);
  }

  async put(name: string, body: string): Promise<void> {
    assertBackupName(name);
    const bytes = new TextEncoder().encode(body);
    const sql = this.ctx.storage.sql;
    this.ctx.storage.transactionSync(() => {
      sql.exec('DELETE FROM chunks WHERE name = ?', name);
      sql.exec('INSERT OR IGNORE INTO backups (name) VALUES (?)', name);
      for (let part = 0; part * CHUNK_BYTES < bytes.length; part++) {
        const chunk = bytes.slice(part * CHUNK_BYTES, (part + 1) * CHUNK_BYTES);
        sql.exec('INSERT INTO chunks (name, part, data) VALUES (?, ?, ?)', name, part, chunk.buffer);
      }
    });
  }

  async get(name: string): Promise<string | undefined> {
    assertBackupName(name);
    const sql = this.ctx.storage.sql;
    if (sql.exec('SELECT 1 FROM backups WHERE name = ?', name).toArray().length === 0) return undefined;
    const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
    let body = '';
    for (const row of sql.exec<{ data: ArrayBuffer }>('SELECT data FROM chunks WHERE name = ? ORDER BY part', name)) {
      body += decoder.decode(row.data, { stream: true });
    }
    return body + decoder.decode();
  }

  async delete(name: string): Promise<void> {
    assertBackupName(name);
    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec('DELETE FROM chunks WHERE name = ?', name);
      this.ctx.storage.sql.exec('DELETE FROM backups WHERE name = ?', name);
    });
  }

  async list(): Promise<string[]> {
    return this.ctx.storage.sql
      .exec<{ name: string }>('SELECT name FROM backups ORDER BY name')
      .toArray()
      .map((row) => row.name);
  }
}
