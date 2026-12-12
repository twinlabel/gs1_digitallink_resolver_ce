import { useCallback, useEffect, useState } from 'react';

// VITE_PREVIEW builds (GitHub Pages, no backend) open on the live map.
// Tiny hash router: #/studio/<scopeId>. No dependency, deep-linkable, back button works.
const parse = () => {
  const [page = import.meta.env.VITE_PREVIEW ? 'livemap' : 'overview', arg = ''] = location.hash.replace(/^#\/?/, '').split('/');
  return { page, arg };
};

export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = useCallback((page, arg) => { location.hash = `#/${page}${arg ? `/${arg}` : ''}`; }, []);
  return [route, go];
}
