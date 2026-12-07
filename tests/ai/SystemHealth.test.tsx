// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockMonitoringApi = {
  getControl: vi.fn(),
  setEnabled: vi.fn(),
  restartService: vi.fn(),
  setServicePower: vi.fn(),
  getOverview: vi.fn(),
  getUptime: vi.fn(),
  getServices: vi.fn(),
  getService: vi.fn(),
  getServiceMetrics: vi.fn(),
  getServiceHistory: vi.fn(),
  getPerformance: vi.fn(),
  getLogs: vi.fn(),
  getLogStatistics: vi.fn(),
  getCorrelatedLogs: vi.fn(),
  exportLogsCsv: vi.fn(),
  getSslCertificates: vi.fn(),
  getSslHistory: vi.fn(),
  checkSslDomain: vi.fn(),
  getAlerts: vi.fn(),
  getAlertsHistory: vi.fn(),
  acknowledgeAlert: vi.fn(),
  getAlertRules: vi.fn(),
  createAlertRule: vi.fn(),
  updateAlertRule: vi.fn(),
  deleteAlertRule: vi.fn(),
  getAlertChannels: vi.fn(),
  updateAlertChannels: vi.fn(),
  testAlertChannel: vi.fn(),
  getAlertDeliveries: vi.fn(),
};

const toastSuccess = vi.fn();
const toastError = vi.fn();
const toastInfo = vi.fn();
const toastWarning = vi.fn();

vi.mock("@/services/monitoringApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/monitoringApi")>("@/services/monitoringApi");
  return {
    ...actual,
    monitoringApi: {
      getDemoAvailability: async () => ({ enabled: false, scenarios: [] }),
      getControl: (...a: unknown[]) => mockMonitoringApi.getControl(...a),
      setEnabled: (...a: unknown[]) => mockMonitoringApi.setEnabled(...a),
      restartService: (...a: unknown[]) => mockMonitoringApi.restartService(...a),
      setServicePower: (...a: unknown[]) => mockMonitoringApi.setServicePower(...a),
      refresh: async () => ({ refreshed: true }),
      getOverview: (...a: unknown[]) => mockMonitoringApi.getOverview(...a),
      getUptime: (...a: unknown[]) => mockMonitoringApi.getUptime(...a),
      getServices: (...a: unknown[]) => mockMonitoringApi.getServices(...a),
      getService: (...a: unknown[]) => mockMonitoringApi.getService(...a),
      getServiceMetrics: (...a: unknown[]) => mockMonitoringApi.getServiceMetrics(...a),
      getServiceHistory: (...a: unknown[]) => mockMonitoringApi.getServiceHistory(...a),
      getPerformance: (...a: unknown[]) => mockMonitoringApi.getPerformance(...a),
      getLogs: (...a: unknown[]) => mockMonitoringApi.getLogs(...a),
      getLogStatistics: (...a: unknown[]) => mockMonitoringApi.getLogStatistics(...a),
      getCorrelatedLogs: (...a: unknown[]) => mockMonitoringApi.getCorrelatedLogs(...a),
      exportLogsCsv: (...a: unknown[]) => mockMonitoringApi.exportLogsCsv(...a),
      getSslCertificates: (...a: unknown[]) => mockMonitoringApi.getSslCertificates(...a),
      getSslHistory: (...a: unknown[]) => mockMonitoringApi.getSslHistory(...a),
      checkSslDomain: (...a: unknown[]) => mockMonitoringApi.checkSslDomain(...a),
      getAlerts: (...a: unknown[]) => mockMonitoringApi.getAlerts(...a),
      getAlertsHistory: (...a: unknown[]) => mockMonitoringApi.getAlertsHistory(...a),
      acknowledgeAlert: (...a: unknown[]) => mockMonitoringApi.acknowledgeAlert(...a),
      getAlertRules: (...a: unknown[]) => mockMonitoringApi.getAlertRules(...a),
      createAlertRule: (...a: unknown[]) => mockMonitoringApi.createAlertRule(...a),
      updateAlertRule: (...a: unknown[]) => mockMonitoringApi.updateAlertRule(...a),
      deleteAlertRule: (...a: unknown[]) => mockMonitoringApi.deleteAlertRule(...a),
      getAlertChannels: (...a: unknown[]) => mockMonitoringApi.getAlertChannels(...a),
      updateAlertChannels: (...a: unknown[]) => mockMonitoringApi.updateAlertChannels(...a),
      testAlertChannel: (...a: unknown[]) => mockMonitoringApi.testAlertChannel(...a),
      getAlertDeliveries: (...a: unknown[]) => mockMonitoringApi.getAlertDeliveries(...a),
    },
  };
});

