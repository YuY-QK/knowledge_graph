import { sampleTelling, type GraphNode } from '@kg/core';
import { Button, Icon, RichText } from '../../ui/index.ts';
import { keywordsOf } from '../../usecases/content/terms.ts';
import { speak, speechSupported } from '../../usecases/speech.ts';
import { Drawing } from '../common/Drawing.tsx';
import './explain.css';

/** 讲之前看的几个关键词。认不出来的不显示 */
export function Keywords({ node }: { node: GraphNode }) {
  const words = keywordsOf(node);
  if (words.length === 0) return null;
  return (
    <div class="keywords">
      <p>试着用上这几个词：</p>
      <ul aria-label="关键词提示">
        {words.map((word) => (
          <li key={word}>
            <RichText text={word} />
          </li>
        ))}
      </ul>
    </div>
  );
}

interface Props {
  node: GraphNode;
  /** 收着时写什么 */
  label: string;
  /** 下面再列出要点，自己对一对 */
  points?: boolean;
}

/** 参考讲解，点开才看得到。讲过了才放出来，免得照着念 */
export function Sample({ node, label, points = false }: Props) {
  const text = sampleTelling(node);
  if (!text) return null;
  return (
    <details class="sample" key={node.id}>
      <summary>{label}</summary>
      {text.split('\n').filter(Boolean).map((line, i) => (
        <p key={i}>
          <RichText text={line} />
        </p>
      ))}
      {/* 例题的图只配例题；用知识讲解当参考时，里面举的是别的数 */}
      {!node.telling && !node.lesson?.length && node.exampleFigure && <Drawing id={node.exampleFigure} />}
      {points && node.keyPoints.length > 0 && (
        <>
          <h4>对一对，这几点讲到了吗？</h4>
          <ul>
            {node.keyPoints.map((point) => (
              <li key={point}>
                <RichText text={point} />
              </li>
            ))}
          </ul>
        </>
      )}
      {speechSupported() && (
        <Button variant="soft" onClick={() => speak(text)}>
          <Icon name="sound" />
          听一听
        </Button>
      )}
    </details>
  );
}
