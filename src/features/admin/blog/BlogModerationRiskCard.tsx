import type { ReactNode } from "react";
import { SesiScanRiskCard } from "@/features/admin/components/SesiScanRiskCard";
import type { RiskEvidence } from "@/types/ai";
import type { BlogRiskAssessment, BlogRiskStatus } from "@/types/blog";

interface BlogModerationRiskCardProps {
  assessment?: BlogRiskAssessment | null;
  status: BlogRiskStatus;
  loading: boolean;
  refreshing: boolean;
  error?: boolean;
  onRefresh?: () => void;
  renderEvidence?: (piece: RiskEvidence) => ReactNode;
}

export function BlogModerationRiskCard(props: BlogModerationRiskCardProps) {
  return <SesiScanRiskCard domain="blog" {...props} />;
}
