import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { StoredRecord } from '@kg/core';
import type { BackupStore, KeyStore, RecordStore } from '../src/ports.ts';

export interface RecordStoreHandle {
  store: RecordStore;
  /** 关掉再打开同一份数据；做不到的适配器不提供 */
  reopen?: () => Promise<RecordStore>;
  close?: () => Promise<void>;
}

export interface BackupStoreHandle {
  store: BackupStore;
  close?: () => Promise<void>;
}

const record = (id: string, title = id, seq = 0): StoredRecord => ({
  type: 'note',
  id,
  kid: null,
  fields: { title, nested: { list: [1, null, true] } },
  stamps: { title: { at: 1, device: 'd1' } },
  deleted: false,
  seq,
});

export function recordStoreContract(name: string, makeStore: () => Promise<RecordStoreHandle>): void {
  describe(`RecordStore 契约：${name}`, () => {
    let handle: RecordStoreHandle;
    let store: RecordStore;

    beforeEach(async () => {
      handle = await makeStore();
      store = handle.store;
    });
    afterEach(async () => {
      await handle.close?.();
    });

    it('空库序号为 0，有代次', async () => {
      const meta = await store.readMeta();
      expect(meta.seq).toBe(0);
      expect(meta.epoch).not.toBe('');
      expect(await store.changesAfter(0, 10)).toEqual([]);
    });

    it('提交后序号递增，changesAfter 按序号排序并受 limit 限制', async () => {
      // 编号故意倒着排，避免靠主键顺序蒙对
      expect(await store.commit({ expectedSeq: 0, puts: [record('c'), record('b')] })).toEqual({
        ok: true,
        seq: 2,
      });
      expect(await store.commit({ expectedSeq: 2, puts: [record('a')] })).toEqual({ ok: true, seq: 3 });
      expect((await store.readMeta()).seq).toBe(3);

      const all = await store.changesAfter(0, 10);
      expect(all.map((r) => [r.id, r.seq])).toEqual([
        ['c', 1],
        ['b', 2],
        ['a', 3],
      ]);
      expect(all[0]).toEqual(record('c', 'c', 1));
      expect((await store.changesAfter(0, 2)).map((r) => r.id)).toEqual(['c', 'b']);
      expect((await store.changesAfter(2, 2)).map((r) => r.id)).toEqual(['a']);
      expect(await store.changesAfter(0, 0)).toEqual([]);
    });

    it('按编号读取，不存在的略过', async () => {
      await store.commit({ expectedSeq: 0, puts: [record('a'), record('b')] });
      const got = await store.getRecords([
        { type: 'note', id: 'b' },
        { type: 'note', id: 'none' },
        { type: 'other', id: 'a' },
      ]);
      expect(got).toEqual([record('b', 'b', 2)]);
    });

    it('expectedSeq 不对返回 conflict，什么都不写', async () => {
      await store.commit({ expectedSeq: 0, puts: [record('a', '原来的')] });
      for (const expectedSeq of [0, 5]) {
        const result = await store.commit({ expectedSeq, puts: [record('a', '新的'), record('b')] });
        expect(result).toEqual({ ok: false, reason: 'conflict', seq: 1 });
      }
      expect((await store.readMeta()).seq).toBe(1);
      expect(await store.changesAfter(0, 10)).toEqual([record('a', '原来的', 1)]);
    });

    it('同一记录再次提交后只返回最新一份', async () => {
      await store.commit({ expectedSeq: 0, puts: [record('a', '一'), record('b')] });
      await store.commit({ expectedSeq: 2, puts: [{ ...record('a', '二'), kid: 'k1', deleted: true }] });
      const all = await store.changesAfter(0, 10);
      expect(all.map((r) => r.id)).toEqual(['b', 'a']);
      expect(all[1]).toEqual({ ...record('a', '二', 3), kid: 'k1', deleted: true });
    });

    it('重新打开后数据还在', async (ctx) => {
      if (!handle.reopen) return ctx.skip();
      await store.commit({ expectedSeq: 0, puts: [record('a')] });
      const before = await store.readMeta();
      const reopened = await handle.reopen();
      expect(await reopened.readMeta()).toEqual(before);
      expect(await reopened.changesAfter(0, 10)).toEqual([record('a', 'a', 1)]);
    });
  });
}

export function backupStoreContract(name: string, makeStore: () => Promise<BackupStoreHandle>): void {
  describe(`BackupStore 契约：${name}`, () => {
    let handle: BackupStoreHandle;
    let store: BackupStore;

    beforeEach(async () => {
      handle = await makeStore();
      store = handle.store;
    });
    afterEach(async () => {
      await handle.close?.();
    });

    it('大于 1 MB 的备份原样取回', async () => {
      // 中文和表情占多个字节，分块时会被切开
      const body = '{"备份":"知识星图 🌟"}\n'.repeat(100_000);
      expect(new TextEncoder().encode(body).length).toBeGreaterThan(2 * 1024 * 1024);
      await store.put('big.jsonl', body);
      const got = await store.get('big.jsonl');
      expect(got === body).toBe(true);
    });

    it('覆盖、空内容和不存在', async () => {
      await store.put('a', '很长的旧内容'.repeat(200_000));
      await store.put('a', '短');
      expect(await store.get('a')).toBe('短');
      await store.put('empty', '');
      expect(await store.get('empty')).toBe('');
      expect(await store.get('none')).toBeUndefined();
    });

    it('列出和删除', async () => {
      expect(await store.list()).toEqual([]);
      await store.put('2026-01-02.jsonl', 'b');
      await store.put('2026-01-01.jsonl', 'a');
      expect(await store.list()).toEqual(['2026-01-01.jsonl', '2026-01-02.jsonl']);
      await store.delete('2026-01-01.jsonl');
      await store.delete('none');
      expect(await store.list()).toEqual(['2026-01-02.jsonl']);
      expect(await store.get('2026-01-01.jsonl')).toBeUndefined();
    });

    it('拒绝不合规的名字', async () => {
      // 不用 rejects：跨进程调用返回的不是原生 Promise
      for (const bad of ['', '../x', 'a/b', '.hidden']) {
        let failed = false;
        try {
          await store.put(bad, 'x');
        } catch {
          failed = true;
        }
        expect(failed, bad).toBe(true);
      }
      expect(await store.list()).toEqual([]);
    });
  });
}

/** 一个空的 KeyStore 该做到的 */
export async function keyStoreContract(store: KeyStore): Promise<void> {
  expect(await store.get('a')).toBeUndefined();
  await store.put('a:2', '二');
  await store.put('a:1', '一');
  await store.put('b', '');
  await store.put('a:2', '改过');
  expect(await store.get('a:2')).toBe('改过');
  expect(await store.get('b')).toBe('');
  expect(await store.list('a:')).toEqual([{ key: 'a:1', value: '一' }, { key: 'a:2', value: '改过' }]);
  expect(await store.list('%')).toEqual([]);
  await store.delete('a:1');
  await store.delete('没有');
  expect((await store.list('')).map(({ key }) => key)).toEqual(['a:2', 'b']);
}
