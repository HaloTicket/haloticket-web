import { useCallback, useEffect, useState } from "react";

export function useTransferRequest<T>(request: (signal: AbortSignal) => Promise<T>, active = true) {
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const [result, setResult] = useState<{ request: typeof request; revision: number; data?: T; failed?: boolean }>();
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    void request(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResult({ request, revision, data }); },
      () => { if (!controller.signal.aborted) setResult({ request, revision, failed: true }); },
    );
    return () => controller.abort();
  }, [request, revision, active]);

  const current = result?.request === request;
  const loading = active && (!current || result.revision !== revision);
  return {
    data: current ? result.data : undefined,
    previousData: result?.data,
    loading,
    failed: current && !loading && !!result.failed,
    refresh,
  };
}
