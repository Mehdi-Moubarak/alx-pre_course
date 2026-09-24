import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

/** Charge une ressource ; `refreshMs` pour un rafraîchissement automatique (données temps réel). */
export function useApi(path, query, { refreshMs } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const key = path ? `${path}?${JSON.stringify(query ?? {})}` : null;
  const keyRef = useRef(key);
  keyRef.current = key;

  const load = useCallback(async (silent = false) => {
    if (!path) return;
    if (!silent) setLoading(true);
    try {
      const res = await api(path, { query });
      if (keyRef.current === key) { setData(res); setError(null); }
    } catch (e) {
      if (keyRef.current === key) setError(e);
    } finally {
      if (keyRef.current === key) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    load();
    if (!refreshMs) return undefined;
    const id = setInterval(() => load(true), refreshMs);
    return () => clearInterval(id);
  }, [load, refreshMs]);

  return { data, error, loading, reload: () => load(true), setData };
}
