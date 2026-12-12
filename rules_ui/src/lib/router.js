import { useCallback, useEffect, useState } from 'react';

// Tiny hash router: #/studio/<scopeId>. No dependency, deep-linkable, back button works.
const parse = () => {
  const [page = 'overview', arg = ''] = location.hash.replace(/^#\/?/, '').split('/');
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
