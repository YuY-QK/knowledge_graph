import { describe, expect, it } from 'vitest';
import { derivePasswordHash } from '@kg/server';

// 单次 100000 轮的上限本机 workerd 不执行（实测 100001 也能过），只有线上才能确认
describe('workerd 里的密码校验值', () => {
  it('分次接力能算完', async () => {
    expect(await derivePasswordHash('p', new Uint8Array(16))).toHaveLength(32);
  });
});
