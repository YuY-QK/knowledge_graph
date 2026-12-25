import type { Constellation, KidView } from '@kg/core';
import { Art } from './Art.tsx';

/** 做完题刚连成的星座 */
export function Formed({ list, view }: { list: readonly Constellation[]; view: Pick<KidView, 'star'> }) {
  return (
    <div class="formed">
      {list.map((one) => (
        <figure key={one.id} class="on-night">
          <Art of={one} view={view} fresh />
          <figcaption>
            <b>连成了「{one.shape.name}座」！</b>
            <span>{one.unit}的星星都点亮过了</span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
