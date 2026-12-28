// 同步接口。规则见技术设计 6.2、6.3
import {
  mergeRecords, sameRecord, SYNC_PUTS, SYNC_VERSION,
  type LocalRecord, type Stamp, type StoredRecord, type SyncPut, type SyncRequest, type SyncResponse,
} from '@kg/core';
import { Hono, type Context } from 'hono';
import { whoAsks } from './access.ts';
import type { Auth } from './auth.ts';
import type { DailyBackup } from './daily-backup.ts';
import type { RecordStore } from './ports.ts';
import { everything, isCheck, PAGE, withoutSeq } from './records.ts';
import { sameText } from './same-text.ts';

export interface SyncDeps {
  records: RecordStore;
  now: () => number;
  auth: Auth;
  backups: DailyBackup;
}

const MAX_BODY = 4_000_000;
const ATTEMPTS = 5;
const MAX_WRONG = 10;
const LOCK_MS = 60_000;
/** 设备的钟快一点点没关系，快得多就按服务端的时间算，免得它永远“最后改” */
const AHEAD_MS = 60_000;

const keyOf = ({ type, id }: { type: string; id: string }) => JSON.stringify([type, id]);

export function createSyncRoute(code: string | undefined, { records, now, auth, backups }: SyncDeps): Hono {
  const app = new Hono();
  // 计数只放在内存里，随进程清零
  let wrong = 0;
  let lockedUntil = 0;

  // 默认的出错处理会把错误打进日志，里面可能有孩子的内容，这里什么都不记
  app.onError((_, c) => c.json({ error: 'server_error' }, 500));

  /** 还没设家长密码时，先用同步码。返回拒绝的原因，能同步就是 null */
  const byCode = async (c: Context) => {
    const state = auth.codeState();
    if (state !== 'ok') return c.json({ error: state }, 503);
    const right = await sameText(c.req.header('x-sync-code') ?? '', code!);
    if (now() < lockedUntil) return c.json({ error: 'locked' }, 429);
    if (right) {
      wrong = 0;
      return null;
    }
    wrong += 1;
    if (wrong >= MAX_WRONG) {
      wrong = 0;
      lockedUntil = now() + LOCK_MS;
    }
    return c.json({ error: 'unauthorized' }, 401);
  };

  app.post('/', async (c) => {
    c.header('cache-control', 'no-store');
    const who = await whoAsks(c, auth);
    // 只有明确说“取消了”，设备才清掉自己的数据
    if (who.state === 'revoked') return c.json({ error: 'revoked' }, 401);
    if (who.state === 'none') {
      // 设了家长密码以后，同步码不能再用来拿数据
      if (await auth.isSetUp()) return c.json({ error: 'need_password' }, 401);
      const refused = await byCode(c);
      if (refused) return refused;
    }
    const text = await c.req.text();
    if (text.length > MAX_BODY) return c.json({ error: 'too_large' }, 413);
    const input = parse(text);
    if (input === 'version') return c.json({ error: 'version' }, 409);
    if (!input) return c.json({ error: 'bad_request' }, 400);
    // 在写进这次的改动之前存：万一今天误删了，昨天的还在
    await backups.run();
    let erased = false;
    const result = await sync(records, input, now(), async () => {
      erased = true;
      await backups.expire();
    });
    if (erased) await backups.run();
    return result ? c.json(result.ok ? { ...result, backupAt: await backups.lastAt() } : result) : c.json({ error: 'busy' }, 503);
  });
  return app;
}

async function sync(store: RecordStore, { epoch, cursor, puts }: SyncRequest, now: number, onErase: () => Promise<void>): Promise<SyncResponse | undefined> {
  const meta = await store.readMeta();
  if ((epoch !== null && epoch !== meta.epoch) || cursor > meta.seq) return { ok: false, reset: true, epoch: meta.epoch, now };
  if (!(await save(store, puts, now, onErase))) return undefined;

  const page = await store.changesAfter(cursor, PAGE);
  return {
    ok: true,
    epoch: meta.epoch,
    cursor: page.at(-1)?.seq ?? cursor,
    more: page.length === PAGE,
    now,
    records: page.filter((record) => !isCheck(record)),
  };
}

