/** 备份名只用字母、数字和 . _ -，且以字母或数字开头，避免越出备份目录 */
export function assertBackupName(name: string): void {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(name)) {
    throw new Error('invalid backup name');
  }
}
