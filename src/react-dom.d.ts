// The one thing used from react-dom (web only); its full types aren't installed.
declare module 'react-dom' {
  import type { ReactNode, ReactPortal } from 'react';
  export function createPortal(children: ReactNode, container: Element, key?: string | null): ReactPortal;
}
