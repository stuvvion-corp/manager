import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import type { Page } from '@/lib/types';

type Query = Record<string, string | number | undefined | null>;

export function useApi<T>(path: string | null, query?: Query) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const [error, setError] = useState<string | null>(null);
  const key = path ? path + JSON.stringify(query ?? {}) : null;
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!path) { setData(null); setLoading(false); return; }
    const id = ++seq.current;
    setLoading(true); setError(null);
    try {
      const r = await api.get<T>(path, query);
      if (id === seq.current) setData(r);
    } catch (e) {
      if (id === seq.current) setError(errorMessage(e));
    } finally {
      if (id === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => { void load(); }, [load]);
  return { data, loading, error, reload: load };
}

/** Listados con paginación por cursor (`items` + `nextCursor`). */
export function usePagedList<T>(path: string | null, query?: Query, limit = 50) {
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = path ? path + JSON.stringify(query ?? {}) : null;
  const seq = useRef(0);

  const reload = useCallback(async () => {
    if (!path) { setItems([]); setCursor(null); setLoading(false); return; }
    const id = ++seq.current;
    setLoading(true); setError(null);
    try {
      const r = await api.get<Page<T>>(path, { ...query, limit });
      if (id === seq.current) { setItems(r.items); setCursor(r.nextCursor); }
    } catch (e) {
      if (id === seq.current) { setItems([]); setCursor(null); setError(errorMessage(e)); }
    } finally {
      if (id === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, limit]);

  const loadMore = useCallback(async () => {
    if (!path || !cursor || loadingMore) return;
    setLoadingMore(true); setError(null);
    try {
      const r = await api.get<Page<T>>(path, { ...query, limit, cursor });
      setItems((prev) => [...prev, ...r.items]); setCursor(r.nextCursor);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, cursor, loadingMore, limit]);

  useEffect(() => { void reload(); }, [reload]);
  return { items, loading, loadingMore, error, hasMore: cursor !== null, reload, loadMore };
}
