import type { Subject } from '@kg/core';
import type { Accent } from '../speech.ts';
import type { Sex } from '../voices.ts';
import { getMeta, setMeta } from '../../data/family/db.ts';

/** 只留在这台设备上的设置 */
export interface DeviceSettings {
  /** 上次是哪个孩子在用 */
  lastKid?: string;
  /** 一、二年级自动读题 */
  autoRead: boolean;
  /** 英语读美音还是英音，没选过是美音 */
  accent?: Accent;
  /** 朗读用女声还是男声，没选过是女声 */
  voice?: Sex;
  /** 上次下载备份的时间 */
  backupAt?: number;
  /** 左边上次看的是星图还是列表 */
  /** related 是以前的“联想”，已经并进星图 */
  mapView?: 'stars' | 'related' | 'grid';
  /** 每个孩子上次看的学科，按孩子的编号记 */
  subjects?: Record<string, Subject>;
}

export const loadDeviceSettings = async (): Promise<DeviceSettings> => ({ autoRead: true, ...(await getMeta<Partial<DeviceSettings>>('settings')) });

export const saveDeviceSettings = (settings: DeviceSettings): Promise<void> => setMeta('settings', settings);
