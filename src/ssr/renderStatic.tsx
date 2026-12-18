import { renderToString } from 'react-dom/server';
import AppTree from '../AppTree.tsx';

export function renderStatic(pathname: string): string {
  return renderToString(<AppTree location={pathname} />);
}
