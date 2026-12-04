// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.fn();
const post = vi.fn();
const put = vi.fn();
const del = vi.fn();

vi.mock("@/services/axiosClient", () => ({
  default: {
    get: (...a: unknown[]) => get(...a),
    post: (...a: unknown[]) => post(...a),
    put: (...a: unknown[]) => put(...a),
    delete: (...a: unknown[]) => del(...a),
  },
}));

import { sanitizeHttpUrl } from "@/config";
import { maskSensitiveLogText } from "@/features/admin/monitoring/monitoringUtils";
import { assertEnvelope, createMonitoringApi, monitoringApi, resolveMonitoringError } from "@/services/monitoringApi";

const envelope = <T,>(data: T, over: Record<string, unknown> = {}) => ({
  data,
  source: "prometheus",
  status: "CONNECTED",
  collectedAt: "2026-12-03T10:00:00Z",
  lastSuccessfulAt: "2026-12-03T10:00:00Z",
  isStale: false,
  dataCoverage: 1,
  warnings: [],
  errorCode: null,
  ...over,
});

beforeEach(() => {
  get.mockReset();
  post.mockReset();
  put.mockReset();
  del.mockReset();
});

describe("monitoringApi gateway-only client", () => {
  it("keeps demo history and every simulated mutation on the selected database scenario", async () => {
    get.mockResolvedValue(envelope({}));
    post.mockResolvedValue(envelope({}));
    const demo = createMonitoringApi("degraded");
    await demo.getUptime("30d");
    expect(get).toHaveBeenLastCalledWith("/admin/monitoring/uptime?demoScenario=degraded", {
      params: { range: "30d" }, signal: undefined,
    });
    await demo.testAlertChannel("email");
    expect(post).toHaveBeenLastCalledWith("/admin/monitoring/alert-channels/test?demoScenario=degraded", { channelId: "email" });
    await monitoringApi.getOverview();
    expect(get).toHaveBeenLastCalledWith("/admin/monitoring/overview", { signal: undefined });
  });

  it("routes all monitoring reads and mutations through /admin/monitoring/*", async () => {
    get.mockResolvedValue(envelope({}));
    post.mockResolvedValue(envelope({}));
    put.mockResolvedValue(envelope([]));
    del.mockResolvedValue(undefined);

    await monitoringApi.getOverview();
    expect(get).toHaveBeenLastCalledWith("/admin/monitoring/overview", { signal: undefined });

    await monitoringApi.getUptime("7d");
    expect(get).toHaveBeenLastCalledWith("/admin/monitoring/uptime", { params: { range: "7d" }, signal: undefined });

    await monitoringApi.getServices();
    expect(get).toHaveBeenLastCalledWith("/admin/monitoring/services", { signal: undefined });

    await monitoringApi.getServiceMetrics("booking-service", "24h");
    expect(get).toHaveBeenLastCalledWith("/admin/monitoring/services/booking-service/metrics", {
      params: { range: "24h" },
      signal: undefined,
    });

    await monitoringApi.getPerformance({ serviceId: "ALL", range: "6h" });
    expect(get).toHaveBeenLastCalledWith("/admin/monitoring/performance", {
      params: { range: "6h" },
      signal: undefined,
    });

    await monitoringApi.getPerformance({
      serviceId: "api-gateway",
      range: "24h",
      start: "2026-12-03T10:00:00.000Z",
      end: "2026-12-03T12:00:00.000Z",
    });
    expect(get).toHaveBeenLastCalledWith("/admin/monitoring/performance", {
      params: {
        range: "24h",
        serviceId: "api-gateway",
        start: "2026-12-03T10:00:00.000Z",
        end: "2026-12-03T12:00:00.000Z",
      },
      signal: undefined,
    });

    await monitoringApi.getLogs({ serviceId: "api-gateway", level: "ERROR", query: "503", limit: 50 });
    expect(get).toHaveBeenLastCalledWith("/admin/monitoring/logs", {
      params: { serviceId: "api-gateway", level: "ERROR", query: "503", limit: 50 },
      signal: undefined,
    });

    await monitoringApi.getCorrelatedLogs("corr-123");
    expect(get).toHaveBeenLastCalledWith("/admin/monitoring/logs/correlation/corr-123", { signal: undefined });

    await monitoringApi.checkSslDomain("haloticket.duckdns.org");
    expect(post).toHaveBeenLastCalledWith(
      "/admin/monitoring/ssl/check",
      { domain: "haloticket.duckdns.org" },
      { signal: undefined },
    );

    await monitoringApi.acknowledgeAlert("al-1");
    expect(post).toHaveBeenLastCalledWith("/admin/monitoring/alerts/al-1/acknowledge", {});

    await monitoringApi.updateAlertChannels([
      { id: "ch-1", type: "EMAIL", label: "Ops", recipients: ["ops@haloticket.vn"], enabled: true },
    ]);
    expect(put).toHaveBeenLastCalledWith("/admin/monitoring/alert-channels", {
      channels: [{ id: "ch-1", type: "EMAIL", label: "Ops", recipients: ["ops@haloticket.vn"], enabled: true }],
    });

    await monitoringApi.testAlertChannel("ch-1");
    expect(post).toHaveBeenLastCalledWith("/admin/monitoring/alert-channels/test", { channelId: "ch-1" });

    await monitoringApi.deleteAlertRule("rule-9");
    expect(del).toHaveBeenLastCalledWith("/admin/monitoring/alert-rules/rule-9");
  });

  it("exports CSV via /admin/monitoring/logs/export with blob responseType", async () => {
    const csvBlob = new Blob(["timestamp,message\n"], { type: "text/csv" });
    get.mockResolvedValueOnce(csvBlob);
    const result = await monitoringApi.exportLogsCsv({ level: "ERROR", serviceId: "ALL", range: "24h" });
    expect(result).toBe(csvBlob);
    expect(get).toHaveBeenCalledWith("/admin/monitoring/logs/export", {
      params: { level: "ERROR", range: "24h" },
      responseType: "blob",
      signal: undefined,
    });
  });

  it("rejects invalid envelopes instead of fabricating data", () => {
    expect(() => assertEnvelope(null)).toThrow();
    expect(() => assertEnvelope({})).toThrow();
    expect(assertEnvelope(envelope(null, { status: "DISCONNECTED" })).data).toBeNull();
  });

  it("classifies 401, 403, 422 DOMAIN_NOT_ALLOWED, 429 and 503 accurately", () => {
    expect(resolveMonitoringError({ response: { status: 401, data: {} } }).kind).toBe("unauthorized");
    expect(resolveMonitoringError({ response: { status: 403, data: {} } }).kind).toBe("forbidden");
    expect(
      resolveMonitoringError({
        response: { status: 422, data: { detail: { code: "DOMAIN_NOT_ALLOWED" } } },
      }).kind,
    ).toBe("domain_not_allowed");
    expect(resolveMonitoringError({ response: { status: 429, data: {} } }).kind).toBe("rate_limited");
    expect(
      resolveMonitoringError({
        response: { status: 422, data: { detail: { code: "INVALID_METRIC_RANGE" } } },
      }),
    ).toEqual({ kind: "invalid_input", status: 422, code: "INVALID_METRIC_RANGE", retryable: false });
    expect(resolveMonitoringError({ response: { status: 503, data: {} } }).kind).toBe("unavailable");
  });

  it("sanitizes Grafana URLs and masks leaked tokens in logs", () => {
    expect(sanitizeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeHttpUrl("ftp://grafana.local")).toBeNull();
    expect(sanitizeHttpUrl("https://grafana.haloticket.vn/")).toBe("https://grafana.haloticket.vn/");

    const masked = maskSensitiveLogText(
      "Authorization: Bearer abcdef1234567890 token=mysecret123 jwt=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig12345",
    );
    expect(masked).not.toContain("abcdef1234567890");
    expect(masked).not.toContain("mysecret123");
    expect(masked).not.toContain("eyJhbGciOiJIUzI1NiJ9");
  });
});
