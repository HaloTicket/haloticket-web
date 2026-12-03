import { useEffect, useRef, useState } from "react";
import { blogManagementApi } from "@/services/blogManagementApi";
import type { BlogRiskAssessment } from "@/types/blog";

const POLL_INTERVAL_MS = 2500;

export function useBlogRevisionRisk(revisionId: string | undefined, refreshDetail: () => void) {
  const [result, setResult] = useState<{ revisionId: string; assessment?: BlogRiskAssessment; error?: boolean }>();
  const [rechecking, setRechecking] = useState<string>();
  const recheckInFlight = useRef<string | undefined>(undefined);
  const activeRevision = useRef(revisionId);
  const current = result?.revisionId === revisionId ? result : undefined;
  const assessment = current?.assessment;
  const active = !current?.error && (assessment?.status === "QUEUED" || assessment?.status === "RUNNING");
  const loading = Boolean(revisionId && !current);
  const refreshing = rechecking === revisionId && Boolean(revisionId);

  useEffect(() => {
    activeRevision.current = revisionId;
    if (!revisionId) return;
    let cancelled = false;
    void blogManagementApi.adminGetRevisionRisk(revisionId)
      .then((value) => { if (!cancelled) setResult({ revisionId, assessment: value }); })
      .catch(() => { if (!cancelled) setResult({ revisionId, error: true }); });
    return () => { cancelled = true; activeRevision.current = undefined; };
  }, [revisionId]);

  useEffect(() => {
    if (!revisionId || !active) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const value = await blogManagementApi.adminGetRevisionRisk(revisionId);
        if (cancelled) return;
        setResult({ revisionId, assessment: value });
        refreshDetail();
      } catch {
        if (cancelled) return;
        setResult((previous) => ({ ...previous, revisionId, error: true }));
      }
      timer = setTimeout(() => void poll(), POLL_INTERVAL_MS);
    };
    timer = setTimeout(() => void poll(), POLL_INTERVAL_MS);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [revisionId, active, refreshDetail]);

  const recheck = async () => {
    if (!revisionId || active || loading || refreshing || recheckInFlight.current === revisionId) return;
    recheckInFlight.current = revisionId;
    setRechecking(revisionId);
    try {
      const value = current?.error
        ? await blogManagementApi.adminGetRevisionRisk(revisionId)
        : await blogManagementApi.adminRecheckRevisionRisk(revisionId);
      if (activeRevision.current !== revisionId) return;
      setResult({ revisionId, assessment: value });
      refreshDetail();
    } catch {
      if (activeRevision.current === revisionId) setResult((previous) => ({ ...previous, revisionId, error: true }));
    } finally {
      if (recheckInFlight.current === revisionId) recheckInFlight.current = undefined;
      setRechecking((currentRevision) => currentRevision === revisionId ? undefined : currentRevision);
    }
  };

  return { assessment, loading, error: current?.error, refreshing: refreshing || active, recheck };
}
