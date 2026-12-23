// 按 docs/AI_RULES.md 第 1 节检查分层、平台专有名称和样式色号。
// 用仓库里本来就有的 typescript 解析代码，注释、字符串和界面文字不会误报。
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const TOKENS = 'apps/web/src/ui/tokens.css';

// 每个目录能引用的包；相对路径另行检查
const LAYERS = {
  'packages/core': [],
  'packages/templates': ['@kg/core'],
  'packages/content': [],
  'packages/server': ['@kg/core', 'hono'],
  'adapters/cloudflare': ['@kg/core', '@kg/server', '@cloudflare', 'cloudflare:'],
  'adapters/local': ['@kg/core', '@kg/server', '@hono/node-server', 'node:'],
  'apps/web': ['@kg/core', '@kg/templates', '@kg/content', 'preact'],
};
// 这几层不碰浏览器和 Node 的全局量，时间和随机数由外部传入
const PURE = new Set(['packages/core', 'packages/templates', 'packages/server']);
const BROWSER_GLOBALS = new Set(['window', 'document', 'localStorage', 'sessionStorage', 'indexedDB', 'navigator']);
const NODE_GLOBALS = new Set(['process', 'Buffer']);
const CLOUDFLARE_TYPES = /^(DurableObject\w*|D1[A-Z]\w*|KVNamespace|R2[A-Z]\w*|ExportedHandler\w*|ExecutionContext|ScheduledController|WebSocketPair|Fetcher)$/;
const CLOUDFLARE_PACKAGE = /^(@cloudflare\/|cloudflare:|wrangler($|\/)|miniflare($|\/))/;
// 网页内部只能按 features → usecases → data 的方向引用
const WEB_FORBIDDEN = {
  ui: ['features', 'usecases', 'data'],
  data: ['features', 'usecases'],
  usecases: ['features'],
  features: ['data'],
};
const COLOR = /(?<![&\w])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])|\b(?:rgba?|hsla?)\s*\(/g;
const CODE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;

/** 检查一个文件，path 是相对仓库根目录、用 / 分隔的路径 */
export function checkFile(path, text) {
  const problems = [];
  const report = (line, message) => problems.push(`${path}:${line} ${message}`);
  const layer = Object.keys(LAYERS).find((dir) => path.startsWith(`${dir}/`));
  const inCloudflare = layer === 'adapters/cloudflare';

  if (!inCloudflare && /(^|\/)wrangler\.(jsonc?|toml)$/.test(path)) report(1, 'Cloudflare 配置只能放在 adapters/cloudflare');
  if (!inCloudflare && /(^|\/)(package|tsconfig[^/]*)\.json$/.test(path)) {
    text.split('\n').forEach((line, i) => {
      // package.json 里的 --workspace @kg/adapter-cloudflare 不算引用
      if (/"(@cloudflare\/|wrangler"|miniflare")/.test(line)) report(i + 1, 'Cloudflare 的包和类型只能出现在 adapters/cloudflare');
    });
  }
  if ((/\.(css|tsx)$/.test(path)) && path !== TOKENS) {
    // 去掉注释但保留换行，行号不变
    const visible = text.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
    for (const match of visible.matchAll(COLOR)) {
      report(visible.slice(0, match.index).split('\n').length, `色号 ${match[0]} 只能写在 ${TOKENS}`);
    }
  }
  if (layer === 'packages/content' && !path.endsWith('.json')) report(1, 'packages/content 只放 JSON 资料');
  if (layer && CODE.test(path)) checkCode(path, text, layer, report);
  return problems;
}

function checkCode(path, text, layer, report) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const isTest = /(^|\/)test\/|\.test\.\w+$/.test(path);
  const isConfig = /\.config\.\w+$/.test(path);
  const inCloudflare = layer === 'adapters/cloudflare';
  const lineOf = (node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;

  const checkImport = (specifier, node) => {
    const line = lineOf(node);
    if (specifier.startsWith('.') || specifier.startsWith('/')) {
      const target = posix.normalize(posix.join(posix.dirname(path), specifier));
      if (!target.startsWith(`${layer}/`)) return report(line, `不能用相对路径引用本包以外的 ${specifier}`);
      if (!isTest && /\/test\//.test(target)) report(line, `正式代码不能引用测试目录 ${specifier}`);
      return checkWebLayer(path, target, line, report);
    }
    if (!inCloudflare && CLOUDFLARE_PACKAGE.test(specifier)) {
      return report(line, `只有 adapters/cloudflare 能引用 ${specifier}`);
    }
    // 配置文件只在开发机上运行，可以用构建工具
    if (isConfig) return;
    if (isTest && /^vitest($|\/)/.test(specifier)) return;
    if (isTest && specifier.startsWith('node:') && !inCloudflare) return;
    if (!isTest && specifier === '@kg/server/contract') return report(line, '契约测试只能在测试里引用');
    const allowed = LAYERS[layer].some((name) =>
      name.endsWith(':') ? specifier.startsWith(name) : specifier === name || specifier.startsWith(`${name}/`),
    );
    if (!allowed) report(line, `${layer} 不能引用 ${specifier}`);
  };

  const checkName = (node, name) => {
    const line = lineOf(node);
    if (!inCloudflare && CLOUDFLARE_TYPES.test(name)) report(line, `${name} 是 Cloudflare 专有的，只能出现在 adapters/cloudflare`);
    if (!PURE.has(layer) || isTest) return;
    if (BROWSER_GLOBALS.has(name)) report(line, `${layer} 不能用浏览器的 ${name}`);
    if (NODE_GLOBALS.has(name)) report(line, `${layer} 不能用 Node 的 ${name}`);
  };

  const checkClock = (node) => {
    if (!PURE.has(layer) || isTest) return;
    const line = lineOf(node);
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const owner = node.expression.getText(source).replace(/^globalThis\./, '');
      const member = ts.isPropertyAccessExpression(node)
        ? node.name.text
        : ts.isStringLiteralLike(node.argumentExpression) ? node.argumentExpression.text : '';
      const full = `${owner}.${member}`;
      if (['Date.now', 'Math.random', 'performance.now', 'crypto.randomUUID', 'crypto.getRandomValues'].includes(full)) {
        report(line, `${full} 要由外部传入`);
      }
      if (owner === 'globalThis' || node.expression.getText(source) === 'globalThis') {
        if (BROWSER_GLOBALS.has(member) || NODE_GLOBALS.has(member)) report(line, `${layer} 不能用 globalThis.${member}`);
      }
    }
    const isDate = (ts.isNewExpression(node) || ts.isCallExpression(node)) && node.expression.getText(source) === 'Date';
    if (isDate && (ts.isCallExpression(node) || !node.arguments?.length)) report(line, '当前时间要由外部传入');
  };

  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      return checkImport(node.moduleSpecifier.text, node);
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) checkImport(node.argument.literal.text, node);
    if (ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      const callee = node.expression;
      if (callee.kind === ts.SyntaxKind.ImportKeyword || callee.getText(source) === 'require') {
        checkImport(node.arguments[0].text, node);
      }
    }
    if (ts.isIdentifier(node) && isReference(node) && !isDeclared(node, node.text)) checkName(node, node.text);
    checkClock(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  for (const reference of source.typeReferenceDirectives) checkImport(reference.fileName, source);
}

function checkWebLayer(from, target, line, report) {
  const part = (file) => /^apps\/web\/src\/(\w+)(\/|$)/.exec(file)?.[1];
  if (WEB_FORBIDDEN[part(from)]?.includes(part(target))) {
    report(line, `apps/web 的 ${part(from)} 不能引用 ${part(target)}`);
  }
}

// 属性名、成员名这类位置不算用到了全局量
function isReference(node) {
  const parent = node.parent;
  if (ts.isPropertyAccessExpression(parent)) return parent.expression === node;
  if (ts.isQualifiedName(parent)) return parent.left === node;
  if (ts.isShorthandPropertyAssignment(parent)) return true;
  return !(parent.name === node || parent.propertyName === node);
}

// 在外层作用域里自己声明过同名的，不是全局量
function isDeclared(node, name) {
  const named = (declaration) => declaration?.name && bindingNames(declaration.name).includes(name);
  for (let scope = node.parent; scope; scope = scope.parent) {
    if (scope.parameters?.some(named) || scope.typeParameters?.some(named) || named(scope.variableDeclaration)) return true;
    if (scope.initializer?.declarations?.some(named)) return true;
    for (const statement of scope.statements ?? []) {
      if (ts.isVariableStatement(statement) && statement.declarationList.declarations.some(named)) return true;
      if (!ts.isModuleDeclaration(statement) && named(statement)) return true;
      const clause = ts.isImportDeclaration(statement) ? statement.importClause : undefined;
      if (clause?.name?.text === name) return true;
      const bindings = clause?.namedBindings;
      if (bindings && (ts.isNamespaceImport(bindings) ? named(bindings) : bindings.elements.some(named))) return true;
    }
  }
  return false;
}

function bindingNames(name) {
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements?.flatMap((element) => (element.name ? bindingNames(element.name) : [])) ?? [];
}

export function checkRepo(root) {
  const skip = new Set(['node_modules', 'dist', '.git', '.wrangler', '.data']);
  const problems = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      const path = relative(root, full).split(sep).join('/');
      // docs/ 是设计文档，scripts/ 是开发脚本，apps/web/labs/ 是第三方页面，都不参与分层
      if (/^(docs|scripts|apps\/web\/labs)\//.test(path) || path === 'package-lock.json') continue;
      if (CODE.test(path) || /\.(css|jsonc?|toml)$/.test(path)) problems.push(...checkFile(path, readFileSync(full, 'utf8')));
    }
  };
  walk(root);
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = checkRepo(fileURLToPath(new URL('..', import.meta.url)));
  for (const problem of problems) console.error(problem);
  console.log(problems.length ? `分层和样式检查发现 ${problems.length} 个问题` : '分层和样式检查通过');
  process.exitCode = problems.length ? 1 : 0;
}
