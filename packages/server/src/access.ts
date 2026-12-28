// 家长密码、设备、服务端备份的接口。规则见技术设计 6.4、7.3
import { Hono, type Context } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { Auth, Refusal, Who } from './auth.ts';
import type { DailyBackup } from './daily-backup.ts';

const COOKIE = 'kg-device';
/** 浏览器最多记 400 天，常用会自动续 */
const KEEP_SECONDS = 400 * 86_400;
const MAX_BODY = 10_000;
const STATUS = { locked: 429, off: 503, weak_code: 503, wrong_code: 401, wrong_password: 401, weak_password: 400 } as const;

/** 凭证放在网页脚本读不到的 Cookie 里 */
export function giveToken(c: Context, token: string): void {
  const secure = new URL(c.req.url).protocol === 'https:' || c.req.header('x-forwarded-proto') === 'https';
  setCookie(c, COOKIE, token, { path: '/api', httpOnly: true, sameSite: 'Strict', secure, maxAge: KEEP_SECONDS });
}

/** 这次请求是哪台设备发的；用着的顺便续期 */
export async function whoAsks(c: Context, auth: Auth): Promise<Who> {
  const token = getCookie(c, COOKIE);
  const who = await auth.who(token);
  if (who.state === 'ok' && who.renew) giveToken(c, token!);
  return who;
}

export function createAccessRoutes(auth: Auth, backups: DailyBackup): Hono {
  const app = new Hono();
  // 错误里可能有内容，什么都不记
  app.onError((_, c) => c.json({ error: 'server_error' }, 500));
  const refuse = (c: Context, refusal: Refusal) => c.json(refusal, STATUS[refusal.error]);

  app.get('/auth', async (c) => {
    const who = await whoAsks(c, auth);
    return c.json({ code: auth.codeState(), setUp: await auth.isSetUp(), device: who.state === 'ok' ? { id: who.id, name: who.name } : null });
  });

  /** 设好或输对家长密码以后，授权这台设备 */
  const allow = async (c: Context, name: string) => {
    // 这台设备以前授权过的，换成新的，列表里不会有两个它
    const before = await whoAsks(c, auth);
    if (before.state === 'ok') await auth.leave(before.id);
    const { id, name: saved, token } = await auth.addDevice(name);
    giveToken(c, token);
    return c.json({ ok: true, device: { id, name: saved } });
  };

  app.post('/password', async (c) => {
    const { code, password, name } = await fields(c, 'code', 'password', 'name');
    const refused = await auth.setPassword(code.trim(), password);
    return refused ? refuse(c, refused) : allow(c, name);
  });

  app.post('/login', async (c) => {
    const { password, name } = await fields(c, 'password', 'name');
    const refused = await auth.check(password);
    return refused ? refuse(c, refused) : allow(c, name);
  });

  // 下面的都要是授权过的设备
  const guarded = (work: (c: Context, id: string) => Promise<Response>) => async (c: Context) => {
    const who = await whoAsks(c, auth);
    return who.state === 'ok' ? work(c, who.id) : c.json({ error: who.state === 'revoked' ? 'revoked' : 'need_password' }, 401);
  };
  /** 再输一次家长密码才能做的 */
  const confirmed = (work: (c: Context, sent: { id: string; name: string }) => Promise<Response>) =>
    guarded(async (c) => {
      const { password, id, name } = await fields(c, 'password', 'id', 'name');
      const refused = await auth.check(password);
      return refused ? refuse(c, refused) : work(c, { id, name });
    });

  app.post('/confirm', confirmed(async (c) => c.json({ ok: true })));
  app.post('/logout', guarded(async (c, id) => {
    await auth.leave(id);
    return c.json({ ok: true });
  }));
  app.get('/devices', guarded(async (c, id) => c.json({ devices: (await auth.devices()).map((one) => ({ ...one, here: one.id === id })) })));
  app.post('/devices/remove', confirmed(async (c, { id }) => {
    await auth.revoke(id);
    return c.json({ ok: true });
  }));
  app.get('/backups', guarded(async (c) => c.json({ at: await backups.lastAt(), names: await backups.list() })));
  app.post('/backups/read', confirmed(async (c, { name }) => {
    const text = await backups.read(name);
    return text === undefined ? c.json({ error: 'not_found' }, 404) : c.json({ text });
  }));
  return app;
}

/** 别的网站发来的不收。Cookie 已经限定本站才带，这里再挡一道 */
export const fromElsewhere = (c: Context): boolean => ['cross-site', 'same-site'].includes(c.req.header('sec-fetch-site') ?? '');

/** 取出要的几项文字；没带的、不是文字的当作空的 */
async function fields<K extends string>(c: Context, ...names: K[]): Promise<Record<K, string>> {
  const text = await c.req.text();
  let body: Record<string, unknown> = {};
  try {
    const value: unknown = text.length <= MAX_BODY ? JSON.parse(text) : {};
    if (typeof value === 'object' && value !== null) body = value as Record<string, unknown>;
  } catch {
    // 看不懂的当作什么都没带
  }
  return Object.fromEntries(names.map((name) => [name, typeof body[name] === 'string' ? body[name] : ''])) as Record<K, string>;
}
