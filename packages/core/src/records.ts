/** 能原样存进 JSON 的值 */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** 某个字段最后一次修改：时间（毫秒）和设备编号 */
export interface Stamp {
  at: number;
  device: string;
}

/** 一条家庭数据。seq 由存储分配，kid 为空表示公共记录 */
export interface StoredRecord {
  type: string;
  id: string;
  kid: string | null;
  fields: Record<string, Json>;
  stamps: Record<string, Stamp>;
  deleted: boolean;
  seq: number;
}

/** 记录由种类和编号唯一确定 */
export type RecordKey = Pick<StoredRecord, 'type' | 'id'>;
