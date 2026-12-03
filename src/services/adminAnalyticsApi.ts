import axiosClient from '@/services/axiosClient';
import type { AiAnalyzeResponse, AttentionItem, AttentionResponse } from '@/types/ai';

export type AnalyticsLanguage = 'vi' | 'en';
export type AnalyticsChart = 'bar' | 'horizontal' | 'line' | 'pie';

export interface AnalyticsResult extends AiAnalyzeResponse {
  columns?: string[];
  insights?: { summary: string; findings: string[]; recommendations: string[]; chart_summary: string } | null;
  execution?: { duration_ms: number; row_count: number; row_limit: number; validated: boolean; read_only: boolean };
}

export interface QuerySummary { id: string; question: string; created_at: string }
export interface SavedQuery extends QuerySummary { result: AnalyticsResult }
export interface PinSummary { pin_id: string; title: string; question: string; sql: string; updated_at: string; chart_type: string }
export interface SavedPin extends Omit<PinSummary, 'sql'> { result: AnalyticsResult; created_at: string; legacy: boolean }

export interface StockPreview {
  kind: 'stock';
  token: string;
  remaining_before: number;
  remaining_after: number;
  held: number;
  issued: number;
}

export type ActionPreview = StockPreview | { kind: 'issuance'; token: string; expected: number; issued: number };

export interface OperationalIssue {
  alerts: AttentionItem[];
  status: 'pending_confirmation' | 'manual';
  preview: ActionPreview | null;
  analysis: { summary: string; causes: string[]; impact: string; steps: string[]; checks: string[]; expected: string } | null;
}

export interface OperationsResult {
  issues: OperationalIssue[];
  ai_available: boolean;
  missing_ids: string[];
  sources: Record<string, string>;
}

export interface ActionReceipt {
  status: 'processing' | 'resolved' | 'manual' | 'failed';
  outcome?: { remaining?: number; expected?: number; issued?: number; reason?: string | null } | null;
  updated_at: string;
}

export interface AttentionWorkspace extends AttentionResponse {
  recent_actions?: Array<ActionReceipt & { alert_id: string }>;
}

const base = '/admin/analytics';
const pinPath = (id: string) => `${base}/pins/${encodeURIComponent(id)}`;
const queryPath = (id: string) => `${base}/queries/${encodeURIComponent(id)}`;

export const adminAnalyticsApi = {
  schema: () => axiosClient.get<never, { schema: string }>(`${base}/schema`),
  queries: () => axiosClient.get<never, { queries: QuerySummary[] }>(`${base}/queries`),
  query: (id: string) => axiosClient.get<never, SavedQuery>(queryPath(id)),
  analyze: (question: string, lang: AnalyticsLanguage) => axiosClient.post<never, SavedQuery>(`${base}/queries`, { question, lang }),
  deleteQuery: (id: string) => axiosClient.delete(queryPath(id)),
  pins: () => axiosClient.get<never, { pins: PinSummary[] }>(`${base}/pins`),
  pin: (id: string) => axiosClient.get<never, SavedPin>(pinPath(id)),
  createPin: (queryId: string, chart: string) => axiosClient.post<never, { pin_id: string }>(`${base}/pins`, { query_id: queryId, chart_type: chart }),
  updatePin: (id: string, queryId: string, chart: string) => axiosClient.put(pinPath(id) + '/result', { query_id: queryId, chart_type: chart }),
  renamePin: (id: string, title: string) => axiosClient.patch(pinPath(id), { title }),
  deletePin: (id: string) => axiosClient.delete(`/admin/pins/${encodeURIComponent(id)}`),
  attention: () => axiosClient.get<never, AttentionWorkspace>(`${base}/attention`),
  analyzeAlerts: (ids: string[], lang: AnalyticsLanguage) => axiosClient.post<never, OperationsResult>(`${base}/attention/analyze`, { alert_ids: ids, lang }),
  runAction: (action: ActionPreview['kind'], id: string, preview: string, requestId: string) =>
    axiosClient.post<never, ActionReceipt>(`${base}/actions/${action}`, { alert_id: id, preview, request_id: requestId, confirmed: true }),
  actionStatus: (id: string) => axiosClient.get<never, { receipt: ActionReceipt | null }>(`${base}/actions/status`, { params: { alert_id: id } }),
};
