import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

/** 托管网页构建结果；找不到且不像文件的路径回到首页，和 Cloudflare 的单页应用设置一致 */
export function serveDirectory(root: string): (request: Request) => Promise<Response> {
  const base = resolve(root);
  return async (request) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405 });
    }
    let path: string;
    try {
      path = decodeURIComponent(new URL(request.url).pathname);
    } catch {
      return new Response('Bad Request', { status: 400 });
    }
    const file = resolve(join(base, path));
    const inside = file === base || file.startsWith(base + sep);
    if (!inside) return new Response('Not Found', { status: 404 });
    if (extname(file)) {
      const body = await read(file);
      return body ? respond(body, extname(file)) : new Response('Not Found', { status: 404 });
    }
    const index = await read(join(base, 'index.html'));
    return index
      ? respond(index, '.html')
      : new Response('网页还没有构建，请先运行 npm run build', { status: 503 });
  };
}

async function read(file: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
  try {
    return new Uint8Array(await readFile(file));
  } catch {
    return undefined;
  }
}

function respond(body: Uint8Array<ArrayBuffer>, extension: string): Response {
  return new Response(body, {
    headers: { 'content-type': TYPES[extension] ?? 'application/octet-stream' },
  });
}
