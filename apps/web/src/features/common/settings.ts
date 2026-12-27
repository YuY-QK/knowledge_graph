// 这台设备的设置在内存里留一份：点按里要马上知道读不读题，不能等读库
import { setAccent } from '../../usecases/speech.ts';
import { loadDeviceSettings, saveDeviceSettings, type DeviceSettings } from '../../usecases/family/device.ts';

let current: DeviceSettings = { autoRead: true };

/** 打开应用时读一次；读不到就用默认值，本地库坏了另有提示 */
export async function loadSettings(): Promise<DeviceSettings> {
  current = await loadDeviceSettings().catch(() => current);
  setAccent(current.accent ?? 'us');
  return current;
}

export const settings = (): DeviceSettings => current;

/** 存成功才换掉内存里的值；存失败会抛错 */
export async function changeSettings(change: Partial<DeviceSettings>): Promise<void> {
  const next = { ...(await loadDeviceSettings()), ...change };
  await saveDeviceSettings(next);
  current = next;
  setAccent(next.accent ?? 'us');
}
