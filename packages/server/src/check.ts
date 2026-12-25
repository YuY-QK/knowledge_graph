// 临时的设备测试接口。验证完成后整块删掉：本文件、app.ts 里的挂载、test/check.test.ts
import type { StoredRecord } from '@kg/core';
import { Hono, type Context } from 'hono';
import { derivePasswordHash } from './password-hash.ts';
import type { RecordStore } from './ports.ts';

export interface CheckDeps {
  records: RecordStore;
  now: () => number;
}

const MAX_PUTS = 200;
const MAX_TEXT = 200;
const PAGE = 500;
const BULK = 1000;
const ATTEMPTS = 5;
const MAX_WRONG = 10;
const LOCK_MS = 60_000;

interface Put {
  id: string;
  text: string;
  at: number;
}

export function createCheckRoutes(code: string, { records, now }: CheckDeps): Hono {
  const app = new Hono();
  // 计数只放在内存里，随进程清零
  let wrong = 0;
  let lockedUntil = 0;

  // 默认的出错处理会把错误打进日志，这里什么都不记
  app.onError((_, c) => c.json({ error: 'server_error' }, 500));

  app.use('*', async (c, next) => {
    const right = await sameText(c.req.header('x-check-code') ?? '', code);
    if (now() < lockedUntil) return c.json({ error: 'locked' }, 429);
    if (!right) {
      wrong += 1;
      if (wrong >= MAX_WRONG) {
        wrong = 0;
        lockedUntil = now() + LOCK_MS;
      }
      return c.json({ error: 'unauthorized' }, 401);
    }
    wrong = 0;
    await next();
  });

  app.get('/ping', (c) => c.json({ ok: true, now: now() }));

  app.post('/sync', async (c) => {
    const input = parseSync(await readJson(c));
    if (!input) return c.json({ error: 'bad_request' }, 400);
    if (!(await save(records, input.puts))) return c.json({ error: 'conflict' }, 409);
    return c.json(await checkRecordsAfter(records, input.cursor));
  });

  app.post('/hash', async (c) => {
    const start = now();
    await derivePasswordHash('device-check', new Uint8Array(16));
    // Workers 里两次读时间可能是同一个值，客户端另外计时
    return c.json({ ok: true, ms: now() - start });
  });

  app.post('/bulk', async (c) => {
    // 编号固定，反复测试也只占 1000 条
    const at = now();
    const puts = Array.from({ length: BULK }, (_, i) => newRecord('check-bulk', `bulk-${i}`, { n: i, at }, at));
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const { seq } = await records.readMeta();
      const result = await records.commit({ expectedSeq: seq, puts });
      if (!result.ok) continue;
      let count = 0;
      let cursor = seq;
      for (;;) {
        const page = await records.changesAfter(cursor, PAGE);
        count += page.filter((r) => r.type === 'check-bulk' && r.seq <= result.seq && r.fields['at'] === at).length;
        const last = page.at(-1);
        if (!last || page.length < PAGE || last.seq >= result.seq) break;
        cursor = last.seq;
      }
      return c.json({ ok: count === BULK, count });
    }
    return c.json({ error: 'conflict' }, 409);
  });

  return app;
}

/** 记录写入后不再改，已经有的编号跳过，所以重复上传不会多出一条 */
async function save(records: RecordStore, puts: Put[]): Promise<boolean> {
  const unique = [...new Map(puts.map((put) => [put.id, put])).values()];
  if (unique.length === 0) return true;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    // 先记序号再查记录：中间有别人写入时提交会被拒绝
    const { seq } = await records.readMeta();
    const existing = await records.getRecords(unique.map(({ id }) => ({ type: 'check', id })));
    const known = new Set(existing.map((r) => r.id));
    const fresh = unique.filter((put) => !known.has(put.id));
    if (fresh.length === 0) return true;
    const result = await records.commit({
      expectedSeq: seq,
      puts: fresh.map(({ id, text, at }) => newRecord('check', id, { text, at }, at)),
    });
    if (result.ok) return true;
  }
  return false;
}

async function checkRecordsAfter(records: RecordStore, cursor: number) {
  const found: { id: string; text: string; at: number }[] = [];
  let next = cursor;
  for (;;) {
    const page = await records.changesAfter(next, PAGE);
    for (const record of page) {
      if (record.type === 'check') {
        if (found.length === MAX_PUTS) return { records: found, cursor: next, more: true };
        found.push({ id: record.id, text: String(record.fields['text']), at: Number(record.fields['at']) });
      }
      next = record.seq;
    }
    if (page.length < PAGE) return { records: found, cursor: next, more: false };
  }
}

function newRecord(type: string, id: string, fields: StoredRecord['fields'], at: number): Omit<StoredRecord, 'seq'> {
  const stamps = Object.fromEntries(Object.keys(fields).map((key) => [key, { at, device: 'check' }]));
  return { type, id, kid: null, fields, stamps, deleted: false };
}

async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    return undefined;
  }
}

function parseSync(body: unknown): { cursor: number; puts: Put[] } | undefined {
  if (!isObject(body)) return undefined;
  const { cursor, puts } = body;
  if (typeof cursor !== 'number' || !Number.isSafeInteger(cursor) || cursor < 0) return undefined;
  if (!Array.isArray(puts) || puts.length > MAX_PUTS) return undefined;
  const parsed: Put[] = [];
  for (const put of puts as unknown[]) {
    if (!isObject(put)) return undefined;
    const { id, text, at } = put;
    if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id)) return undefined;
    if (typeof text !== 'string' || text === '' || [...text].length > MAX_TEXT) return undefined;
    if (typeof at !== 'number' || !Number.isFinite(at) || at < 0) return undefined;
    parsed.push({ id, text, at });
  }
  return { cursor, puts: parsed };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 固定时间比较：先各自取摘要，长度一致，逐字节比完才给结果 */
async function sameText(a: string, b: string): Promise<boolean> {
  const digest = async (text: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let difference = 0;
  for (let i = 0; i < x.length; i++) difference |= x[i]! ^ y[i]!;
  return difference === 0;
}