vi.mock("sonner", () => ({
  toast: {
    success: (...a: unknown[]) => toastSuccess(...a),
    error: (...a: unknown[]) => toastError(...a),
    info: (...a: unknown[]) => toastInfo(...a),
    warning: (...a: unknown[]) => toastWarning(...a),
  },
}));

vi.mock("@/features/admin/monitoring/AdminAuditLogs", () => ({
  AdminAuditLogs: () => <div data-testid="legacy-audit-logs">Legacy Audit Logs</div>,
}));

vi.mock("@/config", async () => {
  const actual = await vi.importActual<typeof import("@/config")>("@/config");
  return {
    ...actual,
    CONFIG: {
      ...actual.CONFIG,
      GRAFANA_URL: "https://grafana.env.local/",
    },
  };
});

import "@/i18n";
import { setLanguage } from "@/i18n";
import { SystemHealth } from "@/features/admin/SystemHealth";

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;

const env = <T,>(data: T, over: Record<string, unknown> = {}) => ({
  data,
  source: "prometheus",
  status: "CONNECTED",
  collectedAt: "2026-12-03T16:52:17Z",
  lastSuccessfulAt: "2026-12-03T16:52:17Z",
  isStale: false,
  dataCoverage: 1,
  warnings: [],
  errorCode: null,
  ...over,
});

const servicesData = () => [
  {
    id: "api-gateway",
    name: "api-gateway",
    kind: "gateway",
    status: "UP",
    eurekaStatus: "REGISTERED",
    scrapeStatus: "UP",
    endpointStatus: "UP",
    port: 8888,
    instance: "api-gateway:8888",
    cpuPct: 6.2,
    memoryBytes: 536870912,
    latencyMs: 22,
    uptimeSeconds: 7200,
    updatedAt: "2026-12-03T16:52:11Z",
  },
  {
    id: "ai-assistant-service",
    name: "ai-assistant-service",
    kind: "service",
    status: "DEGRADED",
    eurekaStatus: "NOT_REGISTERED",
    scrapeStatus: "UP",
    endpointStatus: "UP",
    port: 8089,
    instance: "ai-assistant-service:8089",
    cpuPct: 3.1,
    memoryBytes: 402653184,
    latencyMs: 503,
    uptimeSeconds: 3600,
    updatedAt: "2026-12-03T16:52:10Z",
  },
  {
    id: "postgres",
    name: "postgres",
    kind: "database",
    status: "UP",
    eurekaStatus: "NOT_APPLICABLE",
    scrapeStatus: "UP",
    endpointStatus: "UP",
    port: 5432,
    instance: "postgres:5432",
    cpuPct: 7.9,
    memoryBytes: 2576980377,
    latencyMs: 5,
    uptimeSeconds: 86400,
    updatedAt: "2026-12-03T16:52:14Z",
  },
];

const overviewData = (over: Record<string, unknown> = {}) => ({
  health: "DEGRADED",
  servicesTotal: 3,
  servicesUp: 2,
  servicesDown: 0,
  servicesDegraded: 1,
  avgLatencyMs: 176,
  avgCpuPct: 5.7,
  uptimePct: null,
  sslValid: 2,
  errorCount: 3,
  alertsOpen: 1,
  services: servicesData(),
  observability: [
    { id: "prometheus", name: "Prometheus", status: "CONNECTED", checkedAt: "2026-12-03T16:52:15Z" },
    { id: "loki", name: "Loki", status: "CONNECTED", checkedAt: "2026-12-03T16:52:15Z" },
    { id: "grafana", name: "Grafana", status: "CONNECTED", checkedAt: "2026-12-03T16:52:15Z" },
  ],
  alerts: [
    {
      id: "al-1",
      name: "CPU booking-service > 85%",
      serviceId: "booking-service",
      severity: "HIGH",
      status: "FIRING",
      message: "CPU 92%",
      value: 92,
      startedAt: "2026-12-03T16:40:00Z",
      updatedAt: "2026-12-03T16:52:00Z",
      acknowledgedAt: null,
    },
  ],
  grafanaUrl: "https://grafana.haloticket.vn",
  ...over,
});

