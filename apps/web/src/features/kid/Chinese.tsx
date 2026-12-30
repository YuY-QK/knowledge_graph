import type { GraphNode, Hanzi as Char, Recite } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Icon, StrokeOrder } from '../../ui/index.ts';
import { speak, speechSupported } from '../../usecases/speech.ts';
import { Hanzi } from '../common/Hanzi.tsx';
import './english.css';
import './chinese.css';

/** 要背的：点一句就读，下面是意思 */
function Poem({ recite: { title, author, lines } }: { recite: Recite }) {
  return (
    <section>
      <h3>{title}</h3>
      <p class="muted">{author}　点一句就读。</p>
      {speechSupported() && (
        <Button variant="soft" onClick={() => speak(`${title}。${author.replace(/\s/g, '，')}。${lines.map(({ text }) => text).join('')}`)}>
          <Icon name="sound" />
          从头读一遍
        </Button>
      )}
      <ul class="sentences poem">
        {lines.map(({ text, means }) => (
          <li key={text}>
            <button type="button" onClick={() => speak(text)}>
              <span>{text}</span>
              <small>{means}</small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 要会写的字：点一个，看它的笔顺，听它的词 */
function Chars({ chars }: { chars: readonly Char[] }) {
  const [at, setAt] = useState(0);
  const { char, pinyin, word, tip } = chars[at] ?? chars[0]!;
  return (
    <section>
      <h3>要会写的字</h3>
      <p class="muted">点一个字，看它的笔顺。</p>
      <div class="char-list" role="group" aria-label="要会写的字">
        {chars.map((one, i) => (
          <button
            type="button"
            key={one.char}
            aria-pressed={i === at}
            onClick={() => {
              setAt(i);
              speak(one.word);
            }}
          >
            <small>{one.pinyin}</small>
            <b>{one.char}</b>
          </button>
        ))}
      </div>
      <div class="char-card">
        <Hanzi char={char}>{(data) => <StrokeOrder key={char} data={data} />}</Hanzi>
        <div>
          <p>
            <b>{pinyin}</b>　{word}
          </p>
          {tip && <p class="muted">{tip}</p>}
        </div>
      </div>
    </section>
  );
}

/** 语文“学”里的诗文和字，有什么显示什么 */
export function Chinese({ node: { id, recite, chars } }: { node: GraphNode }) {
  return (
    <>
      {recite && <Poem recite={recite} />}
      {chars && chars.length > 0 && <Chars key={id} chars={chars} />}
    </>
  );
}
