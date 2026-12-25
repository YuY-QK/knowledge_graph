const FRACTION = /\{([^{}/]*)\/([^{}/]*)\}/g;

export type TextPart = string | { top: string; bottom: string };

/** 把文字里的 {1/2} 拆出来 */
export function splitFractions(text: string): TextPart[] {
  const pieces = text.split(FRACTION);
  const parts: TextPart[] = [];
  for (let i = 0; i < pieces.length; i += 3) {
    if (pieces[i]) parts.push(pieces[i]!);
    if (i + 2 < pieces.length) parts.push({ top: pieces[i + 1]!, bottom: pieces[i + 2]! });
  }
  return parts;
}

/** 分数读作“2分之1”，分子待填时读“12分之几” */
export const readFraction = ({ top, bottom }: { top: string; bottom: string }): string => `${bottom}分之${top === '?' ? '几' : top}`;

/** 填空的括号不从中间断行 */
const keepBlank = (text: string) => text.replace(/（ ）/g, '（\u00a0）');

/** 显示带分数的文字，换行保留 */
export function RichText({ text }: { text: string }) {
  return (
    <span class="rich">
      {splitFractions(text).map((part, i) =>
        typeof part === 'string' ? (
          keepBlank(part)
        ) : (
          <span key={i}>
            <span class="fr" aria-hidden="true">
              <span>{part.top === '?' ? <i class="blank" /> : part.top}</span>
              <span>{part.bottom}</span>
            </span>
            <span class="sr">{readFraction(part)}</span>
          </span>
        ),
      )}
    </span>
  );
}