function setupDefaultMocks() {
  mockMonitoringApi.getControl.mockResolvedValue({ enabled: true, canChange: true, restart: { available: false, serviceIds: [] } });
  mockMonitoringApi.getOverview.mockResolvedValue(env(overviewData()));
  mockMonitoringApi.getUptime.mockResolvedValue(
    env({
      uptimePct: 99.5,
      coverage: 0.75,
      series: [
        { timestamp: "2026-12-03T15:00:00Z", uptimePct: 100, latencyMs: 24 },
        { timestamp: "2026-12-03T16:00:00Z", uptimePct: null, latencyMs: null },
        { timestamp: "2026-12-03T17:00:00Z", uptimePct: 99.5, latencyMs: 28 },
      ],
    }, { status: "PARTIAL_DATA", dataCoverage: 0.75 }),
  );
  mockMonitoringApi.getServices.mockResolvedValue(env(servicesData()));
  mockMonitoringApi.getService.mockImplementation(async (id: string) =>
    env(servicesData().find((s) => s.id === id) ?? servicesData()[0]),
  );
  mockMonitoringApi.getServiceMetrics.mockResolvedValue(
    env({
      requestRatePerMinute: 42.5,
      errorRatePct: 0.4,
      avgLatencyMs: 32,
      p50LatencyMs: 25,
      p95LatencyMs: 95,
      p99LatencyMs: 140,
      jvmHeapPct: 48,
      series: [],
      resources: [],
      jvm: null,
      endpoints: [],
    }),
  );
  mockMonitoringApi.getServiceHistory.mockResolvedValue(env({ uptimePct: 99.9, coverage: 1, series: [] }));
  mockMonitoringApi.getPerformance.mockResolvedValue(
    env({
      requestRatePerMinute: 128,
      errorRatePct: 1.8,
      avgLatencyMs: 96,
      p50LatencyMs: 82,
      p95LatencyMs: 180,
      p99LatencyMs: 320,
      jvmHeapPct: 62,
      series: [
        {
          timestamp: "2026-12-03T15:00:00Z",
          requestRatePerMinute: 120,
          errorRatePct: 1.5,
          avgLatencyMs: 90,
          p50LatencyMs: 78,
          p95LatencyMs: 170,
          p99LatencyMs: 300,
          jvmHeapPct: 60,
        },
        {
          timestamp: "2026-12-03T16:00:00Z",
          requestRatePerMinute: 128,
          errorRatePct: 1.8,
          avgLatencyMs: 96,
          p50LatencyMs: 82,
          p95LatencyMs: 180,
          p99LatencyMs: 320,
          jvmHeapPct: 62,
        },
      ],
      resources: servicesData(),
      jvm: {
        heapUsedBytes: 3994319585,
        heapMaxBytes: 6442450944,
        nonHeapUsedBytes: 469762048,
        threadCount: 1428,
        gcCount: 324,
      },
      endpoints: [
        {
          serviceId: "booking-service",
          method: "GET",
          endpoint: "/api/v1/bookings",
          requestCount: 410,
          p95LatencyMs: 540,
          errorRatePct: 2.8,
        },
      ],
    }),
  );
  mockMonitoringApi.getLogs.mockResolvedValue(
    env({
      entries: [
        {
          id: "log-1",
          timestamp: "2026-12-03T16:50:24Z",
          service: "api-gateway",
          level: "ERROR",
          correlationId: "corr-999",
          requestId: "req-111",
          message: "Upstream error Authorization: Bearer secretToken123456",
          source: "application",
          endpoint: "/api/v1/bookings",
          method: "POST",
          httpStatus: 503,
          logger: "GatewayFilter",
          operator: null,
          ipAddress: "10.20.31.45",
          raw: { message: "Bearer secretToken123456" },
        },
      ],
      nextCursor: null,
    }, { source: "loki" }),
  );
  mockMonitoringApi.getLogStatistics.mockResolvedValue(
    env({ total: 386, levels: { INFO: 320, WARN: 18, ERROR: 6, AUDIT: 42 } }, { source: "loki" }),
  );
  mockMonitoringApi.getCorrelatedLogs.mockResolvedValue(env({ entries: [], nextCursor: null }, { source: "loki" }));
  mockMonitoringApi.exportLogsCsv.mockResolvedValue(new Blob(["id,message\n"], { type: "text/csv" }));
  mockMonitoringApi.getSslCertificates.mockResolvedValue(
    env([
      {
        domain: "haloticket.duckdns.org",
        status: "ACTIVE_VALID",
        issuer: "Let's Encrypt",
        protocol: "TLSv1.3",
        issuedAt: "2026-11-12T00:00:00Z",
        expiresAt: "2027-02-10T00:00:00Z",
        daysRemaining: 69,
        checkedAt: "2026-12-03T16:52:11Z",
      },
    ], { source: "blackbox-exporter" }),
  );
  mockMonitoringApi.getSslHistory.mockResolvedValue(env([], { source: "blackbox-exporter" }));
  mockMonitoringApi.getAlerts.mockResolvedValue(
    env(
      [
        { ...overviewData().alerts[0], canAcknowledge: true },
        {
          id: "al-grafana-pending",
          name: "P95 Latency Pending",
          serviceId: "api-gateway",
          severity: "warning",
          status: "PENDING",
          message: "Evaluating in Grafana",
          value: 420,
          startedAt: "2026-12-03T16:50:00Z",
          updatedAt: "2026-12-03T16:52:00Z",
          acknowledgedAt: null,
          canAcknowledge: false,
        },
      ],
      { source: "grafana" },
    ),
  );
  mockMonitoringApi.getAlertsHistory.mockResolvedValue(env([], { source: "grafana" }));
  mockMonitoringApi.acknowledgeAlert.mockResolvedValue(
    env({ ...overviewData().alerts[0], acknowledgedAt: "2026-12-03T16:55:00Z" }),
  );
  mockMonitoringApi.getAlertRules.mockResolvedValue(
    env([
      {
        id: "rule-prov",
        name: "Service DOWN",
        signal: "SERVICE_DOWN",
        serviceId: null,
        threshold: 1,
        durationSeconds: 60,
        intervalSeconds: 30,
        cooldownSeconds: 300,
        severity: "CRITICAL",
        enabled: true,
        managed: true,
        channelIds: ["ch-email"],
      },
      {
        id: "rule-admin",
        name: "Custom CPU",
        signal: "CPU_HIGH",
        serviceId: "booking-service",
        threshold: 85,
        durationSeconds: 300,
        intervalSeconds: 60,
        cooldownSeconds: 300,
        severity: "HIGH",
        enabled: true,
        managed: false,
        channelIds: ["ch-email"],
      },
    ], { source: "grafana" }),
  );
  mockMonitoringApi.getAlertChannels.mockResolvedValue(
    env([
      { id: "ch-email", type: "EMAIL", label: "Ops Email", recipients: ["ops@haloticket.vn"], enabled: true, status: "CONNECTED" },
      { id: "ch-zalo", type: "ZALO", label: "Zalo OA", recipients: [], enabled: false, status: "NOT_CONFIGURED" },
    ], { source: "notification" }),
  );
  mockMonitoringApi.updateAlertChannels.mockResolvedValue(
    env([
      { id: "ch-email", type: "EMAIL", label: "Ops Email", recipients: ["noc@haloticket.vn"], enabled: true, status: "CONNECTED" },
      { id: "ch-zalo", type: "ZALO", label: "Zalo OA", recipients: [], enabled: false, status: "NOT_CONFIGURED" },
    ], { source: "notification" }),
  );
  mockMonitoringApi.testAlertChannel.mockResolvedValue(
    env({
      id: "del-test",
      channelId: "ch-email",
      channelType: "EMAIL",
      status: "ACCEPTED",
      message: "Accepted by SMTP relay",
      createdAt: "2026-12-03T16:56:00Z",
      updatedAt: "2026-12-03T16:56:00Z",
    }),
  );
  mockMonitoringApi.getAlertDeliveries.mockResolvedValue(
    env([
      {
        id: "del-1",
        channelId: "ch-email",
        channelType: "EMAIL",
        status: "DELIVERED",
        message: "Alert delivered",
        createdAt: "2026-12-03T16:50:21Z",
        updatedAt: "2026-12-03T16:50:22Z",
      },
    ]),
  );
}

