import type { GraphNode, Sentence, Word } from '@kg/core';
import { Button, Icon } from '../../ui/index.ts';
import { sayEnglish, speakAll, speechSupported } from '../../usecases/speech.ts';
import './english.css';

/** 单词卡：点一下就读，例句单独点 */
function Words({ words }: { words: readonly Word[] }) {
  return (
    <section>
      <h3>单词</h3>
      <p class="muted">点一下就读。带“会拼”的要会写，其他的听到、看到认识就行。</p>
      <ul class="words">
        {words.map(({ en, ipa, zh, spell, example }) => (
          <li key={en}>
            <button type="button" onClick={() => sayEnglish(en)}>
              <b lang="en">{en}</b>
              {spell && <i>会拼</i>}
              {ipa && <small>/{ipa}/</small>}
              <span>{zh}</span>
            </button>
            {example && (
              <button type="button" class="eg" onClick={() => sayEnglish(example.en)}>
                <span lang="en">{example.en}</span>
                <small>{example.zh}</small>
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Sentences({ title, sentences, whole }: { title: string; sentences: readonly Sentence[]; whole?: string }) {
  return (
    <section>
      <h3>{title}</h3>
      {whole && speechSupported() && (
        <Button variant="soft" onClick={() => speakAll(sentences.map(({ en }) => ({ text: en, english: true })))}>
          <Icon name="sound" />
          {whole}
        </Button>
      )}
      <ul class="sentences">
        {sentences.map(({ en, zh }) => (
          <li key={en}>
            <button type="button" onClick={() => sayEnglish(en)}>
              <span lang="en">{en}</span>
              <small>{zh}</small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Table({ rows: [head = [], ...rows] }: { rows: readonly string[][] }) {
  return (
    <table class="grammar">
      <thead>
        <tr>
          {head.map((cell) => (
            <th key={cell} scope="col">
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.join('/')}>
            {row.map((cell, i) => (
              <td key={i}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 英语“学”里的单词、句子、短文和小表格，有什么显示什么 */
export function English({ node: { words, sentences, passage, table } }: { node: GraphNode }) {
  return (
    <>
      {table && <Table rows={table} />}
      {words && words.length > 0 && <Words words={words} />}
      {sentences && sentences.length > 0 && <Sentences title="句子" sentences={sentences} />}
      {passage && passage.length > 0 && <Sentences title="短文" sentences={passage} whole="从头读一遍" />}
    </>
  );
}
