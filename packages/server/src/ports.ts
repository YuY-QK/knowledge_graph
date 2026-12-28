import type { RecordKey, StoredRecord } from '@kg/core';

export interface RecordMeta {
  /** 当前最大序号，空库为 0 */
  seq: number;
  /** 数据库代次：建库时生成，恢复备份后更换 */
  epoch: string;
}

export interface CommitInput {
  /** 读数据时看到的序号；和当前序号不一致就整批拒绝 */
  expectedSeq: number;
  /** 序号由存储分配，传进来的 seq 会被忽略 */
  puts: Omit<StoredRecord, 'seq'>[];
}

export type CommitResult =
  | { ok: true; seq: number }
  | { ok: false; reason: 'conflict'; seq: number };

export interface RecordStore {
  readMeta(): Promise<RecordMeta>;
  /** 不存在的编号直接略过，返回顺序不保证 */
  getRecords(keys: RecordKey[]): Promise<StoredRecord[]>;
  /** 返回序号大于 seq 的记录，按序号从小到大，最多 limit 条；每条记录只有最新一份 */
  changesAfter(seq: number, limit: number): Promise<StoredRecord[]>;
  /** 一批要么全写入，要么全不写；每条记录分到一个独立的递增序号，分页才不会漏 */
  commit(input: CommitInput): Promise<CommitResult>;
}

export interface BackupStore {
  /** 名字须通过 assertBackupName；同名覆盖 */
  put(name: string, body: string): Promise<void>;
  /** 不存在返回 undefined；内容原样返回，大小可以超过 1 MB */
  get(name: string): Promise<string | undefined>;
  /** 删除不存在的备份不报错 */
  delete(name: string): Promise<void>;
  /** 按名字从小到大 */
  list(): Promise<string[]>;
}

/** 家长密码、授权过的设备、上次备份的时间：只给服务端自己用，不同步给设备，也不进备份 */
export interface KeyStore {
  get(key: string): Promise<string | undefined>;
  put(key: string, value: string): Promise<void>;
  /** 没有的不报错 */
  delete(key: string): Promise<void>;
  /** 名字以 prefix 开头的，按名字排 */
  list(prefix: string): Promise<{ key: string; value: string }[]>;
}

export interface Config {
  /** 读同步码等；没设置返回 undefined。值不得写进日志 */
  get(name: string): string | undefined;
}