beforeEach(async () => {
  localStorage.clear();
  Object.values(mockMonitoringApi).forEach((fn) => fn.mockReset());
  toastSuccess.mockReset();
  toastError.mockReset();
  toastInfo.mockReset();
  toastWarning.mockReset();
  await setLanguage("vi");
  setupDefaultMocks();
});

afterEach(() => {
  cleanup();
});

describe("SystemHealth PLG 6-Tab Monitoring", () => {
  it("counts affected tabs without flagging log errors when Loki alone is disconnected", async () => {
    mockMonitoringApi.getOverview.mockResolvedValue(env(overviewData({
      servicesDown: 1,
      servicesDegraded: 0,
      services: [{ ...servicesData()[0], id: "loki", status: "DOWN" }],
      observability: [{ id: "loki", status: "DISCONNECTED" }],
      errorCount: 0,
    })));
    mockMonitoringApi.getSslCertificates.mockResolvedValue(env([
      { domain: "expired.example", status: "EXPIRED", daysRemaining: -1 },
    ]));
    render(<SystemHealth />);

    const services = screen.getByRole("tab", { name: "Dịch vụ" });
    expect(await within(services).findByText("1")).toBeTruthy();
    expect(within(screen.getByRole("tab", { name: "Nhật ký" })).queryByLabelText(/Có lỗi trong nhật ký/)).toBeNull();
    expect(within(screen.getByRole("tab", { name: "Cảnh báo" })).getByText("1")).toBeTruthy();
    expect(await within(screen.getByRole("tab", { name: "SSL/TLS" })).findByText("1")).toBeTruthy();
    expect(within(screen.getByRole("tab", { name: "Hiệu năng" })).queryByText(/\d/)).toBeNull();
  });

  it("explains why the restart button for a stopped service is locked", async () => {
    const loki = { ...servicesData()[0], id: "loki", name: "loki", status: "DOWN" };
    mockMonitoringApi.getServices.mockResolvedValue(env([loki]));
    mockMonitoringApi.getService.mockResolvedValue(env(loki));
    mockMonitoringApi.getControl.mockResolvedValue({
      enabled: true, canChange: true, restart: { available: false, serviceIds: [], supportedServiceIds: ["loki"] },
    });
    render(<MemoryRouter initialEntries={["/admin/monitoring?tab=services&service=loki"]}>
      <SystemHealth />
    </MemoryRouter>);

    const restart = await screen.findByRole("button", { name: "Khởi động lại" }) as HTMLButtonElement;
    expect(restart.disabled).toBe(true);
    expect(screen.getByText("Runner trên máy chủ chưa nhận lệnh cho dịch vụ này.")).toBeTruthy();
  });

  it("pauses and restores monitoring using the server control state", async () => {
    let enabled = true;
    const controlState = () => ({ enabled, canChange: true, restart: { available: false, serviceIds: [] } });
    mockMonitoringApi.getControl.mockImplementation(async () => controlState());
    mockMonitoringApi.setEnabled.mockImplementation(async (nextEnabled: boolean) => {
      enabled = nextEnabled;
      return controlState();
    });
    render(<MemoryRouter initialEntries={["/admin/monitoring?tab=overview"]}><SystemHealth /></MemoryRouter>);

    const control = await screen.findByRole("switch", { name: "Bật giám sát hệ thống" });
    fireEvent.click(control);
    const dialog = await screen.findByRole("alertdialog", { name: "Tắt giám sát hệ thống?" });
    expect(within(dialog).getByText(/Admin sẽ ngừng cập nhật dữ liệu mới/)).toBeTruthy();
    expect(mockMonitoringApi.setEnabled).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Tắt giám sát" }));
    await screen.findByText("Giám sát đã tắt");
    expect(mockMonitoringApi.setEnabled).toHaveBeenCalledWith(false);
    expect(screen.getByText("Bạn đang xem dữ liệu đã lưu.")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Nhật ký" }));
    await screen.findByRole("button", { name: "corr-999" });
    const realtime = screen.getByRole<HTMLButtonElement>("switch", { name: "Realtime" });
    expect(realtime.disabled).toBe(true);

    fireEvent.click(control);
    await screen.findByText("Đang bật");
    expect(mockMonitoringApi.setEnabled).toHaveBeenCalledWith(true);
  });

  it("requires confirmation before requesting a restart of the selected service", async () => {
    const loki = { ...servicesData()[0], id: "loki", name: "loki", status: "DOWN" };
    mockMonitoringApi.getServices.mockResolvedValue(env([loki]));
    mockMonitoringApi.getService.mockResolvedValue(env(loki));
    mockMonitoringApi.getControl.mockResolvedValue({
      enabled: true, canChange: true, restart: { available: true, serviceIds: ["loki"] },
    });
    mockMonitoringApi.restartService.mockResolvedValue({
      id: "restart-1", serviceId: "loki", status: "SUCCEEDED",
    });
    render(<MemoryRouter initialEntries={["/admin/monitoring?tab=services&service=loki"]}>
      <SystemHealth />
    </MemoryRouter>);

    fireEvent.click(await screen.findByRole("button", { name: "Khởi động lại" }));
    expect(mockMonitoringApi.restartService).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Khởi động lại" }));
    await screen.findByText(/Đã khởi động lại/);
    expect(mockMonitoringApi.restartService).toHaveBeenCalledWith("loki");
  });

  it("offers stop and restart for Loki and confirms a stop request", async () => {
    const loki = { ...servicesData()[0], id: "loki", name: "loki", status: "DOWN" };
    mockMonitoringApi.getServices.mockResolvedValue(env([loki]));
    mockMonitoringApi.getService.mockResolvedValue(env(loki));
    mockMonitoringApi.getControl.mockResolvedValue({
      enabled: true, canChange: true,
      restart: { available: true, serviceIds: ["loki"] },
      power: { serviceIds: ["loki"], supportedServiceIds: ["loki"] },
    });
    mockMonitoringApi.setServicePower.mockImplementation(async (_service: string, action: string) => ({
      id: action, serviceId: "loki", action, status: "SUCCEEDED",
    }));
    render(<MemoryRouter initialEntries={["/admin/monitoring?tab=services&service=loki"]}>
      <SystemHealth />
    </MemoryRouter>);

    const stop = await screen.findByRole("button", { name: "Tắt dịch vụ" });
    expect(screen.getByRole("button", { name: "Khởi động lại" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Bật dịch vụ" })).toBeNull();
    fireEvent.click(stop);
    const dialog = screen.getByRole("alertdialog");
    expect(mockMonitoringApi.setServicePower).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Tắt dịch vụ" }));
    await screen.findByText("Đã tắt dịch vụ");
    expect(mockMonitoringApi.setServicePower).toHaveBeenLastCalledWith("loki", "stop");

  });

  it("renders Overview with real metrics, partial coverage, and keeps independent Grafana link during gateway 503 failure", async () => {
    render(
      <MemoryRouter initialEntries={["/admin/monitoring"]}>
        <SystemHealth />
      </MemoryRouter>,
    );

    await screen.findByText("2 / 3");
    expect(screen.getByText("Hệ thống cần chú ý / dữ liệu chưa đầy đủ")).toBeTruthy();
    expect(screen.queryByText("Hệ thống hoạt động ổn định")).toBeNull();
    expect(screen.getByText("Chờ thu thập lịch sử thực tế")).toBeTruthy();

    const grafanaLinks = screen.getAllByRole("link", { name: /Mở Grafana/ });
    expect(grafanaLinks[0].getAttribute("href")).toBe("https://grafana.haloticket.vn/");

    // Mô phỏng Gateway trả 503 và kiểm tra liên kết Grafana dự phòng từ CONFIG.GRAFANA_URL.
    mockMonitoringApi.getOverview.mockRejectedValueOnce({ response: { status: 503, data: {} } });
    fireEvent.click(screen.getByRole("button", { name: /Kiểm tra ngay/ }));

    await screen.findByText("Không thể kết nối tới API giám sát qua Gateway.");
    const fallbackLinks = screen.getAllByRole("link", { name: /Mở Grafana/ });
    expect(fallbackLinks[0].getAttribute("href")).toBe("https://grafana.env.local/");
  });

  it("requests 30-day history through the API without a client-side preview", async () => {
    render(
      <MemoryRouter initialEntries={["/admin/monitoring"]}>
        <SystemHealth />
      </MemoryRouter>,
    );

    const range = await screen.findByRole("button", { name: "30 ngày" });
    expect(screen.queryByRole("button", { name: "Xem mẫu 30 ngày" })).toBeNull();
    fireEvent.click(range);
    expect(range.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Chờ thu thập lịch sử thực tế")).toBeTruthy();
    await waitFor(() => expect(mockMonitoringApi.getUptime).toHaveBeenCalledWith("30d", expect.any(AbortSignal)));
  });

  it("handles 403 Forbidden and STALE_DATA honestly without fake fallback values", async () => {
    mockMonitoringApi.getOverview.mockRejectedValueOnce({ response: { status: 403, data: {} } });
    render(
      <MemoryRouter initialEntries={["/admin/monitoring"]}>
        <SystemHealth />
      </MemoryRouter>,
    );
    await screen.findByText("Bạn không có quyền truy cập dữ liệu giám sát này.");
    expect(screen.queryByText("13 / 13")).toBeNull();

    cleanup();
    mockMonitoringApi.getOverview.mockResolvedValueOnce(
      env(overviewData({ health: "HEALTHY", servicesDegraded: 0 }), {
        status: "STALE_DATA",
        isStale: true,
        lastSuccessfulAt: "2026-12-03T16:40:00Z",
      }),
    );
    render(
      <MemoryRouter initialEntries={["/admin/monitoring"]}>
        <SystemHealth />
      </MemoryRouter>,
    );
    await screen.findByText(/Dữ liệu chưa được cập nhật/);
  });

  it("shows Services inventory with Eureka NOT_APPLICABLE as 'Không áp dụng' and navigates to Performance", async () => {
    render(
      <MemoryRouter initialEntries={["/admin/monitoring?tab=services"]}>
        <SystemHealth />
      </MemoryRouter>,
    );

    await screen.findAllByText("postgres");
    expect(screen.getByText("Không áp dụng")).toBeTruthy();

    // Chọn ai-assistant-service rồi chuyển sang tab Hiệu năng.
    fireEvent.click(screen.getAllByText("ai-assistant-service")[0]);
    await waitFor(() => expect(mockMonitoringApi.getService).toHaveBeenCalledWith("ai-assistant-service", expect.anything()));
    fireEvent.click(screen.getByRole("button", { name: /Xem hiệu năng/ }));

    await waitFor(() =>
      expect(mockMonitoringApi.getPerformance).toHaveBeenCalledWith(
        { serviceId: "ai-assistant-service", range: "24h" },
        expect.anything(),
      ),
    );
    expect(await screen.findByText("Không áp dụng JVM metrics")).toBeTruthy();
  });

  it("masks tokens in Logs, queries Correlation ID, exports CSV, and supports Audit mode", async () => {
    const createObjectUrl = vi.fn(() => "blob:csv");
    const revokeObjectUrl = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjectUrl, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectUrl, configurable: true });

    render(
      <MemoryRouter initialEntries={["/admin/monitoring?tab=logs"]}>
        <SystemHealth />
      </MemoryRouter>,
    );

    const maskedRows = await screen.findAllByText(/Bearer \[token\]/);
    expect(maskedRows.length).toBeGreaterThan(0);
    expect(screen.queryByText(/secretToken123456/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "corr-999" }));
    await waitFor(() => expect(mockMonitoringApi.getCorrelatedLogs).toHaveBeenCalledWith("corr-999"));

    fireEvent.click(screen.getByRole("button", { name: /Tải CSV/ }));
    await waitFor(() => expect(mockMonitoringApi.exportLogsCsv).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: /Nhật ký kiểm toán \(Audit\)/ }));
    await screen.findByTestId("legacy-audit-logs");
  });

  it("handles SSL allowlist rejection 422 DOMAIN_NOT_ALLOWED", async () => {
    mockMonitoringApi.checkSslDomain.mockRejectedValueOnce({
      response: { status: 422, data: { detail: { code: "DOMAIN_NOT_ALLOWED" } } },
    });

    render(
      <MemoryRouter initialEntries={["/admin/monitoring?tab=ssl"]}>
        <SystemHealth />
      </MemoryRouter>,
    );

    await screen.findByText("haloticket.duckdns.org");
    const input = screen.getByPlaceholderText(/Nhập domain cần kiểm tra/);
    fireEvent.change(input, { target: { value: "evil.internal" } });
    fireEvent.click(screen.getByRole("button", { name: /Kiểm tra SSL/ }));

    await screen.findByText("Domain không nằm trong whitelist");
    expect(screen.getByText("DOMAIN_NOT_ALLOWED")).toBeTruthy();
  });

  it("protects managed alert rules, acknowledges alerts, saves channels via backend and distinguishes test delivery statuses", async () => {
    render(
      <MemoryRouter initialEntries={["/admin/monitoring?tab=alerts"]}>
        <SystemHealth />
      </MemoryRouter>,
    );

    await screen.findByText("Service DOWN");
    // Vô hiệu hóa nút sửa và xóa đối với quy tắc do hệ thống quản lý.
    const editManaged = screen.getByRole("button", { name: /Chỉnh sửa Service DOWN/ }) as HTMLButtonElement;
    const deleteManaged = screen.getByRole("button", { name: /Xóa Service DOWN/ }) as HTMLButtonElement;
    expect(editManaged.disabled).toBe(true);
    expect(deleteManaged.disabled).toBe(true);

    // Cảnh báo chỉ có trên Grafana (canAcknowledge: false) hiện trạng thái PENDING và khóa nút xác nhận.
    expect(screen.getByText("PENDING")).toBeTruthy();
    const ackPendingBtn = screen.getByRole("button", { name: "Tiếp nhận P95 Latency Pending" }) as HTMLButtonElement;
    expect(ackPendingBtn.disabled).toBe(true);
    fireEvent.click(ackPendingBtn);
    expect(mockMonitoringApi.acknowledgeAlert).not.toHaveBeenCalled();

    // Xác nhận cảnh báo đang phát mà vẫn giữ nguyên trạng thái đánh giá của Grafana.
    fireEvent.click(screen.getByRole("button", { name: "Tiếp nhận CPU booking-service > 85%" }));
    await waitFor(() => expect(mockMonitoringApi.acknowledgeAlert).toHaveBeenCalledWith("al-1"));

    // Tạo quy tắc quản trị với loại tín hiệu và chu kỳ đánh giá có sẵn, mức độ viết thường.
    fireEvent.click(screen.getByRole("button", { name: /Thêm quy tắc/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "60s" })).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Tên quy tắc"), { target: { value: "High 5xx" } });
    mockMonitoringApi.createAlertRule.mockResolvedValueOnce(env({}));
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu quy tắc" }));
    await waitFor(() =>
      expect(mockMonitoringApi.createAlertRule).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "High 5xx",
          intervalSeconds: 60,
          severity: "high",
        }),
      ),
    );

    // Cập nhật danh sách người nhận qua API.
    fireEvent.click(screen.getByRole("button", { name: "Cài đặt kênh" }));
    const recipientInput = screen.getByLabelText("Email nhận cảnh báo");
    fireEvent.change(recipientInput, { target: { value: "noc@haloticket.vn" } });
    fireEvent.click(screen.getByRole("button", { name: /Lưu cấu hình/ }));
    await waitFor(() =>
      expect(mockMonitoringApi.updateAlertChannels).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ id: "ch-email", recipients: ["noc@haloticket.vn"] }),
        ]),
      ),
    );
    expect(localStorage.getItem("haloticket_alert_emails")).toBeNull();

    // Gửi thử hiển thị trạng thái nhà cung cấp đã tiếp nhận yêu cầu.
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Cài đặt kênh nhận cảnh báo" })).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Cài đặt kênh" }));
    fireEvent.click(screen.getByRole("button", { name: /Gửi thử EMAIL/ }));
    await screen.findByText("Provider đã chấp nhận");
  });

  it("supports English i18n and dark class rendering", async () => {
    await setLanguage("en");
    document.documentElement.classList.add("dark");
    render(
      <MemoryRouter initialEntries={["/admin/monitoring"]}>
        <SystemHealth />
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: /System monitoring/i });
    expect(screen.getByRole("tab", { name: "Overview" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Warning|Alerts/i })).toBeTruthy();
    document.documentElement.classList.remove("dark");
  });

  it("validates custom performance range and forwards ISO start/end plus renders Database/Cache and Kafka sections", async () => {
    mockMonitoringApi.getPerformance.mockResolvedValueOnce(
      env({
        requestRatePerMinute: 128,
        errorRatePct: 1.8,
        avgLatencyMs: 96,
        p50LatencyMs: 82,
        p95LatencyMs: 180,
        p99LatencyMs: 320,
        jvmHeapPct: 62,
        series: [],
        resources: servicesData(),
        jvm: null,
        endpoints: [],
        infrastructure: {
          postgresConnections: 14,
          dbPoolActive: 5,
          dbPoolPending: 0,
          redisMemoryBytes: 67108864,
          redisHitRatePct: 97.4,
          mongoOperationsPerSecond: 12.5,
          kafkaMaxConsumerLag: 42,
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/admin/monitoring?tab=performance"]}>
        <SystemHealth />
      </MemoryRouter>,
    );

    await screen.findByText("Database & Cache");
    expect(screen.getByText("14")).toBeTruthy();
    expect(screen.getByText("97.4%")).toBeTruthy();
    expect(screen.getByText("12.5 ops/s")).toBeTruthy();
    expect(screen.getByText("42")).toBeTruthy();

    // Chọn khoảng tùy chỉnh và kiểm tra trường hợp dưới một phút bị từ chối.
    const callsBefore = mockMonitoringApi.getPerformance.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Tùy chỉnh" }));
    fireEvent.change(screen.getByLabelText("Từ"), { target: { value: "2026-12-03T10:00" } });
    fireEvent.change(screen.getByLabelText("Đến"), { target: { value: "2026-12-03T10:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));

    await screen.findByText("Khoảng thời gian tùy chỉnh phải từ 1 phút đến tối đa 30 ngày.");
    expect(mockMonitoringApi.getPerformance.mock.calls.length).toBe(callsBefore);

    // Khoảng hợp lệ gửi mốc đầu và cuối theo ISO, đồng thời hiện trạng thái trống khi exporter thiếu số liệu.
    mockMonitoringApi.getPerformance.mockResolvedValueOnce(
      env({
        requestRatePerMinute: 100,
        errorRatePct: 0.5,
        avgLatencyMs: 50,
        p50LatencyMs: 40,
        p95LatencyMs: 110,
        p99LatencyMs: 190,
        jvmHeapPct: 45,
        series: [],
        resources: [],
        jvm: null,
        endpoints: [],
        infrastructure: {
          postgresConnections: null,
          dbPoolActive: null,
          dbPoolPending: null,
          redisMemoryBytes: null,
          redisHitRatePct: null,
          mongoOperationsPerSecond: null,
          kafkaMaxConsumerLag: null,
        },
      }),
    );

    fireEvent.change(screen.getByLabelText("Đến"), { target: { value: "2026-12-03T12:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));

    await waitFor(() =>
      expect(mockMonitoringApi.getPerformance).toHaveBeenLastCalledWith(
        {
          range: "24h",
          start: new Date("2026-12-03T10:00").toISOString(),
          end: new Date("2026-12-03T12:00").toISOString(),
        },
        expect.anything(),
      ),
    );
    await screen.findByText("Exporter Database/Cache chưa có dữ liệu hoặc chưa được triển khai.");
    await screen.findByText("Kafka exporter chưa có dữ liệu hoặc chưa được triển khai.");
  });
});
