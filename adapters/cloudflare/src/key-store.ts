import type { KeyStore } from '@kg/server';

/** 放在全家数据的同一个对象里，单独一张表 */
export function keyStoreOf(sql: SqlStorage): KeyStore {
  sql.exec('CREATE TABLE IF NOT EXISTS keys (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  return {
    get: async (key) => sql.exec<{ value: string }>('SELECT value FROM keys WHERE key = ?', key).toArray()[0]?.value,
    put: async (key, value) => void sql.exec('INSERT INTO keys (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value),
    delete: async (key) => void sql.exec('DELETE FROM keys WHERE key = ?', key),
    list: async (prefix) => sql.exec<{ key: string; value: string }>('SELECT key, value FROM keys WHERE substr(key, 1, ?) = ? ORDER BY key', prefix.length, prefix).toArray(),
  };
}
