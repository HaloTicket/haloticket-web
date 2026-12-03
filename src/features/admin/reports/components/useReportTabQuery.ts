import { useEffect, useRef, useState } from "react";
import { reportRequestError } from "@/utils/reportUtils";

export function useReportTabQuery<T>(
  validPeriod: boolean,
  requestKey: string,
  fetcher: (signal: AbortSignal) => Promise<T>,
) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);
  const versionRef = useRef(0);
  const hasDataRef = useRef(false);
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  useEffect(() => {
    if (!validPeriod) return;
    const reqVersion = ++versionRef.current;
    const controller = new AbortController();

    queueMicrotask(() => {
      if (reqVersion !== versionRef.current) return;
      if (hasDataRef.current) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMessage(null);

      fetcherRef.current(controller.signal)
        .then((result) => {
          if (reqVersion !== versionRef.current) return;
          hasDataRef.current = true;
          setData(result);
          setLoading(false);
          setRefreshing(false);
          setErrorMessage(null);
        })
        .catch((err) => {
          if (controller.signal.aborted || reqVersion !== versionRef.current) return;
          const msg = reportRequestError(err);
          setErrorMessage(msg);
          setLoading(false);
          setRefreshing(false);
        });
    });

    return () => controller.abort();
  }, [validPeriod, requestKey, refreshCounter]);

  return {
    data,
    loading: loading && !data,
    refreshing,
    errorMessage,
    retry: () => setRefreshCounter((c) => c + 1),
  };
}
