import { useCallback, useEffect, useRef, useState } from 'react';
import { aggregateDashboardStats, fetchMetricsSnapshot } from '../api/metrics';
import type { DashboardStats, MetricsDataPoint } from '../types';

const MAX_HISTORY = 30;
const POLL_INTERVAL_MS = 10_000;

export function useDashboardStats(refreshInterval = POLL_INTERVAL_MS) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [history, setHistory] = useState<MetricsDataPoint[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const previousRef = useRef<MetricsDataPoint | undefined>(undefined);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const dashboardStats = await aggregateDashboardStats();
      setStats(dashboardStats);

      const point = await fetchMetricsSnapshot(previousRef.current);
      previousRef.current = point;
      setHistory((prev) => [...prev.slice(-(MAX_HISTORY - 1)), point]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard stats');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = setInterval(() => void refresh(), refreshInterval);
    return () => clearInterval(interval);
  }, [refresh, refreshInterval]);

  return { stats, history, isLoading, error, refresh };
}

export function useAsyncData<T>(fetcher: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetcher();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setIsLoading(false);
    }
  }, [fetcher]);

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, isLoading, error, refresh };
}
