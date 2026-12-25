import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { assertBackupName, type BackupStore } from '@kg/server';

export class FolderBackupStore implements BackupStore {
  private readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  async put(name: string, body: string): Promise<void> {
    const file = this.path(name);
    await mkdir(this.dir, { recursive: true });
    // 先写临时文件再改名，写到一半断电不会留下残缺的备份。临时文件以点开头，list 不会列出
    const temp = join(this.dir, `.${name}.tmp`);
    await writeFile(temp, body, 'utf8');
    await rename(temp, file);
  }

  async get(name: string): Promise<string | undefined> {
    try {
      return await readFile(this.path(name), 'utf8');
    } catch (error) {
      if (isMissing(error)) return undefined;
      throw error;
    }
  }

  async delete(name: string): Promise<void> {
    await rm(this.path(name), { force: true });
  }

  async list(): Promise<string[]> {
    try {
      const names = await readdir(this.dir);
      return names.filter((name) => !name.startsWith('.')).sort();
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
  }

  private path(name: string): string {
    assertBackupName(name);
    return join(this.dir, name);
  }
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}
