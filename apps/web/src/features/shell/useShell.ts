import { useEffect, useState } from 'preact/hooks';
import { onShellChange, shellState } from '../../usecases/shell/updates.ts';

export function useShell() {
  const [state, setState] = useState(shellState);
  useEffect(() => {
    const read = () => setState(shellState());
    read();
    return onShellChange(read);
  }, []);
  return state;
}
