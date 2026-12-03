// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import '@/i18n';
import AdminAiAnalytics from '@/features/admin/AdminAiAnalytics';

const api = vi.hoisted(() => ({
  queries: vi.fn(), query: vi.fn(), analyze: vi.fn(), pins: vi.fn(), attention: vi.fn(),
  analyzeAlerts: vi.fn(), runAction: vi.fn(), actionStatus: vi.fn(),
}));
vi.mock('@/services/adminAnalyticsApi', () => ({ adminAnalyticsApi: api }));

afterEach(cleanup);

it('opens the stored result and switches tabs without re-running the query', async () => {
  const item = { id: 'test-query', question: 'Doanh thu sự kiện', created_at: '2026-12-03T00:00:00Z' };
  api.queries.mockResolvedValue({ queries: [item] });
  api.query.mockResolvedValue({ ...item, result: {
    data: [{ event: 'Mùa đông', revenue: 125 }, ...Array.from({ length: 69 }, (_, index) => ({ event: 'Sự kiện ' + (index + 2), revenue: index + 1 }))],
    generated_sql: 'SELECT 125 AS revenue',
  } });
  api.pins.mockResolvedValue({ pins: [] });
  api.attention.mockResolvedValue({ items: [], sources: {} });
  render(<MemoryRouter><AdminAiAnalytics /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: /^Doanh thu sự kiện/ }));
  fireEvent.click(await screen.findByRole('tab', { name: 'Dữ liệu' }));
  expect(screen.getByText('Mùa đông')).toBeTruthy();
  const table = screen.getByRole('table');
  fireEvent.keyDown(within(table).getAllByRole('separator')[0], { key: 'ArrowRight' });
  expect(table.style.width).toMatch(/px$/);
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  expect(screen.getByText('Sự kiện 11')).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'SQL' }));
  expect(screen.getByRole('button', { name: 'Sao chép SQL' })).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'Dữ liệu' }));
  expect(screen.getByText('Sự kiện 11')).toBeTruthy();
  expect(table.style.width).toMatch(/px$/);
  expect(api.query).toHaveBeenCalledTimes(1);
  expect(api.analyze).not.toHaveBeenCalled();
});

it('waits for admin confirmation and renders the status returned by the action API', async () => {
  const alert = { id: 'STOCK_DISCREPANCY:one', type: 'STOCK_DISCREPANCY', priority: 'HIGH', title: 'Kho lệch',
    evidence: { ticketTypeId: 'one', remaining: 8 }, since: null, link: '/admin/reconciliation?tab=stock' };
  api.queries.mockResolvedValue({ queries: [] });
  api.pins.mockResolvedValue({ pins: [] });
  api.attention.mockResolvedValue({ items: [alert], sources: {} });
  api.analyzeAlerts.mockResolvedValue({ issues: [{ alerts: [alert], status: 'pending_confirmation', analysis: null,
    preview: { kind: 'stock', token: 'preview-1', remaining_before: 8, remaining_after: 6 } }], ai_available: false, missing_ids: [], sources: {} });
  api.actionStatus.mockResolvedValue({ receipt: null });
  api.runAction.mockResolvedValue({ status: 'manual', outcome: { reason: 'STOCK_NOT_VERIFIED' } });

  render(<MemoryRouter><AdminAiAnalytics /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: /Xử lý bằng AI · Kho lệch/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Thực hiện xử lý' }));
  const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByText('8 → 6')).toBeTruthy();
  expect(api.runAction).not.toHaveBeenCalled();

  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận' }));
  expect(await screen.findByText('Cần kiểm tra thủ công')).toBeTruthy();
  expect(api.runAction).toHaveBeenCalledExactlyOnceWith('stock', alert.id, 'preview-1', expect.any(String));
  expect(screen.queryByText('Đã xử lý')).toBeNull();
});
