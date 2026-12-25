// 读写 Excel 表格（.xlsx）。只处理文字，够录入知识点和题目用
import { NotZip, unzip, zip } from './zip.ts';

/** 一张表。每行是各格的文字，空格子是空字符串 */
export interface Sheet {
  name: string;
  rows: string[][];
  /** 被 Excel 当成日期的格子，键是“行,列”，从 0 开始 */
  dates: Set<string>;
}

export class BadWorkbook extends Error {}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = (text: string) =>
  text.replace(/&(#x?[\da-f]+|\w+);/gi, (all, name: string) => {
    if (!name.startsWith('#')) return ENTITIES[name] ?? all;
    return String.fromCodePoint(/^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1)));
  });

interface Tag {
  attributes: Record<string, string>;
  inner: string;
}
/** 找出某种标签。表格里用到的标签都不会自己套自己；有的软件会带前缀，如 <x:row> */
function tags(xml: string, name: string): Tag[] {
  const found = xml.matchAll(new RegExp(`<(?:\\w+:)?${name}((?:\\s[^>]*?)?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`, 'g'));
  return [...found].map(([, attributes = '', inner = '']) => ({
    attributes: Object.fromEntries([...attributes.matchAll(/([\w:]+)="([^"]*)"/g)].map(([, key = '', value = '']) => [key, unescape(value)])),
    inner,
  }));
}
/** 一格里可能分成几段不同样式的文字；<rPh> 是注音，不要 */
const textOf = (xml: string) =>
  tags(xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't').map(({ inner }) => unescape(inner)).join('');

/** 列号 A、B……AA 换成从 0 开始的数 */
const column = (ref: string) => [...ref.replace(/[^A-Z]/g, '')].reduce((sum, c) => sum * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** 哪些样式编号是日期、哪些是百分比 */
function readFormats(xml: string): { date: Set<number>; percent: Set<number> } {
  const custom = new Map(tags(xml, 'numFmt').map(({ attributes }) => [Number(attributes['numFmtId']), attributes['formatCode'] ?? '']));
  const date = new Set<number>();
  const percent = new Set<number>();
  tags(tags(xml, 'cellXfs')[0]?.inner ?? '', 'xf').forEach(({ attributes }, index) => {
    const id = Number(attributes['numFmtId'] ?? 0);
    const code = (custom.get(id) ?? '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
    if ((id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 58) || /[ymdhs年月日]/i.test(code)) date.add(index);
    if (id === 9 || id === 10 || code.includes('%')) percent.add(index);
  });
  return { date, percent };
}

/** 去掉 0.1 + 0.2 这样的误差 */
const number = (text: string) => (Number.isFinite(Number(text)) ? String(Number(Number(text).toPrecision(12))) : text);

export async function readWorkbook(bytes: Uint8Array<ArrayBuffer>): Promise<Sheet[]> {
  let files: Map<string, string>;
  try {
    files = await unzip(bytes, (path) => /\.(xml|rels)$/.test(path) && path.startsWith('xl/'));
  } catch (error) {
    if (error instanceof NotZip || error instanceof RangeError) throw new BadWorkbook('这不是 Excel 表格（.xlsx）。如果是旧格式 .xls 或别的表格，请另存为 .xlsx 再试');
    throw error;
  }
  const book = files.get('xl/workbook.xml');
  if (!book) throw new BadWorkbook('这不是 Excel 表格（.xlsx），请用模板填写');
  const targets = new Map(tags(files.get('xl/_rels/workbook.xml.rels') ?? '', 'Relationship').map(({ attributes }) => [attributes['Id'], attributes['Target'] ?? '']));
  const shared = tags(files.get('xl/sharedStrings.xml') ?? '', 'si').map(({ inner }) => textOf(inner));
  const formats = readFormats(files.get('xl/styles.xml') ?? '');

  return tags(book, 'sheet').map(({ attributes }) => {
    const target = targets.get(attributes['r:id']) ?? '';
    const xml = files.get(target.startsWith('/') ? target.slice(1) : `xl/${target}`) ?? '';
    const rows: string[][] = [];
    const dates = new Set<string>();
    let next = 0;
    for (const row of tags(tags(xml, 'sheetData')[0]?.inner ?? '', 'row')) {
      const y = row.attributes['r'] ? Number(row.attributes['r']) - 1 : next;
      next = y + 1;
      let x = 0;
      for (const cell of tags(row.inner, 'c')) {
        if (cell.attributes['r']) x = column(cell.attributes['r']);
        const kind = cell.attributes['t'] ?? 'n';
        const style = Number(cell.attributes['s'] ?? 0);
        const raw = unescape(tags(cell.inner, 'v')[0]?.inner ?? '');
        let text = raw;
        if (kind === 's') text = shared[Number(raw)] ?? '';
        else if (kind === 'inlineStr') text = textOf(cell.inner);
        else if (kind === 'b') text = raw === '1' ? '对' : '错';
        else if (kind === 'd') dates.add(`${y},${x}`);
        else if (kind === 'n' && raw) {
          if (formats.date.has(style)) dates.add(`${y},${x}`);
          text = formats.percent.has(style) ? `${number(String(Number(raw) * 100))}%` : number(raw);
        }
        if (text) {
          while (rows.length <= y) rows.push([]);
          const cells = rows[y]!;
          while (cells.length <= x) cells.push('');
          cells[x] = text.replace(/\r\n?/g, '\n');
        }
        x += 1;
      }
    }
    return { name: attributes['name'] ?? '', rows, dates };
  });
}

/** 要写出去的一张表 */
export interface SheetToWrite {
  name: string;
  /** 每列的标题和宽度；star 是必填 */
  columns: { title: string; width: number; star?: boolean }[];
  rows: string[][];
  /** 下拉选项：第几列、从第 2 行起、选项的写法（"甲,乙" 或另一张表的范围） */
  choices?: { column: number; formula: string }[];
}

const escape = (text: string) =>
  // 控制字符不能出现在表格里
  text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const letter = (x: number): string => (x >= 26 ? letter(Math.floor(x / 26) - 1) : '') + String.fromCharCode(65 + (x % 26));

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** 样式：0 普通；1 文本格式、自动换行（填 1/2 不会变成日期）；2 标题；3 必填的标题 */
const STYLES = `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="3"><font><sz val="12"/><name val="Calibri"/></font><font><b/><sz val="12"/><name val="Calibri"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE1E5F4"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2340C8"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="49" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function sheetXml({ columns, rows, choices = [] }: SheetToWrite): string {
  const cell = (text: string, x: number, y: number, style: number) =>
    text ? `<c r="${letter(x)}${y + 1}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escape(text)}</t></is></c>` : '';
  const row = (cells: string[], y: number) => (cells ? `<row r="${y + 1}">${cells.join('')}</row>` : '');
  const body = [
    row(columns.map(({ title, star }, x) => cell(title, x, 0, star ? 3 : 2)), 0),
    ...rows.map((cells, y) => row(cells.map((text, x) => cell(text, x, y + 1, 1)), y + 1)),
  ].join('');
  const widths = columns.map(({ width }, x) => `<col min="${x + 1}" max="${x + 1}" width="${width}" style="1" customWidth="1"/>`).join('');
  const lists = choices
    // 只作提示，不拦着填别的：导入时会再检查
    .map(({ column: x, formula }) => `<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${letter(x)}2:${letter(x)}2000"><formula1>${escape(formula)}</formula1></dataValidation>`)
    .join('');
  return `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${body}</sheetData>${lists && `<dataValidations count="${choices.length}">${lists}</dataValidations>`}</worksheet>`;
}

export function writeWorkbook(sheets: SheetToWrite[]): Uint8Array<ArrayBuffer> {
  const each = (write: (sheet: SheetToWrite, n: number) => string) => sheets.map((sheet, i) => write(sheet, i + 1)).join('');
  return zip({
    '[Content_Types].xml': `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>${each((_, n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${TYPE}.worksheet+xml"/>`)}</Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${each(({ name }, n) => `<sheet name="${escape(name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${each((_, n) => `<Relationship Id="rId${n}" Type="${REL}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLES,
    ...Object.fromEntries(sheets.map((sheet, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet)])),
  });
}