/** 合并并写入。写到一半有别人先写了，就按最新的重来 */
async function save(store: RecordStore, puts: readonly SyncPut[], now: number, onErase: () => Promise<void>): Promise<boolean> {
  if (puts.length === 0) return true;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    // 先记序号再查记录：中间有别人写入时提交会被拒绝
    const { seq } = await store.readMeta();
    const owners = [...new Set(puts.flatMap(({ record }) => (record.kid === null ? [] : [record.kid])))].map((id) => ({ type: 'kid', id }));
    const found = await store.getRecords([...puts.map(({ record: { type, id } }) => ({ type, id })), ...owners]);
    const before = new Map<string, LocalRecord>(found.map((record) => [keyOf(record), withoutSeq(record)]));
    const after = new Map(before);

    for (const { record, revive } of puts) {
      const key = keyOf(record);
      const mine = after.get(key);
      const theirs = tidy(record, now);
      after.set(key, !mine || (revive && mine.deleted) ? theirs : mergeRecords(mine, theirs));
    }
    // 孩子已经删掉了：没联网的设备后来传上来的，也不留内容
    const gone = (kid: string | null) => kid !== null && after.get(keyOf({ type: 'kid', id: kid }))?.deleted === true;
    const revived = new Set(puts.filter(({ revive }) => revive).map(({ record }) => keyOf(record)));
    for (const [key, record] of after) if (!record.deleted && !revived.has(key) && gone(record.kid)) after.set(key, emptied(record));
    // 这次刚删掉的孩子：服务端上他名下的，删的那台设备不一定都见过，一起清掉
    const justGone = new Set([...after.values()].filter((record) => record.type === 'kid' && record.deleted && !before.get(keyOf(record))?.deleted).map(({ id }) => id));
    if (justGone.size > 0) {
      await onErase();
      for (const record of await everything(store)) {
        if (record.kid !== null && justGone.has(record.kid) && !record.deleted && !after.has(keyOf(record))) after.set(keyOf(record), emptied(record));
      }
    }

    const sentOther = new Set(puts.filter(({ record }) => !sameRecord(record, after.get(keyOf(record))!)).map(({ record }) => keyOf(record)));
    const changed = [...after].filter(([key, record]) => {
      const old = before.get(key);
      // 结果没变、但和传上来的不一样：也重新编号，让传的那台设备拿到最后的结果，不会一直留着自己那份
      return !old || !sameRecord(old, record) || sentOther.has(key);
    });
    if (changed.length === 0) return true;
    if ((await store.commit({ expectedSeq: seq, puts: changed.map(([, record]) => record) })).ok) return true;
  }
  return false;
}

const emptied = ({ type, id, kid }: LocalRecord): LocalRecord => ({ type, id, kid, fields: {}, stamps: {}, deleted: true });

/** 删掉的不留内容；比现在还晚的修改时间按现在算 */
function tidy(record: LocalRecord, now: number): LocalRecord {
  if (record.deleted) return emptied(record);
  const { type, id, kid, fields } = record;
  const stamps = Object.fromEntries(Object.entries(record.stamps).map(([key, stamp]): [string, Stamp] => [key, { at: stamp.at > now + AHEAD_MS ? now : stamp.at, device: stamp.device }]));
  return { type, id, kid, fields, stamps, deleted: false };
}

function parse(text: string): SyncRequest | 'version' | undefined {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isObject(body)) return undefined;
  const { version, epoch, cursor, puts } = body;
  if (version !== SYNC_VERSION) return typeof version === 'number' ? 'version' : undefined;
  if (epoch !== null && !isName(epoch)) return undefined;
  if (typeof cursor !== 'number' || !Number.isSafeInteger(cursor) || cursor < 0) return undefined;
  if (!Array.isArray(puts) || puts.length > SYNC_PUTS || !puts.every(isPut)) return undefined;
  return { version, epoch, cursor, puts };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isName = (value: unknown): value is string => typeof value === 'string' && value !== '' && value.length <= 200;
const isStamp = (value: unknown) => isObject(value) && typeof value['at'] === 'number' && Number.isFinite(value['at']) && isName(value['device']);

function isPut(put: unknown): put is SyncPut {
  if (!isObject(put) || !isObject(put['record']) || !(put['revive'] === undefined || put['revive'] === true)) return false;
  const { type, id, kid, fields, stamps, deleted } = put['record'];
  return (
    isName(type) && !isCheck({ type }) && isName(id) && (kid === null || isName(kid)) && typeof deleted === 'boolean' &&
    isObject(fields) && isObject(stamps) && Object.entries(stamps).every(([key, stamp]) => Object.hasOwn(fields, key) && isStamp(stamp))
  );
}
